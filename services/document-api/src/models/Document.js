import mongoose from "mongoose";

const documentSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    fileName: { type: String, required: true },
    objectKey: { type: String, default: "" }, // key trong MinIO (rỗng với kind=generated cho tới khi có file kết quả)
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
    // kind=knowledge: chunk + index Weaviate để RAG
    // kind=template : mẫu proposal user tải lên, chỉ trích text (extractedText), KHÔNG index
    // kind=generated: proposal do hệ thống sinh ra (kết quả .docx)
    kind: { type: String, enum: ["knowledge", "template", "generated"], default: "knowledge" },
    extractedText: { type: String, default: "" },   // dàn ý/nội dung mẫu (kind=template)
    // Các trường cho kind=generated:
    templateDocId: { type: String },                 // mẫu đã dùng
    requirements: { type: String },                  // yêu cầu người dùng nhập
    resultObjectKey: { type: String },               // key file .docx kết quả trong MinIO
    resultFileName: { type: String },
  },
  { timestamps: true }
);

export default mongoose.model("Document", documentSchema);
