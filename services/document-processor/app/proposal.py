"""Sinh proposal .docx.

Nguyên tắc: KHÔNG dựng lại tài liệu từ đầu (sẽ mất bảng, numbering, style).
Thay vào đó giữ nguyên bộ khung của template — mọi đoạn văn, bảng, style,
đánh số, header/footer — và chỉ thay NỘI DUNG CHỮ bên trong từng khối.
Template được coi như một cái form; LLM chỉ điền vào chỗ trống.
"""
import copy
import json
import logging
import re
from io import BytesIO

from docx import Document as DocxDocument
from docx.table import Table
from docx.text.paragraph import Paragraph
from litellm import completion
from weaviate.classes.query import Filter, MetadataQuery

from . import config

logger = logging.getLogger(__name__)

# Nhận diện tiêu đề: theo style của Word, hoặc theo cách đánh số (I. / 1.1. / 2.3.)
_HEADING_STYLE = re.compile(r"heading|title|đề mục", re.IGNORECASE)
_NUMBERED = re.compile(r"^(?:[IVXLC]+|\d+(?:\.\d+)*)\.?\s+\S")


def _classify(text: str, style: str) -> str:
    if _HEADING_STYLE.search(style):
        return "heading"
    if len(text) <= 120 and _NUMBERED.match(text):
        return "heading"  # "1.1. Đối tượng khảo sát" — style tự do nhưng vẫn là tiêu đề mục
    if len(text) <= 120 and text == text.upper() and any(c.isalpha() for c in text):
        return "heading"
    return "text"


# ---------- Retrieval: lấy kiến thức global liên quan tới yêu cầu ----------
def retrieve_global(weaviate_client, embedder, query: str, top_k: int = config.PROPOSAL_TOP_K) -> list[str]:
    if not weaviate_client.collections.exists(config.WEAVIATE_COLLECTION):
        return []
    collection = weaviate_client.collections.get(config.WEAVIATE_COLLECTION)
    vector = embedder.encode(query, normalize_embeddings=True).tolist()
    result = collection.query.hybrid(
        query=query,
        vector=vector,
        alpha=0.4,
        limit=top_k,
        filters=Filter.by_property("scope").equal("global"),
        return_metadata=MetadataQuery(score=True),
    )
    return [o.properties["text"] for o in result.objects]


# ---------- Đọc khung template ----------
def _iter_blocks(doc: DocxDocument):
    """Duyệt thân tài liệu theo đúng thứ tự, trả về Paragraph / Table."""
    body = doc.element.body
    for child in body.iterchildren():
        if child.tag.endswith("}p"):
            yield Paragraph(child, doc)
        elif child.tag.endswith("}tbl"):
            yield Table(child, doc)


def parse_template(doc: DocxDocument) -> list[dict]:
    """Mô tả khung template thành danh sách khối có đánh số, để đưa cho LLM."""
    blocks = []
    for i, blk in enumerate(_iter_blocks(doc)):
        if isinstance(blk, Paragraph):
            text = blk.text.strip()
            if not text:
                continue  # đoạn trống: giữ nguyên, không cần LLM đụng tới
            style = blk.style.name if blk.style is not None else "Normal"
            blocks.append({"i": i, "type": _classify(text, style), "text": text})
        else:  # Table
            rows = [[c.text.strip() for c in r.cells] for r in blk.rows]
            # Đánh dấu bảng còn nhiều ô trống -> đây là bảng biểu mẫu cần điền dữ liệu
            empty = sum(1 for r in rows[1:] for c in r if not c)
            total = max(1, sum(len(r) for r in rows[1:]))
            blocks.append(
                {
                    "i": i,
                    "type": "table",
                    "cols": len(rows[0]) if rows else 0,
                    "need_fill": empty / total > 0.3,
                    "rows": rows,
                }
            )
    return blocks


# ---------- LLM: điền nội dung mới vào từng khối ----------
def _extract_json(raw: str) -> dict:
    raw = re.sub(r"^```(json)?|```$", "", raw.strip(), flags=re.MULTILINE).strip()
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        m = re.search(r"\{.*\}", raw, re.DOTALL)
        if not m:
            return {}
        try:
            return json.loads(m.group(0))
        except json.JSONDecodeError:
            return {}


