import mongoose from "mongoose";

const documentSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    fileName: { type: String, required: true },
    objectKey: { type: String, required: true }, // key trong MinIO
    mimeType: String,
    size: Number,
    status: {
      type: String,
      enum: ["uploaded", "processing", "indexed", "failed"],
      default: "uploaded",
    },
    chunkCount: { type: Number, default: 0 },
    error: String,
    // scope=global: admin nạp, mọi user đều dùng được để trả lời
    // scope=private: user thường nạp, chỉ dùng được trong đúng conversationId này
    scope: { type: String, enum: ["global", "private"], default: "private" },
    conversationId: { type: String, index: true },
  },
  { timestamps: true }
);

export default mongoose.model("Document", documentSchema);
