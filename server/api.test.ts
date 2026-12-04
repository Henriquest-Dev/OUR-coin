import { describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleApi, type ApiDeps } from "./api.ts";
import { fileStorage, type Storage } from "./storage.ts";

/** Small client over handleApi, shared with the PostgreSQL test. */
export function client(store: Storage, env: ApiDeps["env"] = { SESSION_SECRET: "x".repeat(32) }) {
  const deps: ApiDeps = { store, env, startAiJob: async () => {} };
  return async (path: string, body?: unknown, token?: string) => {
    const r = await handleApi(
      new Request(`http://t/api${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      deps,
    );
    return { status: r.status, data: (await r.json()) as any };
  };
}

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
