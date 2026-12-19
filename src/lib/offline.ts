/**
 * Offline: the last data seen is kept on the phone, and changes made without network are applied
 * here first (same rules as the server) and queued, then sent in order when the network is back.
 */
import type { Db } from "../../shared/types.ts";
import type { User } from "./api.ts";

const CACHE = "ourcoin.cache";
const QUEUE = "ourcoin.queue";

export interface Cached {
  db: Db;
  user: User;
  ai: boolean;
  storage: string;
  voice: { tts: boolean; stt: boolean };
  at: string;
}

export interface Pending {
  op: string;
  data: unknown;
  /** ids this change created on the phone, so the server uses the same ones */
  ids: string[];
  at: string;
}

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function write(key: string, value: unknown): boolean {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    /* storage full or blocked: the app still works online */
    return false;
  }
}

let askedPersist = false;
/** ask the browser not to clear the app's data when the phone is short of space (Android does) */
function keepStored() {
  if (askedPersist) return;
  askedPersist = true;
  try {
    void navigator.storage?.persist?.().catch(() => {});
  } catch {
    /* not supported */
  }
}

/** sign that the copy on this phone could not be written (storage full or blocked) */
export const NO_COPY = "ourcoin:no-offline-copy";

export const offline = {
  load: () => read<Cached>(CACHE),
  save: (c: Cached) => {
    const ok = write(CACHE, c);
    if (ok) keepStored();
    return ok;
  },
  queue: (userId: string): Pending[] => {
    const q = read<{ userId: string; items: Pending[] }>(QUEUE);
    return q && q.userId === userId && Array.isArray(q.items) ? q.items : [];
  },
  setQueue: (userId: string, items: Pending[]) => write(QUEUE, items.length ? { userId, items } : null),
  /** changes waiting for another account (someone else signed in on this phone) are never sent */
  ownerOfQueue: () => read<{ userId: string }>(QUEUE)?.userId,
  /** forget the copy of the data; changes not yet sent stay, and go only to the same account */
  clearCopy: () => write(CACHE, null),
};

export const isOnline = () => (typeof navigator === "undefined" ? true : navigator.onLine !== false);
