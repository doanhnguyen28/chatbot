"""6 agent chuyên biệt trong pipeline RAG.

START -> Receptionist -> Analyst -> Searcher -> Validator -> Synthesizer -> Summarizer -> END
                                        ^            |
                                        +------------+  (retry nếu thiếu info, tối đa 3 lần)
"""
import logging

from . import config, progress
from .llm import chat, chat_json
from .retriever import get_full_documents, hybrid_search, rerank
from .state import AgentState

logger = logging.getLogger(__name__)


# ---------- ① Receptionist ----------
def receptionist(state: AgentState) -> AgentState:
    """Phân loại chitchat vs câu hỏi cần tra tài liệu, chấm độ rõ ràng."""
    progress.emit("Đang đọc câu hỏi…")
    result = chat_json(
        system=(
            "Bạn là lễ tân của chatbot hỗ trợ khách hàng, chuyên trả lời dựa trên tài liệu "
            "do người dùng cung cấp (có thể là văn bản luật, hợp đồng, tài liệu sản phẩm, "
            "đề xuất kỹ thuật, hoặc bất kỳ loại tài liệu nào khác). Phân loại tin nhắn:\n"
            '- "chitchat": CHỈ chào hỏi, cảm ơn, tạm biệt, nói chuyện xã giao thuần túy — '
            "không hỏi bất kỳ thông tin, sự kiện, số liệu hay nội dung cụ thể nào.\n"
            '- "knowledge": mọi câu hỏi cần tra cứu thông tin/sự kiện/số liệu/nội dung, kể cả '
            "khi không nêu rõ tên tài liệu hay nghe như câu hỏi kiến thức chung — vì có thể tài "
            "liệu người dùng đã cung cấp trả lời được. Nếu không chắc, LUÔN chọn \"knowledge\".\n"
            "Đồng thời chấm độ rõ ràng của câu hỏi (clarity) từ 0 đến 1.\n"
            'Trả về JSON: {"route": "chitchat"|"knowledge", "clarity": 0.8}'
        ),
        user=f"Tóm tắt hội thoại trước: {state.get('summary') or '(chưa có)'}\n\nTin nhắn: {state['question']}",
    )
    state["route"] = result.get("route", "knowledge")
    state["clarity"] = float(result.get("clarity", 0.5))
    logger.info("[Receptionist] route=%s clarity=%.2f", state["route"], state["clarity"])
    return state


# ---------- ② Analyst ----------
def analyst(state: AgentState) -> AgentState:
    """Phân tích ý định, tách câu hỏi phức tạp thành các sub-query."""
    progress.emit("Đang phân tích câu hỏi…")
    result = chat_json(
        system=(
            "Bạn là chuyên viên phân tích câu hỏi. Tách câu hỏi của khách hàng thành "
            "1-3 truy vấn tìm kiếm ngắn gọn (sub-query) để tra cứu tài liệu sản phẩm. "
            "Mỗi sub-query độc lập, đủ ngữ cảnh, bằng tiếng Việt.\n"
            'Trả về JSON: {"sub_queries": ["...", "..."]}'
        ),
        user=(
            f"Tóm tắt hội thoại: {state.get('summary') or '(chưa có)'}\n"
            f"Câu hỏi: {state['question']}"
        ),
    )
    state["sub_queries"] = result.get("sub_queries") or [state["question"]]
    logger.info("[Analyst] sub_queries=%s", state["sub_queries"])
    return state


# ---------- ③ Searcher ----------
def searcher(state: AgentState) -> AgentState:
    """Ưu tiên nạp toàn văn tài liệu nếu đủ nhỏ (deepseek-v4-flash có context 1M token) —
    tránh mọi lỗi thiếu/cắt do retrieval theo chunk. Nếu tài liệu quá lớn, quay về
    hybrid search + re-rank như cũ."""
    progress.emit("Đang tìm trong tài liệu…")
    user_id = state.get("user_id")
    conversation_id = state.get("conversation_id")
    docs = get_full_documents(user_id, conversation_id)
    total_chars = sum(len(d["text"]) for d in docs)
    if docs and total_chars <= config.FULL_DOC_CHAR_BUDGET:
        state["chunks"] = [
            {"text": d["text"], "fileName": d["fileName"], "chunkIndex": 0, "score": 1.0}
            for d in docs
        ]
        state["full_doc_mode"] = True
        logger.info("[Searcher] nạp toàn văn %d tài liệu (%d ký tự)", len(docs), total_chars)
        return state

    queries = list(state["sub_queries"])
    # Nếu Validator chỉ ra thông tin còn thiếu -> thêm truy vấn bổ sung
    if state.get("missing_info"):
        queries.append(state["missing_info"])

    all_chunks = list(state.get("chunks") or [])
    for q in queries:
        all_chunks.extend(hybrid_search(q, user_id=user_id, conversation_id=conversation_id))

    state["chunks"] = rerank(state["question"], all_chunks, top_k=config.TOP_K + 2)
    logger.info("[Searcher] tìm được %d chunk sau re-rank", len(state["chunks"]))
    return state


