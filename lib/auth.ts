import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const SESSION_COOKIE_NAME = "sitebot_admin_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getAuthConfig() {
  const username = process.env.ADMIN_USERNAME?.trim() || "admin";
  const password = process.env.ADMIN_PASSWORD?.trim() || "admin123";
  const secret =
    process.env.AUTH_SECRET?.trim() ||
    `sitebot_${username}_${password}_local_secret`;

  return {
    username,
    password,
    secret,
    usingDefaultCredentials:
      !process.env.ADMIN_USERNAME?.trim() &&
      !process.env.ADMIN_PASSWORD?.trim(),
  };
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function signPayload(payloadB64: string, secret: string): string {
  return createHmac("sha256", secret).update(payloadB64).digest("base64url");
}

export function verifyCredentials(username: string, password: string): boolean {
  const cfg = getAuthConfig();
  return (
    safeEqual(username.trim(), cfg.username) &&
    safeEqual(password, cfg.password)
  );
}

export function isUsingDefaultCredentials(): boolean {
  return getAuthConfig().usingDefaultCredentials;
}

export function createSessionToken(username: string): string {
  const { secret } = getAuthConfig();
  const payload = JSON.stringify({
    username,
    exp: Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
  });
  const payloadB64 = Buffer.from(payload, "utf-8").toString("base64url");
  const sig = signPayload(payloadB64, secret);
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined
): { username: string } | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [payloadB64, sig] = parts;
  const { secret } = getAuthConfig();
  const expectedSig = signPayload(payloadB64, secret);

  if (!safeEqual(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf-8")
    ) as { username?: string; exp?: number };
    if (!parsed.username || typeof parsed.exp !== "number") return null;
    if (Date.now() > parsed.exp) return null;
    return { username: parsed.username };
  } catch {
    return null;
  }
}

export async function getAdminSession(): Promise<{ username: string } | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export function getSessionCookieOptions(isHttps = false) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isHttps,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}
