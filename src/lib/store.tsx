import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Db } from "../../shared/types.ts";
import { buildPortfolio, kpis, mission, type Kpis, type Mission, type Portfolio } from "../../shared/finance.ts";
import type { MutationInput, MutationOp } from "../../server/mutations.ts";
import { api, ApiError, type User } from "./api.ts";

interface Toast {
  id: number;
  kind: "ok" | "erro";
  text: string;
}

interface DataCtx {
  db: Db;
  pf: Portfolio;
  k: Kpis;
  m: Mission;
  user: User;
  aiEnabled: boolean;
  aiKey: { source: "servidor" | "conta" | null; hint?: string };
  voice: { tts: boolean; stt: boolean };
  storage: string;
  mutate: <O extends MutationOp>(op: O, data: MutationInput<O>, okText?: string) => Promise<string | undefined>;
  refresh: () => Promise<void>;
  toast: (text: string, kind?: Toast["kind"]) => void;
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
  const [aiKey, setAiKey] = useState<DataCtx["aiKey"]>({ source: null });
  const [storage, setStorage] = useState("");
  const [voice, setVoice] = useState({ tts: false, stt: false });
  const [error, setError] = useState<string>();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [tick, setTick] = useState(0);

  const toast = useCallback((text: string, kind: Toast["kind"] = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, kind, text }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "erro" ? 5000 : 2600);
  }, []);

  const refresh = useCallback(async () => {
    try {
      setError(undefined);
      const r = await api.db();
      setDb(r.db);
      setAi(r.ai);
      setAiKey(r.integrations?.openrouter ?? { source: null });
      setUser(r.user);
      setStorage(r.storage);
      setVoice(r.voice ?? { tts: false, stt: false });
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void refresh();
    // keep "today" fresh if the app stays open past midnight, and pick up edits from other devices
    const onFocus = () => {
      setTick((t) => t + 1);
      void refresh();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  const mutate = useCallback<DataCtx["mutate"]>(
    async (op, data, okText) => {
      try {
        const r = await api.mutate(op, data);
        setDb(r.db);
        if (okText) toast(okText);
        return r.id;
      } catch (e) {
        toast(e instanceof ApiError ? e.message : "Não foi possível guardar.", "erro");
        throw e;
      }
    },
    [toast],
  );

  const value = useMemo(() => {
    if (!db || !user) return null;
    const pf = buildPortfolio(db);
    return { db, pf, k: kpis(db, pf), m: mission(db, pf), user, aiEnabled, aiKey, voice, storage, mutate, refresh, toast };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, user, aiEnabled, aiKey, voice, storage, mutate, refresh, toast, tick]);

  return (
    <>
      {value ? <Ctx.Provider value={value}>{children}</Ctx.Provider> : fallback({ error, retry: refresh })}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[100] flex flex-col items-center gap-2 px-4" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`animate-pop pointer-events-auto max-w-md rounded-2xl px-4 py-3 text-sm font-semibold text-white shadow-lg ${
              t.kind === "ok" ? "border-leaf-dark bg-leaf" : "border-coral-dark bg-coral"
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </>
  );
}
