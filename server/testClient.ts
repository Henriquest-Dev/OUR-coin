import { handleApi, type ApiDeps } from "./api.ts";
import type { Storage } from "./storage.ts";

/** Small client over handleApi, shared with the PostgreSQL test. */
export function client(store: Storage, env: ApiDeps["env"] = { SESSION_SECRET: "x".repeat(32) }) {
  const deps: ApiDeps = { store, env, startAiJob: async () => {} };
  return async (path: string, body?: unknown, token?: string, method?: string) => {
    const r = await handleApi(
      new Request(`http://t/api${path}`, {
        method: method ?? (body === undefined ? "GET" : "POST"),
        headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      deps,
    );
    return { status: r.status, data: (await r.json()) as any };
  };
}

