import type { Config } from "@netlify/functions";
import { handleAiWorker } from "../../server/api.ts";
import { storageFromEnv } from "../../server/select.ts";

// Background function: the caller gets 202 immediately and the AI call can take as long as it needs.
export default async (req: Request) => {
  await handleAiWorker(req, await storageFromEnv((k) => Netlify.env.get(k)), {
    SESSION_SECRET: Netlify.env.get("SESSION_SECRET"),
    OPENROUTER_API_KEY: Netlify.env.get("OPENROUTER_API_KEY"),
    AI_MODEL: Netlify.env.get("AI_MODEL"),
    URL: Netlify.env.get("URL"),
  });
};

export const config: Config = { background: true };
