import type { Cents, Client, Collector, Db, ExpenseCategory, Frequency, ISODate, InterestMode, Loan, Payment } from "./types.ts";
import { FREQUENCIES } from "./types.ts";
import { addDays, addMonths, daysBetween, monthOf, today as todayFn } from "./format.ts";

/* ───────────────────────────── schedule ───────────────────────────── */

export function addPeriods(d: ISODate, freq: Frequency, k: number): ISODate {
  switch (freq) {
    case "diaria":
      return addDays(d, k);
    case "semanal":
      return addDays(d, 7 * k);
    case "quinzenal":
      return addDays(d, 14 * k);
    case "mensal":
      return addMonths(d, k);
  }
}

export function interestFor(principal: Cents, mode: InterestMode, rate: number, installments: number): Cents {
  const factor = mode === "periodo" ? (rate / 100) * installments : rate / 100;
  return Math.round(principal * factor);
}

export interface ScheduledInstallment {
  n: number;
  dueDate: ISODate;
  amount: Cents;
}

export function buildSchedule(l: Pick<Loan, "principal" | "interestMode" | "rate" | "installments" | "frequency" | "firstDueDate">): ScheduledInstallment[] {
  const total = l.principal + interestFor(l.principal, l.interestMode, l.rate, l.installments);
  // installments in whole meticais (cash-friendly); the last one absorbs the difference
  const base = l.installments === 1 ? total : Math.floor(total / l.installments / 100) * 100;
  return Array.from({ length: l.installments }, (_, i) => ({
    n: i + 1,
    dueDate: addPeriods(l.firstDueDate, l.frequency, i),
    amount: i === l.installments - 1 ? total - base * (l.installments - 1) : base,
  }));
}

/**
 * Simple annualised rate, for transparency: interest / principal, scaled to a year
 * by the loan's duration (installments × period length).
 */
export function annualRate(l: Pick<Loan, "interestMode" | "rate" | "installments" | "frequency" | "startDate" | "firstDueDate">): number {
  const totalPct = l.interestMode === "periodo" ? l.rate * l.installments : l.rate;
  const lastDue = addPeriods(l.firstDueDate, l.frequency, l.installments - 1);
  const days = Math.max(1, daysBetween(l.startDate, lastDue));
  return (totalPct * 365) / days;
}

/* ───────────────────────────── evaluation ───────────────────────────── */

export type InstallmentStatus = "pago" | "parcial" | "atrasado" | "hoje" | "futuro";
export type LoanStatus = "em_dia" | "atrasado" | "quitado" | "perdido" | "cancelado";

export interface InstallmentState extends ScheduledInstallment {
  paid: Cents;
  remaining: Cents;
  /** date the installment became fully paid */
  paidAt?: ISODate;
  status: InstallmentStatus;
}

export interface LoanView {
  loan: Loan;
  schedule: InstallmentState[];
  interest: Cents;
  chargesTotal: Cents;
  totalDue: Cents;
  paid: Cents;
  balance: Cents;
  /** part of the balance that is still capital (proportional) */
  principalOutstanding: Cents;
  overdue: Cents;
  daysLate: number;
  status: LoanStatus;
  nextDue?: { date: ISODate; amount: Cents };
  progress: number; // 0..1
  lastPaymentDate?: ISODate;
}

