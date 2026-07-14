"""Kết nối Weaviate — lưu embedding + hybrid search (BM25 + vector)."""
import logging

import weaviate
from weaviate.classes.config import Configure, DataType, Property

from .config import WEAVIATE_COLLECTION, WEAVIATE_HOST

logger = logging.getLogger(__name__)


def get_client() -> weaviate.WeaviateClient:
    return weaviate.connect_to_local(host=WEAVIATE_HOST, port=8080, grpc_port=50051)


def ensure_collection(client: weaviate.WeaviateClient):
    if client.collections.exists(WEAVIATE_COLLECTION):
        return
    client.collections.create(
        name=WEAVIATE_COLLECTION,
        vectorizer_config=Configure.Vectorizer.none(),  # tự cung cấp vector
        properties=[
            Property(name="text", data_type=DataType.TEXT),
            Property(name="docId", data_type=DataType.TEXT),
            Property(name="fileName", data_type=DataType.TEXT),
            Property(name="userId", data_type=DataType.TEXT),
            Property(name="chunkIndex", data_type=DataType.INT),
        ],
    )
    logger.info("Đã tạo collection %s", WEAVIATE_COLLECTION)


def insert_chunks(client, doc_id: str, file_name: str, user_id: str, chunks: list[str], vectors):
    collection = client.collections.get(WEAVIATE_COLLECTION)
    with collection.batch.dynamic() as batch:
        for i, (chunk, vec) in enumerate(zip(chunks, vectors)):
            batch.add_object(
                properties={
                    "text": chunk,
                    "docId": doc_id,
                    "fileName": file_name,
                    "userId": user_id,
                    "chunkIndex": i,
                },
                vector=vec.tolist(),
            )


def delete_by_doc(client, doc_id: str):
    from weaviate.classes.query import Filter

    collection = client.collections.get(WEAVIATE_COLLECTION)
    collection.data.delete_many(where=Filter.by_property("docId").equal(doc_id))
