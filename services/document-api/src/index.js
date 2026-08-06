import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import documentRoutes from "./routes/documents.js";
import proposalRoutes from "./routes/proposals.js";
import { ensureBucket } from "./minio.js";
import { connectRabbitMQ } from "./rabbitmq.js";
import { logger } from "./logger.js";

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.get("/health", (_req, res) => res.json({ status: "ok", service: "document-api" }));
app.use("/api/documents", documentRoutes);
app.use("/api/proposals", proposalRoutes);

async function start() {
  await mongoose.connect(process.env.MONGO_URI || "mongodb://localhost:27017/chatbot");
  await ensureBucket();
  await connectRabbitMQ();
  const PORT = process.env.PORT || 3001;
  app.listen(PORT, () => logger.info(`Document API chạy tại cổng ${PORT}`));
}

start().catch((err) => {
  logger.error(err.message);
  process.exit(1);
});