export function evaluateLoan(loan: Loan, payments: Payment[], today: ISODate = todayFn()): LoanView {
  const sched = buildSchedule(loan);
  const interest = sched.reduce((s, i) => s + i.amount, 0) - loan.principal;
  const charges = [...loan.charges].sort((a, b) => a.date.localeCompare(b.date));
  const chargesTotal = charges.reduce((s, c) => s + c.amount, 0);
  const totalDue = loan.principal + interest + chargesTotal;

  const pays = payments
    .filter((p) => p.loanId === loan.id)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));

  // Allocate chronologically: charges first (they are explicit and dated), then installments in order.
  const chargeLeft = charges.map((c) => c.amount);
  const state: InstallmentState[] = sched.map((s) => ({ ...s, paid: 0, remaining: s.amount, status: "futuro" }));
  let paid = 0;
  for (const p of pays) {
    let amt = p.amount;
    paid += amt;
    for (let i = 0; i < chargeLeft.length && amt > 0; i++) {
      const take = Math.min(chargeLeft[i], amt);
      chargeLeft[i] -= take;
      amt -= take;
    }
    for (const inst of state) {
      if (amt <= 0) break;
      if (inst.remaining <= 0) continue;
      const take = Math.min(inst.remaining, amt);
      inst.paid += take;
      inst.remaining -= take;
      amt -= take;
      if (inst.remaining === 0) inst.paidAt = p.date;
    }
  }

  let overdue = 0;
  let oldestLate: ISODate | undefined;
  for (const inst of state) {
    if (inst.remaining === 0) inst.status = "pago";
    else if (inst.dueDate < today) {
      inst.status = "atrasado";
      overdue += inst.remaining;
      oldestLate ??= inst.dueDate;
    } else if (inst.dueDate === today) inst.status = "hoje";
    else inst.status = inst.paid > 0 ? "parcial" : "futuro";
  }
  const unpaidCharges = chargeLeft.reduce((s, c) => s + c, 0);
  overdue += unpaidCharges;

  const balance = Math.max(0, totalDue - paid);
  const scheduledTotal = loan.principal + interest;
  const principalOutstanding = scheduledTotal > 0 ? Math.round((balance * loan.principal) / totalDue) : 0;
  const daysLate = oldestLate ? daysBetween(oldestLate, today) : 0;
  const next = state.find((i) => i.remaining > 0);

  let status: LoanStatus;
  if (loan.closedAs) status = loan.closedAs;
  else if (balance === 0) status = "quitado";
  else if (daysLate > 0) status = "atrasado";
  else status = "em_dia";

  return {
    loan,
    schedule: state,
    interest,
    chargesTotal,
    totalDue,
    paid,
    balance,
    principalOutstanding,
    overdue,
    daysLate,
    status,
    nextDue: next ? { date: next.dueDate, amount: next.remaining } : undefined,
    progress: totalDue > 0 ? Math.min(1, paid / totalDue) : 1,
    lastPaymentDate: pays.at(-1)?.date,
  };
}

export const isOpen = (v: LoanView) => v.status === "em_dia" || v.status === "atrasado";

/* ───────────────────────────── clients ───────────────────────────── */

export type Grade = "A" | "B" | "C" | "D" | "Novo";

export interface ClientView {
  client: Client;
  loans: LoanView[];
  balance: Cents;
  overdue: Cents;
  daysLate: number;
  score: number | null;
  grade: Grade;
  totalBorrowed: Cents;
  totalPaid: Cents;
}

/**
 * Trust score 0–100 from the client's own history: share of past installments paid on
 * time, minus weight for days currently late and for written-off loans.
 */
export function scoreClient(loans: LoanView[], today: ISODate): { score: number | null; grade: Grade } {
  const due = loans.flatMap((l) => l.schedule.filter((i) => i.dueDate < today || i.remaining === 0));
  if (due.length === 0) return { score: null, grade: "Novo" };
  const onTime = due.filter((i) => i.paidAt && i.paidAt <= i.dueDate).length;
  const lateDays = Math.max(0, ...loans.filter(isOpen).map((l) => l.daysLate));
  const lost = loans.filter((l) => l.status === "perdido").length;
  const score = Math.max(0, Math.min(100, Math.round((onTime / due.length) * 100 - Math.min(40, lateDays) - lost * 30)));
  const grade: Grade = score >= 85 ? "A" : score >= 70 ? "B" : score >= 50 ? "C" : "D";
  return { score, grade };
}

/* ───────────────────────────── portfolio ───────────────────────────── */

export interface Portfolio {
  today: ISODate;
  loans: LoanView[];
  loanById: Map<string, LoanView>;
  clients: ClientView[];
  clientById: Map<string, ClientView>;
}

export function buildPortfolio(db: Db, today: ISODate = todayFn()): Portfolio {
  const byLoan = new Map<string, Payment[]>();
  for (const p of db.payments) {
    const a = byLoan.get(p.loanId);
    if (a) a.push(p);
    else byLoan.set(p.loanId, [p]);
  }
  const loans = db.loans.map((l) => evaluateLoan(l, byLoan.get(l.id) ?? [], today));
  const loanById = new Map(loans.map((l) => [l.loan.id, l]));
  const clients = db.clients.map((c) => {
    const ls = loans.filter((l) => l.loan.clientId === c.id);
    const open = ls.filter(isOpen);
    return {
      client: c,
      loans: ls,
      balance: open.reduce((s, l) => s + l.balance, 0),
      overdue: open.reduce((s, l) => s + l.overdue, 0),
      daysLate: Math.max(0, ...open.map((l) => l.daysLate)),
      totalBorrowed: ls.reduce((s, l) => s + l.loan.principal, 0),
      totalPaid: ls.reduce((s, l) => s + l.paid, 0),
      ...scoreClient(ls, today),
    };
  });
  return { today, loans, loanById, clients, clientById: new Map(clients.map((c) => [c.client.id, c])) };
}

/** Share of a payment that is income (interest + charges), proportional to the loan's mix. */
export function incomeShare(v: LoanView, amount: Cents): Cents {
  return v.totalDue > 0 ? Math.round((amount * (v.totalDue - v.loan.principal)) / v.totalDue) : 0;
}

