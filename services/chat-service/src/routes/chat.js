import { Router } from "express";
import { StatusCodes } from "http-status-codes";
import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";
import { requireAuth } from "../auth.js";

const router = Router();
router.use(requireAuth);

// GET /api/conversations — danh sách hội thoại của user
router.get("/", async (req, res) => {
  const items = await Conversation.find({ userId: req.user.sub }).sort({ updatedAt: -1 });
  res.json(items);
});

// POST /api/conversations — tạo hội thoại mới
router.post("/", async (req, res) => {
  const conv = await Conversation.create({ userId: req.user.sub, title: req.body?.title || "Hội thoại mới" });
  res.status(StatusCodes.CREATED).json(conv);
});

// GET /api/conversations/:id/messages
router.get("/:id/messages", async (req, res) => {
  const conv = await Conversation.findOne({ _id: req.params.id, userId: req.user.sub });
  if (!conv) return res.status(StatusCodes.NOT_FOUND).json({ message: "Không tìm thấy hội thoại" });
  const messages = await Message.find({ conversationId: conv.id }).sort({ createdAt: 1 });
  res.json(messages);
});

// DELETE /api/conversations/:id
router.delete("/:id", async (req, res) => {
  await Conversation.deleteOne({ _id: req.params.id, userId: req.user.sub });
  await Message.deleteMany({ conversationId: req.params.id });
  res.json({ message: "Đã xóa" });
});

export default router;
