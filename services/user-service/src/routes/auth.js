import { Router } from "express";
import bcrypt from "bcryptjs";
import otpGenerator from "otp-generator";
import passport from "passport";
import { StatusCodes } from "http-status-codes";
import User from "../models/User.js";
import { signToken } from "../utils/jwt.js";
import { sendOtpEmail } from "../utils/mailer.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

function genOtp() {
  return otpGenerator.generate(6, { digits: true, lowerCaseAlphabets: false, upperCaseAlphabets: false, specialChars: false });
}

// POST /api/auth/register
router.post("/register", async (req, res) => {
  const { email, name, password } = req.body;
  if (!email || !name || !password)
    return res.status(StatusCodes.BAD_REQUEST).json({ message: "Thiếu thông tin" });

  const existed = await User.findOne({ email });
  if (existed && existed.isVerified)
    return res.status(StatusCodes.CONFLICT).json({ message: "Email đã tồn tại" });

  const otp = genOtp();
  const hashed = await bcrypt.hash(password, 10);
  await User.findOneAndUpdate(
    { email },
    { email, name, password: hashed, otp, otpExpiresAt: new Date(Date.now() + 5 * 60 * 1000) },
    { upsert: true }
  );
  await sendOtpEmail(email, otp);
  res.status(StatusCodes.CREATED).json({ message: "Đã gửi OTP tới email" });
});

// POST /api/auth/verify-otp
router.post("/verify-otp", async (req, res) => {
  const { email, otp } = req.body;
  const user = await User.findOne({ email });
  if (!user || user.otp !== otp || user.otpExpiresAt < new Date())
    return res.status(StatusCodes.BAD_REQUEST).json({ message: "OTP sai hoặc đã hết hạn" });

  user.isVerified = true;
  user.otp = undefined;
  user.otpExpiresAt = undefined;
  await user.save();

  const token = await signToken({ sub: user.id, email: user.email, name: user.name, role: user.role });
  res.json({ token, user: { id: user.id, email: user.email, name: user.name, role: user.role } });
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email });
  if (!user || !user.password || !(await bcrypt.compare(password, user.password)))
    return res.status(StatusCodes.UNAUTHORIZED).json({ message: "Email hoặc mật khẩu sai" });
  if (!user.isVerified)
    return res.status(StatusCodes.FORBIDDEN).json({ message: "Tài khoản chưa xác thực OTP" });

  const token = await signToken({ sub: user.id, email: user.email, name: user.name, role: user.role });
  res.json({ token, user: { id: user.id, email: user.email, name: user.name, role: user.role } });
});

// GET /api/auth/me
router.get("/me", requireAuth, (req, res) => {
  res.json({ user: { id: req.user.sub, email: req.user.email, name: req.user.name, role: req.user.role } });
});

// ---- Google OAuth 2.0 ----
router.get("/google", passport.authenticate("google", { scope: ["profile", "email"], session: false }));

router.get(
  "/google/callback",
  passport.authenticate("google", { session: false, failureRedirect: "/login?error=google" }),
  async (req, res) => {
    const token = await signToken({ sub: req.user.id, email: req.user.email, name: req.user.name, role: req.user.role });
    // Redirect về frontend kèm token
    res.redirect(`/auth/callback?token=${token}`);
  }
);

export default router;
