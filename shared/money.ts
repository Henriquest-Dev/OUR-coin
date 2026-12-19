/*
 * Personal finance: wallet balances, month summary by expense field, fixed bills and regular
 * income for the month. Pure functions over the Db, shared by the app, the server and the AI.
 */
import type { Category, Cents, Db, FixedBill, Income, ISODate, Txn, Wallet } from "./types.ts";
import { addDays, addMonths, formatMT, monthOf } from "./format.ts";

export interface WalletView {
  wallet: Wallet;
  balance: Cents;
  inMonth: Cents;
  outMonth: Cents;
}

/** the wallet's fee on a movement (0 when none) */
export const feeOf = (t: Txn): Cents => (t.fee && t.fee > 0 ? t.fee : 0);

/**
 * Effect of one movement on one wallet. The fee always comes off the wallet of `walletId`:
 * spending 1 000 with a 10 fee takes 1 010; receiving 1 000 with a 10 fee leaves 990; passing
 * 1 000 to another wallet with a 10 fee takes 1 010 here and puts 1 000 there.
 */
export function txnDelta(t: Txn, walletId: string): Cents {
  const fee = t.walletId === walletId ? feeOf(t) : 0;
  if (t.kind === "receita") return t.walletId === walletId ? t.amount - fee : 0;
  if (t.kind === "despesa") return t.walletId === walletId ? -t.amount - fee : 0;
  return (t.toWalletId === walletId ? t.amount : 0) - (t.walletId === walletId ? t.amount + fee : 0);
}

/** the "Taxas" line in the month's spending (fees are not a category the person made) */
export const FEES_CATEGORY: Category = { id: "__taxas", name: "Taxas", kind: "despesa", icon: "fa:percent", createdAt: "" };

export function walletViews(db: Db, month: string): WalletView[] {
  return db.wallets.map((w) => {
    let balance = w.initialBalance;
    let inMonth = 0;
    let outMonth = 0;
    for (const t of db.txns) {
      const d = txnDelta(t, w.id);
      if (!d) continue;
      balance += d;
      if (monthOf(t.date) === month) {
        if (d > 0) inMonth += d;
        else outMonth -= d;
      }
    }
    return { wallet: w, balance, inMonth, outMonth };
  });
}

/**
 * Where a payment most likely came from when the person did not say: a wallet that has enough money,
 * the one that received money most recently first (then the fullest). Never an empty wallet when another can pay.
 */
export function pickWallet(db: Db, amount: Cents): string | undefined {
  const views = walletViews(db, "").filter((v) => !v.wallet.archived && v.balance >= amount);
  const lastIn = (id: string) => {
    let at = db.wallets.find((w) => w.id === id)?.initialBalance ? (db.wallets.find((w) => w.id === id)?.createdAt ?? "") : "";
    for (const t of db.txns) if ((t.kind === "receita" && t.walletId === id) || (t.kind === "transferencia" && t.toWalletId === id)) if (t.createdAt > at) at = t.createdAt;
    return at;
  };
  return views.sort((a, b) => lastIn(b.wallet.id).localeCompare(lastIn(a.wallet.id)) || b.balance - a.balance)[0]?.wallet.id;
}

/** Balance of one wallet now. */
export const balanceOf = (db: Db, walletId: string): Cents => walletViews(db, "").find((v) => v.wallet.id === walletId)?.balance ?? 0;

export const totalBalance = (views: WalletView[]) => views.filter((v) => !v.wallet.archived).reduce((s, v) => s + v.balance, 0);

export interface CategorySpend {
  category: Category | null;
  amount: Cents;
  budget?: Cents;
  /** 0..n share of the budget used */
  used?: number;
}

export interface MonthMoney {
  month: string;
  /** money in: income of the month + starting balances of wallets opened this month */
  income: Cents;
  /** balance corrections typed on wallets this month (+ added, − removed); inside `net` only */
  adjust: Cents;
  /** starting balances of wallets opened this month (already inside `income`) */
  opening: Cents;
  expense: Cents;
  net: Cents;
  expenses: CategorySpend[];
  incomes: CategorySpend[];
  /** fixed bills of the month: paid / still to pay */
  billsPaid: Cents;
  billsLeft: Cents;
}

