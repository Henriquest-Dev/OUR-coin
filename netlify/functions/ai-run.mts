import type { Config } from "@netlify/functions";
import { handleAiWorker } from "../../server/api.ts";
import { netlifyStorage } from "../../server/storage.ts";

// Background function: the caller gets 202 immediately and the AI call can take as long as it needs.
export default async (req: Request) => {
  await handleAiWorker(req, await netlifyStorage(), {
    SESSION_SECRET: Netlify.env.get("SESSION_SECRET"),
    ANTHROPIC_API_KEY: Netlify.env.get("ANTHROPIC_API_KEY"),
    AI_MODEL: Netlify.env.get("AI_MODEL"),
  });
};

export const config: Config = { background: true };
