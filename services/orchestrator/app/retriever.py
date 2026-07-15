"""Hybrid search (BM25 + vector) trên Weaviate + re-rank kết quả."""
import logging

import numpy as np
import weaviate
from sentence_transformers import SentenceTransformer
from weaviate.classes.query import Filter, MetadataQuery

from .config import EMBEDDING_MODEL, TOP_K, WEAVIATE_COLLECTION, WEAVIATE_HOST

logger = logging.getLogger(__name__)

_embedder: SentenceTransformer | None = None
_client: weaviate.WeaviateClient | None = None


def get_embedder() -> SentenceTransformer:
    global _embedder
    if _embedder is None:
        logger.info("Đang tải model embedding: %s", EMBEDDING_MODEL)
        _embedder = SentenceTransformer(EMBEDDING_MODEL)
    return _embedder


def get_client() -> weaviate.WeaviateClient:
    global _client
    if _client is None:
        _client = weaviate.connect_to_local(host=WEAVIATE_HOST, port=8080, grpc_port=50051)
    return _client


def _scope_filter(user_id: str | None, conversation_id: str | None):
    """Chunk truy vấn được nếu: scope=global (admin nạp, dùng chung cho mọi người),
    HOẶC scope=private thuộc đúng user + đúng conversation hiện tại (user thường nạp,
    chỉ hỏi được trong đúng đoạn chat đã đính kèm)."""
    global_f = Filter.by_property("scope").equal("global")
    if user_id and conversation_id:
        private_f = Filter.all_of(
            [
                Filter.by_property("scope").equal("private"),
                Filter.by_property("userId").equal(user_id),
                Filter.by_property("conversationId").equal(conversation_id),
            ]
        )
        return Filter.any_of([global_f, private_f])
    return global_f


def hybrid_search(
    query: str,
    user_id: str | None = None,
    conversation_id: str | None = None,
    top_k: int = TOP_K,
) -> list[dict]:
    """Hybrid = BM25 (từ khóa) + vector (ngữ nghĩa), alpha=0.4 nghiêng nhẹ về từ khóa."""
    client = get_client()
    if not client.collections.exists(WEAVIATE_COLLECTION):
        return []

    collection = client.collections.get(WEAVIATE_COLLECTION)
    vector = get_embedder().encode(query, normalize_embeddings=True).tolist()

    filters = _scope_filter(user_id, conversation_id)
    result = collection.query.hybrid(
        query=query,
        vector=vector,
        alpha=0.4,
        limit=top_k,
        filters=filters,
        return_metadata=MetadataQuery(score=True),
    )
    return [
        {
            "text": o.properties["text"],
            "fileName": o.properties.get("fileName", ""),
            "chunkIndex": int(o.properties.get("chunkIndex", 0)),
            "score": float(o.metadata.score or 0),
        }
        for o in result.objects
    ]


def get_full_documents(user_id: str | None = None, conversation_id: str | None = None) -> list[dict]:
    """Lấy toàn văn từng tài liệu (nối các chunk theo đúng thứ tự chunkIndex).

    Dùng khi tổng kích thước tài liệu đủ nhỏ để nạp thẳng vào context của LLM
    thay vì retrieval theo chunk — tránh mọi lỗi cắt/thiếu do semantic search.
    """
    client = get_client()
    if not client.collections.exists(WEAVIATE_COLLECTION):
        return []

    collection = client.collections.get(WEAVIATE_COLLECTION)
    filters = _scope_filter(user_id, conversation_id)
    objects = collection.query.fetch_objects(filters=filters, limit=10000).objects

    by_file: dict[str, list[tuple[int, str]]] = {}
    for o in objects:
        file_name = o.properties.get("fileName", "")
        chunk_index = int(o.properties.get("chunkIndex", 0))
        by_file.setdefault(file_name, []).append((chunk_index, o.properties["text"]))

    return [
        {"fileName": file_name, "text": "\n".join(text for _, text in sorted(parts))}
        for file_name, parts in by_file.items()
    ]


def rerank(question: str, chunks: list[dict], top_k: int = TOP_K) -> list[dict]:
    """Khử trùng lặp, giữ điểm hybrid (BM25+vector) cao nhất giữa các sub-query rồi xếp lại.

    Không tính lại bằng cosine thuần với câu hỏi gốc: việc đó bỏ mất tín hiệu BM25
    của hybrid_search và khiến các câu hỏi trích dẫn chính xác (vd. "Điều 45") bị loại
    dù đã được hybrid_search tìm đúng.
    """
    best: dict[tuple[str, int], dict] = {}
    for c in chunks:
        key = (c["fileName"], c["chunkIndex"])
        if key not in best or c["score"] > best[key]["score"]:
            best[key] = c
    return sorted(best.values(), key=lambda c: c["score"], reverse=True)[:top_k]