export function monthMoney(db: Db, month: string, today?: ISODate): MonthMoney {
  const all = db.txns.filter((t) => monthOf(t.date) === month);
  const txs = all.filter((t) => !t.adjust);
  // balance corrections are neither income nor spending, but they still move what is left
  const adjust = all.filter((t) => t.adjust).reduce((s, t) => s + txnDelta(t, t.walletId), 0);
  const sum = (kind: "despesa" | "receita") => {
    const by = new Map<string, Cents>();
    for (const t of txs) if (t.kind === kind) by.set(t.categoryId ?? "", (by.get(t.categoryId ?? "") ?? 0) + t.amount);
    // budgets show even with nothing spent yet
    if (kind === "despesa") for (const c of db.categories) if (c.kind === "despesa" && c.budget && !by.has(c.id)) by.set(c.id, 0);
    return [...by.entries()]
      .map(([id, amount]) => {
        const category = db.categories.find((c) => c.id === id) ?? null;
        const budget = category?.budget;
        return { category, amount, budget, used: budget ? amount / budget : undefined };
      })
      .sort((a, b) => b.amount - a.amount);
  };
  const expenses = sum("despesa");
  // fees of every movement of the month (spending, income and transfers) are spending too
  const fees = txs.reduce((s, t) => s + feeOf(t), 0);
  if (fees) {
    expenses.push({ category: FEES_CATEGORY, amount: fees, budget: undefined, used: undefined });
    expenses.sort((a, b) => b.amount - a.amount);
  }
  const incomes = sum("receita");
  // a wallet opened this month with money in it ("pus 110 no e-Mola") is money that came in
  const opening = db.wallets.filter((w) => w.initialBalance > 0 && monthOf(w.createdAt.slice(0, 10)) === month).reduce((s, w) => s + w.initialBalance, 0);
  const income = incomes.reduce((s, x) => s + x.amount, 0) + opening;
  const expense = expenses.reduce((s, x) => s + x.amount, 0);
  const bills = billsOfMonth(db, month, today ?? `${month}-01`);
  return {
    month,
    income,
    opening,
    adjust,
    expense,
    net: income - expense + adjust,
    expenses,
    incomes,
    billsPaid: bills.filter((b) => b.paid).reduce((s, b) => s + (b.paid?.amount ?? 0), 0),
    billsLeft: bills.filter((b) => !b.paid).reduce((s, b) => s + b.bill.amount, 0),
  };
}

/** Due date of a monthly item in a given month ("2026-02" + day 31 → 28 Feb). */
export function dueIn(month: string, day: number): ISODate {
  const last = Number(addDays(addMonths(`${month}-01`, 1), -1).slice(8, 10));
  return `${month}-${String(Math.min(Math.max(1, day), last)).padStart(2, "0")}`;
}

export type DueState = "pago" | "atrasado" | "hoje" | "breve" | "depois";

export interface BillView {
  bill: FixedBill;
  due: ISODate;
  paid?: Txn;
  state: DueState;
}

const stateOf = (due: ISODate, today: ISODate, done: boolean): DueState =>
  done ? "pago" : due < today ? "atrasado" : due === today ? "hoje" : due <= addDays(today, 5) ? "breve" : "depois";

export function billsOfMonth(db: Db, month: string, today: ISODate): BillView[] {
  return db.bills
    .filter((b) => b.active)
    .map((bill) => {
      const due = dueIn(month, bill.day);
      const paid = db.txns.find((t) => t.billId === bill.id && monthOf(t.date) === month);
      return { bill, due, paid, state: stateOf(due, today, !!paid) };
    })
    .sort((a, b) => Number(!!a.paid) - Number(!!b.paid) || a.due.localeCompare(b.due));
}

export interface IncomeView {
  income: Income;
  due?: ISODate;
  received: Cents;
  last?: Txn;
  state: DueState;
}

