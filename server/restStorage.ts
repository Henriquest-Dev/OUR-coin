import type { Db } from "../shared/types.ts";
import { emptyDb } from "../shared/types.ts";
import type { Account, AccountStore, AiJob, Storage } from "./storage.ts";
import { normEmail, randomSecret } from "./storage.ts";
import { SCHEMA } from "./schema.ts";
import { ORDER, TABLES, applyData, dataOf, fromRow, stable, toRow, type TableName } from "./pgStorage.ts";

/*
 * Same tables as pgStorage, reached over HTTPS instead of a PostgreSQL connection: every call
 * is one batch of statements sent to the protected gateway function (see gateway.ts), which
 * runs them in a single transaction. Used for Supabase when only the project URL and public
 * key are available (no direct database connection from the host).
 *
 * Inside a statement, $1 is a jsonb array of parameters: ($1->>0) is the first one as text,
 * ($1->1) the second as jsonb. Every statement must return rows (DML uses `returning`).
 */

type Row = Record<string, unknown>;
export interface Stmt {
  q: string;
  p?: unknown[];
  /** the batch fails (and rolls back) as a conflict unless the statement returns exactly this many rows */
  expect?: number;
  /** plain statement(s) without parameters or results (schema upkeep) */
  run?: boolean;
}
export type Exec = (stmts: Stmt[]) => Promise<Row[][]>;

export class GatewayConflict extends Error {}

/** Transport over the Supabase REST API (PostgREST RPC). */
export function restExec(cfg: { url: string; key: string; token: string }): Exec {
  const endpoint = `${cfg.url.replace(/\/+$/, "")}/rest/v1/rpc/oc_exec`;
  return async (stmts) => {
    const r = await fetch(endpoint, {
      method: "POST",
      headers: { apikey: cfg.key, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ p_token: cfg.token, p_statements: stmts }),
    });
    const text = await r.text();
    if (!r.ok) {
      let body: { message?: string; code?: string } = {};
      try {
        body = JSON.parse(text);
      } catch {
        /* not json */
      }
      if (body.message === "ourcoin_conflict") throw new GatewayConflict();
      throw new Error(`base de dados: ${body.message ?? text.slice(0, 200)} (${r.status}${body.code ? " " + body.code : ""})`);
    }
    return JSON.parse(text) as Row[][];
  };
}

const ACC = "($1->>0)";

/** Creates/updates the tables once per server instance, then hands out the storage. */
const ready = new Map<string, Promise<void>>();
export async function restStorageReady(cfg: RestConfig): Promise<Storage> {
  const exec = restExec(cfg);
  let p = ready.get(cfg.url);
  if (!p) {
    p = exec([{ q: SCHEMA, run: true }]).then(() => undefined);
    ready.set(cfg.url, p);
    p.catch(() => ready.delete(cfg.url));
  }
  await p;
  return restStorage(exec);
}

