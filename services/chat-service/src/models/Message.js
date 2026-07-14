import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    conversationId: { type: mongoose.Schema.Types.ObjectId, ref: "Conversation", index: true },
    role: { type: String, enum: ["user", "assistant"], required: true },
    content: { type: String, required: true },
    sources: [{ fileName: String, chunkIndex: Number, score: Number }],
    suggestions: [String],
  },
  { timestamps: true }
);

export default mongoose.model("Message", messageSchema);
