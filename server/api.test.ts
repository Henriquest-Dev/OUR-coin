import { describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileStorage } from "./storage.ts";
import { client } from "./testClient.ts";

const fresh = () => fileStorage(mkdtempSync(join(tmpdir(), "ourcoin-")));

describe("accounts", () => {
  it("creates an account, logs in, and rejects bad credentials", async () => {
    const call = client(await fresh());
    expect((await call("/db")).status).toBe(401);
    expect((await call("/signup", { name: "Dércio", email: "x", password: "12345678" })).status).toBe(400);
    expect((await call("/signup", { name: "Dércio", email: "d@ex.co", password: "123" })).status).toBe(400);

    const s = await call("/signup", { name: "Dércio Mondlane", businessName: "Kumbu", email: "Dercio@Ex.co", password: "segredo123" });
    expect(s.status).toBe(201);
    expect(s.data.user.email).toBe("dercio@ex.co");
    const db = await call("/db", undefined, s.data.token);
    expect(db.data.db.settings).toMatchObject({ businessName: "Kumbu", ownerName: "Dércio Mondlane" });
    expect(db.data.user.name).toBe("Dércio Mondlane");

    expect((await call("/signup", { name: "Outro", email: "dercio@ex.co", password: "segredo123" })).status).toBe(409);
    expect((await call("/login", { email: "dercio@ex.co", password: "errada123" })).status).toBe(401);
    expect((await call("/login", { email: "ninguem@ex.co", password: "segredo123" })).status).toBe(401);
    const l = await call("/login", { email: " DERCIO@ex.co ", password: "segredo123" });
    expect(l.status).toBe(200);
    expect((await call("/db", undefined, l.data.token)).status).toBe(200);
    expect((await call("/db", undefined, l.data.token.replace(/.$/, "x"))).status).toBe(401);
  });

  it("keeps each account's data separate", async () => {
    const call = client(await fresh());
    const a = (await call("/signup", { name: "A", email: "a@ex.co", password: "segredo123" })).data.token;
    const b = (await call("/signup", { name: "B", email: "b@ex.co", password: "segredo123" })).data.token;
    await call("/mutate", { op: "client.upsert", data: { name: "Ana Macuácua", phone: "84 123 4567" } }, a);
    expect((await call("/db", undefined, a)).data.db.clients).toHaveLength(1);
    expect((await call("/db", undefined, b)).data.db.clients).toHaveLength(0);
  });

  it("changes the password", async () => {
    const call = client(await fresh());
    const t = (await call("/signup", { name: "A", email: "a@ex.co", password: "segredo123" })).data.token;
    expect((await call("/account/password", { current: "errada123", next: "nova12345" }, t)).status).toBe(400);
    expect((await call("/account/password", { current: "segredo123", next: "nova12345" }, t)).status).toBe(200);
    expect((await call("/login", { email: "a@ex.co", password: "segredo123" })).status).toBe(401);
    expect((await call("/login", { email: "a@ex.co", password: "nova12345" })).status).toBe(200);
  });

  it("signs out other sessions when the password changes", async () => {
    const call = client(await fresh());
    const phone = (await call("/signup", { name: "A", email: "a@ex.co", password: "segredo123" })).data.token;
    const laptop = (await call("/login", { email: "a@ex.co", password: "segredo123" })).data.token;
    const r = await call("/account/password", { current: "segredo123", next: "nova12345" }, laptop);
    expect((await call("/db", undefined, phone)).status).toBe(401);
    expect((await call("/db", undefined, laptop)).status).toBe(401);
    expect((await call("/db", undefined, r.data.token)).status).toBe(200);
  });

  it("only accepts alerts addresses of the browsers' push services", async () => {
    const call = client(await fresh());
    const t = (await call("/signup", { name: "A", email: "a@ex.co", password: "segredo123" })).data.token;
    const keys = { p256dh: "x".repeat(80), auth: "y".repeat(20) };
    expect((await call("/push/subscribe", { subscription: { endpoint: "https://169.254.169.254/latest/meta-data", keys } }, t)).status).toBe(400);
    expect((await call("/push/subscribe", { subscription: { endpoint: "https://evil.example.com/fcm.googleapis.com", keys } }, t)).status).toBe(400);
    expect((await call("/push/subscribe", { subscription: { endpoint: "https://fcm.googleapis.com/fcm/send/abc123", keys } }, t)).status).toBe(200);
  });

  it("imports a backup without taking unknown keys", async () => {
    const call = client(await fresh());
    const t = (await call("/signup", { name: "A", email: "a@ex.co", password: "segredo123" })).data.token;
    const { db } = (await call("/db", undefined, t)).data;
    const backup = JSON.parse(JSON.stringify(db));
    backup.extra = "x";
    const raw = JSON.parse(`{"__proto__": {"polluted": true}}`);
    Object.assign(backup, raw);
    const r = await call("/mutate", { op: "db.import", data: { db: backup } }, t);
    expect(r.status).toBe(200);
    expect(r.data.db.extra).toBeUndefined();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("requires the invite code when SIGNUP_CODE is set", async () => {
    const call = client(await fresh(), { SESSION_SECRET: "x".repeat(32), SIGNUP_CODE: "KUMBU" });
    expect((await call("/config")).data.signupCode).toBe(true);
    expect((await call("/signup", { name: "A", email: "a@ex.co", password: "segredo123" })).status).toBe(403);
    expect((await call("/signup", { name: "A", email: "a@ex.co", password: "segredo123", code: "KUMBU" })).status).toBe(201);
  });
});

describe("zero configuration", () => {
  it("works without SESSION_SECRET: the secret is created once and kept in storage", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ourcoin-"));
    const call = client(await fileStorage(dir), {});
    const s = await call("/signup", { name: "A", email: "a@ex.co", password: "segredo123" });
    expect(s.status).toBe(201);
    // a fresh server instance reading the same storage still accepts the session
    const again = client(await fileStorage(dir), {});
    expect((await again("/db", undefined, s.data.token)).status).toBe(200);
    expect((await again("/login", { email: "a@ex.co", password: "segredo123" })).status).toBe(200);
  });
});

describe("assistant key saved in the account", () => {
  it("validates, encrypts, and never returns the key", async () => {
    const good = "sk-or-v1-" + "a".repeat(40) + "Z9x7";
    const realFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async (_u: unknown, init?: RequestInit) => {
      const auth = new Headers(init?.headers).get("authorization");
      return new Response("{}", { status: auth === `Bearer ${good}` ? 200 : 401 });
    }) as typeof fetch;
    try {
      const dir = mkdtempSync(join(tmpdir(), "ourcoin-"));
      const call = client(await fileStorage(dir), {});
      const t = (await call("/signup", { name: "A", email: "a@ex.co", password: "segredo123" })).data.token;
      expect((await call("/db", undefined, t)).data.ai).toBe(false);
      expect((await call("/account/integrations", { openrouterKey: "abc" }, t)).status).toBe(400);
      expect((await call("/account/integrations", { openrouterKey: "sk-or-v1-" + "b".repeat(40) }, t)).status).toBe(400);
      const ok = await call("/account/integrations", { openrouterKey: good }, t);
      expect(ok.data).toMatchObject({ ok: true, source: "conta", hint: "…Z9x7" });
      const db = await call("/db", undefined, t);
      expect(db.data.ai).toBe(true);
      expect(JSON.stringify(db.data)).not.toContain(good);
      const { readFileSync } = await import("node:fs");
      expect(readFileSync(join(dir, "secrets.json"), "utf8")).not.toContain(good); // stored encrypted
      expect((await call("/account/integrations", { openrouterKey: null }, t)).status).toBe(200);
      expect((await call("/db", undefined, t)).data.ai).toBe(false);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});

describe("business flow", () => {
  it("runs the main flow", async () => {
    const call = client(await fresh());
    const t = (await call("/signup", { name: "A", email: "a@ex.co", password: "segredo123" })).data.token;
    const c = await call("/mutate", { op: "client.upsert", data: { name: "Ana Macuácua", phone: "84 123 4567" } }, t);
    expect(c.data.db.clients[0].phone).toBe("258841234567");
    const l = await call("/mutate", { op: "loan.create", data: { clientId: c.data.id, principal: 100000, interestMode: "total", rate: 20, frequency: "mensal", installments: 1, startDate: "2026-11-01", firstDueDate: "2026-12-01" } }, t);
    expect(l.status).toBe(200);
    expect((await call("/mutate", { op: "payment.create", data: { loanId: l.data.id, date: "2026-11-20", amount: 999999, method: "mpesa" } }, t)).status).toBe(400);
    expect((await call("/mutate", { op: "payment.create", data: { loanId: l.data.id, date: "2026-11-20", amount: 120000, method: "mpesa" } }, t)).status).toBe(200);
    expect((await call("/mutate", { op: "loan.delete", data: { id: l.data.id } }, t)).status).toBe(400);
    expect((await call("/mutate", { op: "client.upsert", data: { name: "", phone: "1" } }, t)).status).toBe(400);
    expect((await call("/db", undefined, t)).data.db.payments).toHaveLength(1);
  });
});

describe("assistant keeps working after the person leaves", () => {
  it("saves the reply into the conversation on the server, using the fast model for a greeting", async () => {
    const { runAccountAiJob } = await import("./api.ts");
    const realFetch = globalThis.fetch;
    const bodies: { models?: string[]; reasoning?: unknown }[] = [];
    globalThis.fetch = vi.fn(async (_u: unknown, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      const sse = ['data: {"choices":[{"delta":{"content":"Olá! 👋 Em que posso ajudar?"}}]}', 'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}', "data: [DONE]", ""].join("\n\n");
      return new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } });
    }) as typeof fetch;
    try {
      const dir = mkdtempSync(join(tmpdir(), "ourcoin-"));
      const store = await fileStorage(dir);
      const env = { SESSION_SECRET: "x".repeat(32), OPENROUTER_API_KEY: "sk-or-v1-test" };
      const call = client(store, env);
      const s = (await call("/signup", { name: "A", email: "a@ex.co", password: "segredo123" })).data;
      const chatId = "conversa-0001";
      const ask = await call("/ai/ask", { kind: "chat", messages: [{ role: "user", content: "olá" }], chatId }, s.token);
      expect(ask.status).toBe(202);
      expect((await call(`/ai/job/${ask.data.jobId}/away`, { on: true }, s.token)).status).toBe(200);
      await runAccountAiJob(env, store, s.user.id, ask.data.jobId);

      expect(bodies[0].models?.[0]).toContain("lightning");
      expect(bodies[0].reasoning).toEqual({ enabled: false });
      const chat = await store.forAccount(s.user.id).getChat(chatId);
      expect(chat?.messages).toHaveLength(2);
      expect(JSON.stringify(chat?.messages[1])).toContain("Olá! Em que posso ajudar?");
      expect((await call(`/ai/job/${ask.data.jobId}`, undefined, s.token)).data.status).toBe("pronto");
      expect(await store.getAccountSecret(s.user.id, `ai_away_${ask.data.jobId}`)).toBeNull();
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
