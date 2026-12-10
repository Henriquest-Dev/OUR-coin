import { applyMutation } from "./mutations.ts";
import { DUMMY_HASH, decryptSecret, encryptSecret, hashPassword, issueToken, safeEqual, signInternal, tokenMatchesPassword, verifyPassword, verifyToken } from "./auth.ts";
import { HttpError, normEmail, updateDb, type Account, type Storage } from "./storage.ts";
import { addSub, checkSub, removeSub, sendToAccount, vapidKeys } from "./push.ts";
import { AiError, complete, completeStream, keyInfo, runAiJob, saveReply, speak, transcribe, validateAiRequest, validateMessages, type AiConfig, type VoiceGender } from "./ai.ts";

export interface ApiEnv {
  SESSION_SECRET?: string;
  /** optional: when set, creating an account requires this invite code */
  SIGNUP_CODE?: string;
  OPENROUTER_API_KEY?: string;
  AI_MODEL?: string;
  TTS_MODEL?: string;
  OPENROUTER_STT_MODEL?: string;
  /** public URL of the site (Netlify sets URL) */
  URL?: string;
}

export function aiConfig(env: ApiEnv): AiConfig {
  return { apiKey: env.OPENROUTER_API_KEY, model: env.AI_MODEL, ttsModel: env.TTS_MODEL, sttModel: env.OPENROUTER_STT_MODEL, siteUrl: env.URL };
}

