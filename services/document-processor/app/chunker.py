"""Chia nhỏ tài liệu theo ngữ nghĩa.

Chiến lược: tách câu tiếng Việt bằng underthesea, sau đó gom câu thành
chunk dựa trên độ tương đồng embedding giữa các câu liền kề (semantic
chunking) — câu mới quá khác chủ đề thì cắt chunk. Fallback: Recursive
splitter của LangChain cho văn bản quá ngắn.
"""
import logging

import numpy as np
from langchain_text_splitters import RecursiveCharacterTextSplitter
from underthesea import sent_tokenize

from .config import CHUNK_SIZE, CHUNK_OVERLAP

logger = logging.getLogger(__name__)

SIMILARITY_THRESHOLD = 0.45  # dưới ngưỡng này coi như đổi chủ đề -> cắt chunk

_fallback_splitter = RecursiveCharacterTextSplitter(
    chunk_size=CHUNK_SIZE,
    chunk_overlap=CHUNK_OVERLAP,
    separators=["\n\n", "\n", ". ", " "],
)


def semantic_chunk(text: str, embedder) -> list[str]:
    text = text.strip()
    if not text:
        return []

    sentences = [s.strip() for s in sent_tokenize(text) if s.strip()]
    if len(sentences) < 4:
        return _fallback_splitter.split_text(text)

    vectors = embedder.encode(sentences, normalize_embeddings=True)

    chunks: list[str] = []
    current: list[str] = [sentences[0]]
    current_len = len(sentences[0])

    for i in range(1, len(sentences)):
        sim = float(np.dot(vectors[i - 1], vectors[i]))
        too_long = current_len + len(sentences[i]) > CHUNK_SIZE
        topic_shift = sim < SIMILARITY_THRESHOLD

        if too_long or (topic_shift and current_len > CHUNK_SIZE // 3):
            chunks.append(" ".join(current))
            current, current_len = [], 0

        current.append(sentences[i])
        current_len += len(sentences[i])

    if current:
        chunks.append(" ".join(current))

    logger.info("Semantic chunking: %d câu -> %d chunk", len(sentences), len(chunks))
    return chunks
