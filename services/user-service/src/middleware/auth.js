import { StatusCodes } from "http-status-codes";
import { verifyToken } from "../utils/jwt.js";

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : req.cookies?.token;
  if (!token) return res.status(StatusCodes.UNAUTHORIZED).json({ message: "Thiếu token" });
  verifyToken(token)
    .then((claims) => {
      req.user = claims;
      next();
    })
    .catch(() => {
      return res.status(StatusCodes.UNAUTHORIZED).json({ message: "Token không hợp lệ" });
    });
}
