import http from "http";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import { Server } from "socket.io";
import chatRoutes from "./routes/chat.js";
import Conversation from "./models/Conversation.js";
import Message from "./models/Message.js";
import { verifyToken } from "./auth.js";
import { connectRabbitMQ, publishQuestion, consumeAnswers } from "./rabbitmq.js";
import { logger } from "./logger.js";

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.get("/health", (_req, res) => res.json({ status: "ok", service: "chat-service" }));
app.use("/api/conversations", chatRoutes);

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" }, path: "/socket.io" });

// ---- Xác thực socket bằng JWT ----
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  verifyToken(token)
    .then((claims) => {
      socket.user = claims;
      next();
    })
    .catch(() => {
      next(new Error("Unauthorized"));
    });
});

io.on("connection", (socket) => {
  logger.info(`Socket kết nối: user=${socket.user.sub}`);

  socket.on("join_conversation", (conversationId) => {
    socket.join(`conv:${conversationId}`);
  });

  // Người dùng gửi câu hỏi
  socket.on("send_message", async ({ conversationId, content }) => {
    try {
      const conv = await Conversation.findOne({ _id: conversationId, userId: socket.user.sub });
      if (!conv) return socket.emit("error_message", { message: "Hội thoại không tồn tại" });

      const userMsg = await Message.create({ conversationId, role: "user", content });
      io.to(`conv:${conversationId}`).emit("new_message", userMsg);

      // Lấy lịch sử gần nhất làm ngữ cảnh cho Orchestrator
      const history = await Message.find({ conversationId }).sort({ createdAt: -1 }).limit(10);

      publishQuestion({
        conversationId,
        userId: socket.user.sub,
        question: content,
        summary: conv.summary,
        history: history.reverse().map((m) => ({ role: m.role, content: m.content })),
        // Tin nhắn đầu tiên -> yêu cầu Orchestrator để LLM tự đặt tên hội thoại
        needTitle: conv.title === "Hội thoại mới",
      });
      io.to(`conv:${conversationId}`).emit("bot_typing", { conversationId });
    } catch (err) {
      logger.error(err.message);
      socket.emit("error_message", { message: "Không gửi được tin nhắn" });
    }
  });
});

async function start() {
  await mongoose.connect(process.env.MONGO_URI || "mongodb://localhost:27017/chatbot");
  await connectRabbitMQ();

  // Nhận câu trả lời từ Orchestrator -> lưu DB -> đẩy realtime
  consumeAnswers(async ({ type, stage, conversationId, answer, sources = [], suggestions = [], summary, title }) => {
    // Mốc tiến độ của các agent — chỉ đẩy realtime, không lưu DB
    if (type === "progress") {
      io.to(`conv:${conversationId}`).emit("bot_progress", { conversationId, stage });
      return;
    }
    const botMsg = await Message.create({ conversationId, role: "assistant", content: answer, sources, suggestions });
    if (summary) await Conversation.updateOne({ _id: conversationId }, { summary });
    // Áp dụng tiêu đề do LLM sinh — chỉ khi hội thoại vẫn còn tên mặc định (user chưa tự đổi)
    if (title) {
      const conv = await Conversation.findOneAndUpdate(
        { _id: conversationId, title: "Hội thoại mới" },
        { $set: { title } },
        { new: true }
      );
      if (conv) io.to(`conv:${conversationId}`).emit("conversation_updated", { _id: conversationId, title: conv.title });
    }
    io.to(`conv:${conversationId}`).emit("new_message", botMsg);
  });

  const PORT = process.env.PORT || 3003;
  server.listen(PORT, () => logger.info(`Chat Service chạy tại cổng ${PORT}`));
}

start().catch((err) => {
  logger.error(err.message);
  process.exit(1);
});
