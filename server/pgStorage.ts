import postgres from "postgres";
import type { Db } from "../shared/types.ts";
import { emptyDb } from "../shared/types.ts";
import type { Account, AccountStore, AiJob, Storage } from "./storage.ts";
import { normEmail, randomSecret } from "./storage.ts";
import { SCHEMA } from "./schema.ts";

/*
 * PostgreSQL storage. Each entity lives in its own table with real columns, so the data
 * can be read and edited in any database console (Netlify DB / Neon, Supabase, …).
 *
 * The API works on a whole in-memory Db (read → validate/mutate → write). Writes are
 * diffed against the snapshot that was read and applied in one transaction, guarded by
 * account_meta.version (optimistic locking: a concurrent write makes the caller retry).
 */

type Row = Record<string, unknown>;
type Sql = postgres.Sql;

/** camelCase field ↔ snake_case column, per table. `json` columns are passed through as jsonb. */
export const TABLES = {
  collectors: { key: "collectors", cols: { id: "id", name: "name", phone: "phone", commissionPercent: "commission_percent", active: "active", createdAt: "created_at" } },
  clients: {
    key: "clients",
    cols: {
      id: "id",
      name: "name",
      phone: "phone",
      nickname: "nickname",
      idDocument: "id_document",
      address: "address",
      workplace: "workplace",
      guarantorName: "guarantor_name",
      guarantorPhone: "guarantor_phone",
      collectorId: "collector_id",
      notes: "notes",
      tags: "tags",
      createdAt: "created_at",
    },
  },
  loans: {
    key: "loans",
    cols: {
      id: "id",
      clientId: "client_id",
      principal: "principal",
      interestMode: "interest_mode",
      rate: "rate",
      frequency: "frequency",
      installments: "installments",
      startDate: "start_date",
      firstDueDate: "first_due_date",
      collateral: "collateral",
      notes: "notes",
      charges: "charges",
      closedAs: "closed_as",
      closedAt: "closed_at",
      createdAt: "created_at",
    },
  },
  payments: { key: "payments", cols: { id: "id", loanId: "loan_id", date: "date", amount: "amount", method: "method", collectorId: "collector_id", note: "note", createdAt: "created_at" } },
  expenses: { key: "expenses", cols: { id: "id", date: "date", amount: "amount", category: "category", description: "description", createdAt: "created_at" } },
  cash_entries: { key: "cash", cols: { id: "id", date: "date", type: "type", amount: "amount", note: "note", createdAt: "created_at" } },
  wallets: { key: "wallets", cols: { id: "id", name: "name", kind: "kind", initialBalance: "initial_balance", color: "color", provider: "provider", archived: "archived", createdAt: "created_at" } },
  categories: { key: "categories", cols: { id: "id", name: "name", kind: "kind", budget: "budget", icon: "icon", createdAt: "created_at" } },
  people: { key: "people", cols: { id: "id", name: "name", phone: "phone", relation: "relation", notes: "notes", createdAt: "created_at" } },
  bills: {
    key: "bills",
    cols: { id: "id", name: "name", amount: "amount", day: "day", categoryId: "category_id", walletId: "wallet_id", personId: "person_id", active: "active", notes: "notes", createdAt: "created_at" },
  },
  incomes: { key: "incomes", cols: { id: "id", name: "name", kind: "kind", amount: "amount", day: "day", walletId: "wallet_id", personId: "person_id", active: "active", createdAt: "created_at" } },
  transactions: {
    key: "txns",
    cols: {
      id: "id",
      date: "date",
      kind: "kind",
      amount: "amount",
      walletId: "wallet_id",
      toWalletId: "to_wallet_id",
      categoryId: "category_id",
      personId: "person_id",
      billId: "bill_id",
      incomeId: "income_id",
      note: "note",
      createdAt: "created_at",
    },
  },
  reminders: {
    key: "reminders",
    cols: {
      id: "id",
      title: "title",
      message: "message",
      phone: "phone",
      clientId: "client_id",
      loanId: "loan_id",
      date: "date",
      time: "time",
      repeat: "repeat_every",
      kind: "kind",
      lastSentAt: "last_sent_at",
      doneAt: "done_at",
      createdAt: "created_at",
    },
  },
} as const;

export type TableName = keyof typeof TABLES;
/** Insert/delete order respects foreign keys (parents first on insert, children first on delete). */
export const ORDER: TableName[] = ["collectors", "clients", "loans", "payments", "expenses", "cash_entries", "reminders", "wallets", "categories", "people", "bills", "incomes", "transactions"];
const NUMERIC = new Set(["principal", "amount", "installments", "commission_percent", "rate", "initial_balance", "budget", "day"]);
const DATE_COLS = new Set(["date", "start_date", "first_due_date", "closed_at"]);
const TIME_COLS = new Set(["created_at", "last_sent_at", "done_at"]);

