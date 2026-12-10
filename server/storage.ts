import type { Db } from "../shared/types.ts";
import { emptyDb } from "../shared/types.ts";

export interface AiJob {
  id: string;
  status: "pendente" | "pronto" | "erro";
  createdAt: string;
  /** request payload kept until the worker picks it up */
  request?: unknown;
  result?: unknown;
  error?: string;
}

export interface Account {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  createdAt: string;
}

/** A saved conversation with the assistant. */
export interface Chat {
  id: string;
  title: string;
  messages: unknown[];
  /** outcome of each proposal card (tool call id → text shown to the model) */
  tools: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}
export type ChatMeta = Pick<Chat, "id" | "title" | "createdAt" | "updatedAt"> & { count: number };
export const chatMeta = (c: Chat): ChatMeta => ({ id: c.id, title: c.title, createdAt: c.createdAt, updatedAt: c.updatedAt, count: c.messages.length });

/** One account's business data. */
export interface AccountStore {
  readDb(): Promise<{ db: Db; etag?: string }>;
  /** Conditional write; resolves false when someone else wrote first (caller retries). */
  writeDb(db: Db, etag?: string): Promise<boolean>;
  getJob(id: string): Promise<AiJob | null>;
  setJob(job: AiJob): Promise<void>;
  /** newest first */
  listChats(): Promise<ChatMeta[]>;
  getChat(id: string): Promise<Chat | null>;
  putChat(chat: Chat): Promise<void>;
  deleteChat(id: string): Promise<void>;
}

/** Persistence used by the API: PostgreSQL, Netlify Blobs, or a JSON folder in local dev. */
export interface Storage {
  /** shown in Settings so the owner knows where the data lives */
  kind: "postgres" | "netlify-blobs" | "ficheiro-local";
  forAccount(accountId: string): AccountStore;
  /** Creates the account; resolves false when the email is already taken. */
  createAccount(a: Account): Promise<boolean>;
  findAccountByEmail(email: string): Promise<Account | null>;
  getAccount(id: string): Promise<Account | null>;
  setPassword(id: string, passwordHash: string): Promise<void>;
  /** Moves data saved before accounts existed (single-owner version) into this account. Returns true if anything moved. */
  claimLegacy(accountId: string): Promise<boolean>;
  /** Server secret used to sign sessions when SESSION_SECRET isn't set: created once, then reused. */
  getSecret(): Promise<string>;
  /** Overwrites the server secret (used when moving data to another storage). */
  setServerSecret(value: string): Promise<void>;
  listAccounts(): Promise<Account[]>;
  /** Encrypted per-account secrets (e.g. the OpenRouter API key). Values are stored as given (already encrypted). */
  getAccountSecret(accountId: string, name: string): Promise<string | null>;
  /** Site-wide settings shared by every account (values for secrets are stored already encrypted). */
  getConfig(name: string): Promise<string | null>;
  setConfig(name: string, value: string | null): Promise<void>;
  setAccountSecret(accountId: string, name: string, value: string | null): Promise<void>;
}

export function randomSecret(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Read → mutate → conditional write, retried on concurrent edits. */
export async function updateDb(store: AccountStore, mutate: (db: Db) => void | Promise<void>): Promise<Db> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { db, etag } = await store.readDb();
    await mutate(db);
    db.updatedAt = new Date().toISOString();
    if (await store.writeDb(db, etag)) return db;
  }
  throw new HttpError(409, "Os dados foram alterados ao mesmo tempo noutro dispositivo. Tente outra vez.");
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const normEmail = (e: string) => e.trim().toLowerCase();

/* ───────────── Netlify Blobs ───────────── */

