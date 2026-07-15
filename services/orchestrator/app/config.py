import os

RABBITMQ_URL = os.getenv("RABBITMQ_URL", "amqp://localhost:5672")
QUESTIONS_QUEUE = "chat.questions"
ANSWERS_QUEUE = "chat.answers"

WEAVIATE_HOST = os.getenv("WEAVIATE_HOST", "localhost")
WEAVIATE_COLLECTION = "DocumentChunk"

LLM_MODEL = os.getenv("LLM_MODEL", "deepseek/deepseek-v4-flash")
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "distiluse-base-multilingual-cased-v2")

MAX_SEARCH_RETRIES = 3   # Validator cho phép quay lại Searcher tối đa 3 lần
TOP_K = 15               # số chunk lấy mỗi sub-query khi phải retrieval theo chunk

# deepseek-v4-flash có context 1M token -> ưu tiên nạp toàn văn tài liệu thay vì
# retrieval theo chunk nếu tổng kích thước nằm trong ngưỡng này (đơn vị: ký tự).
# 800K ký tự tiếng Việt ~ 300-400K token, vẫn trong giới hạn 1M của model.
FULL_DOC_CHAR_BUDGET = 800_000