export interface Kpis {
  receivable: Cents;
  capitalOnStreet: Cents;
  overdue: Cents;
  lateClients: number;
  activeLoans: number;
  receivedToday: Cents;
  receivedMonth: Cents;
  lentMonth: Cents;
  incomeMonth: Cents;
  expensesMonth: Cents;
  lossesMonth: Cents;
  profitMonth: Cents;
  cash: Cents;
  par30: number; // 0..1
}

export function cashBalance(db: Db): Cents {
  return (
    db.cash.reduce((s, c) => s + (c.type === "aporte" ? c.amount : -c.amount), 0) -
    db.loans.filter((l) => l.closedAs !== "cancelado").reduce((s, l) => s + l.principal, 0) +
    db.payments.reduce((s, p) => s + p.amount, 0) -
    db.expenses.reduce((s, e) => s + e.amount, 0)
  );
}

export function kpis(db: Db, pf: Portfolio): Kpis {
  const month = monthOf(pf.today);
  const open = pf.loans.filter(isOpen);
  const receivable = open.reduce((s, l) => s + l.balance, 0);
  const late30 = open.filter((l) => l.daysLate > 30).reduce((s, l) => s + l.balance, 0);
  const paysMonth = db.payments.filter((p) => monthOf(p.date) === month);
  const incomeMonth = paysMonth.reduce((s, p) => {
    const v = pf.loanById.get(p.loanId);
    return s + (v ? incomeShare(v, p.amount) : 0);
  }, 0);
  const expensesMonth = db.expenses.filter((e) => monthOf(e.date) === month).reduce((s, e) => s + e.amount, 0);
  const lossesMonth = pf.loans
    .filter((l) => l.status === "perdido" && l.loan.closedAt && monthOf(l.loan.closedAt) === month)
    .reduce((s, l) => s + l.principalOutstanding, 0);
  return {
    receivable,
    capitalOnStreet: open.reduce((s, l) => s + l.principalOutstanding, 0),
    overdue: open.reduce((s, l) => s + l.overdue, 0),
    lateClients: new Set(open.filter((l) => l.daysLate > 0).map((l) => l.loan.clientId)).size,
    activeLoans: open.length,
    receivedToday: db.payments.filter((p) => p.date === pf.today).reduce((s, p) => s + p.amount, 0),
    receivedMonth: paysMonth.reduce((s, p) => s + p.amount, 0),
    lentMonth: db.loans.filter((l) => l.closedAs !== "cancelado" && monthOf(l.startDate) === month).reduce((s, l) => s + l.principal, 0),
    incomeMonth,
    expensesMonth,
    lossesMonth,
    profitMonth: incomeMonth - expensesMonth - lossesMonth,
    cash: cashBalance(db),
    par30: receivable > 0 ? late30 / receivable : 0,
  };
}

/* ───────────────────────────── daily mission (gamification) ───────────────────────────── */

export interface DueItem {
  loan: LoanView;
  client: ClientView;
  amount: Cents; // remaining on installments due up to today
  dueDate: ISODate; // oldest unpaid
  daysLate: number;
}

/** Everything that should be collected today: installments due today plus anything overdue. */
export function dueToday(pf: Portfolio): DueItem[] {
  const out: DueItem[] = [];
  for (const l of pf.loans) {
    if (!isOpen(l)) continue;
    const items = l.schedule.filter((i) => i.remaining > 0 && i.dueDate <= pf.today);
    const amount = items.reduce((s, i) => s + i.remaining, 0) + (l.overdue - l.schedule.filter((i) => i.status === "atrasado").reduce((s, i) => s + i.remaining, 0));
    if (amount <= 0) continue;
    const client = pf.clientById.get(l.loan.clientId);
    if (!client) continue;
    out.push({ loan: l, client, amount, dueDate: items[0]?.dueDate ?? pf.today, daysLate: l.daysLate });
  }
  return out.sort((a, b) => b.daysLate - a.daysLate || b.amount - a.amount);
}

