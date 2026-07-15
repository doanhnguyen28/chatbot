import { jwtVerify } from "jose";

if (!process.env.JWT_SECRET) {
  throw new Error("Thiếu biến môi trường JWT_SECRET");
}
const SECRET_KEY = new TextEncoder().encode(process.env.JWT_SECRET);

export async function verifyToken(token) {
  const { payload } = await jwtVerify(token, SECRET_KEY);
  return payload;
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: "Thiếu token" });
  verifyToken(token)
    .then((claims) => {
      req.user = claims;
      next();
    })
    .catch(() => {
      res.status(401).json({ message: "Token không hợp lệ" });
    });
}
