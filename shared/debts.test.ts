import { describe, expect, it } from "vitest";
import { emptyDb, type Db } from "./types.ts";
import { balanceOf } from "./money.ts";
import { debtTotals, debtView } from "./debts.ts";
import { applyMutation } from "../server/mutations.ts";

const base = (): Db => {
  const db = emptyDb();
  db.wallets.push({ id: "m", name: "M-Pesa", kind: "mpesa", provider: "mpesa", initialBalance: 100_000, createdAt: "2026-11-01T00:00:00Z" });
  db.wallets.push({ id: "d", name: "Dinheiro em mão", kind: "dinheiro", initialBalance: 0, createdAt: "2026-11-01T00:00:00Z" });
  return db;
};

describe("Estou a dever", () => {
  it("money lent to me comes into the wallet; each 'Paguei' takes it back out, to the centavo", () => {
    const db = base();
    const id = applyMutation(db, "debt.create", { name: "Tio Zé", amount: 500_000, toReturn: 600_000, date: "2026-12-01", dueDate: "2026-12-31", walletId: "m" }) as string;
    expect(balanceOf(db, "m")).toBe(600_000);
    let v = debtView(db.debts[0], "2026-12-10");
    expect(v).toMatchObject({ owed: 600_000, interest: 100_000, paid: 0, left: 600_000, done: false, late: false });

    applyMutation(db, "debt.pay", { debtId: id, amount: 250_050, date: "2026-12-05", walletId: "m" });
    applyMutation(db, "debt.pay", { debtId: id, amount: 100_000, date: "2026-12-06", walletId: "" }); // paid from outside the wallets
    expect(balanceOf(db, "m")).toBe(600_000 - 250_050);
    v = debtView(db.debts[0], "2026-12-10");
    expect(v.paid).toBe(350_050);
    expect(v.left).toBe(249_950);
    expect(() => applyMutation(db, "debt.pay", { debtId: id, amount: 249_951, date: "2026-12-07", walletId: "m" })).toThrow(/maior do que falta/);

    applyMutation(db, "debt.pay", { debtId: id, amount: 249_950, date: "2026-12-07", walletId: "d" });
    expect(debtView(db.debts[0], "2027-01-10")).toMatchObject({ left: 0, done: true, late: false });
    expect(() => applyMutation(db, "debt.pay", { debtId: id, amount: 1, date: "2026-12-08" })).toThrow(/já está paga/);
    expect(debtTotals(db, "2026-12-10")).toEqual({ left: 0, open: 0, late: 0 });
  });

  it("late when the promised day passed; undo and delete keep wallets and debt in step", () => {
    const db = base();
    const id = applyMutation(db, "debt.create", { name: "Vizinha Rita", amount: 20_000, date: "2026-11-20", dueDate: "2026-12-01", walletId: "d" }) as string;
    expect(debtTotals(db, "2026-12-10")).toEqual({ left: 20_000, open: 1, late: 1 });
    expect(debtView(db.debts[0], "2026-12-10").daysLate).toBe(9);

    const p = applyMutation(db, "debt.pay", { debtId: id, amount: 5_000, date: "2026-12-02", walletId: "d" }) as string;
    expect(balanceOf(db, "d")).toBe(15_000);
    applyMutation(db, "debt.unpay", { debtId: id, paymentId: p });
    expect(balanceOf(db, "d")).toBe(20_000);
    expect(db.debts[0].payments).toHaveLength(0);

    // deleting the "Paguei" movement from the history also takes it off the debt
    applyMutation(db, "debt.pay", { debtId: id, amount: 5_000, date: "2026-12-02", walletId: "d" });
    const t = db.txns.find((x) => x.debtPaymentId)!;
    applyMutation(db, "txn.delete", { id: t.id });
    expect(db.debts[0].payments).toHaveLength(0);

    applyMutation(db, "debt.delete", { id });
    expect(db.debts).toHaveLength(0);
    expect(db.txns).toHaveLength(0);
    expect(balanceOf(db, "d")).toBe(0);
  });

  it("refuses to give back less than was received", () => {
    const db = base();
    expect(() => applyMutation(db, "debt.create", { name: "X", amount: 10_000, toReturn: 9_000, date: "2026-12-01" })).toThrow(/não pode ser menor/);
    const id = applyMutation(db, "debt.create", { name: "X", amount: 10_000, date: "2026-12-01" }) as string;
    expect(db.txns).toHaveLength(0); // no wallet chosen
    applyMutation(db, "debt.update", { id, toReturn: 12_000, dueDate: "2026-12-20" });
    expect(debtView(db.debts[0], "2026-12-10")).toMatchObject({ owed: 12_000, interest: 2_000 });
  });

  it("fees: receiving keeps amount − fee in the wallet; paying takes amount + fee; the debt counts only the amount", () => {
    const db = base();
    const id = applyMutation(db, "debt.create", { name: "Banco amigo", amount: 300_000, toReturn: 330_000, date: "2026-12-01", walletId: "m", fee: 1_500 }) as string;
    expect(balanceOf(db, "m")).toBe(100_000 + 300_000 - 1_500);
    applyMutation(db, "debt.pay", { debtId: id, amount: 330_000, date: "2026-12-09", walletId: "m", fee: 2_000 });
    expect(balanceOf(db, "m")).toBe(100_000 + 300_000 - 1_500 - 330_000 - 2_000);
    expect(debtView(db.debts[0], "2026-12-10")).toMatchObject({ paid: 330_000, left: 0, done: true });
    expect(() => applyMutation(db, "debt.create", { name: "X", amount: 1_000, date: "2026-12-01", walletId: "m", fee: 1_000 })).toThrow(/taxa/);
  });
});
