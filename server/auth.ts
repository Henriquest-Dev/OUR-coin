/**
 * Accounts: passwords hashed with PBKDF2-SHA256 (Web Crypto, works on Netlify Functions and Node).
 * Sessions are stateless HMAC-signed tokens bound to an account (SESSION_SECRET), valid 30 days.
 */

const enc = new TextEncoder();
const SESSION_DAYS = 30;
const PBKDF2_ITERATIONS = 210_000;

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

function fromB64url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** Constant-time comparison of two strings via their HMACs (lengths may differ). */
export async function safeEqual(a: string, b: string, secret: string): Promise<boolean> {
  const [x, y] = await Promise.all([hmac(secret, a), hmac(secret, b)]);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.min(x.length, y.length); i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

async function pbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", enc.encode(password.normalize("NFC")), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256));
}

/** "pbkdf2$<iterations>$<salt>$<hash>" */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${PBKDF2_ITERATIONS}$${b64url(salt)}$${b64url(await pbkdf2(password, salt, PBKDF2_ITERATIONS))}`;
}

export async function verifyPassword(password: string, stored: string, secret: string): Promise<boolean> {
  const [kind, iter, salt, hash] = stored.split("$");
  if (kind !== "pbkdf2" || !iter || !salt || !hash) return false;
  const got = b64url(await pbkdf2(password, fromB64url(salt), Number(iter)));
  return safeEqual(got, hash, secret);
}

/** A hash to compare against when the email doesn't exist, so timing doesn't reveal which emails have accounts. */
export const DUMMY_HASH = "pbkdf2$210000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

/** Short tag of the password hash: a password change makes every older session token invalid. */
const pwTag = async (secret: string, passwordHash: string) => (await hmac(secret, `pw:${passwordHash}`)).slice(0, 16);

export async function issueToken(secret: string, accountId: string, passwordHash?: string): Promise<string> {
  const exp = Date.now() + SESSION_DAYS * 86_400_000;
  const payload = passwordHash ? `v3.${accountId}.${exp}.${await pwTag(secret, passwordHash)}` : `v2.${accountId}.${exp}`;
  return `${payload}.${await hmac(secret, payload)}`;
}

/** Returns the account id, or null when the token is missing, expired or forged. */
export async function verifyToken(token: string | null | undefined, secret: string): Promise<string | null> {
  if (!token) return null;
  const parts = token.split(".");
  const v3 = parts[0] === "v3" && parts.length === 5;
  if (!(v3 || (parts[0] === "v2" && parts.length === 4)) || !/^[\w-]{8,64}$/.test(parts[1])) return null;
  const exp = Number(parts[2]);
  if (!Number.isFinite(exp) || exp < Date.now()) return null;
  const sig = parts[parts.length - 1];
  return (await safeEqual(sig, await hmac(secret, parts.slice(0, -1).join(".")), secret)) ? parts[1] : null;
}

/** False when the token was issued before the account's password last changed. */
export async function tokenMatchesPassword(token: string, secret: string, passwordHash: string): Promise<boolean> {
  const parts = token.split(".");
  if (parts[0] !== "v3") return true; // older sessions (no tag) run until they expire
  return safeEqual(parts[3], await pwTag(secret, passwordHash), secret);
}

/** Signs an internal call (API → background AI worker) so the worker can't be triggered from outside. */
export async function signInternal(secret: string, accountId: string, jobId: string): Promise<string> {
  return hmac(secret, `ai-job:${accountId}:${jobId}`);
}

/* ── encryption for secrets stored per account (API keys): AES-256-GCM, key derived from the server secret ── */

async function aesKey(secret: string): Promise<CryptoKey> {
  const raw = await crypto.subtle.digest("SHA-256", enc.encode(`ourcoin-secrets:${secret}`));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

/** "v1:<iv>:<ciphertext>" */
export async function encryptSecret(plain: string, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(secret), enc.encode(plain)));
  return `v1:${b64url(iv)}:${b64url(ct)}`;
}

/** Returns null when the value can't be decrypted (e.g. the server secret changed). */
export async function decryptSecret(stored: string, secret: string): Promise<string | null> {
  const [v, iv, ct] = stored.split(":");
  if (v !== "v1" || !iv || !ct) return null;
  try {
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64url(iv) }, await aesKey(secret), fromB64url(ct));
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}
