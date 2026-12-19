/*
 * Histórico de uma coisa: toca numa carteira, categoria, pessoa, renda/despesa fixa, rendimento ou dívida
 * e vê tudo o que já aconteceu com ela — totais, mês a mês, por pessoa / por categoria e cada movimento
 * (que se pode abrir e corrigir).
 */
import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { Txn } from "../../shared/types.ts";
import { FEES_CATEGORY, balanceOf, feeOf, personTxns } from "../../shared/money.ts";
import { debtView } from "../../shared/debts.ts";
import { addMonths, formatDate, formatMT, formatMonth, monthOf } from "../../shared/format.ts";
import { useData } from "../lib/store.tsx";
import { TxnList } from "./money.tsx";
import { CatIcon, WalletMark } from "./icons.tsx";
import { Avatar, Button, Empty, ProgressBar, Sheet } from "./ui.tsx";
import { ArrowDownLeft, ArrowUpRight, Briefcase, HandCoins, Pencil, Receipt } from "./fa.tsx";
import { ReconcileSheet } from "./Reconcile.tsx";

/** Category id that stands for "spending with no category". */
export const NO_CATEGORY = "__none";

export type HistorySubject =
  | { type: "wallet"; id: string }
  | { type: "category"; id: string }
  | { type: "bill"; id: string }
  | { type: "income"; id: string }
  | { type: "debt"; id: string }
  | { type: "person"; id: string };

type Period = "tudo" | "mes" | "3" | "ano";
const PERIODS: [Period, string][] = [
  ["tudo", "Tudo"],
  ["mes", "Este mês"],
  ["3", "3 meses"],
  ["ano", "Este ano"],
];

/** Opens another quick sheet; when that sheet closes, this history opens again. */
type Open = (kind: "txn" | "wallet" | "category" | "bill" | "income" | "settle" | "debtPay" | "person" | "history", opts: Record<string, unknown>) => void;

