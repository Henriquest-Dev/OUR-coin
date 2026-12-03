import { applyMutation } from "./mutations.ts";
import { issueToken, safeEqual, signInternal, verifyToken } from "./auth.ts";
import { HttpError, updateDb, type Storage } from "./storage.ts";
import { runAiJob, validateAiRequest, DEFAULT_MODEL } from "./ai.ts";

export interface ApiEnv {
  APP_PASSWORD?: string;
  SESSION_SECRET?: string;
  ANTHROPIC_API_KEY?: string;
  AI_MODEL?: string;
}

export interface ApiDeps {
  store: Storage;
  env: ApiEnv;
  /** Starts an AI job without waiting for it (background function on Netlify, a promise in dev). */
  startAiJob: (jobId: string, req: Request) => Promise<void>;
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

let failedLogins = 0;

export async function handleApi(req: Request, deps: ApiDeps): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api/, "") || "/";
  const { env, store } = deps;
  try {
    if (!env.APP_PASSWORD || !env.SESSION_SECRET || env.SESSION_SECRET.length < 16) {
      throw new HttpError(503, "A app ainda não está configurada: defina APP_PASSWORD e SESSION_SECRET (16+ caracteres) nas variáveis de ambiente do Netlify.");
    }
    const secret = env.SESSION_SECRET;

    if (path === "/login" && req.method === "POST") {
      const { password } = (await req.json().catch(() => ({}))) as { password?: string };
      if (typeof password === "string" && (await safeEqual(password, env.APP_PASSWORD, secret))) {
        failedLogins = 0;
        return json({ token: await issueToken(secret) });
      }
      failedLogins++;
      await new Promise((r) => setTimeout(r, Math.min(5000, 400 * failedLogins)));
      throw new HttpError(401, "Palavra-passe errada.");
    }

    const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!(await verifyToken(token, secret))) throw new HttpError(401, "Sessão expirada. Entre outra vez.");

    if (path === "/db" && req.method === "GET") {
      const { db } = await store.readDb();
      return json({ db, ai: Boolean(env.ANTHROPIC_API_KEY), storage: store.kind });
    }

    if (path === "/mutate" && req.method === "POST") {
      const body = (await req.json().catch(() => null)) as { op?: string; data?: unknown } | null;
      if (!body?.op) throw new HttpError(400, "Pedido inválido");
      let id: string | undefined;
      const db = await updateDb(store, (db) => {
        id = applyMutation(db, body.op!, body.data);
      });
      return json({ db, id });
    }

    if (path === "/ai/ask" && req.method === "POST") {
      if (!env.ANTHROPIC_API_KEY) throw new HttpError(503, "A IA não está configurada: falta ANTHROPIC_API_KEY nas variáveis de ambiente do Netlify.");
      let request;
      try {
        request = validateAiRequest(await req.json());
      } catch (e) {
        throw new HttpError(400, (e as Error).message);
      }
      const jobId = crypto.randomUUID();
      await store.setJob({ id: jobId, status: "pendente", createdAt: new Date().toISOString(), request });
      await deps.startAiJob(jobId, req);
      return json({ jobId }, 202);
    }

    const jobMatch = path.match(/^\/ai\/job\/([\w-]{8,64})$/);
    if (jobMatch && req.method === "GET") {
      const job = await store.getJob(jobMatch[1]);
      if (!job) throw new HttpError(404, "Pedido não encontrado");
      return json({ status: job.status, result: job.result, error: job.error });
    }

    throw new HttpError(404, "Rota não encontrada");
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Erro interno. Tente outra vez." }, 500);
  }
}

/** Body of the background worker: checks the internal signature, then runs the job. */
export async function handleAiWorker(req: Request, store: Storage, env: ApiEnv): Promise<void> {
  const jobId = req.headers.get("x-job-id") ?? "";
  const sig = req.headers.get("x-job-sig") ?? "";
  if (!env.SESSION_SECRET || !jobId || !(await safeEqual(sig, await signInternal(env.SESSION_SECRET, jobId), env.SESSION_SECRET))) return;
  await runAiJob(store, jobId, env.ANTHROPIC_API_KEY, env.AI_MODEL || DEFAULT_MODEL);
}
