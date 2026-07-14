"""Gọi LLM (DeepSeek) qua LiteLLM — wrapper thống nhất nhiều provider."""
import json
import logging
import re

from litellm import completion

from .config import LLM_MODEL

logger = logging.getLogger(__name__)


def chat(system: str, user: str, temperature: float = 0.3) -> str:
    resp = completion(
        model=LLM_MODEL,
        temperature=temperature,
        messages=[
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
    )
    return resp.choices[0].message.content.strip()


def chat_json(system: str, user: str) -> dict:
    """Yêu cầu LLM trả JSON, tự bóc code-fence nếu có."""
    raw = chat(system + "\nChỉ trả về JSON hợp lệ, không giải thích thêm.", user, temperature=0)
    raw = re.sub(r"^```(json)?|```$", "", raw.strip(), flags=re.MULTILINE).strip()
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        logger.warning("LLM trả JSON không hợp lệ: %s", raw[:200])
        return {}
