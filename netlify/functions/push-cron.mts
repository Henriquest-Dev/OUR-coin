import type { Config } from "@netlify/functions";
import { pushSubject, resolveSecret } from "../../server/api.ts";
import { pushRound } from "../../server/push.ts";
import { storageFromEnv } from "../../server/select.ts";

// Every 5 minutes: alert the phones of reminders that just came due (works with the app closed).
export default async () => {
  const env = { SESSION_SECRET: Netlify.env.get("SESSION_SECRET"), URL: Netlify.env.get("URL") };
  const store = await storageFromEnv((k) => Netlify.env.get(k));
  const r = await pushRound(store, await resolveSecret(env, store), pushSubject(env));
  console.log(`push round: ${r.accounts} account(s) with alerts on, ${r.sent} alert(s) sent`);
};

export const config: Config = { schedule: "*/5 * * * *" };
