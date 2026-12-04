/** Runs only with TEST_DATABASE_URL (disposable PostgreSQL). */
import { describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import postgres from "postgres";
import { fileStorage } from "./storage.ts";
import { pgStorage } from "./pgStorage.ts";
import { moveData } from "./migrate.ts";
import { client } from "./testClient.ts";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("move data to PostgreSQL", () => {
  it("keeps accounts, passwords, sessions and business data", async () => {
    const admin = postgres(url!, { max: 1, onnotice: () => {} });
    await admin.unsafe("drop table if exists transactions, incomes, bills, people, categories, wallets, chats, reminders, ai_jobs, cash_entries, expenses, payments, loans, clients, collectors, settings, ourcoin_meta, account_settings, account_meta, account_secrets, app_config, app_secret, accounts cascade");
    await admin.end();

    const from = await fileStorage(mkdtempSync(join(tmpdir(), "ourcoin-")));
    const callA = client(from, {});
    const t = (await callA("/signup", { name: "Henriques", email: "h@ex.co", password: "segredo123" })).data.token;
    const c = await callA("/mutate", { op: "client.upsert", data: { name: "Ana", phone: "841234567" } }, t);
    await callA("/mutate", { op: "loan.create", data: { clientId: c.data.id, principal: 50000, interestMode: "total", rate: 20, frequency: "mensal", installments: 1, startDate: "2026-11-01", firstDueDate: "2026-12-01" } }, t);
    await from.setConfig("openrouter_key", "v1:encrypted-site-key");

    const to = await pgStorage(url!);
    const report = await moveData(from, to);
    expect(report).toEqual({ accounts: 1, clients: 1, loans: 1, payments: 0 });
    expect(await to.getConfig("openrouter_key")).toBe("v1:encrypted-site-key");

    const callB = client(to, {});
    // same session token still valid after the move (secret was carried over)
    const db = await callB("/db", undefined, t);
    expect(db.status).toBe(200);
    expect(db.data.storage).toBe("postgres");
    expect(db.data.db.clients[0].name).toBe("Ana");
    expect((await callB("/login", { email: "h@ex.co", password: "segredo123" })).status).toBe(200);

    // running it again doesn't duplicate anything
    expect((await moveData(from, to)).accounts).toBe(1);
    expect((await to.listAccounts()).length).toBe(1);
  }, 30000);
});