/** Contact the push services see on every alert (required by the standard). */
export const pushSubject = (env: ApiEnv) => (env.URL && /^https:\/\//.test(env.URL) ? env.URL : "https://ourcoin.space");

const AI_OFF = "O assistente não está disponível de momento. Tenta mais tarde.";

/**
 * Setup token for the owner-only /api/setup route (installs site-wide keys without touching Netlify).
 * Only the SHA-256 is in the code; the token itself is kept by whoever set the site up.
 */
const SETUP_TOKEN_SHA256 = "c37aca66a900c10071d18ac373dd6ae277c5a0f20bef7212fb74ae190310cfd5";

async function sha256Hex(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return Array.from(d, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** The OpenRouter key: env var, else the site-wide key installed by the owner, else one saved in the account. */
async function accountAiKey(env: ApiEnv, store: Storage, accountId: string, secret: string): Promise<{ key?: string; source: "servidor" | "conta" | null; hint?: string }> {
  if (env.OPENROUTER_API_KEY) return { key: env.OPENROUTER_API_KEY, source: "servidor" };
  const site = await store.getConfig("openrouter_key");
  const siteKey = site ? await decryptSecret(site, secret) : null;
  if (siteKey) return { key: siteKey, source: "servidor" };
  const stored = await store.getAccountSecret(accountId, "openrouter");
  const key = stored ? await decryptSecret(stored, secret) : null;
  return key ? { key, source: "conta", hint: `…${key.slice(-4)}` } : { source: null };
}

/** Checks a key against OpenRouter before saving it. */
async function checkOpenRouterKey(key: string): Promise<"ok" | "invalida" | "erro"> {
  try {
    const r = await fetch("https://openrouter.ai/api/v1/key", { headers: { authorization: `Bearer ${key}` } });
    return r.ok ? "ok" : r.status === 401 || r.status === 403 ? "invalida" : "erro";
  } catch {
    return "erro";
  }
}

export interface ApiDeps {
  store: Storage;
  env: ApiEnv;
  /** Starts an AI job without waiting for it (background function on Netlify, a promise in dev). */
  startAiJob: (accountId: string, jobId: string, req: Request) => Promise<void>;
}

/** SESSION_SECRET when set (16+ chars); otherwise a random secret kept in the storage, created on first use. */
let cachedSecret: Promise<string> | null = null;
export function resolveSecret(env: ApiEnv, store: Storage): Promise<string> {
  if (env.SESSION_SECRET && env.SESSION_SECRET.length >= 16) return Promise.resolve(env.SESSION_SECRET);
  cachedSecret ??= store.getSecret().catch((e) => {
    cachedSecret = null;
    throw e;
  });
  return cachedSecret;
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const publicUser = (a: Account) => ({ id: a.id, name: a.name, email: a.email, createdAt: a.createdAt });

/* brute-force brake: per email, in-memory (per function instance) */
const failures = new Map<string, { n: number; at: number }>();
async function slowDown(email: string) {
  const f = failures.get(email);
  if (f && Date.now() - f.at < 15 * 60_000) await new Promise((r) => setTimeout(r, Math.min(5000, 400 * f.n)));
}
function recordFailure(email: string) {
  const f = failures.get(email);
  failures.set(email, { n: (f && Date.now() - f.at < 15 * 60_000 ? f.n : 0) + 1, at: Date.now() });
  if (failures.size > 5000) failures.clear();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function checkPassword(p: unknown): string {
  if (typeof p !== "string" || p.length < 8) throw new HttpError(400, "A palavra-passe tem de ter pelo menos 8 caracteres.");
  if (p.length > 200) throw new HttpError(400, "A palavra-passe é demasiado longa.");
  return p;
}

export async function handleApi(req: Request, deps: ApiDeps): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api/, "") || "/";
  const { env, store } = deps;
  try {
    const secret = await resolveSecret(env, store);

    /* ── public ── */

    if (path === "/config" && req.method === "GET") {
      return json({ signupCode: Boolean(env.SIGNUP_CODE) });
    }

    if (path === "/setup" && req.method === "POST") {
      const token = req.headers.get("x-setup-token") ?? "";
      if (!token || !(await safeEqual(await sha256Hex(token), SETUP_TOKEN_SHA256, secret))) throw new HttpError(404, "Rota não encontrada");
      const b = (await req.json().catch(() => ({}))) as { openrouterKey?: string | null; databaseUrl?: string; supabase?: { url: string; key: string; token: string } };
      if (b.supabase) {
        // keep all data in Supabase, reached through its HTTPS API and the protected gateway function
        const { restStorageReady } = await import("./restStorage.ts");
        const { moveData } = await import("./migrate.ts");
        const { resetStorageCache } = await import("./select.ts");
        const cfg = { url: String(b.supabase.url).trim(), key: String(b.supabase.key).trim(), token: String(b.supabase.token).trim() };
        let target: Storage;
        try {
          target = await restStorageReady(cfg);
        } catch (e) {
          throw new HttpError(400, `Não consegui ligar à base de dados: ${(e as Error).message}`);
        }
        if (store.kind !== "netlify-blobs") throw new HttpError(400, "Os dados já estão na base de dados.");
        const report = await moveData(store, target);
        await store.setConfig("supabase", await encryptSecret(JSON.stringify(cfg), secret));
        resetStorageCache();
        return json({ ok: true, moved: report });
      }
      if (typeof b.databaseUrl === "string") {
        // connect a PostgreSQL database (e.g. Supabase pooler) and move all current data into it
        if (store.kind === "postgres") throw new HttpError(400, "Os dados já estão numa base de dados PostgreSQL.");
        const { pgStorage } = await import("./pgStorage.ts");
        const { moveData } = await import("./migrate.ts");
        const { resetStorageCache } = await import("./select.ts");
        let target: Storage;
        try {
          target = await pgStorage(b.databaseUrl.trim());
        } catch (e) {
          throw new HttpError(400, `Não consegui ligar à base de dados: ${(e as Error).message}`);
        }
        const report = await moveData(store, target);
        await store.setConfig("database_url", await encryptSecret(b.databaseUrl.trim(), secret));
        resetStorageCache();
        return json({ ok: true, moved: report });
      }
      if (b.openrouterKey === null) await store.setConfig("openrouter_key", null);
      else if (typeof b.openrouterKey === "string") {
        const key = b.openrouterKey.trim();
        const check = await checkOpenRouterKey(key);
        if (check !== "ok") throw new HttpError(400, check === "invalida" ? "O OpenRouter recusou esta chave." : "Não consegui confirmar a chave com o OpenRouter.");
        await store.setConfig("openrouter_key", await encryptSecret(key, secret));
      }
      const site = await store.getConfig("openrouter_key");
      const k = site ? await decryptSecret(site, secret) : null;
      const used = env.OPENROUTER_API_KEY || k;
      return json({
        storage: store.kind,
        openrouter: k ? `…${k.slice(-4)}` : null,
        env: Boolean(env.OPENROUTER_API_KEY),
        model: env.AI_MODEL || null,
        tts: env.TTS_MODEL || null,
        key: used ? await keyInfo(used) : null,
      });
    }

    if (path === "/signup" && req.method === "POST") {
      const b = (await req.json().catch(() => ({}))) as { name?: string; businessName?: string; email?: string; password?: string; code?: string };
      const name = String(b.name ?? "").trim().slice(0, 80);
      const businessName = String(b.businessName ?? "").trim().slice(0, 80);
      const email = normEmail(String(b.email ?? ""));
      if (!name) throw new HttpError(400, "Escreve o teu nome.");
      if (!EMAIL_RE.test(email) || email.length > 160) throw new HttpError(400, "Email inválido.");
      const password = checkPassword(b.password);
      if (env.SIGNUP_CODE && !(await safeEqual(String(b.code ?? "").trim(), env.SIGNUP_CODE, secret))) throw new HttpError(403, "Código de convite errado.");

      const account: Account = { id: crypto.randomUUID(), email, name, passwordHash: await hashPassword(password), createdAt: new Date().toISOString() };
      if (!(await store.createAccount(account))) throw new HttpError(409, "Já existe uma conta com este email. Entra com a tua palavra-passe.");
      await store.claimLegacy(account.id);
      await updateDb(store.forAccount(account.id), (db) => {
        if (businessName && (!db.settings.businessName || db.settings.businessName === "OurCoin")) db.settings.businessName = businessName;
        if (!db.settings.ownerName) db.settings.ownerName = name;
        // the usual expense fields; the wallets are the ones the person picks on the first screen
        applyMutation(db, "setup.personal", { wallets: [] });
      });
      return json({ token: await issueToken(secret, account.id, account.passwordHash), user: publicUser(account) }, 201);
    }

    if (path === "/login" && req.method === "POST") {
      const b = (await req.json().catch(() => ({}))) as { email?: string; password?: string };
      const email = normEmail(String(b.email ?? ""));
      const password = typeof b.password === "string" ? b.password : "";
      await slowDown(email);
      const account = email ? await store.findAccountByEmail(email) : null;
      const ok = await verifyPassword(password, account?.passwordHash ?? DUMMY_HASH, secret);
      if (!account || !ok) {
        recordFailure(email);
        throw new HttpError(401, "Email ou palavra-passe errados.");
      }
      failures.delete(email);
      return json({ token: await issueToken(secret, account.id, account.passwordHash), user: publicUser(account) });
    }

    /* ── signed in ── */

    const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    const accountId = await verifyToken(token, secret);
    if (!accountId) throw new HttpError(401, "Sessão expirada. Entra outra vez.");
    const account = await store.getAccount(accountId);
    if (!account) throw new HttpError(401, "Esta conta já não existe.");
    if (!(await tokenMatchesPassword(token!, secret, account.passwordHash))) throw new HttpError(401, "A palavra-passe mudou. Entra outra vez.");
    const data = store.forAccount(accountId);
    const ai = await accountAiKey(env, store, accountId, secret);
    const cfg: AiConfig = { ...aiConfig(env), apiKey: ai.key };

    if (path === "/me" && req.method === "GET") return json({ user: publicUser(account) });

    if (path === "/account/password" && req.method === "POST") {
      const b = (await req.json().catch(() => ({}))) as { current?: string; next?: string };
      if (!(await verifyPassword(String(b.current ?? ""), account.passwordHash, secret))) throw new HttpError(400, "A palavra-passe atual está errada.");
      const hash = await hashPassword(checkPassword(b.next));
      await store.setPassword(account.id, hash);
      // other phones and browsers are signed out; this one gets a fresh session
      return json({ ok: true, token: await issueToken(secret, account.id, hash) });
    }

    if (path === "/account/integrations" && req.method === "POST") {
      const b = (await req.json().catch(() => ({}))) as { openrouterKey?: string | null };
      if (b.openrouterKey === null || b.openrouterKey === "") {
        await store.setAccountSecret(accountId, "openrouter", null);
        return json({ ok: true, source: env.OPENROUTER_API_KEY ? "servidor" : null });
      }
      const key = String(b.openrouterKey ?? "").trim();
      if (!/^sk-or-[\w-]{20,200}$/.test(key)) throw new HttpError(400, "Isto não parece uma chave do OpenRouter. Deve começar por sk-or-.");
      const check = await checkOpenRouterKey(key);
      if (check === "invalida") throw new HttpError(400, "O OpenRouter recusou esta chave. Confirma que a copiaste toda.");
      if (check === "erro") throw new HttpError(502, "Não consegui confirmar a chave com o OpenRouter agora. Tenta daqui a pouco.");
      await store.setAccountSecret(accountId, "openrouter", await encryptSecret(key, secret));
      return json({ ok: true, source: "conta", hint: `…${key.slice(-4)}` });
    }

    /* ── phone alerts (Web Push) ── */
    if (path === "/push/key" && req.method === "GET") return json({ key: (await vapidKeys(store, secret)).publicKey });

    if (path === "/push/subscribe" && req.method === "POST") {
      const b = (await req.json().catch(() => ({}))) as { subscription?: unknown };
      await addSub(store, accountId, checkSub(b.subscription), secret);
      return json({ ok: true });
    }

    if (path === "/push/unsubscribe" && req.method === "POST") {
      const b = (await req.json().catch(() => ({}))) as { endpoint?: unknown };
      if (typeof b.endpoint === "string") await removeSub(store, accountId, b.endpoint, secret);
      return json({ ok: true });
    }

    if (path === "/push/test" && req.method === "POST") {
      const n = await sendToAccount(
        store,
        accountId,
        { title: "OurCoin", body: "Os avisos estão a funcionar. Vais receber aqui os teus lembretes.", tag: "teste", url: "/lembretes" },
        secret,
        pushSubject(env),
      );
      if (!n) throw new HttpError(400, "Não encontrei este telemóvel. Liga os avisos outra vez.");
      return json({ ok: true, devices: n });
    }

    if (path === "/db" && req.method === "GET") {
      const { db } = await data.readDb();
      return json({
        db,
        user: publicUser(account),
        ai: Boolean(ai.key),
        voice: { tts: Boolean(ai.key), stt: Boolean(ai.key && env.OPENROUTER_STT_MODEL) },
        storage: store.kind,
      });
    }

    if (path === "/mutate" && req.method === "POST") {
      const body = (await req.json().catch(() => null)) as { op?: string; data?: unknown; ids?: unknown } | null;
      if (!body?.op) throw new HttpError(400, "Pedido inválido");
      let id: string | undefined;
      const db = await updateDb(data, (db) => {
        id = applyMutation(db, body.op!, body.data, body.ids);
      });
      return json({ db, id });
    }

    /* ── conversation history ── */

    if (path === "/chats" && req.method === "GET") return json({ chats: await data.listChats() });
    const chatMatch = path.match(/^\/chats\/([\w-]{8,64})$/);
    if (chatMatch) {
      const cid = chatMatch[1];
      if (req.method === "GET") {
        const c = await data.getChat(cid);
        if (!c) throw new HttpError(404, "Conversa não encontrada");
        return json({ chat: c });
      }
      if (req.method === "DELETE") {
        await data.deleteChat(cid);
        return json({ ok: true });
      }
      if (req.method === "PUT") {
        const raw = await req.text();
        if (raw.length > 600_000) throw new HttpError(413, "A conversa está demasiado longa. Comece uma nova conversa.");
        const b = JSON.parse(raw || "{}") as { title?: unknown; messages?: unknown; tools?: unknown };
        if (!Array.isArray(b.messages) || (b.tools !== undefined && (typeof b.tools !== "object" || b.tools === null))) throw new HttpError(400, "Pedido inválido");
        const prev = await data.getChat(cid);
        const now = new Date().toISOString();
        const title = String(b.title ?? prev?.title ?? "Conversa").trim().slice(0, 80) || "Conversa";
        await data.putChat({ id: cid, title, messages: b.messages, tools: (b.tools as Record<string, string>) ?? {}, createdAt: prev?.createdAt ?? now, updatedAt: now });
        if (!prev) {
          // keep the newest 100 conversations
          const all = await data.listChats();
          for (const old of all.slice(100)) await data.deleteChat(old.id);
        }
        return json({ ok: true, updatedAt: now });
      }
    }

    if (path === "/ai/ask" && req.method === "POST") {
      if (!ai.key) throw new HttpError(503, AI_OFF);
      let request;
      try {
        request = validateAiRequest(await req.json());
      } catch (e) {
        throw new HttpError(400, (e as Error).message);
      }
      const jobId = crypto.randomUUID();
      await data.setJob({ id: jobId, status: "pendente", createdAt: new Date().toISOString(), request });
      await deps.startAiJob(accountId, jobId, req);
      return json({ jobId }, 202);
    }

    if (path === "/ai/stream" && req.method === "POST") {
      if (!ai.key) throw new HttpError(503, AI_OFF);
      let messages;
      let voice = false;
      let chatId: string | undefined;
      try {
        const b = (await req.json().catch(() => ({}))) as { messages?: unknown; voice?: unknown; chatId?: unknown };
        voice = b.voice === true;
        messages = validateMessages(b.messages);
        chatId = typeof b.chatId === "string" && /^[\w-]{8,64}$/.test(b.chatId) ? b.chatId : undefined;
      } catch (e) {
        throw new HttpError(400, (e as Error).message);
      }
      const { db } = await data.readDb();
      const enc = new TextEncoder();
      // newline-delimited JSON: {"t":"…"} pieces of text, then {"done":{content,stop_reason}} or {"error":"…"}
      const body = new ReadableStream<Uint8Array>({
        async start(ctrl) {
          const send = (o: unknown) => ctrl.enqueue(enc.encode(JSON.stringify(o) + "\n"));
          try {
            const reply = await completeStream(cfg, db, messages, (t) => send({ t }), { voice });
            // also kept in the conversation on the server, like the background replies
            if (chatId) await saveReply(data, chatId, messages, reply.content).catch(() => {});
            send({ done: reply });
          } catch (e) {
            send({ error: e instanceof AiError ? e.message : "O assistente não conseguiu responder. Tenta outra vez." });
          }
          ctrl.close();
        },
      });
      return new Response(body, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
    }

    // the person left (or came back to) the chat while a reply is being written; "cancel" = the stop button
    const flagMatch = path.match(/^\/ai\/job\/([\w-]{8,64})\/(away|cancel)$/);
    if (flagMatch && req.method === "POST") {
      const b = (await req.json().catch(() => ({}))) as { on?: boolean };
      const job = await data.getJob(flagMatch[1]);
      if (!job) throw new HttpError(404, "Pedido não encontrado");
      if (job.status === "pendente") await store.setAccountSecret(accountId, `ai_${flagMatch[2]}_${flagMatch[1]}`, b.on === false ? null : "1");
      return json({ ok: true });
    }

    const jobMatch = path.match(/^\/ai\/job\/([\w-]{8,64})$/);
    if (jobMatch && req.method === "GET") {
      const job = await data.getJob(jobMatch[1]);
      if (!job) throw new HttpError(404, "Pedido não encontrado");
      if (job.status === "pendente") return json({ status: job.status, partial: (job.result as { partial?: string } | undefined)?.partial ?? "" });
      return json({ status: job.status, result: job.result, error: job.error });
    }

    /* ── voice: short synchronous calls so the conversation feels live ── */

    if (path === "/voice/reply" && req.method === "POST") {
      if (!ai.key) throw new HttpError(503, AI_OFF);
      const body = (await req.json().catch(() => ({}))) as { messages?: unknown };
      let messages;
      try {
        messages = validateMessages(body.messages);
      } catch (e) {
        throw new HttpError(400, (e as Error).message);
      }
      const { db } = await data.readDb();
      return json(await complete(cfg, db, messages, { voice: true }));
    }

    if (path === "/voice/speak" && req.method === "POST") {
      if (!ai.key) throw new HttpError(503, AI_OFF);
      const { text, voice } = (await req.json().catch(() => ({}))) as { text?: string; voice?: string };
      if (typeof text !== "string" || !text.trim()) throw new HttpError(400, "Texto vazio");
      if (text.length > 2000) throw new HttpError(400, "Texto demasiado longo para ler em voz alta.");
      const audio = await speak(cfg, text, voice === "masculina" ? "masculina" : ("feminina" as VoiceGender));
      return new Response(audio, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
    }

    if (path === "/voice/transcribe" && req.method === "POST") {
      if (!ai.key) throw new HttpError(503, AI_OFF);
      const { audio, format } = (await req.json().catch(() => ({}))) as { audio?: string; format?: string };
      if (typeof audio !== "string" || audio.length > 8_000_000) throw new HttpError(400, "Áudio inválido ou demasiado longo");
      return json({ text: await transcribe(cfg, audio, format === "mp3" ? "mp3" : "wav") });
    }

    throw new HttpError(404, "Rota não encontrada");
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    if (e instanceof AiError) return json({ error: e.message }, 502);
    console.error(e);
    return json({ error: "Erro interno. Tente outra vez." }, 500);
  }
}

/** Body of the background worker: checks the internal signature, then runs the job. */
export async function handleAiWorker(req: Request, store: Storage, env: ApiEnv): Promise<void> {
  const accountId = req.headers.get("x-account-id") ?? "";
  const jobId = req.headers.get("x-job-id") ?? "";
  const sig = req.headers.get("x-job-sig") ?? "";
  if (!jobId || !accountId) return;
  const secret = await resolveSecret(env, store);
  if (!(await safeEqual(sig, await signInternal(secret, accountId, jobId), secret))) return;
  await runAccountAiJob(env, store, accountId, jobId);
}

/** Runs a queued AI job with the account's OpenRouter key (site-wide env key, or the one saved in the account). */
export async function runAccountAiJob(env: ApiEnv, store: Storage, accountId: string, jobId: string): Promise<void> {
  const secret = await resolveSecret(env, store);
  const ai = await accountAiKey(env, store, accountId, secret);
  const flag = (name: string) => store.getAccountSecret(accountId, `ai_${name}_${jobId}`).then((v) => v === "1").catch(() => false);
  const data = store.forAccount(accountId);
  const out = await runAiJob(data, jobId, { ...aiConfig(env), apiKey: ai.key }, { cancelled: () => flag("cancel") });
  // the person left the app while the assistant was answering: tell their phone
  const [away, cancelled] = await Promise.all([flag("away"), flag("cancel")]);
  if (out && away && !cancelled) {
    const content = out.content ?? [];
    const text = content
      .filter((b) => b.type === "text")
      .map((b) => (b as { text: string }).text)
      .join(" ")
      .replace(/[#*_`•]/g, "")
      .trim();
    const body =
      out.status === "erro"
        ? "Não consegui responder. Toca para tentar outra vez."
        : text
          ? text.length > 140
            ? `${text.slice(0, 137)}…`
            : text
          : "Deixei uma proposta para confirmares.";
    await sendToAccount(store, accountId, { title: "Assistente", body, tag: `ai-${jobId}`, url: `/assistente${out.chatId ? `?chat=${out.chatId}` : ""}` }, secret, pushSubject(env)).catch(() => 0);
  }
  for (const n of ["away", "cancel"]) await store.setAccountSecret(accountId, `ai_${n}_${jobId}`, null).catch(() => {});
}