export function upcoming(pf: Portfolio, days = 7): DueItem[] {
  const until = addDays(pf.today, days);
  const out: DueItem[] = [];
  for (const l of pf.loans) {
    if (!isOpen(l)) continue;
    const next = l.schedule.find((i) => i.remaining > 0 && i.dueDate > pf.today && i.dueDate <= until);
    const client = pf.clientById.get(l.loan.clientId);
    if (next && client && l.daysLate === 0) out.push({ loan: l, client, amount: next.remaining, dueDate: next.dueDate, daysLate: 0 });
  }
  return out.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export interface Mission {
  target: Cents;
  collected: Cents;
  progress: number;
  streak: number;
}

/**
 * Today's goal = what was owed at the start of the day (due today + overdue).
 * Streak = consecutive past days (with something due) on which every installment due
 * that day was paid by the end of that day. Days with nothing due don't break it.
 */
export function mission(db: Db, pf: Portfolio): Mission {
  const collected = db.payments.filter((p) => p.date === pf.today).reduce((s, p) => s + p.amount, 0);
  const owedNow = dueToday(pf).reduce((s, d) => s + d.amount, 0);
  const target = owedNow + collected;

  const insts = pf.loans.filter((l) => l.status !== "cancelado").flatMap((l) => l.schedule);
  const byDay = new Map<ISODate, typeof insts>();
  for (const i of insts) {
    const a = byDay.get(i.dueDate);
    if (a) a.push(i);
    else byDay.set(i.dueDate, [i]);
  }
  const perfect = (d: ISODate) => (byDay.get(d) ?? []).every((i) => i.paidAt !== undefined && i.paidAt <= d);
  let streak = 0;
  if (byDay.has(pf.today) && perfect(pf.today)) streak++;
  for (let k = 1; k <= 365; k++) {
    const d = addDays(pf.today, -k);
    if (!byDay.has(d)) continue;
    if (!perfect(d)) break;
    streak++;
  }
  return { target, collected, progress: target > 0 ? Math.min(1, collected / target) : 1, streak };
}

/* ───────────────────────────── reports ───────────────────────────── */

export interface DayFlow {
  date: ISODate;
  received: Cents;
  lent: Cents;
}

export function cashflow(db: Db, endDate: ISODate, days = 30): DayFlow[] {
  const out: DayFlow[] = [];
  for (let k = days - 1; k >= 0; k--) {
    const d = addDays(endDate, -k);
    out.push({
      date: d,
      received: db.payments.filter((p) => p.date === d).reduce((s, p) => s + p.amount, 0),
      lent: db.loans.filter((l) => l.startDate === d && l.closedAs !== "cancelado").reduce((s, l) => s + l.principal, 0),
    });
  }
  return out;
}

export function expensesByCategory(db: Db, month: string): { category: ExpenseCategory; amount: Cents }[] {
  const m = new Map<ExpenseCategory, Cents>();
  for (const e of db.expenses) if (monthOf(e.date) === month) m.set(e.category, (m.get(e.category) ?? 0) + e.amount);
  return [...m.entries()].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
}

export interface CollectorStats {
  collector: Collector;
  collected: Cents;
  commission: Cents;
  payments: number;
  clients: number;
}

export function collectorStats(db: Db, month: string): CollectorStats[] {
  return db.collectors.map((c) => {
    const pays = db.payments.filter((p) => p.collectorId === c.id && monthOf(p.date) === month);
    const collected = pays.reduce((s, p) => s + p.amount, 0);
    return {
      collector: c,
      collected,
      commission: Math.round((collected * c.commissionPercent) / 100),
      payments: pays.length,
      clients: db.clients.filter((cl) => cl.collectorId === c.id).length,
    };
  });
}

export interface MonthReport {
  month: string;
  received: Cents;
  lent: Cents;
  income: Cents;
  expenses: Cents;
  losses: Cents;
  profit: Cents;
  newClients: number;
  loansOpened: number;
  loansClosed: number;
  payments: number;
}

export function monthReport(db: Db, pf: Portfolio, month: string): MonthReport {
  const pays = db.payments.filter((p) => monthOf(p.date) === month);
  const income = pays.reduce((s, p) => {
    const v = pf.loanById.get(p.loanId);
    return s + (v ? incomeShare(v, p.amount) : 0);
  }, 0);
  const expenses = db.expenses.filter((e) => monthOf(e.date) === month).reduce((s, e) => s + e.amount, 0);
  const losses = pf.loans
    .filter((l) => l.status === "perdido" && l.loan.closedAt && monthOf(l.loan.closedAt) === month)
    .reduce((s, l) => s + l.principalOutstanding, 0);
  return {
    month,
    received: pays.reduce((s, p) => s + p.amount, 0),
    lent: db.loans.filter((l) => l.closedAs !== "cancelado" && monthOf(l.startDate) === month).reduce((s, l) => s + l.principal, 0),
    income,
    expenses,
    losses,
    profit: income - expenses - losses,
    newClients: db.clients.filter((c) => monthOf(c.createdAt.slice(0, 10)) === month).length,
    loansOpened: db.loans.filter((l) => monthOf(l.startDate) === month).length,
    loansClosed: pf.loans.filter((l) => l.status === "quitado" && l.lastPaymentDate && monthOf(l.lastPaymentDate) === month).length,
    payments: pays.length,
  };
}

export { FREQUENCIES };
