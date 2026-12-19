/*
 * Home: "Escreve: gastei 60 de internet do e-Mola". Simple sentences are read here (instant,
 * works without network) and open the form filled in; questions go to the assistant.
 * Below it, the person's usual spendings as one-tap buttons.
 */
import { useMemo, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { quickParse } from "../../shared/quickParse.ts";
import { balanceOf } from "../../shared/money.ts";
import { addDays, formatMT } from "../../shared/format.ts";
import type { Db } from "../../shared/types.ts";
import { useData } from "../lib/store.tsx";
import { useQuick } from "./forms.tsx";
import { CatIcon } from "./icons.tsx";
import { ArrowUp } from "./fa.tsx";

interface Usual {
  key: string;
  categoryId: string;
  walletId: string;
  amount: number;
  count: number;
}

/** spendings repeated at least 3 times in the last 60 days (same category, wallet and amount) */
export function usualSpends(db: Db, day: string): Usual[] {
  const from = addDays(day, -60);
  const by = new Map<string, Usual>();
  for (const t of db.txns) {
    if (t.kind !== "despesa" || t.adjust || !t.categoryId || t.date < from) continue;
    const key = `${t.categoryId}|${t.walletId}|${t.amount}`;
    const u = by.get(key) ?? { key, categoryId: t.categoryId, walletId: t.walletId, amount: t.amount, count: 0 };
    u.count++;
    by.set(key, u);
  }
  return [...by.values()].filter((u) => u.count >= 3 && db.wallets.some((w) => w.id === u.walletId && !w.archived)).sort((a, b) => b.count - a.count).slice(0, 4);
}

export function QuickBox() {
  const { db, pf, aiEnabled, offline, mutate, toast } = useData();
  const quick = useQuick();
  const nav = useNavigate();
  const [text, setText] = useState("");
  const usual = useMemo(() => usualSpends(db, pf.today), [db, pf.today]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    const q = quickParse(db, t);
    if (q) {
      quick.open("txn", { txnPreset: { ...q, heard: t } });
      setText("");
      return;
    }
    if (aiEnabled && !offline) {
      nav(`/assistente?q=${encodeURIComponent(t)}`);
      return;
    }
    toast(offline ? "Sem rede não consigo perceber isso. Escreve assim: gastei 60 de chapa" : "Não percebi. Escreve assim: gastei 60 de chapa do M-Pesa", "erro");
  };

  return (
    <section className="space-y-2.5">
      <form onSubmit={submit} className="flex items-center gap-2 rounded-full bg-white p-1.5 pl-5 shadow-sm focus-within:ring-2 focus-within:ring-forest/30">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="min-w-0 flex-1 bg-transparent py-2 text-[0.95rem] outline-none placeholder:text-muted"
          placeholder="Escreve: gastei 60 de chapa do M-Pesa"
          aria-label="Registar escrevendo"
          enterKeyHint="send"
          maxLength={200}
        />
        <button type="submit" disabled={!text.trim()} aria-label="Registar" className="grid size-10 shrink-0 place-items-center rounded-full bg-forest text-lime transition disabled:opacity-40">
          <ArrowUp className="size-4" />
        </button>
      </form>
      {usual.length > 0 && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {usual.map((u) => {
            const cat = db.categories.find((c) => c.id === u.categoryId);
            const wallet = db.wallets.find((w) => w.id === u.walletId);
            const short = balanceOf(db, u.walletId) < u.amount;
            return (
              <button
                key={u.key}
                type="button"
                onClick={() =>
                  short
                    ? quick.open("txn", { txnPreset: { kind: "despesa", amount: u.amount, categoryId: u.categoryId } })
                    : void mutate("txn.upsert", { kind: "despesa", date: pf.today, amount: u.amount, walletId: u.walletId, categoryId: u.categoryId }, `${cat?.name ?? "Gasto"} registado ✓`).catch(() => {})
                }
                className="flex shrink-0 items-center gap-2 rounded-full bg-white py-2 pr-4 pl-2 text-sm font-semibold shadow-sm transition active:scale-95"
                title={`Registar ${formatMT(u.amount)} de ${cat?.name} do ${wallet?.name}`}
              >
                <span className="grid size-7 place-items-center rounded-full bg-coral-soft">
                  <CatIcon category={cat} className="size-3.5 text-coral-dark" />
                </span>
                {cat?.name} {formatMT(u.amount, { compact: true })}
                <span className="font-normal text-muted">· {wallet?.name}</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
