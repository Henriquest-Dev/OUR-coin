/*
 * Choices that belong to this phone, not to the account: bigger text and the PIN that locks the
 * app when it is opened. Kept in this browser's storage only.
 */
const BIG = "ourcoin.bigText";
const PIN = "ourcoin.pin";
const UNLOCKED = "ourcoin.unlocked";

function get(k: string, store: Storage | undefined = globalThis.localStorage) {
  try {
    return store?.getItem(k) ?? null;
  } catch {
    return null;
  }
}
function set(k: string, v: string | null, store: Storage | undefined = globalThis.localStorage) {
  try {
    if (v === null) store?.removeItem(k);
    else store?.setItem(k, v);
  } catch {
    /* blocked storage: the choice lasts until the page closes */
  }
}

export const bigText = {
  get: () => get(BIG) === "1",
  set: (on: boolean) => {
    set(BIG, on ? "1" : null);
    applyBigText();
  },
};

/** bigger letters everywhere: the whole layout is in rem, so the root size scales it */
export function applyBigText() {
  if (typeof document !== "undefined") document.documentElement.style.fontSize = bigText.get() ? "112.5%" : "";
}

async function hash(pin: string, salt: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${pin}`));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const pinLock = {
  on: () => !!get(PIN),
  set: async (pin: string | null) => {
    if (!pin) {
      set(PIN, null);
      return;
    }
    const salt = crypto.randomUUID();
    set(PIN, `${salt}.${await hash(pin, salt)}`);
    pinLock.unlock();
  },
  check: async (pin: string) => {
    const v = get(PIN);
    if (!v) return true;
    const [salt, h] = v.split(".");
    return (await hash(pin, salt)) === h;
  },
  /** unlocked for this visit; locks again after 5 minutes away from the app */
  unlocked: () => {
    const t = Number(get(UNLOCKED, globalThis.sessionStorage));
    return !!t && Date.now() - t < 5 * 60_000;
  },
  unlock: () => set(UNLOCKED, String(Date.now()), globalThis.sessionStorage),
  touch: () => {
    if (pinLock.unlocked()) pinLock.unlock();
  },
};
