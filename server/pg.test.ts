/**
 * Runs only when TEST_DATABASE_URL points to a disposable PostgreSQL database.
 *   TEST_DATABASE_URL=postgres://postgres@localhost:5433/ourcoin npx vitest run server/pg.test.ts
 */
import { describe, expect, it } from "vitest";
import postgres from "postgres";
import { pgStorage } from "./pgStorage.ts";
import { handleApi, type ApiDeps } from "./api.ts";
import { updateDb } from "./storage.ts";
import { applyMutation } from "./mutations.ts";
import { buildPortfolio } from "../shared/finance.ts";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("postgres storage", () => {
  it("round-trips the full flow and survives a fresh connection", async () => {
    const admin = postgres(url!, { max: 1, onnotice: () => {} });
    await admin.unsafe("drop table if exists ai_jobs, cash_entries, expenses, payments, loans, clients, collectors, settings, ourcoin_meta cascade");
    await admin.end();

    const store = await pgStorage(url!);
    const deps: ApiDeps = { store, env: { APP_PASSWORD: "pw", SESSION_SECRET: "s".repeat(32) }, startAiJob: async () => {} };
    const call = async (path: string, body?: unknown, token?: string) => {
      const r = await handleApi(new Request(`http://t/api${path}`, { method: body === undefined ? "GET" : "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }), deps);
      return { status: r.status, data: (await r.json()) as any };
    };
    const t = (await call("/login", { password: "pw" })).data.token;
    const col = await call("/mutate", { op: "collector.upsert", data: { name: "Zeca", phone: "845556677", commissionPercent: 5, active: true } }, t);
    const c = await call("/mutate", { op: "client.upsert", data: { name: "Ana Macuácua", phone: "84 123 4567", collectorId: col.data.id, notes: "boa cliente" } }, t);
    expect(c.status).toBe(200);
    const l = await call("/mutate", { op: "loan.create", data: { clientId: c.data.id, principal: 100000, interestMode: "total", rate: 20, frequency: "semanal", installments: 2, startDate: "2026-11-01", firstDueDate: "2026-11-08" } }, t);
    await call("/mutate", { op: "loan.charge", data: { loanId: l.data.id, date: "2026-11-20", amount: 5000, note: "multa" } }, t);
    const p = await call("/mutate", { op: "payment.create", data: { loanId: l.data.id, date: "2026-11-09", amount: 60000, method: "mpesa" } }, t);
    expect(p.status).toBe(200);
    await call("/mutate", { op: "expense.upsert", data: { date: "2026-11-10", amount: 15000, category: "transporte", description: "chapa" } }, t);
    await call("/mutate", { op: "cash.create", data: { date: "2026-11-01", type: "aporte", amount: 500000 } }, t);
    await call("/mutate", { op: "settings.update", data: { businessName: "OurCoin Teste" } }, t);
    expect((await call("/db", undefined, t)).data.storage).toBe("postgres");

    // fresh storage instance = re-read from the database
    const fresh = await pgStorage(url!);
    const { db } = await fresh.readDb();
    expect(db.settings.businessName).toBe("OurCoin Teste");
    expect(db.clients[0]).toMatchObject({ name: "Ana Macuácua", phone: "258841234567", notes: "boa cliente", collectorId: col.data.id });
    expect(db.loans[0]).toMatchObject({ principal: 100000, rate: 20, startDate: "2026-11-01", charges: [{ amount: 5000, note: "multa" }] });
    expect(db.payments[0]).toMatchObject({ amount: 60000, date: "2026-11-09", method: "mpesa", collectorId: col.data.id });
    expect(buildPortfolio(db, "2026-11-21").loans[0].balance).toBe(125000 - 60000);

    // concurrent writers: both must land (optimistic lock + retry)
    await Promise.all([
      updateDb(store, (d) => void applyMutation(d, "expense.upsert", { date: "2026-11-11", amount: 100, category: "outros", description: "a" })),
      updateDb(await pgStorage(url!), (d) => void applyMutation(d, "expense.upsert", { date: "2026-11-11", amount: 200, category: "outros", description: "b" })),
    ]);
    expect((await (await pgStorage(url!)).readDb()).db.expenses).toHaveLength(3);

    // delete + rule enforcement
    expect((await call("/mutate", { op: "loan.delete", data: { id: l.data.id } }, t)).status).toBe(400);
    expect((await call("/mutate", { op: "payment.delete", data: { id: p.data.id } }, t)).status).toBe(200);
    expect((await call("/mutate", { op: "collector.delete", data: { id: col.data.id } }, t)).status).toBe(200);

    // import replaces everything
    const backup = (await call("/db", undefined, t)).data.db;
    backup.clients[0].name = "Ana M.";
    expect((await call("/mutate", { op: "db.import", data: { db: backup } }, t)).status).toBe(200);
    const after = (await (await pgStorage(url!)).readDb()).db;
    expect(after.clients[0].name).toBe("Ana M.");
    expect(after.payments).toHaveLength(0);
    expect(after.collectors).toHaveLength(0);

    // ai jobs
    await store.setJob({ id: "job-1", status: "pendente", createdAt: new Date().toISOString(), request: { kind: "chat" } });
    expect((await store.getJob("job-1"))?.status).toBe("pendente");
    await store.setJob({ id: "job-1", status: "pronto", createdAt: new Date().toISOString(), result: { content: [] } });
    expect((await store.getJob("job-1"))?.result).toEqual({ content: [] });
  }, 30000);
});
