"""Document Processor — worker tiêu thụ queue `documents.process`.

Pipeline: MinIO tải file -> trích text -> semantic chunking -> embedding
(sentence-transformers) -> ghi Weaviate -> cập nhật trạng thái trong Mongo.
"""
import json
import logging

import pika
from bson import ObjectId
from minio import Minio
from pymongo import MongoClient
from sentence_transformers import SentenceTransformer

from . import config
from .chunker import semantic_chunk
from .extract import extract_text
from .vectorstore import delete_by_doc, ensure_collection, get_client, insert_chunks

logging.basicConfig(level=logging.INFO, format="[%(asctime)s] %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("document-processor")

logger.info("Đang tải model embedding: %s ...", config.EMBEDDING_MODEL)
embedder = SentenceTransformer(config.EMBEDDING_MODEL)

mongo = MongoClient(config.MONGO_URI).get_default_database()
minio_client = Minio(
    config.MINIO_ENDPOINT,
    access_key=config.MINIO_ACCESS_KEY,
    secret_key=config.MINIO_SECRET_KEY,
    secure=False,
)
weaviate_client = get_client()
ensure_collection(weaviate_client)


def process_document(job: dict):
    doc_id, object_key, file_name, user_id = job["docId"], job["objectKey"], job["fileName"], job["userId"]
    scope = job.get("scope", "global")
    conversation_id = job.get("conversationId")
    logger.info("Xử lý tài liệu %s (%s) scope=%s", file_name, doc_id, scope)

    try:
        resp = minio_client.get_object(config.MINIO_BUCKET, object_key)
        data = resp.read()
        resp.close()

        text = extract_text(data, file_name)
        chunks = semantic_chunk(text, embedder)
        if not chunks:
            raise ValueError("Không trích xuất được nội dung")

        vectors = embedder.encode(chunks, normalize_embeddings=True, show_progress_bar=False)
        insert_chunks(weaviate_client, doc_id, file_name, user_id, chunks, vectors, scope, conversation_id)

        mongo.documents.update_one(
            {"_id": ObjectId(doc_id)},
            {"$set": {"status": "indexed", "chunkCount": len(chunks)}},
        )
        logger.info("Hoàn tất %s: %d chunk", file_name, len(chunks))
    except Exception as err:
        logger.exception("Lỗi xử lý tài liệu %s", doc_id)
        mongo.documents.update_one(
            {"_id": ObjectId(doc_id)},
            {"$set": {"status": "failed", "error": str(err)}},
        )


def handle_message(ch, method, _props, body):
    job = json.loads(body)
    if job.get("action") == "delete":
        delete_by_doc(weaviate_client, job["docId"])
        logger.info("Đã xóa vector của tài liệu %s", job["docId"])
    else:
        process_document(job)
    ch.basic_ack(delivery_tag=method.delivery_tag)


def main():
    params = pika.URLParameters(config.RABBITMQ_URL)
    connection = pika.BlockingConnection(params)
    channel = connection.channel()
    channel.queue_declare(queue=config.PROCESS_QUEUE, durable=True)
    channel.basic_qos(prefetch_count=1)
    channel.basic_consume(queue=config.PROCESS_QUEUE, on_message_callback=handle_message)
    logger.info("Document Processor sẵn sàng — chờ job từ RabbitMQ")
    channel.start_consuming()


if __name__ == "__main__":
    main()
