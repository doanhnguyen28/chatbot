import { SignJWT, jwtVerify } from "jose";

const SECRET_KEY = new TextEncoder().encode(process.env.JWT_SECRET || "dev-secret");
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
