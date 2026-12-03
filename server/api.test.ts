import { describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleApi, type ApiDeps } from "./api.ts";
import { fileStorage } from "./storage.ts";

async function setup() {
  const store = await fileStorage(mkdtempSync(join(tmpdir(), "ourcoin-")));
  const deps: ApiDeps = { store, env: { APP_PASSWORD: "segredo", SESSION_SECRET: "x".repeat(32) }, startAiJob: async () => {} };
  const call = async (path: string, body?: unknown, token?: string) => {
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
  return { call };
}

describe("api", () => {
  it("requires login", async () => {
    const { call } = await setup();
    expect((await call("/db")).status).toBe(401);
    expect((await call("/login", { password: "nope" })).status).toBe(401);
  });

  it("runs the main flow", async () => {
    const { call } = await setup();
    const { data } = await call("/login", { password: "segredo" });
    const t = data.token as string;
    const c = await call("/mutate", { op: "client.upsert", data: { name: "Ana Macuácua", phone: "84 123 4567" } }, t);
    expect(c.status).toBe(200);
    expect(c.data.db.clients[0].phone).toBe("258841234567");
    const l = await call("/mutate", { op: "loan.create", data: { clientId: c.data.id, principal: 100000, interestMode: "total", rate: 20, frequency: "mensal", installments: 1, startDate: "2026-11-01", firstDueDate: "2026-12-01" } }, t);
    expect(l.status).toBe(200);
    const tooMuch = await call("/mutate", { op: "payment.create", data: { loanId: l.data.id, date: "2026-11-20", amount: 999999, method: "mpesa" } }, t);
    expect(tooMuch.status).toBe(400);
    const p = await call("/mutate", { op: "payment.create", data: { loanId: l.data.id, date: "2026-11-20", amount: 120000, method: "mpesa" } }, t);
    expect(p.status).toBe(200);
    const del = await call("/mutate", { op: "loan.delete", data: { id: l.data.id } }, t);
    expect(del.status).toBe(400);
    const bad = await call("/mutate", { op: "client.upsert", data: { name: "", phone: "1" } }, t);
    expect(bad.status).toBe(400);
    expect((await call("/db", undefined, t)).data.db.payments).toHaveLength(1);
  });
});
