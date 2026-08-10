"""Document Processor — worker tiêu thụ queue `documents.process`.

Pipeline: MinIO tải file -> trích text -> semantic chunking -> embedding
(sentence-transformers) -> ghi Weaviate -> cập nhật trạng thái trong Mongo.
"""
import json
import logging
from io import BytesIO

import pika
from bson import ObjectId
from docx import Document as DocxDocument
from minio import Minio
from pymongo import MongoClient
from sentence_transformers import SentenceTransformer

from . import config
from .chunker import semantic_chunk
from .extract import extract_text
from .proposal import build_docx, fill_blocks, guess_title, parse_template, retrieve_global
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


def _download(object_key: str) -> bytes:
    resp = minio_client.get_object(config.MINIO_BUCKET, object_key)
    data = resp.read()
    resp.close()
    return data


def process_document(job: dict):
    doc_id, object_key, file_name, user_id = job["docId"], job["objectKey"], job["fileName"], job["userId"]
    scope = job.get("scope", "global")
    conversation_id = job.get("conversationId")
    kind = job.get("kind", "knowledge")
    logger.info("Xử lý tài liệu %s (%s) kind=%s scope=%s", file_name, doc_id, kind, scope)

    try:
        text = extract_text(_download(object_key), file_name)
        if not text.strip():
            raise ValueError("Không trích xuất được nội dung")

        # Mẫu proposal: chỉ lưu dàn ý/nội dung, KHÔNG chunk vào Weaviate
        if kind == "template":
            mongo.documents.update_one(
                {"_id": ObjectId(doc_id)},
                {"$set": {"status": "indexed", "kind": "template", "extractedText": text}},
            )
            logger.info("Hoàn tất (mẫu proposal) %s: %d ký tự", file_name, len(text))
            return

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


def generate_proposal(job: dict):
    gen_id = job["genDocId"]
    requirements = job["requirements"]
    logger.info("Sinh proposal %s", gen_id)
    try:
        # 1) Đọc khung template (giữ nguyên đoạn/bảng/style để điền nội dung vào)
        template_bytes = _download(job["templateObjectKey"])
        blocks = parse_template(DocxDocument(BytesIO(template_bytes)))
        logger.info("[Proposal] khung mẫu có %d khối", len(blocks))

        # 2) Lấy kiến thức global liên quan làm căn cứ
        knowledge = retrieve_global(weaviate_client, embedder, requirements)
        logger.info("[Proposal] lấy %d đoạn kiến thức global", len(knowledge))

        # 3) LLM điền nội dung mới vào từng khối, rồi ghi lại vào đúng khung
        filled = fill_blocks(blocks, requirements, knowledge)
        docx_bytes = build_docx(template_bytes, filled)

        # 4) Lưu MinIO + cập nhật record
        result_key = f"{job['userId']}/generated/{gen_id}.docx"
        minio_client.put_object(
            config.MINIO_BUCKET,
            result_key,
            BytesIO(docx_bytes),
            length=len(docx_bytes),
            content_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        )
        mongo.documents.update_one(
            {"_id": ObjectId(gen_id)},
            {
                "$set": {
                    "status": "done",
                    "resultObjectKey": result_key,
                    "resultFileName": f"{guess_title(docx_bytes)}.docx",
                }
            },
        )
        logger.info("Hoàn tất sinh proposal %s (%d bytes)", gen_id, len(docx_bytes))
    except Exception as err:
        logger.exception("Lỗi sinh proposal %s", gen_id)
        mongo.documents.update_one(
            {"_id": ObjectId(gen_id)},
            {"$set": {"status": "failed", "error": str(err)}},
        )


def handle_message(ch, method, _props, body):
    job = json.loads(body)
    action = job.get("action")
    if action == "delete":
        delete_by_doc(weaviate_client, job["docId"])
        logger.info("Đã xóa vector của tài liệu %s", job["docId"])
    elif action == "generate":
        generate_proposal(job)
    else:
        process_document(job)
    ch.basic_ack(delivery_tag=method.delivery_tag)


def main():
    params = pika.URLParameters(config.RABBITMQ_URL)
    # Sinh proposal / index tài liệu là việc nặng, chặn vòng lặp nhiều phút.
    # Tắt heartbeat để RabbitMQ không cắt kết nối trong lúc worker đang bận
    # (nếu không -> StreamLostError -> job bị giao lại -> crash vòng lặp).
    params.heartbeat = 0
    params.blocked_connection_timeout = 600
    connection = pika.BlockingConnection(params)
    channel = connection.channel()
    channel.queue_declare(queue=config.PROCESS_QUEUE, durable=True)
    channel.basic_qos(prefetch_count=1)
    channel.basic_consume(queue=config.PROCESS_QUEUE, on_message_callback=handle_message)
    logger.info("Document Processor sẵn sàng — chờ job từ RabbitMQ")
    channel.start_consuming()


if __name__ == "__main__":
    main()