export function restStorage(exec: Exec): Storage {
  const one = async (q: string, p: unknown[] = []) => (await exec([{ q, p }]))[0];

  function forAccount(acc: string): AccountStore {
    let snapshot: Record<TableName, Map<string, string>> | null = null;
    return {
      async readDb() {
        const [meta, settings, data, ...lists] = await exec([
          { q: `select version::text as version from account_meta where account_id = ${ACC}`, p: [acc] },
          { q: `select data from account_settings where account_id = ${ACC}`, p: [acc] },
          { q: `select data from account_data where account_id = ${ACC}`, p: [acc] },
          ...ORDER.map((t) => ({ q: `select * from ${t} where account_id = ${ACC} order by created_at, id`, p: [acc] })),
        ]);
        const db = emptyDb();
        if (settings[0]) db.settings = { ...db.settings, ...(settings[0].data as Db["settings"]) };
        applyData(db, data[0]?.data);
        snapshot = {} as Record<TableName, Map<string, string>>;
        ORDER.forEach((t, i) => {
          const objs = lists[i].map((r) => fromRow(t, r));
          (db as unknown as Record<string, Row[]>)[TABLES[t].key] = objs;
          snapshot![t] = new Map(objs.map((o) => [String(o.id), stable(toRow(t, o))]));
        });
        return { db, etag: (meta[0]?.version as string | undefined) ?? "0" };
      },

      async writeDb(db, etag) {
        const before = snapshot;
        const next = {} as Record<TableName, Map<string, Row>>;
        for (const t of ORDER) next[t] = new Map(((db as unknown as Record<string, Row[]>)[TABLES[t].key] ?? []).map((o) => [String(o.id), toRow(t, o)]));

        const stmts: Stmt[] = [
          { q: `insert into account_meta (account_id, version) values (${ACC}, 0) on conflict (account_id) do nothing returning 1`, p: [acc] },
          { q: `update account_meta set version = version + 1 where account_id = ${ACC} and version = ($1->>1)::bigint returning version`, p: [acc, etag ?? "0"], expect: 1 },
          {
            q: `insert into account_settings (account_id, data) values (${ACC}, $1->1) on conflict (account_id) do update set data = excluded.data returning 1`,
            p: [acc, db.settings],
          },
          {
            q: `insert into account_data (account_id, data) values (${ACC}, $1->1) on conflict (account_id) do update set data = excluded.data returning 1`,
            p: [acc, dataOf(db)],
          },
        ];
        for (const t of [...ORDER].reverse()) {
          const gone = [...(before?.[t]?.keys() ?? [])].filter((id) => !next[t].has(id));
          if (gone.length)
            stmts.push({ q: `delete from ${t} where account_id = ${ACC} and id in (select jsonb_array_elements_text($1->1)) returning id`, p: [acc, gone] });
        }
        for (const t of ORDER) {
          const changed = [...next[t].values()].filter((r) => before?.[t]?.get(String(r.id)) !== stable(r)).map((r) => ({ ...r, account_id: acc }));
          if (!changed.length) continue;
          const cols = ["account_id", ...Object.values(TABLES[t].cols), "extra"];
          const update = cols.filter((c) => c !== "id" && c !== "account_id").map((c) => `${c} = excluded.${c}`).join(", ");
          stmts.push({
            q: `insert into ${t} (${cols.join(", ")}) select ${cols.join(", ")} from jsonb_populate_recordset(null::${t}, $1->0)
                on conflict (id) do update set ${update} where ${t}.account_id = excluded.account_id returning id`,
            p: [changed],
          });
        }
        try {
          await exec(stmts);
          return true;
        } catch (e) {
          if (e instanceof GatewayConflict) return false;
          throw e;
        }
      },

      async getJob(id) {
        const [r] = await one(`select * from ai_jobs where id = ($1->>0) and account_id = ($1->>1)`, [id, acc]);
        return r
          ? {
              id: r.id as string,
              status: r.status as AiJob["status"],
              request: r.request ?? undefined,
              result: r.result ?? undefined,
              error: (r.error as string | null) ?? undefined,
              createdAt: new Date(r.created_at as string).toISOString(),
            }
          : null;
      },

      async listChats() {
        const rows = await one(
          `select id, title, created_at, updated_at, jsonb_array_length(messages) as count from chats where account_id = ${ACC} order by updated_at desc limit 200`,
          [acc],
        );
        return rows.map((r) => ({ id: r.id as string, title: r.title as string, createdAt: new Date(r.created_at as string).toISOString(), updatedAt: new Date(r.updated_at as string).toISOString(), count: Number(r.count) }));
      },
      async getChat(id) {
        const [r] = await one(`select * from chats where id = ($1->>0) and account_id = ($1->>1)`, [id, acc]);
        return r
          ? { id: r.id as string, title: r.title as string, messages: r.messages as unknown[], tools: r.tools as Record<string, string>, createdAt: new Date(r.created_at as string).toISOString(), updatedAt: new Date(r.updated_at as string).toISOString() }
          : null;
      },
      async putChat(c) {
        await one(
          `insert into chats (id, account_id, title, messages, tools, created_at, updated_at)
           values ($1->>0, $1->>1, $1->>2, $1->3, $1->4, ($1->>5)::timestamptz, ($1->>6)::timestamptz)
           on conflict (id) do update set title = excluded.title, messages = excluded.messages, tools = excluded.tools, updated_at = excluded.updated_at
           where chats.account_id = excluded.account_id returning 1`,
          [c.id, acc, c.title, c.messages, c.tools, c.createdAt, c.updatedAt],
        );
      },
      async deleteChat(id) {
        await one(`delete from chats where id = ($1->>0) and account_id = ($1->>1) returning 1`, [id, acc]);
      },

      async setJob(job) {
        const stmts: Stmt[] = [
          {
            q: `insert into ai_jobs (id, account_id, status, request, result, error, created_at)
                values ($1->>0, $1->>1, $1->>2, $1->3, $1->4, $1->>5, ($1->>6)::timestamptz)
                on conflict (id) do update set status = excluded.status, request = excluded.request, result = excluded.result, error = excluded.error
                where ai_jobs.account_id = excluded.account_id returning 1`,
            p: [job.id, acc, job.status, job.request ?? null, job.result ?? null, job.error ?? null, job.createdAt],
          },
        ];
        if (job.status !== "pendente") stmts.push({ q: `delete from ai_jobs where created_at < now() - interval '1 day' returning 1` });
        await exec(stmts);
      },
    };
  }

  const toAccount = (r: Row | undefined): Account | null =>
    r ? { id: r.id as string, email: r.email as string, name: r.name as string, passwordHash: r.password_hash as string, createdAt: new Date(r.created_at as string).toISOString() } : null;

  return {
    kind: "postgres",
    forAccount,
    async createAccount(a) {
      const r = await one(`insert into accounts (id, email, name, password_hash) values ($1->>0, $1->>1, $1->>2, $1->>3) on conflict (email) do nothing returning id`, [
        a.id,
        normEmail(a.email),
        a.name,
        a.passwordHash,
      ]);
      return r.length === 1;
    },
    async findAccountByEmail(email) {
      return toAccount((await one(`select * from accounts where email = ($1->>0)`, [normEmail(email)]))[0]);
    },
    async getAccount(id) {
      return toAccount((await one(`select * from accounts where id = ($1->>0)`, [id]))[0]);
    },
    async setPassword(id, passwordHash) {
      await one(`update accounts set password_hash = ($1->>1) where id = ($1->>0) returning 1`, [id, passwordHash]);
    },
    async getConfig(name) {
      return ((await one(`select value from app_config where name = ($1->>0)`, [name]))[0]?.value as string | undefined) ?? null;
    },
    async setConfig(name, value) {
      if (value === null) await one(`delete from app_config where name = ($1->>0) returning 1`, [name]);
      else
        await one(`insert into app_config (name, value) values ($1->>0, $1->>1) on conflict (name) do update set value = excluded.value, updated_at = now() returning 1`, [name, value]);
    },
    async getAccountSecret(acc, name) {
      return ((await one(`select value from account_secrets where account_id = ($1->>0) and name = ($1->>1)`, [acc, name]))[0]?.value as string | undefined) ?? null;
    },
    async setAccountSecret(acc, name, value) {
      if (value === null) await one(`delete from account_secrets where account_id = ($1->>0) and name = ($1->>1) returning 1`, [acc, name]);
      else
        await one(
          `insert into account_secrets (account_id, name, value) values ($1->>0, $1->>1, $1->>2)
           on conflict (account_id, name) do update set value = excluded.value, updated_at = now() returning 1`,
          [acc, name, value],
        );
    },
    async setServerSecret(value) {
      await one(`insert into app_secret (id, value) values (1, $1->>0) on conflict (id) do update set value = excluded.value returning 1`, [value]);
    },
    async listAccounts() {
      return (await one(`select * from accounts order by created_at`)).map((r) => toAccount(r)!);
    },
    async getSecret() {
      const [, rows] = await exec([
        { q: `insert into app_secret (id, value) values (1, $1->>0) on conflict (id) do nothing returning 1`, p: [randomSecret()] },
        { q: `select value from app_secret where id = 1` },
      ]);
      return rows[0].value as string;
    },
    async claimLegacy(acc) {
      // rows from the single-owner version have no account_id
      const res = await exec([...ORDER, "ai_jobs"].map((t) => ({ q: `update ${t} set account_id = ${ACC} where account_id is null returning 1`, p: [acc] })));
      return res.some((r) => r.length > 0);
    },
  };
}

/** Supabase settings as saved by /api/setup. */
export interface RestConfig {
  url: string;
  key: string;
  token: string;
}
