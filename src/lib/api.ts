import type { Db } from "../../shared/types.ts";
import type { MutationInput, MutationOp } from "../../server/mutations.ts";

const TOKEN_KEY = "ourcoin.token";

export const auth = {
  get: () => {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (t: string | null) => {
    try {
      if (t) localStorage.setItem(TOKEN_KEY, t);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* private mode: session lasts until reload */
    }
  },
};

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface ChatMeta {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  count: number;
}
export interface SavedChat extends Omit<ChatMeta, "count"> {
  messages: unknown[];
  tools: Record<string, string>;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, body?: unknown, method?: string): Promise<T> {
  const token = auth.get();
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: method ?? (body === undefined ? "GET" : "POST"),
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "Sem ligação à internet. Verifique a rede e tente outra vez.");
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== "/login" && path !== "/signup" && path !== "/account/password") {
    auth.set(null);
    window.dispatchEvent(new Event("ourcoin:logout"));
  }
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? `Erro ${res.status}`);
  return data as T;
}

export const api = {
  config: () => request<{ signupCode: boolean }>("/config"),
  pushKey: () => request<{ key: string }>("/push/key"),
  pushSubscribe: (subscription: PushSubscriptionJSON) => request<{ ok: true }>("/push/subscribe", { subscription }),
  pushUnsubscribe: (endpoint: string) => request<{ ok: true }>("/push/unsubscribe", { endpoint }),
  pushTest: () => request<{ ok: true; devices: number }>("/push/test", {}),
  login: (email: string, password: string) => request<{ token: string; user: User }>("/login", { email, password }),
  signup: (b: { name: string; businessName: string; email: string; password: string; code?: string }) => request<{ token: string; user: User }>("/signup", b),
  changePassword: async (current: string, next: string) => {
    const r = await request<{ ok: true; token?: string }>("/account/password", { current, next });
    if (r.token) auth.set(r.token); // stay signed in here; other devices are signed out
    return r;
  },
  db: () => request<{ db: Db; user: User; ai: boolean; voice?: { tts: boolean; stt: boolean }; storage: "postgres" | "netlify-blobs" | "ficheiro-local" }>("/db"),
  mutate: <O extends MutationOp>(op: O, data: MutationInput<O>, ids?: string[]) => request<{ db: Db; id?: string }>("/mutate", { op, data, ...(ids?.length ? { ids } : {}) }),
  aiAsk: (body: unknown) => request<{ jobId: string }>("/ai/ask", body),
  voiceReply: (messages: unknown[]) => request<{ content: unknown[] }>("/voice/reply", { messages }),
  voiceTranscribe: (audio: string, format: "wav" | "mp3") => request<{ text: string }>("/voice/transcribe", { audio, format }),
  /** MP3 bytes for one sentence */
  voiceSpeak: async (text: string, voice: "masculina" | "feminina", signal?: AbortSignal): Promise<Blob> => {
    const token = auth.get();
    const res = await fetch("/api/voice/speak", {
      method: "POST",
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ text, voice }),
      signal,
    });
    if (!res.ok) throw new ApiError(res.status, ((await res.json().catch(() => ({}))) as { error?: string }).error ?? `Erro ${res.status}`);
    return res.blob();
  },
  /** Streams a chat reply: onText gets each new piece of text; resolves with the final blocks. */
  aiStream: async (messages: unknown[], onText: (t: string) => void, voice = false, chatId?: string): Promise<{ content: unknown[] }> => {
    const token = auth.get();
    let res: Response;
    try {
      res = await fetch("/api/ai/stream", {
        method: "POST",
        headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ messages, voice, chatId }),
      });
    } catch {
      throw new ApiError(0, "Sem ligação à internet. Verifique a rede e tente outra vez.");
    }
    if (!res.ok || !res.body) throw new ApiError(res.status, ((await res.json().catch(() => ({}))) as { error?: string }).error ?? `Erro ${res.status}`);
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl);
        buf = buf.slice(nl + 1);
        if (!line.trim()) continue;
        const m = JSON.parse(line) as { t?: string; done?: { content: unknown[] }; error?: string };
        if (m.t) onText(m.t);
        if (m.error) throw new ApiError(502, m.error);
        if (m.done) return m.done;
      }
    }
    throw new ApiError(502, "A ligação foi interrompida.");
  },
  chats: () => request<{ chats: ChatMeta[] }>("/chats"),
  chat: (id: string) => request<{ chat: SavedChat }>(`/chats/${id}`),
  saveChat: (id: string, c: { title: string; messages: unknown[]; tools: Record<string, string> }) => request<{ ok: true }>(`/chats/${id}`, c, "PUT"),
  deleteChat: (id: string) => request<{ ok: true }>(`/chats/${id}`, undefined, "DELETE"),
  aiFlag: (id: string, flag: "away" | "cancel", on = true) => request<{ ok: true }>(`/ai/job/${id}/${flag}`, { on }),
  aiJob: (id: string) => request<{ status: "pendente" | "pronto" | "erro"; result?: unknown; partial?: string; error?: string }>(`/ai/job/${id}`),
};

/** Starts an AI job and polls until it finishes (the work runs in a background function). */
export async function runAi<T>(body: unknown, onPartial?: (text: string) => void, signal?: AbortSignal, onJob?: (jobId: string) => void): Promise<T> {
  const { jobId } = await api.aiAsk(body);
  onJob?.(jobId);
  return waitAi<T>(jobId, onPartial, signal);
}

/** Follows a job already running (also after leaving and coming back to the chat). */
export async function waitAi<T>(jobId: string, onPartial?: (text: string) => void, signal?: AbortSignal, started = Date.now()): Promise<T> {
  let shown = "";
  while (Date.now() - started < 5 * 60_000) {
    if (signal?.aborted) throw new ApiError(0, "Cancelado");
    // poll often while text is arriving, so the reply grows on screen
    await new Promise((r) => setTimeout(r, shown ? 400 : Date.now() - started < 4000 ? 350 : 700));
    if (signal?.aborted) throw new ApiError(0, "Cancelado");
    const job = await api.aiJob(jobId).catch((e) => {
      if (e instanceof ApiError && e.status === 404) return { status: "pendente" as const, partial: "" };
      throw e;
    });
    if (job.status === "pendente" && job.partial && job.partial !== shown) {
      shown = job.partial;
      onPartial?.(shown);
    }
    if (job.status === "pronto") return job.result as T;
    if (job.status === "erro") throw new ApiError(500, job.error ?? "O assistente não conseguiu responder. Tenta outra vez.");
  }
  throw new ApiError(504, "O assistente demorou demasiado. Tenta outra vez.");
}

/* ── a reply still being written, kept across pages and reloads ── */

export interface PendingAi {
  chatId: string;
  jobId: string;
  /** the conversation as it was sent */
  messages: unknown[];
  question: string;
  started: number;
}
const PENDING_KEY = "ourcoin.ai.pending";
export const pendingAi = {
  get(): PendingAi | null {
    try {
      const p = JSON.parse(localStorage.getItem(PENDING_KEY) ?? "null") as PendingAi | null;
      return p && Date.now() - p.started < 5 * 60_000 ? p : null;
    } catch {
      return null;
    }
  },
  set(p: PendingAi | null) {
    try {
      if (p) localStorage.setItem(PENDING_KEY, JSON.stringify(p));
      else localStorage.removeItem(PENDING_KEY);
    } catch {
      /* private mode */
    }
    window.dispatchEvent(new Event("ourcoin:ai-pending"));
  },
};
