import type { Plugin } from "vite";
import type { IncomingMessage, ServerResponse } from "node:http";
import { handleApi } from "../server/api.ts";
import { runAiJob, DEFAULT_MODEL } from "../server/ai.ts";
import { fileStorage } from "../server/storage.ts";
import { databaseUrl, pgStorage } from "../server/pgStorage.ts";

/**
 * Local development: serves /api/* from the same handler Netlify uses, with data in .data/
 * and AI jobs run in-process. Reads APP_PASSWORD, SESSION_SECRET, ANTHROPIC_API_KEY from .env.
 */
export function devApi(env: Record<string, string>): Plugin {
  return {
    name: "ourcoin-dev-api",
    async configureServer(server) {
      const url = databaseUrl((k) => env[k]);
      const store = url ? await pgStorage(url) : await fileStorage(".data");
      const apiEnv = {
        APP_PASSWORD: env.APP_PASSWORD ?? "ourcoin",
        SESSION_SECRET: env.SESSION_SECRET ?? "dev-secret-change-me-please",
        ANTHROPIC_API_KEY: env.ANTHROPIC_API_KEY,
        AI_MODEL: env.AI_MODEL,
      };
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next) => {
        if (!req.url?.startsWith("/api/")) return next();
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(c as Buffer);
        const request = new Request(`http://localhost${req.url}`, {
          method: req.method,
          headers: req.headers as Record<string, string>,
          body: req.method === "GET" || req.method === "HEAD" ? undefined : Buffer.concat(chunks),
        });
        const response = await handleApi(request, {
          store,
          env: apiEnv,
          startAiJob: async (jobId) => {
            void runAiJob(store, jobId, apiEnv.ANTHROPIC_API_KEY, apiEnv.AI_MODEL || DEFAULT_MODEL);
          },
        });
        res.statusCode = response.status;
        response.headers.forEach((v, k) => res.setHeader(k, v));
        res.end(Buffer.from(await response.arrayBuffer()));
      });
    },
  };
}
