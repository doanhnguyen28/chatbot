import { SignJWT, jwtVerify } from "jose";

if (!process.env.JWT_SECRET) {
  throw new Error("Thiếu biến môi trường JWT_SECRET");
}
const SECRET_KEY = new TextEncoder().encode(process.env.JWT_SECRET);
const EXPIRES_DAYS = 7;

export async function signToken(payload) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime(`${EXPIRES_DAYS}d`)
    .sign(SECRET_KEY);
}

export async function verifyToken(token) {
  const { payload } = await jwtVerify(token, SECRET_KEY);
  return payload;
}