export function HistorySheet({ subject, onClose, open: openQuick }: { subject: HistorySubject; onClose: () => void; open: Open }) {
  const { db, pf } = useData();
  const [period, setPeriod] = useState<Period>("tudo");
  const [check, setCheck] = useState(false);

  const info = useMemo(() => {
    const s = subject;
    if (s.type === "wallet") {
      const w = db.wallets.find((x) => x.id === s.id);
      return (
        w && {
          title: w.name,
          icon: <WalletMark wallet={w} size={48} />,
          sub: `Saldo agora: ${formatMT(balanceOf(db, w.id))}`,
          match: (t: Txn) => t.walletId === w.id || t.toWalletId === w.id,
        }
      );
    }
    if (s.type === "category" && s.id === NO_CATEGORY) {
      const known = new Set(db.categories.map((c) => c.id));
      return {
        title: "Sem categoria",
        icon: (
          <Round>
            <CatIcon category={null} />
          </Round>
        ),
        sub: "Despesas registadas sem categoria. Toca numa para lhe dar uma.",
        match: (t: Txn) => t.kind === "despesa" && !t.adjust && !(t.categoryId && known.has(t.categoryId)),
      };
    }
    if (s.type === "category") {
      const c = s.id === FEES_CATEGORY.id ? FEES_CATEGORY : db.categories.find((x) => x.id === s.id);
      if (!c) return undefined;
      const fees = c.id === FEES_CATEGORY.id;
      return {
        title: c.name,
        icon: (
          <Round>
            <CatIcon category={c} />
          </Round>
        ),
        sub: fees
          ? "Taxas pagas em envios, levantamentos e recebimentos"
          : c.kind === "receita"
            ? "Tipo de receita"
            : c.budget
              ? `Limite ${formatMT(c.budget)} por mês`
              : "Categoria de despesa",
        match: fees ? (t: Txn) => feeOf(t) > 0 : (t: Txn) => t.categoryId === c.id,
      };
    }
    if (s.type === "bill") {
      const b = db.bills.find((x) => x.id === s.id);
      const c = b && db.categories.find((x) => x.id === b.categoryId);
      return (
        b && {
          title: b.name,
          icon: <Round>{c ? <CatIcon category={c} /> : <Receipt className="size-5" />}</Round>,
          sub: `${formatMT(b.amount)} · dia ${b.day} de cada mês${b.active ? "" : " · pausada"}`,
          match: (t: Txn) => t.billId === b.id,
        }
      );
    }
    if (s.type === "income") {
      const i = db.incomes.find((x) => x.id === s.id);
      return (
        i && {
          title: i.name,
          icon: (
            <Round tone="leaf">
              <Briefcase className="size-5" />
            </Round>
          ),
          sub: `${i.amount ? formatMT(i.amount) : "Valor variável"}${i.day ? ` · dia ${i.day}` : ""}`,
          match: (t: Txn) => t.incomeId === i.id,
        }
      );
    }
    if (s.type === "person") {
      const p = db.people.find((x) => x.id === s.id);
      if (!p) return undefined;
      // movements naming them, plus money they lent me and what I paid back
      const mine = new Set(personTxns(db, p.id).map((t) => t.id));
      return {
        title: p.name,
        icon: <Avatar name={p.name} size={48} />,
        sub: [p.relation, p.phone ? `+${p.phone}` : ""].filter(Boolean).join(" · ") || "Pessoa",
        match: (t: Txn) => mine.has(t.id),
      };
    }
    const d = db.debts.find((x) => x.id === s.id);
    return (
      d && {
        title: d.name,
        icon: <Avatar name={d.name} size={48} />,
        sub: `Emprestou-me ${formatMT(d.amount)} em ${formatDate(d.date)}`,
        match: (t: Txn) => t.debtId === d.id,
      }
    );
  }, [db, subject]);

  const since = period === "mes" ? `${monthOf(pf.today)}-01` : period === "3" ? addMonths(`${monthOf(pf.today)}-01`, -2) : period === "ano" ? `${pf.today.slice(0, 4)}-01-01` : "";
  const all = useMemo(() => (info ? db.txns.filter(info.match) : []), [db, info]);
  const txns = useMemo(() => all.filter((t) => t.date >= since), [all, since]);

  const fees = subject.type === "category" && subject.id === FEES_CATEGORY.id;
  const totals = useMemo(() => {
    let inn = 0;
    let out = 0;
    let fee = 0;
    const months = new Map<string, { inn: number; out: number; n: number }>();
    for (const t of txns) {
      if (t.adjust && subject.type !== "wallet") continue;
      let i = 0;
      let o = 0;
      if (fees) o = feeOf(t);
      else if (subject.type === "debt") {
        // what I owe moves only by what I received and what I paid back; fees are shown apart
        if (t.kind === "receita") i = t.amount;
        else if (t.kind === "despesa") o = t.amount;
      } else if (subject.type === "wallet" && t.kind === "transferencia") {
        if (t.toWalletId === subject.id) i = t.amount;
        else o = t.amount + feeOf(t);
      } else if (subject.type === "category" || subject.type === "person") {
        // like the Despesas page: a category counts the amount; its fees are counted under Taxas
        if (t.kind === "receita") i = t.amount;
        else if (t.kind === "despesa") o = t.amount;
      } else if (t.kind === "receita") {
        i = t.amount;
        o = feeOf(t);
      } else if (t.kind === "despesa") o = t.amount + feeOf(t);
      fee += feeOf(t);
      inn += i;
      out += o;
      const m = months.get(monthOf(t.date)) ?? { inn: 0, out: 0, n: 0 };
      m.inn += i;
      m.out += o;
      m.n += 1;
      months.set(monthOf(t.date), m);
    }
    if (subject.type === "debt") {
      // payments made outside the wallets still count as paid
      const d = db.debts.find((x) => x.id === subject.id);
      for (const p of d?.payments ?? []) {
        if (p.date < since || db.txns.some((t) => t.debtPaymentId === p.id)) continue;
        out += p.amount;
        const m = months.get(monthOf(p.date)) ?? { inn: 0, out: 0, n: 0 };
        m.out += p.amount;
        m.n += 1;
        months.set(monthOf(p.date), m);
      }
    }
    const list = [...months.entries()].sort((a, b) => b[0].localeCompare(a[0]));
    const peak = Math.max(1, ...list.map(([, m]) => Math.max(m.inn, m.out)));
    // a category splits by person (Família → tio, primo…); a person splits by category
    const groups = new Map<string, { inn: number; out: number; n: number }>();
    if ((subject.type === "category" && !fees) || subject.type === "person") {
      for (const t of txns) {
        if (t.adjust || t.kind === "transferencia") continue;
        const key = subject.type === "category" ? (t.personId ?? "") : (t.categoryId ?? "");
        const g = groups.get(key) ?? { inn: 0, out: 0, n: 0 };
        if (t.kind === "receita") g.inn += t.amount;
        else g.out += t.amount;
        g.n += 1;
        groups.set(key, g);
      }
    }
    const split = [...groups.entries()].sort((a, b) => b[1].inn + b[1].out - (a[1].inn + a[1].out));
    return { inn, out, fee, months: list, peak, split };
  }, [txns, subject, fees, db, since]);

  if (!info)
    return (
      <Sheet open onClose={onClose} title="Histórico">
        <Empty title="Já não existe" text="Isto foi apagado." />
      </Sheet>
    );

  const back = { back: { kind: "history", history: subject } };
  const chip = (on: boolean) => `shrink-0 rounded-full px-3.5 py-2 text-sm font-semibold transition ${on ? "bg-forest text-white" : "bg-[#f0eee8]"}`;
  const debt = subject.type === "debt" ? db.debts.find((x) => x.id === subject.id) : undefined;
  const dv = debt && debtView(debt, pf.today);

  const actions: ReactNode = (() => {
    const s = subject;
    if (s.type === "wallet") {
      const w = db.wallets.find((x) => x.id === s.id)!;
      return (
        <>
          <Button
            small
            tone="white"
            onClick={() =>
              openQuick("txn", {
                txnPreset: { kind: "receita", walletId: w.id },
                ...back,
              })
            }
          >
            <ArrowDownLeft className="size-4 text-leaf" /> Recebi
          </Button>
          <Button
            small
            onClick={() =>
              openQuick("txn", {
                txnPreset: { kind: "despesa", walletId: w.id },
                ...back,
              })
            }
          >
            <ArrowUpRight className="size-4" /> Gastei
          </Button>
          <Button small tone="white" onClick={() => setCheck(true)}>
            O saldo não bate?
          </Button>
          <Button small tone="white" onClick={() => openQuick("wallet", { wallet: w, ...back })}>
            <Pencil className="size-4" /> Editar
          </Button>
        </>
      );
    }
    if (s.type === "category") {
      const c = db.categories.find((x) => x.id === s.id);
      if (!c) return null;
      return (
        <>
          <Button
            small
            onClick={() =>
              openQuick("txn", {
                txnPreset: { kind: c.kind, categoryId: c.id },
                ...back,
              })
            }
          >
            {c.kind === "receita" ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />} Registar
          </Button>
          <Button small tone="white" onClick={() => openQuick("category", { category: c, ...back })}>
            <Pencil className="size-4" /> Editar
          </Button>
        </>
      );
    }
    if (s.type === "bill") {
      const b = db.bills.find((x) => x.id === s.id)!;
      return (
        <>
          {b.active && (
            <Button small onClick={() => openQuick("settle", { bill: b, ...back })}>
              Paguei
            </Button>
          )}
          <Button small tone="white" onClick={() => openQuick("bill", { bill: b, ...back })}>
            <Pencil className="size-4" /> Editar
          </Button>
        </>
      );
    }
    if (s.type === "income") {
      const i = db.incomes.find((x) => x.id === s.id)!;
      return (
        <>
          {i.active && (
            <Button small onClick={() => openQuick("settle", { income: i, ...back })}>
              Recebi
            </Button>
          )}
          <Button small tone="white" onClick={() => openQuick("income", { income: i, ...back })}>
            <Pencil className="size-4" /> Editar
          </Button>
        </>
      );
    }
    if (s.type === "person") {
      const p = db.people.find((x) => x.id === s.id)!;
      return (
        <>
          <Button small tone="white" onClick={() => openQuick("txn", { txnPreset: { kind: "receita", personId: p.id }, ...back })}>
            <ArrowDownLeft className="size-4 text-leaf" /> Recebi
          </Button>
          <Button small onClick={() => openQuick("txn", { txnPreset: { kind: "despesa", personId: p.id }, ...back })}>
            <ArrowUpRight className="size-4" /> Dei / paguei
          </Button>
          <Button small tone="white" onClick={() => openQuick("person", { person: p, ...back })}>
            <Pencil className="size-4" /> Editar
          </Button>
          <Link to={`/pessoas/${p.id}`} onClick={onClose} className="btn border-2 border-line-strong bg-white !px-3 !py-2 text-sm text-ink">
            Ficha
          </Link>
        </>
      );
    }
    return dv && !dv.done ? (
      <Button small onClick={() => openQuick("debtPay", { debtId: s.id, ...back })}>
        <HandCoins className="size-4" /> Paguei
      </Button>
    ) : null;
  })();

  const inLabel = subject.type === "bill" || fees ? null : subject.type === "debt" || subject.type === "person" ? "Recebi" : "Entrou";
  const outLabel =
    subject.type === "income" ? null : subject.type === "debt" ? "Já paguei" : subject.type === "bill" ? "Paguei" : subject.type === "person" ? "Dei" : fees ? "Taxas" : "Saiu";
  const byPerson = subject.type === "category";
  const named = totals.split.filter(([k]) => k);

  return (
    <>
      <Sheet open={!check} onClose={onClose} title="Histórico" wide>
        <div className="space-y-5">
          <div className="flex items-center gap-3">
            {info.icon}
            <div className="min-w-0">
              <p className="truncate text-xl font-bold">{info.title}</p>
              <p className="text-sm text-muted">{info.sub}</p>
            </div>
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}

          {dv && (
            <div className="rounded-[22px] bg-bg p-4">
              <ProgressBar value={dv.owed ? dv.paid / dv.owed : 0} tone={dv.done ? "leaf" : dv.late ? "coral" : "sun"} className="h-3" />
              <p className="mt-2 flex justify-between text-sm font-semibold">
                <span>
                  Paguei {formatMT(dv.paid)} de {formatMT(dv.owed)}
                </span>
                <span className={dv.done ? "text-leaf-dark" : "text-coral-dark"}>{dv.done ? "Tudo pago" : `falta ${formatMT(dv.left)}`}</span>
              </p>
            </div>
          )}

          <div className="-mx-6 flex gap-2 overflow-x-auto px-6 pb-1 [scrollbar-width:none]" role="radiogroup" aria-label="Período">
            {PERIODS.map(([k, l]) => (
              <button key={k} type="button" role="radio" aria-checked={period === k} onClick={() => setPeriod(k)} className={chip(period === k)}>
                {l}
              </button>
            ))}
          </div>

          <section className="grid grid-cols-3 gap-2">
            {inLabel && (
              <div className="rounded-[22px] bg-leaf-soft p-3">
                <p className="text-xs font-semibold text-muted">{inLabel}</p>
                <p className="font-bold text-leaf-dark tabular-nums">{formatMT(totals.inn, { compact: true })}</p>
              </div>
            )}
            {outLabel && (
              <div className="rounded-[22px] bg-coral-soft p-3">
                <p className="text-xs font-semibold text-muted">{outLabel}</p>
                <p className="font-bold tabular-nums">{formatMT(fees ? totals.fee : totals.out, { compact: true })}</p>
              </div>
            )}
            <div className="rounded-[22px] bg-[#f0eee8] p-3">
              <p className="text-xs font-semibold text-muted">Movimentos</p>
              <p className="font-bold tabular-nums">{txns.length}</p>
            </div>
          </section>
          {!fees && totals.fee > 0 && (
            <p className="-mt-3 text-xs text-muted">
              {subject.type === "category" || subject.type === "person"
                ? `Houve mais ${formatMT(totals.fee)} de taxas, que contam em Taxas.`
                : `Inclui ${formatMT(totals.fee)} de taxas.`}
            </p>
          )}

          {totals.months.length > 1 && (
            <section>
              <p className="mb-2 text-sm font-bold">Mês a mês</p>
              <ul className="grid gap-2">
                {totals.months.slice(0, 12).map(([m, v]) => (
                  <li key={m} className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-3 text-sm">
                    <span className="truncate font-semibold capitalize">{formatMonth(m)}</span>
                    <span className="grid gap-1">
                      {v.inn > 0 && (
                        <span
                          className="h-2 rounded-full bg-leaf"
                          style={{
                            width: `${Math.max(4, (v.inn / totals.peak) * 100)}%`,
                          }}
                        />
                      )}
                      {v.out > 0 && (
                        <span
                          className="h-2 rounded-full bg-coral"
                          style={{
                            width: `${Math.max(4, (v.out / totals.peak) * 100)}%`,
                          }}
                        />
                      )}
                    </span>
                    <span className="text-right text-xs tabular-nums">
                      {v.inn > 0 && <span className="block font-semibold text-leaf-dark">+{formatMT(v.inn, { compact: true })}</span>}
                      {v.out > 0 && <span className="block font-semibold">−{formatMT(v.out, { compact: true })}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {named.length > 0 && (byPerson ? true : totals.split.length > 1) && (
            <section>
              <p className="mb-2 text-sm font-bold">{byPerson ? "Por pessoa" : "Por categoria"}</p>
              <ul className="card divide-y divide-line overflow-hidden">
                {totals.split.map(([k, g]) => {
                  const person = byPerson ? db.people.find((x) => x.id === k) : undefined;
                  const cat = !byPerson ? db.categories.find((x) => x.id === k) : undefined;
                  const label = byPerson ? (person?.name ?? "Sem nome") : (cat?.name ?? "Sem categoria");
                  const target = person ? { type: "person" as const, id: person.id } : cat ? { type: "category" as const, id: cat.id } : undefined;
                  const body = (
                    <>
                      {byPerson ? (
                        <Avatar name={label} size={36} />
                      ) : (
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#f0eee8] text-forest">
                          <CatIcon category={cat} className="size-4" />
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate font-semibold ${target ? "" : "text-muted"}`}>{label}</span>
                        <span className="block text-xs text-muted">
                          {g.n} movimento(s){person?.relation && person.relation !== info.title ? ` · ${person.relation}` : ""}
                        </span>
                      </span>
                      <span className="text-right text-sm tabular-nums">
                        {g.inn > 0 && <span className="block font-semibold text-leaf-dark">+{formatMT(g.inn)}</span>}
                        {g.out > 0 && <span className="block font-semibold">−{formatMT(g.out)}</span>}
                      </span>
                    </>
                  );
                  return (
                    <li key={k || "none"}>
                      {target ? (
                        <button
                          type="button"
                          onClick={() => openQuick("history", { history: target, ...back })}
                          className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-bg"
                        >
                          {body}
                        </button>
                      ) : (
                        <div className="flex items-center gap-3 px-4 py-3">{body}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
              {byPerson && totals.split.some(([k]) => !k) && <p className="mt-1.5 text-xs text-muted">Para ver quem foi, abre um movimento e escolhe “Para quem” / “De quem”.</p>}
            </section>
          )}

          {debt && debt.payments.some((p) => !db.txns.some((t) => t.debtPaymentId === p.id)) && (
            <section>
              <p className="mb-2 text-sm font-bold">Pagamentos fora das carteiras</p>
              <ul className="card divide-y divide-line overflow-hidden">
                {debt.payments
                  .filter((p) => !db.txns.some((t) => t.debtPaymentId === p.id) && p.date >= since)
                  .map((p) => (
                    <li key={p.id} className="flex justify-between px-4 py-3 text-sm">
                      <span>
                        {formatDate(p.date)}
                        {p.note ? ` · ${p.note}` : ""}
                      </span>
                      <b className="tabular-nums">−{formatMT(p.amount)}</b>
                    </li>
                  ))}
              </ul>
            </section>
          )}

          <section>
            <p className="mb-2 text-sm font-bold">Movimentos</p>
            <TxnList
              txns={txns}
              walletId={subject.type === "wallet" ? subject.id : undefined}
              dayTotals={subject.type === "category" || subject.type === "bill" || subject.type === "person"}
              onPick={(t) => openQuick("txn", { txn: t, ...back })}
              empty={<p className="rounded-[22px] bg-bg p-6 text-center text-muted">{all.length ? "Nada neste período." : "Ainda sem movimentos."}</p>}
            />
          </section>
        </div>
      </Sheet>
      {check && subject.type === "wallet" && <ReconcileSheet open onClose={() => setCheck(false)} wallet={db.wallets.find((w) => w.id === subject.id)!} />}
    </>
  );
}

function Round({ children, tone }: { children: ReactNode; tone?: "leaf" }) {
  return (
    <span className={`grid size-12 shrink-0 place-items-center rounded-full ${tone === "leaf" ? "bg-leaf-soft text-leaf-dark" : "bg-[#f0eee8] text-forest"}`}>{children}</span>
  );
}
