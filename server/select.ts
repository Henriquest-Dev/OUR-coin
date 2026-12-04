import type { Storage } from "./storage.ts";
import { netlifyStorage } from "./storage.ts";
import { databaseUrl, pgStorage } from "./pgStorage.ts";
import { decryptSecret } from "./auth.ts";

let cached: { at: number; store: Storage } | null = null;

/** Forget the cached choice (after /api/setup changes the database). */
export function resetStorageCache() {
  cached = null;
}

/**
 * Picks where the data lives:
 *  - PostgreSQL when NETLIFY_DATABASE_URL / DATABASE_URL is set in the environment;
 *  - otherwise PostgreSQL if a database was connected through /api/setup (its URL is kept
 *    encrypted in Netlify Blobs);
 *  - otherwise Netlify Blobs, which needs no setup.
 */
export async function storageFromEnv(get: (k: string) => string | undefined): Promise<Storage> {
  const url = databaseUrl(get);
  if (url) return pgStorage(url);
  if (cached && Date.now() - cached.at < 60_000) return cached.store;
  const blobs = await netlifyStorage();
  let store: Storage = blobs;
  const saved = await blobs.getConfig("database_url");
  if (saved) {
    const plain = await decryptSecret(saved, get("SESSION_SECRET") && get("SESSION_SECRET")!.length >= 16 ? get("SESSION_SECRET")! : await blobs.getSecret());
    if (plain) store = await pgStorage(plain);
  }
  cached = { at: Date.now(), store };
  return store;
}

export async function blobsStorage(): Promise<Storage> {
  return netlifyStorage();
}
