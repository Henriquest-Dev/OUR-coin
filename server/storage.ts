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

/** Persistence used by the API. Netlify Blobs in production, a JSON file in local dev. */
export interface Storage {
  /** shown in Settings so the owner knows where the data lives */
  kind: "postgres" | "netlify-blobs" | "ficheiro-local";
  readDb(): Promise<{ db: Db; etag?: string }>;
  /** Conditional write; resolves false when someone else wrote first (caller retries). */
  writeDb(db: Db, etag?: string): Promise<boolean>;
  getJob(id: string): Promise<AiJob | null>;
  setJob(job: AiJob): Promise<void>;
}

/** Read → mutate → conditional write, retried on concurrent edits. */
export async function updateDb(store: Storage, mutate: (db: Db) => void | Promise<void>): Promise<Db> {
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

/* ───────────── Netlify Blobs ───────────── */

export async function netlifyStorage(): Promise<Storage> {
  const { getStore } = await import("@netlify/blobs");
  const data = getStore({ name: "ourcoin", consistency: "strong" });
  const jobs = getStore({ name: "ourcoin-ai-jobs", consistency: "strong" });
  return {
    kind: "netlify-blobs",
    async readDb() {
      const r = await data.getWithMetadata("db", { type: "json" });
      return r ? { db: migrate(r.data as Db), etag: r.etag } : { db: emptyDb() };
    },
    async writeDb(db, etag) {
      const res = etag ? await data.setJSON("db", db, { onlyIfMatch: etag }) : await data.setJSON("db", db, { onlyIfNew: true });
      return res.modified;
    },
    async getJob(id) {
      return ((await jobs.get(id, { type: "json" })) as AiJob | null) ?? null;
    },
    async setJob(job) {
      await jobs.setJSON(job.id, job);
    },
  };
}

/* ───────────── local file (dev) ───────────── */

export async function fileStorage(dir: string): Promise<Storage> {
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  await fs.mkdir(path.join(dir, "jobs"), { recursive: true });
  const dbFile = path.join(dir, "db.json");
  let version = 0;
  return {
    kind: "ficheiro-local",
    async readDb() {
      try {
        return { db: migrate(JSON.parse(await fs.readFile(dbFile, "utf8"))), etag: String(version) };
      } catch {
        return { db: emptyDb(), etag: String(version) };
      }
    },
    async writeDb(db, etag) {
      if (etag !== undefined && etag !== String(version)) return false;
      version++;
      await fs.writeFile(dbFile, JSON.stringify(db, null, 1));
      return true;
    },
    async getJob(id) {
      try {
        return JSON.parse(await fs.readFile(path.join(dir, "jobs", `${id.replace(/[^\w-]/g, "")}.json`), "utf8"));
      } catch {
        return null;
      }
    },
    async setJob(job) {
      await fs.writeFile(path.join(dir, "jobs", `${job.id.replace(/[^\w-]/g, "")}.json`), JSON.stringify(job));
    },
  };
}

/** Fills fields added in later versions so old data keeps loading. */
function migrate(db: Db): Db {
  const base = emptyDb();
  return { ...base, ...db, settings: { ...base.settings, ...db.settings } };
}
