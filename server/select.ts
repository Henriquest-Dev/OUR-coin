import type { Storage } from "./storage.ts";
import { netlifyStorage } from "./storage.ts";
import { databaseUrl, pgStorage } from "./pgStorage.ts";

/**
 * Picks where the data lives:
 *  - PostgreSQL when NETLIFY_DATABASE_URL (Netlify DB) or DATABASE_URL (Supabase, Neon, …) is set;
 *  - otherwise Netlify Blobs, which needs no setup.
 */
export async function storageFromEnv(get: (k: string) => string | undefined): Promise<Storage> {
  const url = databaseUrl(get);
  return url ? pgStorage(url) : netlifyStorage();
}
