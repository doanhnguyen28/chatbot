import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";
import passport from "passport";
import { StatusCodes } from "http-status-codes";
import authRoutes from "./routes/auth.js";
import { setupPassport } from "./passport.js";
import { logger } from "./logger.js";

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(cookieParser());
app.use(passport.initialize());
setupPassport();

app.get("/health", (_req, res) => res.json({ status: "ok", service: "user-service" }));
app.use("/api/auth", authRoutes);

app.use((err, _req, res, _next) => {
  logger.error(err.stack || err.message);
  res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({ message: "Lỗi hệ thống" });
});

const PORT = process.env.PORT || 3004;
mongoose
  .connect(process.env.MONGO_URI || "mongodb://localhost:27017/chatbot")
  .then(() => {
    app.listen(PORT, () => logger.info(`User Service chạy tại cổng ${PORT}`));
  })
  .catch((err) => {
    logger.error(`Không kết nối được MongoDB: ${err.message}`);
    process.exit(1);
  });
