import type { Plugin } from "vite";
import type { IncomingMessage, ServerResponse } from "node:http";
import { handleApi, runAccountAiJob } from "../server/api.ts";
import { fileStorage } from "../server/storage.ts";
import { databaseUrl, pgStorage } from "../server/pgStorage.ts";

/**
 * Local development: serves /api/* from the same handler Netlify uses, with data in .data/
 * and AI jobs run in-process. Reads SESSION_SECRET, SIGNUP_CODE, OPENROUTER_API_KEY (and optional DATABASE_URL, AI_MODEL, TTS_MODEL) from .env.
 */
export function devApi(env: Record<string, string>): Plugin {
  return {
    name: "ourcoin-dev-api",
    async configureServer(server) {
      const url = databaseUrl((k) => env[k]);
      const store = url ? await pgStorage(url) : await fileStorage(".data");
      const apiEnv = {
        SIGNUP_CODE: env.SIGNUP_CODE,
        SESSION_SECRET: env.SESSION_SECRET,
        OPENROUTER_API_KEY: env.OPENROUTER_API_KEY,
        AI_MODEL: env.AI_MODEL,
        TTS_MODEL: env.TTS_MODEL,
        OPENROUTER_STT_MODEL: env.OPENROUTER_STT_MODEL,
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
          startAiJob: async (accountId, jobId) => {
            void runAccountAiJob(apiEnv, store, accountId, jobId);
          },
        });
        res.statusCode = response.status;
        response.headers.forEach((v, k) => res.setHeader(k, v));
        if (!response.body) return res.end();
        // pipe chunk by chunk so streamed replies arrive live in dev too
        const reader = response.body.getReader();
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          res.write(Buffer.from(value));
        }
        res.end();
      });
    },
  };
}
