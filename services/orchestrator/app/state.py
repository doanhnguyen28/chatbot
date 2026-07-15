"""Trạng thái chia sẻ giữa 6 agent trong graph."""
from typing import Literal, TypedDict


class Chunk(TypedDict):
    text: str
    fileName: str
    chunkIndex: int
    score: float


class AgentState(TypedDict, total=False):
    # Input
    question: str
    history: list[dict]        # [{role, content}]
    summary: str               # tóm tắt hội thoại trước đó
    user_id: str
    conversation_id: str

    # ① Receptionist
    route: Literal["chitchat", "knowledge"]
    clarity: float             # 0..1 — độ rõ ràng của câu hỏi

    # ② Analyst
    sub_queries: list[str]

    # ③ Searcher
    chunks: list[Chunk]
    missing_info: str          # gợi ý từ Validator để tìm lại
    full_doc_mode: bool        # True nếu đã nạp toàn văn tài liệu thay vì retrieval theo chunk

    # ④ Validator
    is_sufficient: bool
    retry_count: int

    # ⑤ Synthesizer
    answer: str
    suggestions: list[str]

    # ⑥ Summarizer
    new_summary: str
