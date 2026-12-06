import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Db } from "../../shared/types.ts";
import { buildPortfolio, kpis, mission, type Kpis, type Mission, type Portfolio } from "../../shared/finance.ts";
import { applyMutation, lastIds, type MutationInput, type MutationOp } from "../../server/mutations.ts";
import { walletViews } from "../../shared/money.ts";
import { formatMT } from "../../shared/format.ts";
import { api, ApiError, type User } from "./api.ts";
import { NO_COPY, isOnline, offline, type Pending } from "./offline.ts";

interface Toast {
  id: number;
  kind: "ok" | "erro";
  text: string;
  /** what changed in the wallets ("e-Mola 110 → 50 MT") */
  detail?: string;
  action?: { label: string; run: () => void };
}

/** "e-Mola: 110 MT → 50 MT" for every wallet a change moved */
function walletEffect(before: Db, after: Db): string | undefined {
  const was = new Map(walletViews(before, "").map((v) => [v.wallet.id, v.balance]));
  const lines = walletViews(after, "")
    .filter((v) => !v.wallet.archived && was.has(v.wallet.id) && was.get(v.wallet.id) !== v.balance)
    .map((v) => `${v.wallet.name}: ${formatMT(was.get(v.wallet.id)!)} → ${formatMT(v.balance)}`);
  return lines.length ? lines.join(" · ") : undefined;
}

interface DataCtx {
  db: Db;
  pf: Portfolio;
  k: Kpis;
  m: Mission;
  user: User;
  aiEnabled: boolean;
  voice: { tts: boolean; stt: boolean };
  storage: string;
  mutate: <O extends MutationOp>(op: O, data: MutationInput<O>, okText?: string) => Promise<string | undefined>;
  refresh: () => Promise<void>;
  toast: (text: string, kind?: Toast["kind"], extra?: Pick<Toast, "detail" | "action">) => void;
  /** no network right now: the app runs on the copy kept on the phone */
  offline: boolean;
  /** changes saved on the phone that the server has not got yet */
  pending: number;
}

const Ctx = createContext<DataCtx | null>(null);

export function useData(): DataCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useData outside DataProvider");
  return c;
}