export function incomesOfMonth(db: Db, month: string, today: ISODate): IncomeView[] {
  return db.incomes
    .filter((i) => i.active)
    .map((income) => {
      const txs = db.txns.filter((t) => t.incomeId === income.id && monthOf(t.date) === month);
      const received = txs.reduce((s, t) => s + t.amount, 0);
      const due = income.day ? dueIn(month, income.day) : undefined;
      const done = income.kind === "comissao" ? false : received > 0;
      return { income, due, received, last: txs.at(-1), state: due ? stateOf(due, today, done) : done ? "pago" : "depois" };
    });
}

export interface PersonTotals {
  received: Cents;
  given: Cents;
  last?: Txn;
}

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

/** Everything with one person: movements naming them, plus money they lent me ("Estou a dever") and what I paid back. */
export function personTxns(db: Db, personId: string): Txn[] {
  const p = db.people.find((x) => x.id === personId);
  const debts = new Set((db.debts ?? []).filter((d) => d.personId === personId || (p && plain(d.name) === plain(p.name))).map((d) => d.id));
  return db.txns.filter((t) => !t.adjust && (t.personId === personId || (!!t.debtId && debts.has(t.debtId))));
}

export function personTotals(db: Db, personId: string): PersonTotals {
  const txs = personTxns(db, personId).sort((a, b) => a.date.localeCompare(b.date));
  return {
    received: txs.filter((t) => t.kind === "receita").reduce((s, t) => s + t.amount, 0),
    given: txs.filter((t) => t.kind === "despesa").reduce((s, t) => s + t.amount, 0),
    last: txs.at(-1),
  };
}

/** Spending per day for the last n days (for the home chart). */
export function dailySpend(db: Db, end: ISODate, days = 30): { date: ISODate; in: Cents; out: Cents }[] {
  const out: { date: ISODate; in: Cents; out: Cents }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(end, -i);
    const txs = db.txns.filter((t) => t.date === date);
    out.push({ date, in: txs.filter((t) => t.kind === "receita").reduce((s, t) => s + t.amount, 0), out: txs.filter((t) => t.kind === "despesa").reduce((s, t) => s + t.amount, 0) + txs.reduce((s, t) => s + feeOf(t), 0) });
  }
  return out;
}

/**
 * Balance corrections that only existed to cancel `t` out: same wallet, same amount, opposite
 * direction, typed after `t` was recorded. Deleting `t` deletes them too, so the money does not
 * come back twice.
 */
export function compensatingAdjust(db: Db, t: Txn): Txn | undefined {
  if (t.adjust || t.kind === "transferencia") return undefined;
  const want = t.kind === "despesa" ? "receita" : "despesa";
  return db.txns
    .filter((a) => a.adjust && a.walletId === t.walletId && a.kind === want && a.amount === t.amount && a.createdAt >= t.createdAt)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
}

/** the last 7 days in one sentence, for the Sunday summary ("Esta semana gastaste 1 200 MT, metade em Transporte.") */
export function weekSummary(db: Db, day: ISODate): { title: string; body: string; spent: Cents } {
  const from = addDays(day, -6);
  const out = db.txns.filter((t) => t.kind === "despesa" && !t.adjust && t.date >= from && t.date <= day);
  const inn = db.txns.filter((t) => t.kind === "receita" && !t.adjust && t.date >= from && t.date <= day).reduce((s, t) => s + t.amount, 0);
  const fees = db.txns.filter((t) => !t.adjust && t.date >= from && t.date <= day).reduce((s, t) => s + feeOf(t), 0);
  const spent = out.reduce((s, t) => s + t.amount, 0) + fees;
  if (!out.length) return { title: "O teu domingo", body: inn ? `Esta semana entraram ${formatMT(inn)} e não registaste gastos. Esqueceste algum?` : "Esta semana não registaste nada. Toca para pôr os gastos em dia.", spent };
  const by = new Map<string, Cents>();
  for (const t of out) by.set(t.categoryId ?? "", (by.get(t.categoryId ?? "") ?? 0) + t.amount);
  const [topId, top] = [...by.entries()].sort((a, b) => b[1] - a[1])[0];
  const name = db.categories.find((c) => c.id === topId)?.name ?? "outras coisas";
  const share = top / spent;
  const part = share >= 0.95 ? "quase tudo" : share >= 0.6 ? "a maior parte" : share >= 0.45 ? "metade" : share >= 0.3 ? "um terço" : "mais";
  const body = `Esta semana gastaste ${formatMT(spent)}, ${part} em ${name} (${formatMT(top)}).${inn ? ` Entraram ${formatMT(inn)}.` : ""}`;
  return { title: "O teu domingo", body, spent };
}

