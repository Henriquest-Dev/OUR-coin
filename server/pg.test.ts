/**
 * Runs only when TEST_DATABASE_URL points to a disposable PostgreSQL database.
 *   TEST_DATABASE_URL=postgres://postgres@localhost:5433/ourcoin npx vitest run server/pg.test.ts
 */
import { describe, expect, it } from "vitest";
import postgres from "postgres";
import { pgStorage } from "./pgStorage.ts";
import { updateDb } from "./storage.ts";
import { applyMutation } from "./mutations.ts";
import { buildPortfolio } from "../shared/finance.ts";
import { client } from "./testClient.ts";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("postgres storage", () => {
  it("accounts, isolation, full flow, concurrency, import, legacy claim", async () => {
    const admin = postgres(url!, { max: 1, onnotice: () => {} });
    await admin.unsafe(
      "drop table if exists account_data, transactions, incomes, bills, people, categories, wallets, chats, reminders, ai_jobs, cash_entries, expenses, payments, loans, clients, collectors, settings, ourcoin_meta, account_settings, account_meta, accounts cascade",
    );
    // a database left by the single-owner version, with one client and its settings
    await admin.unsafe(`
      create table settings (id int primary key, data jsonb not null);
      insert into settings values (1, '{"businessName":"Legado"}');
      create table clients (id text primary key, name text not null, phone text not null, nickname text, id_document text, address text, workplace text, guarantor_name text, guarantor_phone text, collector_id text, notes text, tags text[], created_at timestamptz not null default now());
      insert into clients (id, name, phone) values ('old-1', 'Cliente Antigo', '258840000000');`);

    const store = await pgStorage(url!);
    const call = client(store);

    // first account claims the legacy data
    const a = await call("/signup", { name: "Dércio", email: "a@ex.co", password: "segredo123" });
    expect(a.status).toBe(201);
    const ta = a.data.token;
    let dba = (await call("/db", undefined, ta)).data;
    expect(dba.storage).toBe("postgres");
    expect(dba.db.settings.businessName).toBe("Legado");
    expect(dba.db.clients.map((c: { name: string }) => c.name)).toEqual(["Cliente Antigo"]);

    // second account starts empty and can't see A's data
    const tb = (await call("/signup", { name: "Beatriz", businessName: "Bia Crédito", email: "b@ex.co", password: "segredo123" })).data.token;
    expect((await call("/db", undefined, tb)).data.db.clients).toHaveLength(0);
    expect((await call("/signup", { name: "X", email: "A@EX.CO", password: "segredo123" })).status).toBe(409);
    expect((await call("/login", { email: "a@ex.co", password: "segredo123" })).status).toBe(200);

    // full flow on account A
    const col = await call("/mutate", { op: "collector.upsert", data: { name: "Zeca", phone: "845556677", commissionPercent: 5, active: true } }, ta);
    const c = await call("/mutate", { op: "client.upsert", data: { name: "Ana Macuácua", phone: "84 123 4567", collectorId: col.data.id, notes: "boa cliente" } }, ta);
    const l = await call("/mutate", { op: "loan.create", data: { clientId: c.data.id, principal: 100000, interestMode: "total", rate: 20, frequency: "semanal", installments: 2, startDate: "2026-11-01", firstDueDate: "2026-11-08" } }, ta);
    await call("/mutate", { op: "loan.charge", data: { loanId: l.data.id, date: "2026-11-20", amount: 5000, note: "multa" } }, ta);
    const p = await call("/mutate", { op: "payment.create", data: { loanId: l.data.id, date: "2026-11-09", amount: 60000, method: "mpesa" } }, ta);
    expect(p.status).toBe(200);
    await call("/mutate", { op: "cash.create", data: { date: "2026-11-01", type: "aporte", amount: 500000 } }, ta);

    // B can't touch A's loan
    expect((await call("/mutate", { op: "payment.create", data: { loanId: l.data.id, date: "2026-11-09", amount: 100, method: "mpesa" } }, tb)).status).toBe(404);

    const accA = dba.user.id as string;
    const { db } = await (await pgStorage(url!)).forAccount(accA).readDb();
    expect(db.clients.find((x) => x.name === "Ana Macuácua")).toMatchObject({ phone: "258841234567", notes: "boa cliente", collectorId: col.data.id });
    expect(db.loans[0]).toMatchObject({ principal: 100000, rate: 20, startDate: "2026-11-01", charges: [{ amount: 5000, note: "multa" }] });
    expect(buildPortfolio(db, "2026-11-21").loans[0].balance).toBe(125000 - 60000);

    // concurrent writers on the same account both land
    await Promise.all([
      updateDb(store.forAccount(accA), (d) => void applyMutation(d, "expense.upsert", { date: "2026-11-11", amount: 100, category: "outros", description: "a" })),
      updateDb((await pgStorage(url!)).forAccount(accA), (d) => void applyMutation(d, "expense.upsert", { date: "2026-11-11", amount: 200, category: "outros", description: "b" })),
    ]);
    expect((await store.forAccount(accA).readDb()).db.expenses).toHaveLength(2);

    // import replaces only A's data
    const backup = (await call("/db", undefined, ta)).data.db;
    backup.clients = backup.clients.filter((x: { name: string }) => x.name !== "Cliente Antigo");
    backup.payments = [];
    expect((await call("/mutate", { op: "db.import", data: { db: backup } }, ta)).status).toBe(200);
    dba = (await call("/db", undefined, ta)).data;
    expect(dba.db.clients).toHaveLength(1);
    expect(dba.db.payments).toHaveLength(0);
    expect((await call("/db", undefined, tb)).data.db.settings.businessName).toBe("Bia Crédito");

    // fields added after the table columns (fee, links, justification), the shop and the debts survive a save
    const wl = await call("/mutate", { op: "wallet.upsert", data: { name: "M-Pesa", kind: "mpesa", initialBalance: 100000 } }, ta);
    await call("/mutate", { op: "txn.upsert", data: { kind: "despesa", amount: 10000, fee: 500, walletId: wl.data.id, date: "2026-12-01", note: "renda" } }, ta);
    const dbt = await call("/mutate", { op: "debt.create", data: { name: "Tio Zé", amount: 50000, toReturn: 60000, date: "2026-12-02", walletId: wl.data.id } }, ta);
    expect(dbt.status).toBe(200);
    expect((await call("/mutate", { op: "debt.pay", data: { debtId: dbt.data.id, amount: 20000, date: "2026-12-05", walletId: wl.data.id } }, ta)).status).toBe(200);
    await call("/mutate", { op: "shop.customer.upsert", data: { name: "Dona Rosa" } }, ta);
    const back = (await call("/db", undefined, ta)).data.db;
    expect(back.txns.find((t: { note?: string }) => t.note === "renda")).toMatchObject({ fee: 500, amount: 10000 });
    expect(back.debts).toMatchObject([{ name: "Tio Zé", amount: 50000, toReturn: 60000, payments: [{ amount: 20000 }] }]);
    expect(back.txns.filter((t: { debtId?: string }) => t.debtId === dbt.data.id).map((t: { kind: string }) => t.kind).sort()).toEqual(["despesa", "receita"]);
    expect(back.shop.customers.map((x: { name: string }) => x.name)).toEqual(["Dona Rosa"]);
    expect((await call("/db", undefined, tb)).data.db.debts).toEqual([]);
    // ai jobs are per account
    await store.forAccount(accA).setJob({ id: "job-1", status: "pronto", createdAt: new Date().toISOString(), result: { content: [] } });
    expect((await store.forAccount(accA).getJob("job-1"))?.result).toEqual({ content: [] });
    expect(await store.forAccount("someone-else").getJob("job-1")).toBeNull();

    const chat = { id: "chat-1", title: "Lucro", messages: [{ role: "user", content: "olá" }], tools: {}, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    await store.forAccount(accA).putChat(chat);
    expect(await store.forAccount(accA).listChats()).toMatchObject([{ id: "chat-1", count: 1 }]);
    expect(await store.forAccount("someone-else").listChats()).toEqual([]);
    await admin.end();
  }, 30000);
});