export function DataProvider({ children, fallback }: { children: ReactNode; fallback: (state: { error?: string; retry: () => void }) => ReactNode }) {
  const [db, setDb] = useState<Db | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [aiEnabled, setAi] = useState(false);
  const [storage, setStorage] = useState("");
  const [voice, setVoice] = useState({ tts: false, stt: false });
  const [error, setError] = useState<string>();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [tick, setTick] = useState(0);

  const toast = useCallback<DataCtx["toast"]>((text, kind = "ok", extra) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, kind, text, ...extra }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "erro" ? 5000 : extra?.action ? 6000 : extra?.detail ? 4000 : 2600);
  }, []);
  const dismiss = (id: number) => setToasts((t) => t.filter((x) => x.id !== id));

  const [isOff, setOff] = useState(!isOnline());
  const [pending, setPending] = useState(0);
  // the latest data and who it belongs to, for code that runs outside a render
  const cur = useRef<{ db: Db | null; userId: string | null }>({ db: null, userId: null });
  const syncing = useRef(false);

  const keep = useCallback((next: Db, u?: User) => {
    cur.current.db = next;
    setDb(next);
    const prev = offline.load();
    const usr = u ?? prev?.user;
    if (usr) offline.save({ db: next, user: usr, ai: prev?.ai ?? false, storage: prev?.storage ?? "", voice: prev?.voice ?? { tts: false, stt: false }, at: new Date().toISOString() });
  }, []);

  /** sends the changes saved on the phone, oldest first; stops at the first network failure */
  const sync = useCallback(async (): Promise<boolean> => {
    const uid = cur.current.userId;
    if (!uid || syncing.current) return false;
    let items = offline.queue(uid);
    if (!items.length) return true;
    syncing.current = true;
    let sent = 0;
    let last: Db | null = null;
    try {
      while (items.length) {
        const [it, ...rest] = items;
        try {
          last = (await api.mutate(it.op as MutationOp, it.data as never, it.ids)).db;
          sent++;
        } catch (e) {
          if (e instanceof ApiError && e.status === 0) return false; // still no network: try later
          if (e instanceof ApiError && e.status === 401) return false;
          toast(`Uma alteração feita sem rede não foi aceite: ${(e as Error).message}`, "erro");
        }
        items = rest;
        offline.setQueue(uid, items);
        setPending(items.length);
      }
      return true;
    } finally {
      syncing.current = false;
      // only take the server's copy once nothing is left waiting, or the phone's changes would vanish
      if (last && !items.length) keep(last);
      if (sent) toast(sent === 1 ? "Enviado: 1 alteração feita sem rede ✓" : `Enviado: ${sent} alterações feitas sem rede ✓`);
    }
  }, [keep, toast]);

  const refresh = useCallback(async () => {
    try {
      setError(undefined);
      const r = await api.db();
      setOff(false);
      cur.current.userId = r.user.id;
      // someone else's data on this phone: drop it
      const owner = offline.ownerOfQueue();
      if (owner && owner !== r.user.id) offline.setQueue(owner, []);
      setAi(r.ai);
      setUser(r.user);
      setStorage(r.storage);
      setVoice(r.voice ?? { tts: false, stt: false });
      const q = offline.queue(r.user.id);
      setPending(q.length);
      const local = offline.load();
      if (q.length) {
        // what the phone did offline is sent first; until then the phone's copy is what counts
        const mine = local?.user.id === r.user.id ? local.db : r.db;
        cur.current.db = mine;
        setDb(mine);
        await sync();
        return;
      }
      offline.save({ db: r.db, user: r.user, ai: r.ai, storage: r.storage, voice: r.voice ?? { tts: false, stt: false }, at: new Date().toISOString() });
      cur.current.db = r.db;
      setDb(r.db);
    } catch (e) {
      const c = offline.load();
      if (e instanceof ApiError && e.status === 0 && c) {
        // no network: open with the copy kept on the phone, plus what was done offline
        setOff(true);
        cur.current.userId = c.user.id;
        cur.current.db = c.db;
        setDb(c.db);
        setUser(c.user);
        setAi(c.ai);
        setStorage(c.storage);
        setVoice(c.voice);
        setPending(offline.queue(c.user.id).length);
        return;
      }
      // no network and no copy on this phone yet: say why, and open by itself when the network is back
      setError(e instanceof ApiError && e.status === 0 ? NO_COPY : (e as Error).message);
    }
  }, [sync]);

  useEffect(() => {
    void refresh();
    // keep "today" fresh if the app stays open past midnight, and pick up edits from other devices
    const onFocus = () => {
      setTick((t) => t + 1);
      void refresh();
    };
    const goOff = () => setOff(true);
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onFocus);
    window.addEventListener("offline", goOff);
    // while changes wait, keep trying every 20 s (the "online" event is not reliable on every phone)
    const iv = window.setInterval(() => {
      if (cur.current.userId && offline.queue(cur.current.userId).length) void refresh();
    }, 20_000);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onFocus);
      window.removeEventListener("offline", goOff);
      window.clearInterval(iv);
    };
  }, [refresh]);

  const mutate = useCallback<DataCtx["mutate"]>(
    async (op, data, okText) => {
      const before = cur.current.db;
      const uid = cur.current.userId;
      const done = (next: Db, id: string | undefined, saved: boolean) => {
        if (okText) {
          const detail = before ? walletEffect(before, next) : undefined;
          // a new movement can be taken back straight from the message
          const undo = op === "txn.upsert" && !(data as { id?: string }).id && id ? { label: "Desfazer", run: () => void mutateRef.current?.("txn.delete", { id }, "Desfeito ✓").catch(() => {}) } : undefined;
          toast(saved ? okText : `${okText} · guardado no telefone, envia quando houver rede`, "ok", { detail, action: undo });
        }
        return id;
      };
      const local = () => {
        if (!before || !uid) throw new ApiError(0, "Sem ligação à internet. Verifique a rede e tente outra vez.");
        const next = structuredClone(before);
        const id = applyMutation(next, op, data); // same rules as the server: a bad change is refused here too
        const items: Pending[] = [...offline.queue(uid), { op, data, ids: lastIds(), at: new Date().toISOString() }];
        offline.setQueue(uid, items);
        setPending(items.length);
        setOff(true);
        keep(next);
        return done(next, id, false);
      };
      try {
        // offline, or older changes still waiting: save here, in order
        if (!isOnline() || (uid && offline.queue(uid).length)) return local();
        const r = await api.mutate(op, data);
        keep(r.db);
        return done(r.db, r.id, true);
      } catch (e) {
        if (e instanceof ApiError && e.status === 0 && op !== "db.import") {
          try {
            return local();
          } catch (e2) {
            toast((e2 as Error).message || "Não foi possível guardar.", "erro");
            throw e2;
          }
        }
        toast(e instanceof ApiError || (e as { status?: number }).status ? (e as Error).message : "Não foi possível guardar.", "erro");
        throw e;
      }
    },
    [toast, keep],
  );
  const mutateRef = useRef<DataCtx["mutate"] | null>(null);
  mutateRef.current = mutate;

  const value = useMemo(() => {
    if (!db || !user) return null;
    const pf = buildPortfolio(db);
    return { db, pf, k: kpis(db, pf), m: mission(db, pf), user, aiEnabled, voice, storage, mutate, refresh, toast, offline: isOff, pending };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, user, aiEnabled, voice, storage, mutate, refresh, toast, tick, isOff, pending]);

  return (
    <>
      {value ? <Ctx.Provider value={value}>{children}</Ctx.Provider> : fallback({ error, retry: refresh })}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[100] flex flex-col items-center gap-2 px-4" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`animate-pop pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold text-white shadow-lg ${
              t.kind === "ok" ? "border-leaf-dark bg-leaf" : "border-coral-dark bg-coral"
            }`}
          >
            <span className="min-w-0">
              {t.text}
              {t.detail && <span className="mt-0.5 block text-[13px] font-bold tabular-nums text-white/90">{t.detail}</span>}
            </span>
            {t.action && (
              <button
                type="button"
                className="shrink-0 rounded-full bg-white/20 px-3 py-1.5 text-[13px] font-bold hover:bg-white/30"
                onClick={() => {
                  t.action!.run();
                  dismiss(t.id);
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
