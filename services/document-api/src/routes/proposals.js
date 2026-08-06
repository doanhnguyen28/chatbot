import { Router } from "express";
import { StatusCodes } from "http-status-codes";
import Document from "../models/Document.js";
import { minioClient, BUCKET } from "../minio.js";
import { publishProcessJob } from "../rabbitmq.js";
import { requireAuth } from "../auth.js";

const router = Router();
router.use(requireAuth);

// GET /api/proposals/templates — danh sách mẫu proposal của user
router.get("/templates", async (req, res) => {
  const docs = await Document.find({ userId: req.user.sub, kind: "template" }).sort({ createdAt: -1 });
  res.json(docs);
});

// GET /api/proposals — danh sách proposal đã sinh
router.get("/", async (req, res) => {
  const docs = await Document.find({ userId: req.user.sub, kind: "generated" }).sort({ createdAt: -1 });
  res.json(docs);
});

// POST /api/proposals — yêu cầu sinh proposal từ 1 mẫu + yêu cầu người dùng
router.post("/", async (req, res) => {
  try {
  const { templateDocId, requirements } = req.body;
  if (!templateDocId || !requirements?.trim()) {
    return res.status(StatusCodes.BAD_REQUEST).json({ message: "Cần chọn mẫu và nhập yêu cầu" });
  }

  const template = await Document.findOne({ _id: templateDocId, userId: req.user.sub, kind: "template" });
  if (!template) return res.status(StatusCodes.NOT_FOUND).json({ message: "Không tìm thấy mẫu proposal" });
  if (template.status !== "indexed") {
    return res.status(StatusCodes.CONFLICT).json({ message: "Mẫu đang được xử lý, thử lại sau ít giây" });
  }

  const gen = await Document.create({
    userId: req.user.sub,
    fileName: `Proposal - ${new Date().toLocaleString("vi-VN")}.docx`,
    objectKey: "",              // chưa có file kết quả
    status: "processing",
    scope: "private",
    kind: "generated",
    templateDocId,
    requirements: requirements.trim(),
  });

  publishProcessJob({
    action: "generate",
    genDocId: gen.id,
    templateObjectKey: template.objectKey,
    templateText: template.extractedText || "",
    requirements: requirements.trim(),
    userId: req.user.sub,
  });

  res.status(StatusCodes.CREATED).json(gen);
  } catch (err) {
    console.error("Tạo proposal lỗi:", err.message);
    res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({ message: "Tạo proposal thất bại: " + err.message });
  }
});

// GET /api/proposals/:id/download — tải file .docx kết quả
router.get("/:id/download", async (req, res) => {
  const gen = await Document.findOne({ _id: req.params.id, userId: req.user.sub, kind: "generated" });
  if (!gen || gen.status !== "done" || !gen.resultObjectKey) {
    return res.status(StatusCodes.NOT_FOUND).json({ message: "Proposal chưa sẵn sàng" });
  }
  const name = encodeURIComponent(gen.resultFileName || "proposal.docx");
  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  );
  res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${name}`);
  const stream = await minioClient.getObject(BUCKET, gen.resultObjectKey);
  stream.pipe(res);
});

// DELETE /api/proposals/:id — xóa proposal đã sinh
router.delete("/:id", async (req, res) => {
  const gen = await Document.findOne({ _id: req.params.id, userId: req.user.sub, kind: "generated" });
  if (!gen) return res.status(StatusCodes.NOT_FOUND).json({ message: "Không tìm thấy" });
  if (gen.resultObjectKey) await minioClient.removeObject(BUCKET, gen.resultObjectKey).catch(() => {});
  await gen.deleteOne();
  res.json({ message: "Đã xóa" });
});

export default router;
