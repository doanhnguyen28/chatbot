"""Phát sự kiện tiến độ của từng agent về Chat Service để hiển thị cho người dùng.

Dùng lại queue `chat.answers` sẵn có (mỗi câu hỏi chỉ ~5 sự kiện nên không đáng kể),
phân biệt với câu trả lời thật bằng trường `type`.

Orchestrator xử lý tuần tự (prefetch_count=1) nên chỉ cần một context toàn cục,
được đặt ở đầu mỗi lần xử lý câu hỏi trong main.py.
"""
import json
import logging

import pika

from . import config

logger = logging.getLogger(__name__)

_ctx: dict = {}


def set_context(channel, conversation_id: str) -> None:
    _ctx["channel"] = channel
    _ctx["conversation_id"] = conversation_id


def clear_context() -> None:
    _ctx.clear()


def emit(stage: str) -> None:
    """Gửi một mốc tiến độ (không chặn luồng chính nếu lỗi)."""
    channel, conversation_id = _ctx.get("channel"), _ctx.get("conversation_id")
    if not channel or not conversation_id:
        return
    try:
        channel.basic_publish(
            exchange="",
            routing_key=config.ANSWERS_QUEUE,
            body=json.dumps(
                {"type": "progress", "conversationId": conversation_id, "stage": stage},
                ensure_ascii=False,
            ),
            # không cần bền vững: mốc tiến độ hết giá trị ngay sau khi trả lời xong
            properties=pika.BasicProperties(delivery_mode=1),
        )
    except Exception:
        logger.exception("Gửi tiến độ lỗi (bỏ qua)")
