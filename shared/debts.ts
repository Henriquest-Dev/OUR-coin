/*
 * "Estou a dever": money people lent me. The money received goes into a wallet; every
 * "Paguei" takes the payment back out of a wallet. Exact centavos, no rounding.
 */
import type { Cents, Db, Debt, ISODate } from "./types.ts";

export interface DebtView {
  debt: Debt;
  /** what I must give back in total */
  owed: Cents;
  /** interest agreed: owed − received (never negative) */
  interest: Cents;
  paid: Cents;
  /** still to pay */
  left: Cents;
  done: boolean;
  /** promised date passed and still owing */
  late: boolean;
  daysLate: number;
}

export const debtOwed = (d: Debt): Cents => Math.max(d.toReturn ?? d.amount, d.amount);

export function debtView(d: Debt, today: ISODate): DebtView {
  const owed = debtOwed(d);
  const paid = (d.payments ?? []).reduce((s, p) => s + p.amount, 0);
  const left = Math.max(0, owed - paid);
  const late = left > 0 && !!d.dueDate && d.dueDate < today;
  const daysLate = late ? Math.round((Date.parse(today) - Date.parse(d.dueDate!)) / 86_400_000) : 0;
  return { debt: d, owed, interest: owed - d.amount, paid, left, done: left === 0, late, daysLate };
}

/** all debts, open ones first (late, then nearest promised date), paid ones last */
export function debtViews(db: Db, today: ISODate): DebtView[] {
  return (db.debts ?? [])
    .map((d) => debtView(d, today))
    .sort((a, b) => Number(a.done) - Number(b.done) || b.daysLate - a.daysLate || (a.debt.dueDate ?? "9").localeCompare(b.debt.dueDate ?? "9") || b.debt.date.localeCompare(a.debt.date));
}

export function debtTotals(db: Db, today: ISODate): { left: Cents; open: number; late: number } {
  const open = debtViews(db, today).filter((v) => !v.done);
  return { left: open.reduce((s, v) => s + v.left, 0), open: open.length, late: open.filter((v) => v.late).length };
}
