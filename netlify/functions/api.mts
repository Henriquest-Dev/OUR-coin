import type { Config } from "@netlify/functions";
import { handleApi, type ApiEnv } from "../../server/api.ts";
import { signInternal } from "../../server/auth.ts";
import { storageFromEnv } from "../../server/select.ts";

const env = (): ApiEnv => ({
  APP_PASSWORD: Netlify.env.get("APP_PASSWORD"),
  SESSION_SECRET: Netlify.env.get("SESSION_SECRET"),
  ANTHROPIC_API_KEY: Netlify.env.get("ANTHROPIC_API_KEY"),
  AI_MODEL: Netlify.env.get("AI_MODEL"),
});

export default async (req: Request) => {
  const e = env();
  return handleApi(req, {
    store: await storageFromEnv((k) => Netlify.env.get(k)),
    env: e,
    // Hand the AI call to the background function (15 min limit); it answers 202 straight away.
    startAiJob: async (jobId, original) => {
      const res = await fetch(new URL("/.netlify/functions/ai-run", original.url), {
        method: "POST",
        headers: { "x-job-id": jobId, "x-job-sig": await signInternal(e.SESSION_SECRET!, jobId) },
      });
      if (!res.ok && res.status !== 202) throw new Error(`Falha ao iniciar a IA (${res.status})`);
    },
  });
};

export const config: Config = { path: "/api/*" };
