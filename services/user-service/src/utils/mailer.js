import nodemailer from "nodemailer";
import { logger } from "../logger.js";

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: false,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
});

export async function sendOtpEmail(to, otp) {
  if (!process.env.SMTP_USER || process.env.SMTP_USER === "your@gmail.com") {
    // Chưa cấu hình SMTP -> log ra console để dev test
    logger.warn(`[DEV] OTP cho ${to}: ${otp}`);
    return;
  }
  try {
    await transporter.sendMail({
      from: `"Chatbot Tư vấn" <${process.env.SMTP_USER}>`,
      to,
      subject: "Mã xác thực OTP",
      html: `<p>Mã OTP của bạn là: <b style="font-size:20px">${otp}</b> (hết hạn sau 5 phút)</p>`,
    });
  } catch (err) {
    logger.error(`Gửi email OTP thất bại: ${err.message}`);
    logger.warn(`[DEV] OTP cho ${to}: ${otp}`);
  }
}