def fill_blocks(blocks: list[dict], requirements: str, knowledge: list[str]) -> dict[int, dict]:
    """Trả về {chỉ_số_khối: {"text": ...} | {"rows": [[...]]}} cho các khối cần thay."""
    context = "\n\n---\n\n".join(knowledge) or "(không có dữ liệu sản phẩm)"
    skeleton = json.dumps(blocks, ensure_ascii=False)

    system = (
        "Bạn đang ĐIỀN một biểu mẫu hồ sơ có sẵn, KHÔNG phải viết một tài liệu mới.\n"
        "Khung mẫu đã được tách thành các khối đánh số. Bạn chỉ được điền/điều chỉnh những "
        "khối mang thông tin riêng của khách hàng.\n\n"
        "TUYỆT ĐỐI GIỮ NGUYÊN (không trả về các khối này):\n"
        "- Mọi khối type=heading (tiêu đề mục và cách đánh số I., 1.1., 2.3.…).\n"
        "- Căn cứ pháp lý, số hiệu nghị định/thông tư, trích dẫn văn bản quy phạm.\n"
        "- Bảng thuật ngữ / từ viết tắt và các bảng đã có sẵn dữ liệu đầy đủ.\n"
        "- Mọi nội dung mang tính chuẩn mực chung, không phụ thuộc khách hàng.\n\n"
        "CHỈ TRẢ VỀ những khối cần thay đổi:\n"
        "- Khối chứa thông tin định danh khách hàng (tên đơn vị, địa chỉ, phạm vi dự án).\n"
        "- Khối type=text mô tả hiện trạng/đánh giá/phương án mà yêu cầu khách hàng có đề cập.\n"
        "- Bảng có need_fill=true: điền dữ liệu vào các ô đang trống, dựa trên yêu cầu khách "
        "hàng và tài liệu sản phẩm. Giữ nguyên hàng tiêu đề và ĐÚNG số cột (cols). Được thêm "
        "hàng nếu cần. Ô nào không có căn cứ để điền thì để chuỗi rỗng, KHÔNG bịa.\n\n"
        "NGUYÊN TẮC DỮ LIỆU: chỉ dùng dữ kiện có trong YÊU CẦU KHÁCH HÀNG hoặc TÀI LIỆU SẢN "
        "PHẨM. Không bịa số liệu, chứng chỉ, tên thiết bị, mốc thời gian. Viết tiếng Việt, "
        "giọng chuyên nghiệp, giữ nguyên văn phong của mẫu.\n\n"
        'ĐẦU RA: chỉ JSON hợp lệ: {"blocks":[{"i":55,"text":"..."},{"i":68,"rows":[["a","b"],["c","d"]]}]}\n'
        "Khối văn bản dùng trường text, khối bảng dùng trường rows (mảng các hàng, mỗi hàng là "
        "mảng chuỗi). Không kèm giải thích ngoài JSON."
    )
    user = (
        f"=== YÊU CẦU KHÁCH HÀNG ===\n{requirements}\n\n"
        f"=== TÀI LIỆU SẢN PHẨM ===\n{context[:50000]}\n\n"
        f"=== KHUNG MẪU (giữ nguyên cấu trúc) ===\n{skeleton[:60000]}"
    )
    resp = completion(
        model=config.LLM_MODEL,
        temperature=0.4,
        messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
    )
    data = _extract_json(resp.choices[0].message.content or "")
    filled = {}
    for b in data.get("blocks", []):
        if not isinstance(b, dict) or "i" not in b:
            continue
        try:
            filled[int(b["i"])] = b
        except (TypeError, ValueError):
            continue
    if not filled:
        raise ValueError("LLM không trả về nội dung hợp lệ cho khung template")
    logger.info("[Proposal] LLM điền %d/%d khối", len(filled), len(blocks))
    return filled


# ---------- Ghi nội dung mới vào đúng khung template ----------
def _set_paragraph_text(p: Paragraph, text: str) -> None:
    """Thay chữ nhưng giữ định dạng của run đầu tiên (font, cỡ, đậm/nghiêng)."""
    if p.runs:
        p.runs[0].text = text
        for r in p.runs[1:]:
            r.text = ""
    else:
        p.add_run(text)


def _set_table(table: Table, rows: list[list[str]]) -> None:
    """Ghi dữ liệu vào bảng, giữ nguyên style/viền; thêm hàng bằng cách nhân bản hàng cuối."""
    if not rows:
        return
    n_cols = len(table.columns)

    # Thêm hàng nếu dữ liệu nhiều hơn bảng mẫu (clone hàng cuối để giữ định dạng)
    while len(table.rows) < len(rows):
        table._tbl.append(copy.deepcopy(table.rows[-1]._tr))

    for r_idx, row_data in enumerate(rows):
        if r_idx >= len(table.rows):
            break
        cells = table.rows[r_idx].cells
        for c_idx in range(min(n_cols, len(cells))):
            value = str(row_data[c_idx]) if c_idx < len(row_data) else ""
            cell = cells[c_idx]
            _set_paragraph_text(cell.paragraphs[0], value)
            for extra in cell.paragraphs[1:]:
                _set_paragraph_text(extra, "")

    # Xóa nội dung các hàng thừa của mẫu (giữ khung, để trống)
    for r_idx in range(len(rows), len(table.rows)):
        for cell in table.rows[r_idx].cells:
            for para in cell.paragraphs:
                _set_paragraph_text(para, "")


def build_docx(template_bytes: bytes, filled: dict[int, dict]) -> bytes:
    """Mở template, thay nội dung theo `filled`, giữ nguyên mọi định dạng còn lại."""
    doc = DocxDocument(BytesIO(template_bytes))
    for i, blk in enumerate(_iter_blocks(doc)):
        new = filled.get(i)
        if not new:
            continue  # không có nội dung mới -> giữ nguyên bản mẫu
        if isinstance(blk, Paragraph):
            text = new.get("text")
            if isinstance(text, str) and text.strip():
                _set_paragraph_text(blk, text.strip())
        else:
            rows = new.get("rows")
            if isinstance(rows, list) and rows:
                _set_table(blk, rows)

    out = BytesIO()
    doc.save(out)
    return out.getvalue()


def guess_title(doc_bytes: bytes) -> str:
    """Lấy dòng tiêu đề đầu tiên có nội dung để đặt tên file."""
    doc = DocxDocument(BytesIO(doc_bytes))
    for p in doc.paragraphs:
        if p.text.strip():
            return p.text.strip()[:120]
    return "Proposal"
