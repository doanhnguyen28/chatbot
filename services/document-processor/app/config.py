import os

RABBITMQ_URL = os.getenv("RABBITMQ_URL", "amqp://localhost:5672")
PROCESS_QUEUE = "documents.process"

MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017/chatbot")

MINIO_ENDPOINT = os.getenv("MINIO_ENDPOINT", "localhost:9000")
MINIO_ACCESS_KEY = os.getenv("MINIO_ROOT_USER", "minioadmin")
MINIO_SECRET_KEY = os.getenv("MINIO_ROOT_PASSWORD", "minioadmin")
MINIO_BUCKET = os.getenv("MINIO_BUCKET", "documents")

WEAVIATE_HOST = os.getenv("WEAVIATE_HOST", "localhost")
WEAVIATE_COLLECTION = "DocumentChunk"

EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "distiluse-base-multilingual-cased-v2")
CHUNK_SIZE = 500          # số ký tự mục tiêu mỗi chunk
CHUNK_OVERLAP = 80

# LLM để viết nội dung proposal
LLM_MODEL = os.getenv("LLM_MODEL", "deepseek/deepseek-v4-pro")
# Số chunk kiến thức global lấy về làm căn cứ khi sinh proposal
PROPOSAL_TOP_K = 30
