/**
 * REST storage against a real PostgreSQL: the gateway function is created locally and called
 * directly (instead of through Supabase's HTTP API).
 *   TEST_DATABASE_URL=postgres://postgres@localhost:5433/ourcoin npx vitest run server/rest.test.ts
 */
import { describe, expect, it } from "vitest";
import postgres from "postgres";
import { createHash } from "node:crypto";
import { GatewayConflict, restStorage, type Exec } from "./restStorage.ts";
import { gatewaySql } from "./gateway.ts";
import { SCHEMA } from "./schema.ts";
import { updateDb } from "./storage.ts";
import { applyMutation } from "./mutations.ts";
import { buildPortfolio } from "../shared/finance.ts";
import { client } from "./testClient.ts";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("rest storage (gateway function)", () => {
  it("accounts, isolation, full flow, concurrency, jobs, wrong token", async () => {
    const admin = postgres(url!, { max: 4, onnotice: () => {} });
    await admin.unsafe("drop table if exists account_data, transactions, incomes, bills, people, categories, wallets, chats, reminders, ai_jobs, cash_entries, expenses, payments, loans, clients, collectors, settings, account_secrets, app_config, app_secret, account_settings, account_meta, accounts cascade");
    await admin.unsafe(`do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
      do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
      do $$ begin create role service_role nologin; exception when duplicate_object then null; end $$;`);
    const token = "t".repeat(40);
    await admin.unsafe("drop function if exists oc_exec(text, jsonb)");
    await admin.unsafe(gatewaySql(createHash("sha256").update(token).digest("hex")));

    const execWith =
      (tok: string): Exec =>
      async (stmts) => {
        try {
          const [{ r }] = await admin`select oc_exec(${tok}, ${admin.json(stmts as never)}) as r`;
          return r;
        } catch (e) {
          if ((e as Error).message === "ourcoin_conflict") throw new GatewayConflict();
          throw e;
        }
      };
    await expect(execWith("wrong")([{ q: "select 1 as x" }])).rejects.toThrow(/not allowed/);

    // the server creates the tables itself through the gateway
    await execWith(token)([{ q: SCHEMA, run: true }]);
    await execWith(token)([{ q: SCHEMA, run: true }]);
    const store = restStorage(execWith(token));
    const call = client(store);
    const a = await call("/signup", { name: "Dércio", email: "a@ex.co", password: "segredo123" });
    expect(a.status).toBe(201);
    const ta = a.data.token;
    const accA = (await call("/db", undefined, ta)).data.user.id as string;
    const tb = (await call("/signup", { name: "Beatriz", businessName: "Bia Crédito", email: "b@ex.co", password: "segredo123" })).data.token;
    expect((await call("/signup", { name: "X", email: "A@EX.CO", password: "segredo123" })).status).toBe(409);
    expect((await call("/login", { email: "a@ex.co", password: "segredo123" })).status).toBe(200);

    const col = await call("/mutate", { op: "collector.upsert", data: { name: "Zeca", phone: "845556677", commissionPercent: 5, active: true } }, ta);
    const c = await call("/mutate", { op: "client.upsert", data: { name: "Ana Macuácua", phone: "84 123 4567", collectorId: col.data.id, tags: ["boa"] } }, ta);
    const l = await call("/mutate", { op: "loan.create", data: { clientId: c.data.id, principal: 100000, interestMode: "total", rate: 20, frequency: "semanal", installments: 2, startDate: "2026-11-01", firstDueDate: "2026-11-08" } }, ta);
    await call("/mutate", { op: "loan.charge", data: { loanId: l.data.id, date: "2026-11-20", amount: 5000, note: "multa" } }, ta);
    expect((await call("/mutate", { op: "payment.create", data: { loanId: l.data.id, date: "2026-11-09", amount: 60000, method: "mpesa" } }, ta)).status).toBe(200);
    expect((await call("/mutate", { op: "payment.create", data: { loanId: l.data.id, date: "2026-11-09", amount: 100, method: "mpesa" } }, tb)).status).toBe(404);

    const { db } = await store.forAccount(accA).readDb();
    expect(db.clients[0]).toMatchObject({ name: "Ana Macuácua", phone: "258841234567", tags: ["boa"], collectorId: col.data.id });
    expect(db.loans[0]).toMatchObject({ principal: 100000, rate: 20, startDate: "2026-11-01", charges: [{ amount: 5000, note: "multa" }] });
    expect(db.clients[0].createdAt).toMatch(/Z$/);
    expect(buildPortfolio(db, "2026-11-21").loans[0].balance).toBe(125000 - 60000);
    expect((await call("/db", undefined, tb)).data.db.clients).toHaveLength(0);

    // the rows are plain table rows anyone can read in the database console
    const [{ n }] = await admin`select count(*)::int as n from payments where account_id = ${accA}`;
    expect(n).toBe(1);

    await Promise.all([
      updateDb(store.forAccount(accA), (d) => void applyMutation(d, "expense.upsert", { date: "2026-11-11", amount: 100, category: "outros", description: "a" })),
      updateDb(restStorage(execWith(token)).forAccount(accA), (d) => void applyMutation(d, "expense.upsert", { date: "2026-11-11", amount: 200, category: "outros", description: "b" })),
    ]);
    expect((await store.forAccount(accA).readDb()).db.expenses).toHaveLength(2);

    // removal
    const del = await call("/mutate", { op: "db.import", data: { db: { ...(await call("/db", undefined, ta)).data.db, expenses: [] } } }, ta);
    expect(del.status).toBe(200);
    expect((await store.forAccount(accA).readDb()).db.expenses).toHaveLength(0);

    await store.forAccount(accA).setJob({ id: "job-1", status: "pendente", createdAt: new Date().toISOString(), request: { q: "olá" } });
    await store.forAccount(accA).setJob({ id: "job-1", status: "pronto", createdAt: new Date().toISOString(), result: { content: [] } });
    expect((await store.forAccount(accA).getJob("job-1"))?.result).toEqual({ content: [] });
    expect(await store.forAccount("someone-else").getJob("job-1")).toBeNull();
    expect(await store.getSecret()).toBe(await store.getSecret());

    // personal finance tables
    const w = await call("/mutate", { op: "wallet.upsert", data: { name: "BCI", kind: "banco", initialBalance: 500000 } }, ta);
    const cat = (await call("/db", undefined, ta)).data.db.categories.find((x: { name: string }) => x.name === "Transporte").id;
    await call("/mutate", { op: "category.upsert", data: { id: cat, name: "Transporte", kind: "despesa", budget: 100000 } }, ta);
    await call("/mutate", { op: "txn.upsert", data: { kind: "despesa", date: "2026-12-01", amount: 2500, walletId: w.data.id, categoryId: cat, note: "chapa" } }, ta);
    const bill = await call("/mutate", { op: "bill.upsert", data: { name: "Luz", amount: 150000, day: 5, walletId: w.data.id } }, ta);
    await call("/mutate", { op: "bill.pay", data: { id: bill.data.id, date: "2026-12-05" } }, ta);
    await call("/mutate", { op: "income.upsert", data: { name: "Salário", kind: "salario", amount: 2000000, day: 25 } }, ta);
    await call("/mutate", { op: "person.upsert", data: { name: "Mana", phone: "84 111 2222" } }, ta);
    const fresh = (await restStorage(execWith(token)).forAccount(accA).readDb()).db;
    expect(fresh.wallets).toHaveLength(1); // wallets are picked on the first screen, signup makes none;
    expect(fresh.wallets.find((x) => x.name === "BCI")).toMatchObject({ initialBalance: 500000, kind: "banco" });
    expect(fresh.categories.find((x) => x.id === cat)?.budget).toBe(100000);
    expect(fresh.txns).toHaveLength(2);
    expect(fresh.txns.find((t) => t.note === "chapa")).toMatchObject({ amount: 2500, date: "2026-12-01", categoryId: cat });
    expect(fresh.bills[0]).toMatchObject({ day: 5, amount: 150000, active: true });
    expect(fresh.incomes[0]).toMatchObject({ kind: "salario", day: 25 });
    expect(fresh.people[0].phone).toBe("258841112222");

    // conversation history
    const chat = { id: "chat-1", title: "Lucro", messages: [{ role: "user", content: "olá" }], tools: { t1: "ok" }, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    await store.forAccount(accA).putChat(chat);
    await store.forAccount(accA).putChat({ ...chat, title: "Lucro do mês" });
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
    expect(await store.forAccount(accA).listChats()).toMatchObject([{ id: "chat-1", title: "Lucro do mês", count: 1 }]);
    expect((await store.forAccount(accA).getChat("chat-1"))?.tools).toEqual({ t1: "ok" });
    expect(await store.forAccount("someone-else").getChat("chat-1")).toBeNull();
    await store.forAccount(accA).deleteChat("chat-1");
    expect(await store.forAccount(accA).listChats()).toEqual([]);
    await admin.end();
  }, 30000);
});