/** jsonb columns: written with an explicit cast / tx.json */
export const JSON_COLS = new Set(["charges", "extra"]);

/** the parts of a Db kept whole per account (account_data), not in their own tables */
export const dataOf = (db: Db) => ({ shop: db.shop, debts: db.debts ?? [] });
export function applyData(db: Db, data: unknown) {
  if (!data || typeof data !== "object") return;
  const d = data as { shop?: Partial<Db["shop"]>; debts?: Db["debts"] };
  if (d.shop && typeof d.shop === "object") db.shop = { ...db.shop, ...d.shop };
  if (Array.isArray(d.debts)) db.debts = d.debts;
}

export function toRow(table: TableName, obj: Row): Row {
  const out: Row = {};
  const known = TABLES[table].cols as Record<string, string>;
  // fields without a column of their own (added in later versions) are kept in "extra"
  const extra: Row = {};
  for (const [k, v] of Object.entries(obj)) if (!(k in known) && v !== undefined && v !== null && v !== "") extra[k] = v;
  out.extra = Object.keys(extra).length ? extra : null;
  for (const [field, col] of Object.entries(TABLES[table].cols)) {
    let v = obj[field];
    if (v === undefined || v === "") v = null;
    if (col === "created_at" && !v) v = new Date().toISOString();
    if (col === "charges") v = v ?? [];
    if (col === "message") v = v ?? "";
    if (TIME_COLS.has(col) && typeof v === "string") v = new Date(v).toISOString();
    out[col] = v;
  }
  return out;
}

export function fromRow(table: TableName, row: Row): Row {
  const out: Row = {};
  for (const [field, col] of Object.entries(TABLES[table].cols)) {
    let v = row[col];
    if (v === null || v === undefined) continue; // optional fields stay absent, like in the JSON model
    if (NUMERIC.has(col)) v = Number(v);
    else if (v instanceof Date) v = DATE_COLS.has(col) ? v.toISOString().slice(0, 10) : v.toISOString();
    else if (typeof v === "string" && DATE_COLS.has(col)) v = v.slice(0, 10);
    else if (typeof v === "string" && TIME_COLS.has(col)) v = new Date(v).toISOString(); // JSON text from the REST transport
    out[field] = v;
  }
  if (table === "loans" && !out.charges) out.charges = [];
  let extra = row.extra;
  if (typeof extra === "string") {
    try {
      extra = JSON.parse(extra);
    } catch {
      extra = null;
    }
  }
  if (extra && typeof extra === "object" && !Array.isArray(extra)) for (const [k, v] of Object.entries(extra as Row)) if (!(k in out) && k !== "__proto__") out[k] = v;
  return out;
}

let shared: { sql: Sql; ready: Promise<void> } | null = null;

function connect(url: string) {
  if (shared) return shared;
  const sql = postgres(url, {
    max: 1, // serverless: one connection per function instance
    idle_timeout: 20,
    connect_timeout: 15,
    prepare: false, // works behind PgBouncer / Supabase pooler / Neon pooler
    ssl: /localhost|127\.0\.0\.1/.test(url) ? false : "require",
    onnotice: () => {},
  });
  shared = { sql, ready: sql.unsafe(SCHEMA).then(() => undefined) };
  shared.ready.catch(() => (shared = null)); // retry the migration on the next request
  return shared;
}

export const stable = (r: Row) => JSON.stringify(r, Object.keys(r).sort());

