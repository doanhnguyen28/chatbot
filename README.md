# 🤖 Chatbot Hỗ trợ Khách hàng — RAG trên Tài liệu Sản phẩm

Chatbot đọc tài liệu sản phẩm của công ty (PDF/DOCX/TXT/MD) và trả lời khách hàng bằng
**RAG (Retrieval-Augmented Generation)** với **pipeline 6 agent** chạy trên LangGraph.

## Kiến trúc

```
                         ┌──────────── Nginx (API Gateway :80) ────────────┐
                         │                                                  │
   Frontend (React+Vite) │  /api/auth → User Service (:3004)                │
        :5173 ◄──────────┤  /api/conversations, /socket.io → Chat (:3003)   │
                         │  /api/documents → Document API (:3001)           │
                         └──────────────────────────────────────────────────┘
                                             │
              ┌───────────── RabbitMQ (message broker) ─────────────┐
              │                                                      │
   documents.process                                     chat.questions / chat.answers
              │                                                      │
              ▼                                                      ▼
   Document Processor (Python)                         Orchestrator (Python + LangGraph)
   đọc file → semantic chunking →                      6 agent: Receptionist → Analyst →
   embedding → Weaviate                                Searcher ⇄ Validator → Synthesizer
              │                                                → Summarizer
              ▼                                                      │
        MinIO (file gốc)          MongoDB (user/chat/metadata)   Weaviate (hybrid search)
```

**Pipeline 6 agent:**

| Agent | Nhiệm vụ |
|---|---|
| ① Receptionist | Phân loại chitchat vs câu hỏi kiến thức, chấm độ rõ ràng |
| ② Analyst | Tách câu hỏi thành các sub-query |
| ③ Searcher | Hybrid search (BM25 + vector) trên Weaviate, re-rank |
| ④ Validator | Kiểm tra đủ thông tin; thiếu → quay lại Searcher (tối đa 3 lần) |
| ⑤ Synthesizer | Tổng hợp câu trả lời + gợi ý câu hỏi tiếp theo |
| ⑥ Summarizer | Tóm tắt hội thoại giữ ngữ cảnh |

## Chạy hệ thống

```bash
# 1. Tạo file cấu hình
cp .env.example .env
# Điền tối thiểu: JWT_SECRET và DEEPSEEK_API_KEY
# (SMTP chưa cấu hình thì OTP sẽ in ra log của user-service để test)

# 2. Build & chạy toàn bộ (12 container)
docker compose up --build

# 3. Mở http://localhost
```

Lần chạy đầu, `document-processor` và `orchestrator` sẽ tải model embedding
`distiluse-base-multilingual-cased-v2` (~500MB) — chờ vài phút.

## Luồng sử dụng

1. **Đăng ký** → nhận OTP qua email (hoặc xem log) → xác thực → đăng nhập.
2. Vào **Quản lý tài liệu** → upload PDF/DOCX tài liệu sản phẩm → chờ trạng thái "Sẵn sàng".
3. Quay lại **Chat** → hỏi bất kỳ điều gì về sản phẩm → bot trả lời kèm nguồn trích dẫn
   và gợi ý câu hỏi tiếp theo.

## Cổng dịch vụ

| Service | Cổng | | Service | Cổng |
|---|---|---|---|---|
| Nginx (gateway) | 80 | | MongoDB | 27017 |
| Frontend (Vite) | 5173 | | Weaviate | 8080 |
| User Service | 3004 | | Redis | 6380 |
| Chat Service | 3003 | | MinIO | 9000 / 9001 (UI) |
| Document API | 3001 | | RabbitMQ | 5672 / 15672 (UI) |

## Cấu trúc thư mục

```
├── docker-compose.yml
├── nginx/nginx.conf              # API Gateway: routing + rate-limit + WebSocket
├── frontend/                     # React + Vite + TS + Tailwind (shadcn-style UI)
└── services/
    ├── user-service/             # Node 21 — JWT (joserfc), bcryptjs, OTP, Google OAuth
    ├── chat-service/             # Node 21 — Socket.IO + RabbitMQ
    ├── document-api/             # Node 21 — upload MinIO + metadata Mongo
    ├── document-processor/       # Python — PyMuPDF/docx → semantic chunk → embed → Weaviate
    └── orchestrator/             # Python — LangGraph 6 agent + LiteLLM (DeepSeek)
```

## Ghi chú kỹ thuật

- **Hybrid search**: `alpha=0.6` (nghiêng về vector), lọc theo `userId` để mỗi tenant chỉ
  tìm trong tài liệu của mình.
- **Semantic chunking**: tách câu bằng Underthesea, cắt chunk khi độ tương đồng embedding
  giữa 2 câu liền kề < 0.45 hoặc vượt 500 ký tự.
- **UI components** trong `frontend/src/components/ui/` viết theo phong cách shadcn/ui;
  có thể thay bằng `npx shadcn@latest add button input ...` nếu muốn dùng bản chính thức.
- Muốn đổi LLM: sửa `LLM_MODEL` trong `.env` (LiteLLM hỗ trợ OpenAI, Anthropic, Gemini…).
