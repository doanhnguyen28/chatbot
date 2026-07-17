import mongoose from "mongoose";

const conversationSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    title: { type: String, default: "Hội thoại mới" },
    pinned: { type: Boolean, default: false },
    summary: { type: String, default: "" }, // do Summarizer agent cập nhật
  },
  { timestamps: true }
);

export default mongoose.model("Conversation", conversationSchema);
