import { Router } from "express";
import { StatusCodes } from "http-status-codes";
import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";
import { requireAuth } from "../auth.js";

const router = Router();
router.use(requireAuth);

// GET /api/conversations — danh sách hội thoại của user (ghim lên đầu)
router.get("/", async (req, res) => {
  const items = await Conversation.find({ userId: req.user.sub }).sort({ pinned: -1, updatedAt: -1 });
  res.json(items);
});

// PATCH /api/conversations/:id — đổi tên và/hoặc ghim/bỏ ghim
router.patch("/:id", async (req, res) => {
  const update = {};
  if (typeof req.body?.title === "string") {
    const title = req.body.title.trim();
    if (!title) return res.status(StatusCodes.BAD_REQUEST).json({ message: "Tên không được để trống" });
    update.title = title.slice(0, 100);
  }
  if (typeof req.body?.pinned === "boolean") update.pinned = req.body.pinned;
  if (Object.keys(update).length === 0)
    return res.status(StatusCodes.BAD_REQUEST).json({ message: "Không có thay đổi" });

  const conv = await Conversation.findOneAndUpdate(
    { _id: req.params.id, userId: req.user.sub },
    { $set: update },
    { new: true }
  );
  if (!conv) return res.status(StatusCodes.NOT_FOUND).json({ message: "Không tìm thấy hội thoại" });
  res.json(conv);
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
