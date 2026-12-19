import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Check, Trash2 } from "./fa.tsx";

/*
 * Our own "are you sure?" instead of the browser's grey/black system box.
 *   if (await ask({ title: "Apagar?", text: "…", ok: "Apagar", danger: true })) …
 * One host (<ConfirmHost/>) is mounted once in the app; ask() talks to it.
 */

export interface AskOptions {
  title: string;
  text?: string;
  ok?: string;
  cancel?: string;
  danger?: boolean;
  /** only one button (a notice instead of a question) */
  single?: boolean;
}

type Pending = AskOptions & { resolve: (v: boolean) => void; key: number };
let push: ((p: Pending) => void) | null = null;
let seq = 0;

export function ask(o: AskOptions | string): Promise<boolean> {
  const opts = typeof o === "string" ? { title: o } : o;
  return new Promise((resolve) => {
    if (!push) return resolve(window.confirm(opts.title)); // host not mounted (should not happen)
    push({ ...opts, resolve, key: ++seq });
  });
}

/** A notice with a single "OK". */
export const notice = (title: string, text?: string) => ask({ title, text, single: true, ok: "Entendi" }).then(() => undefined);

export function ConfirmHost() {
  const [cur, setCur] = useState<Pending | null>(null);
  useEffect(() => {
    push = (p) => setCur(p);
    return () => {
      push = null;
    };
  }, []);
  const close = (v: boolean) => {
    cur?.resolve(v);
    setCur(null);
  };
  useEffect(() => {
    if (!cur) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close(false);
      if (e.key === "Enter") close(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const Icon = cur?.danger ? Trash2 : cur?.single ? Check : AlertTriangle;
  return createPortal(
    <AnimatePresence>
      {cur && (
        <motion.div key={cur.key} className="fixed inset-0 z-[80] flex items-end justify-center p-3 sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div className="absolute inset-0 bg-ink/40 backdrop-blur-[3px]" onClick={() => close(false)} />
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="ask-t"
            className="relative w-full max-w-sm overflow-hidden rounded-[30px] bg-white p-5 pt-6 text-center shadow-2xl"
            initial={{ y: 60, scale: 0.92, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 40, scale: 0.95, opacity: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
          >
            <motion.span
              className={`mx-auto grid size-16 place-items-center rounded-full ${cur.danger ? "bg-[#ffe4df] text-[#d9462f]" : "bg-lime-soft text-forest"}`}
              initial={{ scale: 0, rotate: -30 }}
              animate={{ scale: 1, rotate: [0, -10, 8, 0] }}
              transition={{ scale: { type: "spring", stiffness: 500, damping: 18, delay: 0.05 }, rotate: { duration: 0.6, delay: 0.2 } }}
            >
              <Icon className="size-7" />
            </motion.span>
            <h2 id="ask-t" className="mt-4 text-xl font-bold tracking-tight text-balance">
              {cur.title}
            </h2>
            {cur.text && <p className="mt-2 text-[0.95rem] text-pretty text-muted">{cur.text}</p>}
            <div className={`mt-6 grid gap-2 ${cur.single ? "" : "grid-cols-2"}`}>
              {!cur.single && (
                <motion.button type="button" whileTap={{ scale: 0.96 }} onClick={() => close(false)} className="rounded-full bg-[#f0eee8] py-3.5 font-semibold">
                  {cur.cancel ?? "Cancelar"}
                </motion.button>
              )}
              <motion.button
                type="button"
                autoFocus
                whileTap={{ scale: 0.96 }}
                onClick={() => close(true)}
                className={`rounded-full py-3.5 font-bold ${cur.danger ? "bg-[#d9462f] text-white" : "bg-forest text-white"}`}
              >
                {cur.ok ?? "Confirmar"}
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