export async function netlifyStorage(): Promise<Storage> {
  const { getStore } = await import("@netlify/blobs");
  const data = getStore({ name: "ourcoin", consistency: "strong" });
  const jobs = getStore({ name: "ourcoin-ai-jobs", consistency: "strong" });
  const accounts = getStore({ name: "ourcoin-accounts", consistency: "strong" });
  const chats = getStore({ name: "ourcoin-chats", consistency: "strong" });
  const emailKey = (e: string) => `email/${encodeURIComponent(normEmail(e))}`;
  const getAccount = async (id: string) => ((await accounts.get(`acc/${id}`, { type: "json" })) as Account | null) ?? null;

  return {
    kind: "netlify-blobs",
    forAccount(acc) {
      const key = `db/${acc}`;
      return {
        async readDb() {
          const r = await data.getWithMetadata(key, { type: "json" });
          return r ? { db: migrate(r.data as Db), etag: r.etag } : { db: emptyDb() };
        },
        async writeDb(db, etag) {
          const res = etag ? await data.setJSON(key, db, { onlyIfMatch: etag }) : await data.setJSON(key, db, { onlyIfNew: true });
          return res.modified;
        },
        async getJob(id) {
          return ((await jobs.get(`${acc}/${id}`, { type: "json" })) as AiJob | null) ?? null;
        },
        async setJob(job) {
          await jobs.setJSON(`${acc}/${job.id}`, job);
        },
        async listChats() {
          const index = ((await chats.get(`${acc}/index`, { type: "json" })) as ChatMeta[] | null) ?? [];
          return index.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        },
        async getChat(id) {
          return ((await chats.get(`${acc}/c/${id}`, { type: "json" })) as Chat | null) ?? null;
        },
        async putChat(chat) {
          await chats.setJSON(`${acc}/c/${chat.id}`, chat);
          const index = ((await chats.get(`${acc}/index`, { type: "json" })) as ChatMeta[] | null) ?? [];
          await chats.setJSON(`${acc}/index`, [chatMeta(chat), ...index.filter((x) => x.id !== chat.id)]);
        },
        async deleteChat(id) {
          await chats.delete(`${acc}/c/${id}`);
          const index = ((await chats.get(`${acc}/index`, { type: "json" })) as ChatMeta[] | null) ?? [];
          await chats.setJSON(`${acc}/index`, index.filter((x) => x.id !== id));
        },
      };
    },
    async createAccount(a) {
      const res = await accounts.setJSON(emailKey(a.email), { id: a.id }, { onlyIfNew: true });
      if (!res.modified) return false;
      await accounts.setJSON(`acc/${a.id}`, { ...a, email: normEmail(a.email) });
      return true;
    },
    async findAccountByEmail(email) {
      const ref = (await accounts.get(emailKey(email), { type: "json" })) as { id: string } | null;
      return ref ? getAccount(ref.id) : null;
    },
    getAccount,
    async setPassword(id, passwordHash) {
      const a = await getAccount(id);
      if (a) await accounts.setJSON(`acc/${id}`, { ...a, passwordHash });
    },
    async getConfig(name) {
      return ((await accounts.get(`config/${name}`, { type: "text" })) as string | null) ?? null;
    },
    async setConfig(name, value) {
      if (value === null) await accounts.delete(`config/${name}`);
      else await accounts.set(`config/${name}`, value);
    },
    async getAccountSecret(acc, name) {
      return ((await accounts.get(`secret/${acc}/${name}`, { type: "text" })) as string | null) ?? null;
    },
    async setAccountSecret(acc, name, value) {
      if (value === null) await accounts.delete(`secret/${acc}/${name}`);
      else await accounts.set(`secret/${acc}/${name}`, value);
    },
    async setServerSecret(value) {
      await accounts.set("server-secret", value);
    },
    async listAccounts() {
      const { blobs } = await accounts.list({ prefix: "acc/" });
      const out: Account[] = [];
      for (const b of blobs) {
        const a = (await accounts.get(b.key, { type: "json" })) as Account | null;
        if (a) out.push(a);
      }
      return out;
    },
    async getSecret() {
      await accounts.set("server-secret", randomSecret(), { onlyIfNew: true });
      return (await accounts.get("server-secret", { type: "text" })) as string;
    },
    async claimLegacy(acc) {
      const legacy = await data.get("db", { type: "json" });
      if (!legacy) return false;
      const res = await data.setJSON(`db/${acc}`, legacy, { onlyIfNew: true });
      if (res.modified) await data.delete("db");
      return res.modified;
    },
  };
}

/* ───────────── local folder (dev) ───────────── */

