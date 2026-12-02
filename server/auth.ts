/**
 * Single-owner login: the password lives in the APP_PASSWORD environment variable.
 * Sessions are stateless HMAC-signed tokens (SESSION_SECRET), valid for 30 days.
 * Uses Web Crypto, so it runs the same on Netlify Functions and in local Node.
 */

const enc = new TextEncoder();
const SESSION_DAYS = 30;

export interface AuthConfig {
  password?: string;
  secret?: string;
}

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
  return b64url(sig);
}

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Constant-time comparison of two strings via their HMACs (lengths may differ). */
export async function safeEqual(a: string, b: string, secret: string): Promise<boolean> {
  const [x, y] = await Promise.all([hmac(secret, a), hmac(secret, b)]);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.min(x.length, y.length); i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

export async function issueToken(secret: string): Promise<string> {
  const exp = Date.now() + SESSION_DAYS * 86_400_000;
  const payload = `v1.${exp}`;
  return `${payload}.${await hmac(secret, payload)}`;
}

export async function verifyToken(token: string | null | undefined, secret: string): Promise<boolean> {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  return safeEqual(parts[2], await hmac(secret, `${parts[0]}.${parts[1]}`), secret);
}

/** Signs an internal call (API → background AI worker) so the worker can't be triggered from outside. */
export async function signInternal(secret: string, jobId: string): Promise<string> {
  return hmac(secret, `ai-job:${jobId}`);
}