export async function pgStorage(url: string): Promise<Storage> {
  const { sql, ready } = connect(url);
  await ready;

  function forAccount(acc: string): AccountStore {
    // rows as read, per table, to diff on write
    let snapshot: Record<TableName, Map<string, string>> | null = null;
    return {
      async readDb() {
        const db = emptyDb();
        const [meta, settings, ...lists] = await Promise.all([
          sql<{ version: string }[]>`select version::text as version from account_meta where account_id = ${acc}`,
          sql<{ data: Db["settings"] }[]>`select data from account_settings where account_id = ${acc}`,
          ...ORDER.map((t) => sql.unsafe(`select * from ${t} where account_id = $1 order by created_at, id`, [acc])),
        ]);
        if (settings[0]) db.settings = { ...db.settings, ...settings[0].data };
        const [data] = await sql<{ data: unknown }[]>`select data from account_data where account_id = ${acc}`;
        applyData(db, data?.data);
        snapshot = {} as Record<TableName, Map<string, string>>;
        ORDER.forEach((t, i) => {
          const objs = (lists[i] as Row[]).map((r) => fromRow(t, r));
          (db as unknown as Record<string, Row[]>)[TABLES[t].key] = objs;
          snapshot![t] = new Map(objs.map((o) => [String(o.id), stable(toRow(t, o))]));
        });
        return { db, etag: meta[0]?.version ?? "0" };
      },

      async writeDb(db, etag) {
        const before = snapshot;
        try {
          await sql.begin(async (tx) => {
            await tx`insert into account_meta (account_id, version) values (${acc}, 0) on conflict (account_id) do nothing`;
            const bumped = await tx`update account_meta set version = version + 1 where account_id = ${acc} and version = ${etag ?? "0"} returning version`;
            if (bumped.length === 0) throw new Conflict();
            await tx`insert into account_settings (account_id, data) values (${acc}, ${tx.json(db.settings as never)}) on conflict (account_id) do update set data = excluded.data`;
            await tx`insert into account_data (account_id, data) values (${acc}, ${tx.json(dataOf(db) as never)}) on conflict (account_id) do update set data = excluded.data`;

            const next = {} as Record<TableName, Map<string, Row>>;
            for (const t of ORDER) next[t] = new Map(((db as unknown as Record<string, Row[]>)[TABLES[t].key] ?? []).map((o) => [String(o.id), toRow(t, o)]));

            // removals: children first, only this account's rows
            for (const t of [...ORDER].reverse()) {
              const gone = [...(before?.[t]?.keys() ?? [])].filter((id) => !next[t].has(id));
              if (gone.length) await tx.unsafe(`delete from ${t} where account_id = $1 and id = any($2)`, [acc, gone]);
            }
            // upserts: parents first, only rows that changed; never touch another account's row
            for (const t of ORDER) {
              const changed = [...next[t].values()].filter((r) => before?.[t]?.get(String(r.id)) !== stable(r));
              if (!changed.length) continue;
              const cols = [...Object.values(TABLES[t].cols), "extra"];
              const update = cols.filter((c) => c !== "id").map((c) => `${c} = excluded.${c}`).join(", ");
              const ph = cols.map((c, i) => (JSON_COLS.has(c) ? `$${i + 2}::jsonb` : `$${i + 2}`)).join(", ");
              const q = `insert into ${t} (account_id, ${cols.join(", ")}) values ($1, ${ph}) on conflict (id) do update set ${update} where ${t}.account_id = excluded.account_id`;
              for (const r of changed) {
                const values = cols.map((c) => (JSON_COLS.has(c) ? (r[c] == null ? null : tx.json(r[c] as never)) : r[c]));
                await tx.unsafe(q, [acc, ...values] as never[]);
              }
            }
          });
          return true;
        } catch (e) {
          if (e instanceof Conflict) return false;
          throw e;
        }
      },

      async getJob(id) {
        const [r] = await sql<{ id: string; status: AiJob["status"]; request: unknown; result: unknown; error: string | null; created_at: Date }[]>`select * from ai_jobs where id = ${id} and account_id = ${acc}`;
        return r ? { id: r.id, status: r.status, request: r.request ?? undefined, result: r.result ?? undefined, error: r.error ?? undefined, createdAt: r.created_at.toISOString() } : null;
      },

      async listChats() {
        const rows = await sql<{ id: string; title: string; created_at: Date; updated_at: Date; count: number }[]>`
          select id, title, created_at, updated_at, jsonb_array_length(messages) as count from chats where account_id = ${acc} order by updated_at desc limit 200`;
        return rows.map((r) => ({ id: r.id, title: r.title, createdAt: r.created_at.toISOString(), updatedAt: r.updated_at.toISOString(), count: Number(r.count) }));
      },
      async getChat(id) {
        const [r] = await sql<{ id: string; title: string; messages: unknown[]; tools: Record<string, string>; created_at: Date; updated_at: Date }[]>`
          select * from chats where id = ${id} and account_id = ${acc}`;
        return r ? { id: r.id, title: r.title, messages: r.messages, tools: r.tools, createdAt: r.created_at.toISOString(), updatedAt: r.updated_at.toISOString() } : null;
      },
      async putChat(c) {
        await sql`insert into chats (id, account_id, title, messages, tools, created_at, updated_at)
          values (${c.id}, ${acc}, ${c.title}, ${sql.json(c.messages as never)}, ${sql.json(c.tools as never)}, ${c.createdAt}, ${c.updatedAt})
          on conflict (id) do update set title = excluded.title, messages = excluded.messages, tools = excluded.tools, updated_at = excluded.updated_at
          where chats.account_id = excluded.account_id`;
      },
      async deleteChat(id) {
        await sql`delete from chats where id = ${id} and account_id = ${acc}`;
      },

      async setJob(job) {
        await sql`
          insert into ai_jobs (id, account_id, status, request, result, error, created_at)
          values (${job.id}, ${acc}, ${job.status}, ${job.request === undefined ? null : sql.json(job.request as never)}, ${job.result === undefined ? null : sql.json(job.result as never)}, ${job.error ?? null}, ${job.createdAt})
          on conflict (id) do update set status = excluded.status, request = excluded.request, result = excluded.result, error = excluded.error
          where ai_jobs.account_id = excluded.account_id`;
        // keep the table small: finished jobs older than a day are dropped
        if (job.status !== "pendente") await sql`delete from ai_jobs where created_at < now() - interval '1 day'`;
      },
    };
  }

  type AccRow = { id: string; email: string; name: string; password_hash: string; created_at: Date };
  const toAccount = (r: AccRow | undefined): Account | null => (r ? { id: r.id, email: r.email, name: r.name, passwordHash: r.password_hash, createdAt: r.created_at.toISOString() } : null);

  return {
    kind: "postgres",
    forAccount,
    async createAccount(a) {
      const r = await sql`insert into accounts (id, email, name, password_hash) values (${a.id}, ${normEmail(a.email)}, ${a.name}, ${a.passwordHash}) on conflict (email) do nothing returning id`;
      return r.length === 1;
    },
    async findAccountByEmail(email) {
      return toAccount((await sql<AccRow[]>`select * from accounts where email = ${normEmail(email)}`)[0]);
    },
    async getAccount(id) {
      return toAccount((await sql<AccRow[]>`select * from accounts where id = ${id}`)[0]);
    },
    async setPassword(id, passwordHash) {
      await sql`update accounts set password_hash = ${passwordHash} where id = ${id}`;
    },
    async getConfig(name) {
      const [r] = await sql<{ value: string }[]>`select value from app_config where name = ${name}`;
      return r?.value ?? null;
    },
    async setConfig(name, value) {
      if (value === null) await sql`delete from app_config where name = ${name}`;
      else await sql`insert into app_config (name, value) values (${name}, ${value}) on conflict (name) do update set value = excluded.value, updated_at = now()`;
    },
    async getAccountSecret(acc, name) {
      const [r] = await sql<{ value: string }[]>`select value from account_secrets where account_id = ${acc} and name = ${name}`;
      return r?.value ?? null;
    },
    async setAccountSecret(acc, name, value) {
      if (value === null) await sql`delete from account_secrets where account_id = ${acc} and name = ${name}`;
      else
        await sql`insert into account_secrets (account_id, name, value) values (${acc}, ${name}, ${value})
                  on conflict (account_id, name) do update set value = excluded.value, updated_at = now()`;
    },
    async setServerSecret(value) {
      await sql`insert into app_secret (id, value) values (1, ${value}) on conflict (id) do update set value = excluded.value`;
    },
    async listAccounts() {
      return (await sql<AccRow[]>`select * from accounts order by created_at`).map((r) => toAccount(r)!);
    },
    async getSecret() {
      await sql`insert into app_secret (id, value) values (1, ${randomSecret()}) on conflict (id) do nothing`;
      const [r] = await sql<{ value: string }[]>`select value from app_secret where id = 1`;
      return r.value;
    },
    async claimLegacy(acc) {
      // rows saved by the single-owner version have no account_id
      return sql.begin(async (tx) => {
        let moved = 0;
        for (const t of [...ORDER, "ai_jobs"]) moved += (await tx.unsafe(`update ${t} set account_id = $1 where account_id is null`, [acc])).count;
        const [{ old }] = await tx<{ old: string | null }[]>`select to_regclass('public.settings')::text as old`;
        if (old) {
          moved += (await tx.unsafe(`insert into account_settings (account_id, data) select $1, data from settings where id = 1 on conflict (account_id) do nothing`, [acc])).count;
          // only the first account inherits the old settings
          await tx.unsafe(`alter table settings rename to settings_migrated_${Date.now()}`);
        }
        return moved > 0;
      });
    },
  };
}

class Conflict extends Error {}

/** Connection string from the environment: Netlify DB sets NETLIFY_DATABASE_URL; anything else can use DATABASE_URL. */
export function databaseUrl(get: (k: string) => string | undefined): string | undefined {
  return get("NETLIFY_DATABASE_URL") || get("DATABASE_URL") || undefined;
}
