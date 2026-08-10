"""Orchestrator — tiêu thụ câu hỏi từ `chat.questions`, chạy graph 6 agent,
đẩy câu trả lời vào `chat.answers` cho Chat Service."""
import json
import logging

import pika

from . import config, progress
from .graph import build_graph
from .llm import chat

logging.basicConfig(level=logging.INFO, format="[%(asctime)s] %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("orchestrator")

graph = build_graph()


def generate_title(question: str, answer: str) -> str:
    """Sinh tiêu đề ngắn gọn cho hội thoại từ câu hỏi đầu tiên (dùng cho tin nhắn đầu)."""
    try:
        title = chat(
            system=(
                "Đặt một tiêu đề NGẮN GỌN (tối đa 6 từ) cho cuộc hội thoại dựa trên câu hỏi "
                "đầu tiên của người dùng. Chỉ trả về tiêu đề, không dấu ngoặc kép, không giải "
                "thích. Dùng cùng ngôn ngữ với câu hỏi."
            ),
            user=f"Câu hỏi: {question}\nCâu trả lời: {answer[:300]}",
            temperature=0.3,
        )
        return title.strip().strip('"').strip()[:100]
    except Exception:
        logger.exception("Sinh tiêu đề lỗi")
        return ""


def handle_question(ch, method, _props, body):
    payload = json.loads(body)
    conversation_id = payload["conversationId"]
    logger.info("Nhận câu hỏi (conv=%s): %s", conversation_id, payload["question"][:100])
    progress.set_context(ch, conversation_id)

    try:
        final_state = graph.invoke({
            "question": payload["question"],
            "history": payload.get("history", []),
            "summary": payload.get("summary", ""),
            "user_id": payload.get("userId"),
            "conversation_id": payload.get("conversationId"),
            "retry_count": 0,
        })
        answer = final_state.get("answer", "Xin lỗi, đã có lỗi xảy ra.")
        answer_msg = {
            "conversationId": conversation_id,
            "answer": answer,
            "suggestions": final_state.get("suggestions", []),
            "sources": [
                {"fileName": c["fileName"], "chunkIndex": c["chunkIndex"], "score": c["score"]}
                for c in (final_state.get("chunks") or [])[:3]
            ] if final_state.get("route") != "chitchat" else [],
            "summary": final_state.get("new_summary", ""),
        }
        # Tin nhắn đầu tiên -> để LLM tự đặt tên hội thoại
        if payload.get("needTitle"):
            answer_msg["title"] = generate_title(payload["question"], answer)
    except Exception:
        logger.exception("Graph lỗi")
        answer_msg = {
            "conversationId": conversation_id,
            "answer": "Xin lỗi, hệ thống đang gặp sự cố. Vui lòng thử lại sau ít phút.",
            "suggestions": [],
            "sources": [],
        }
    finally:
        progress.clear_context()

    ch.basic_publish(
        exchange="",
        routing_key=config.ANSWERS_QUEUE,
        body=json.dumps(answer_msg, ensure_ascii=False),
        properties=pika.BasicProperties(delivery_mode=2),
    )
    ch.basic_ack(delivery_tag=method.delivery_tag)


def main():
    params = pika.URLParameters(config.RABBITMQ_URL)
    # Trả lời một câu hỏi có thể mất vài chục giây (nhiều agent + LLM). Tắt heartbeat
    # để RabbitMQ không cắt kết nối trong lúc đang xử lý -> tránh StreamLostError.
    params.heartbeat = 0
    params.blocked_connection_timeout = 600
    connection = pika.BlockingConnection(params)
    channel = connection.channel()
    channel.queue_declare(queue=config.QUESTIONS_QUEUE, durable=True)
    channel.queue_declare(queue=config.ANSWERS_QUEUE, durable=True)
    channel.basic_qos(prefetch_count=1)
    channel.basic_consume(queue=config.QUESTIONS_QUEUE, on_message_callback=handle_question)
    logger.info("Orchestrator sẵn sàng — graph 6 agent đã compile")
    channel.start_consuming()


if __name__ == "__main__":
    main()
