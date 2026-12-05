import type { Config } from "@netlify/functions";
import { handleApi, resolveSecret, type ApiEnv } from "../../server/api.ts";
import { signInternal } from "../../server/auth.ts";
import { storageFromEnv } from "../../server/select.ts";

const env = (): ApiEnv => ({
  SESSION_SECRET: Netlify.env.get("SESSION_SECRET"),
  SIGNUP_CODE: Netlify.env.get("SIGNUP_CODE"),
  OPENROUTER_API_KEY: Netlify.env.get("OPENROUTER_API_KEY"),
  AI_MODEL: Netlify.env.get("AI_MODEL"),
  TTS_MODEL: Netlify.env.get("TTS_MODEL"),
  OPENROUTER_STT_MODEL: Netlify.env.get("OPENROUTER_STT_MODEL"),
  URL: Netlify.env.get("URL"),
});

export default async (req: Request) => {
  const e = env();
  const store = await storageFromEnv((k) => Netlify.env.get(k));
  return handleApi(req, {
    store,
    env: e,
    // Hand the AI call to the background function (15 min limit); it answers 202 straight away.
    startAiJob: async (accountId, jobId, original) => {
      const res = await fetch(new URL("/.netlify/functions/ai-run", original.url), {
        method: "POST",
        headers: { "x-account-id": accountId, "x-job-id": jobId, "x-job-sig": await signInternal(await resolveSecret(e, store), accountId, jobId) },
      });
      if (!res.ok && res.status !== 202) throw new Error(`Falha ao iniciar a IA (${res.status})`);
    },
  });
};

export const config: Config = { path: "/api/*" };