# ---------- ④ Validator ----------
def validator(state: AgentState) -> AgentState:
    """Kiểm tra context đã đủ trả lời chưa; thiếu thì yêu cầu Searcher tìm lại.

    Bỏ qua khi Searcher đã nạp toàn văn tài liệu — không có gì để "tìm lại" thêm."""
    progress.emit("Đang kiểm tra thông tin…")
    state["retry_count"] = state.get("retry_count", 0) + 1
    if state.get("full_doc_mode"):
        state["is_sufficient"] = True
        logger.info("[Validator] bỏ qua kiểm định (đã nạp toàn văn tài liệu)")
        return state

    context = "\n---\n".join(c["text"] for c in state.get("chunks", [])) or "(không có)"

    result = chat_json(
        system=(
            "Bạn là người kiểm định. Đánh giá xem CONTEXT dưới đây đã đủ thông tin "
            "để trả lời câu hỏi của khách hàng chưa.\n"
            'Trả về JSON: {"is_sufficient": true|false, "missing_info": "truy vấn ngắn mô tả thông tin còn thiếu"}'
        ),
        user=f"Câu hỏi: {state['question']}\n\nCONTEXT:\n{context[:config.FULL_DOC_CHAR_BUDGET]}",
    )
    state["is_sufficient"] = bool(result.get("is_sufficient", True))
    state["missing_info"] = result.get("missing_info", "")
    logger.info(
        "[Validator] sufficient=%s retry=%d missing=%s",
        state["is_sufficient"], state["retry_count"], state["missing_info"][:80],
    )
    return state


# ---------- ⑤ Synthesizer ----------
def synthesizer(state: AgentState) -> AgentState:
    """Tổng hợp câu trả lời cuối + gợi ý câu hỏi tiếp theo."""
    progress.emit("Đang tổng hợp câu trả lời…")
    if state.get("route") == "chitchat":
        result = chat_json(
            system=(
                "Bạn là trợ lý hỗ trợ khách hàng thân thiện của công ty. Trả lời tin nhắn "
                "xã giao một cách tự nhiên, ngắn gọn, và nhắc khéo rằng bạn "
                "có thể giải đáp mọi thắc mắc dựa trên tài liệu chính thức.\n"
                "NGÔN NGỮ: trả lời (cả answer lẫn suggestions) bằng ĐÚNG ngôn ngữ mà người "
                "dùng đang dùng trong tin nhắn — người dùng viết tiếng Anh thì trả lời tiếng "
                "Anh, viết tiếng Việt thì trả lời tiếng Việt.\n"
                "QUAN TRỌNG: đây chỉ là tin nhắn xã giao, KHÔNG có tài liệu nào được tra cứu. "
                "TUYỆT ĐỐI không khẳng định bất kỳ sự kiện, số liệu, hay nội dung cụ thể nào "
                "(kể cả từ kiến thức riêng của bạn) — nếu tin nhắn thực ra là một câu hỏi cần "
                "thông tin, hãy nói bạn cần tra cứu tài liệu trước khi trả lời, không tự suy đoán.\n"
                'Trả về JSON: {"answer": "...", "suggestions": ["câu hỏi gợi ý 1", "câu hỏi gợi ý 2"]}'
            ),
            user=state["question"],
        )
    else:
        context = "\n\n".join(
            f"[Nguồn: {c['fileName']} — đoạn {c['chunkIndex']}]\n{c['text']}"
            for c in state.get("chunks", [])
        ) or "(không tìm thấy tài liệu liên quan)"
        result = chat_json(
            system=(
                "Bạn là trợ lý hỗ trợ khách hàng, trả lời DỰA HOÀN TOÀN trên CONTEXT tài liệu "
                "sản phẩm được cung cấp. Quy tắc:\n"
                "- Chỉ dùng thông tin trong CONTEXT; không bịa.\n"
                "- Nếu CONTEXT không đủ, nói rõ chưa tìm thấy thông tin trong tài liệu và đề nghị "
                "khách liên hệ bộ phận hỗ trợ.\n"
                "- NGÔN NGỮ: trả lời (cả answer lẫn suggestions) bằng ĐÚNG ngôn ngữ của CÂU HỎI "
                "người dùng — câu hỏi tiếng Anh thì trả lời tiếng Anh, câu hỏi tiếng Việt thì "
                "trả lời tiếng Việt (không phụ thuộc ngôn ngữ của tài liệu trong CONTEXT).\n"
                "- Rõ ràng, thân thiện.\n"
                "- Gợi ý 2-3 câu hỏi tiếp theo khách có thể quan tâm.\n"
                'Trả về JSON: {"answer": "...", "suggestions": ["...", "..."]}'
            ),
            user=(
                f"Tóm tắt hội thoại: {state.get('summary') or '(chưa có)'}\n\n"
                f"CONTEXT:\n{context[:config.FULL_DOC_CHAR_BUDGET]}\n\nCâu hỏi của khách: {state['question']}"
            ),
        )

    state["answer"] = result.get("answer") or "Xin lỗi, hiện tôi chưa thể trả lời câu hỏi này."
    state["suggestions"] = result.get("suggestions", [])[:3]
    logger.info("[Synthesizer] đã tạo câu trả lời (%d ký tự)", len(state["answer"]))
    return state


# ---------- ⑥ Summarizer ----------
def summarizer(state: AgentState) -> AgentState:
    """Tóm tắt hội thoại để giữ ngữ cảnh cho lượt sau."""
    history_text = "\n".join(f"{m['role']}: {m['content']}" for m in state.get("history", [])[-8:])
    state["new_summary"] = chat(
        system=(
            "Tóm tắt hội thoại hỗ trợ khách hàng dưới đây trong tối đa 3 câu tiếng Việt, "
            "giữ lại các chi tiết quan trọng (sản phẩm được hỏi, vấn đề, quyết định)."
        ),
        user=(
            f"Tóm tắt cũ: {state.get('summary') or '(chưa có)'}\n"
            f"Hội thoại:\n{history_text}\n"
            f"user: {state['question']}\nassistant: {state['answer']}"
        ),
        temperature=0.2,
    )
    logger.info("[Summarizer] đã cập nhật tóm tắt hội thoại")
    return state