/** balance of the wallet right after each of its movements, like a bank statement (id → cents) */
export function runningBalance(db: Db, walletId: string): Map<string, Cents> {
  const w = db.wallets.find((x) => x.id === walletId);
  const out = new Map<string, Cents>();
  if (!w) return out;
  let bal = w.initialBalance;
  const mine = db.txns.filter((t) => t.walletId === walletId || t.toWalletId === walletId).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  for (const t of mine) {
    bal += txnDelta(t, walletId);
    out.set(t.id, bal);
  }
  return out;
}

export type GapHint =
  | { kind: "double"; txn: Txn; twin: Txn }
  | { kind: "here"; txn: Txn }
  | { kind: "elsewhere"; txn: Txn };

/**
 * "O saldo não bate": the app says one thing, the phone (M-Pesa, bank…) another. Looks for the
 * usual reasons, most likely first: a movement recorded twice, one of exactly that amount here
 * (wrong amount or not real), or one recorded in another wallet that belongs here.
 */
export function explainGap(db: Db, walletId: string, actual: Cents, day: ISODate): { gap: Cents; hints: GapHint[] } {
  const gap = actual - balanceOf(db, walletId);
  if (!gap) return { gap, hints: [] };
  const from = addDays(day, -45);
  const recent = db.txns.filter((t) => !t.adjust && t.date >= from);
  const here = recent.filter((t) => t.walletId === walletId || t.toWalletId === walletId);
  const hints: GapHint[] = [];
  // app has MORE than the phone → spending missing or income counted twice; LESS → the opposite
  const want = Math.abs(gap);
  // the same movement twice (same amount, kind, day, category)
  for (const [i, t] of here.entries()) {
    // the later of the two (records are kept in the order they were made)
    const twin = here.slice(i + 1).find((x) => x.amount === t.amount && x.kind === t.kind && x.date === t.date && x.categoryId === t.categoryId);
    if (twin && t.amount === want && txnDelta(twin, walletId) === -gap) hints.push({ kind: "double", txn: t, twin });
  }
  // one of exactly that amount here whose removal would fix it
  for (const t of here) if (t.amount === want && txnDelta(t, walletId) === -gap && !hints.some((h) => h.kind === "double" && (h.twin.id === t.id || h.txn.id === t.id))) hints.push({ kind: "here", txn: t });
  // one of exactly that amount in another wallet that, moved here, would fix it
  for (const t of recent) {
    if (t.kind === "transferencia" || t.walletId === walletId || t.amount !== want) continue;
    const moved = t.kind === "despesa" ? -t.amount : t.amount;
    if (moved === gap) hints.push({ kind: "elsewhere", txn: t });
  }
  return { gap, hints: hints.slice(0, 4) };
}

/** the wallet a loan payment surely went into, from how it was paid: only when exactly one wallet matches */
export function walletForMethod(db: Db, method: string): string | undefined {
  const kinds: Record<string, string[]> = { dinheiro: ["dinheiro"], mpesa: ["mpesa"], emola: ["emola"], mkesh: ["mkesh"], banco: ["banco"] };
  const want = kinds[method];
  if (!want) return undefined;
  const live = db.wallets.filter((w) => !w.archived && want.includes(w.kind));
  return live.length === 1 ? live[0].id : undefined;
}