export async function fileStorage(dir: string): Promise<Storage> {
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  await fs.mkdir(path.join(dir, "accounts"), { recursive: true });
  await fs.mkdir(path.join(dir, "jobs"), { recursive: true });
  await fs.mkdir(path.join(dir, "chats"), { recursive: true });
  const safe = (s: string) => s.replace(/[^\w-]/g, "");
  const usersFile = path.join(dir, "accounts.json");
  const versions = new Map<string, number>();
  const readUsers = async (): Promise<Account[]> => {
    try {
      return JSON.parse(await fs.readFile(usersFile, "utf8"));
    } catch {
      return [];
    }
  };
  const writeUsers = (u: Account[]) => fs.writeFile(usersFile, JSON.stringify(u, null, 1));

  return {
    kind: "ficheiro-local",
    forAccount(acc) {
      const dbFile = path.join(dir, "accounts", `${safe(acc)}.json`);
      const v = () => String(versions.get(acc) ?? 0);
      return {
        async readDb() {
          try {
            return { db: migrate(JSON.parse(await fs.readFile(dbFile, "utf8"))), etag: v() };
          } catch {
            return { db: emptyDb(), etag: v() };
          }
        },
        async writeDb(db, etag) {
          if (etag !== undefined && etag !== v()) return false;
          versions.set(acc, (versions.get(acc) ?? 0) + 1);
          await fs.writeFile(dbFile, JSON.stringify(db, null, 1));
          return true;
        },
        async getJob(id) {
          try {
            return JSON.parse(await fs.readFile(path.join(dir, "jobs", `${safe(acc)}-${safe(id)}.json`), "utf8"));
          } catch {
            return null;
          }
        },
        async setJob(job) {
          await fs.writeFile(path.join(dir, "jobs", `${safe(acc)}-${safe(job.id)}.json`), JSON.stringify(job));
        },
        async listChats() {
          const names = (await fs.readdir(path.join(dir, "chats"))).filter((n) => n.startsWith(`${safe(acc)}--`));
          const out: ChatMeta[] = [];
          for (const n of names) out.push(chatMeta(JSON.parse(await fs.readFile(path.join(dir, "chats", n), "utf8"))));
          return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        },
        async getChat(id) {
          try {
            return JSON.parse(await fs.readFile(path.join(dir, "chats", `${safe(acc)}--${safe(id)}.json`), "utf8"));
          } catch {
            return null;
          }
        },
        async putChat(chat) {
          await fs.writeFile(path.join(dir, "chats", `${safe(acc)}--${safe(chat.id)}.json`), JSON.stringify(chat));
        },
        async deleteChat(id) {
          await fs.rm(path.join(dir, "chats", `${safe(acc)}--${safe(id)}.json`), { force: true });
        },
      };
    },
    async createAccount(a) {
      const users = await readUsers();
      if (users.some((u) => u.email === normEmail(a.email))) return false;
      users.push({ ...a, email: normEmail(a.email) });
      await writeUsers(users);
      return true;
    },
    async findAccountByEmail(email) {
      return (await readUsers()).find((u) => u.email === normEmail(email)) ?? null;
    },
    async getAccount(id) {
      return (await readUsers()).find((u) => u.id === id) ?? null;
    },
    async setPassword(id, passwordHash) {
      const users = await readUsers();
      const u = users.find((x) => x.id === id);
      if (u) {
        u.passwordHash = passwordHash;
        await writeUsers(users);
      }
    },
    async getConfig(name) {
      try {
        return (JSON.parse(await fs.readFile(path.join(dir, "config.json"), "utf8")) as Record<string, string>)[name] ?? null;
      } catch {
        return null;
      }
    },
    async setConfig(name, value) {
      const f = path.join(dir, "config.json");
      let all: Record<string, string> = {};
      try {
        all = JSON.parse(await fs.readFile(f, "utf8"));
      } catch {
        /* first value */
      }
      if (value === null) delete all[name];
      else all[name] = value;
      await fs.writeFile(f, JSON.stringify(all, null, 1));
    },
    async getAccountSecret(acc, name) {
      try {
        return (JSON.parse(await fs.readFile(path.join(dir, "secrets.json"), "utf8")) as Record<string, string>)[`${acc}/${name}`] ?? null;
      } catch {
        return null;
      }
    },
    async setAccountSecret(acc, name, value) {
      const f = path.join(dir, "secrets.json");
      let all: Record<string, string> = {};
      try {
        all = JSON.parse(await fs.readFile(f, "utf8"));
      } catch {
        /* first secret */
      }
      if (value === null) delete all[`${acc}/${name}`];
      else all[`${acc}/${name}`] = value;
      await fs.writeFile(f, JSON.stringify(all, null, 1));
    },
    async setServerSecret(value) {
      await fs.writeFile(path.join(dir, "secret"), value);
    },
    async listAccounts() {
      return readUsers();
    },
    async getSecret() {
      const f = path.join(dir, "secret");
      try {
        return (await fs.readFile(f, "utf8")).trim();
      } catch {
        const s = randomSecret();
        await fs.writeFile(f, s, { flag: "wx" }).catch(() => {});
        return (await fs.readFile(f, "utf8")).trim();
      }
    },
    async claimLegacy(acc) {
      const legacy = path.join(dir, "db.json");
      const target = path.join(dir, "accounts", `${safe(acc)}.json`);
      try {
        await fs.access(legacy);
      } catch {
        return false;
      }
      try {
        await fs.access(target);
        return false;
      } catch {
        await fs.rename(legacy, target);
        return true;
      }
    },
  };
}

/** Fills fields added in later versions so old data keeps loading. */
export function migrate(db: Db): Db {
  const base = emptyDb();
  return { ...base, ...db, settings: { ...base.settings, ...db.settings }, shop: { ...base.shop, ...(db.shop ?? {}) }, debts: Array.isArray(db.debts) ? db.debts : [] };
}
