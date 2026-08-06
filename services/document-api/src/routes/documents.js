import { Router } from "express";
import multer from "multer";
import crypto from "crypto";
import { StatusCodes } from "http-status-codes";
import Document from "../models/Document.js";
import { minioClient, BUCKET } from "../minio.js";
import { publishProcessJob } from "../rabbitmq.js";
import { requireAuth } from "../auth.js";

const router = Router();
router.use(requireAuth);

const ALLOWED = [".pdf", ".docx", ".doc", ".txt", ".md"];
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

// POST /api/documents — upload tài liệu
router.post("/", upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(StatusCodes.BAD_REQUEST).json({ message: "Thiếu file" });

  const ext = "." + req.file.originalname.split(".").pop().toLowerCase();
  if (!ALLOWED.includes(ext))
    return res.status(StatusCodes.UNSUPPORTED_MEDIA_TYPE).json({ message: `Chỉ hỗ trợ: ${ALLOWED.join(", ")}` });

  const kind = req.body.kind === "template" ? "template" : "knowledge";
  const isAdmin = req.user.role === "admin";

  // Template: chỉ nhận .docx (dựng lại được theo style)
  if (kind === "template" && ext !== ".docx") {
    return res.status(StatusCodes.UNSUPPORTED_MEDIA_TYPE).json({ message: "Mẫu proposal phải là file .docx" });
  }

  // knowledge: user thường phải gắn hội thoại; template: gắn theo user (không cần hội thoại)
  const conversationId = kind === "knowledge" && !isAdmin ? req.body.conversationId : undefined;
  if (kind === "knowledge" && !isAdmin && !conversationId) {
    return res.status(StatusCodes.BAD_REQUEST).json({ message: "Cần chọn cuộc hội thoại để đính kèm tài liệu" });
  }
  const scope = kind === "template" ? "private" : (isAdmin ? "global" : "private");

  const fileName = Buffer.from(req.file.originalname, "latin1").toString("utf8");
  const objectKey = `${req.user.sub}/${crypto.randomUUID()}${ext}`;

  await minioClient.putObject(BUCKET, objectKey, req.file.buffer, req.file.size, {
    "Content-Type": req.file.mimetype,
  });

  const doc = await Document.create({
    userId: req.user.sub,
    fileName,
    objectKey,
    mimeType: req.file.mimetype,
    size: req.file.size,
    status: "processing",
    scope,
    conversationId,
    kind,
  });

  // Giao việc cho Document Processor qua RabbitMQ (nó tự phân nhánh theo kind)
  publishProcessJob({
    docId: doc.id,
    objectKey,
    fileName,
    userId: req.user.sub,
    scope,
    conversationId,
    kind,
  });

  res.status(StatusCodes.CREATED).json(doc);
});

// GET /api/documents — liệt kê (lọc theo conversationId / kind nếu có)
router.get("/", async (req, res) => {
  const query = { userId: req.user.sub };
  if (req.query.conversationId) query.conversationId = req.query.conversationId;
  if (req.query.kind) query.kind = req.query.kind;
  const docs = await Document.find(query).sort({ createdAt: -1 });
  res.json(docs);
});

// DELETE /api/documents/:id
router.delete("/:id", async (req, res) => {
  const doc = await Document.findOne({ _id: req.params.id, userId: req.user.sub });
  if (!doc) return res.status(StatusCodes.NOT_FOUND).json({ message: "Không tìm thấy tài liệu" });

  await minioClient.removeObject(BUCKET, doc.objectKey).catch(() => {});
  await doc.deleteOne();
  // Processor sẽ dọn vector qua job riêng
  publishProcessJob({ action: "delete", docId: req.params.id });
  res.json({ message: "Đã xóa" });
});

export default router;
