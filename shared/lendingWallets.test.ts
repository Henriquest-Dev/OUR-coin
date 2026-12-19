import { describe, expect, it } from "vitest";
import { emptyDb, type Db } from "./types.ts";
import { balanceOf, monthMoney } from "./money.ts";
import { applyMutation } from "../server/mutations.ts";

const base = (): Db => {
  const db = emptyDb();
  db.wallets.push({ id: "m", name: "M-Pesa", kind: "mpesa", provider: "mpesa", initialBalance: 1_000_000, createdAt: "2026-11-01T00:00:00Z" });
  db.wallets.push({ id: "d", name: "Dinheiro em mão", kind: "dinheiro", initialBalance: 0, createdAt: "2026-11-01T00:00:00Z" });
  return db;
};
const loan = (db: Db, walletId?: string) => {
  const clientId = applyMutation(db, "client.upsert", { name: "Ana Mabote", phone: "841234567" }) as string;
  return applyMutation(db, "loan.create", { clientId, principal: 500_000, interestMode: "total", rate: 20, frequency: "mensal", installments: 1, startDate: "2026-12-01", firstDueDate: "2026-12-31", walletId }) as string;
};

describe("lending lives in the wallets", () => {
  it("a sending fee leaves the same wallet on top of the loan, but the client does not owe it", () => {
    const db = base();
    const clientId = applyMutation(db, "client.upsert", { name: "Rui", phone: "841234500" }) as string;
    const id = applyMutation(db, "loan.create", { clientId, principal: 500_000, interestMode: "total", rate: 20, frequency: "mensal", installments: 1, startDate: "2026-12-01", firstDueDate: "2026-12-31", walletId: "m", fee: 2_500 }) as string;
    expect(balanceOf(db, "m")).toBe(1_000_000 - 500_000 - 2_500);
    expect(db.txns.find((t) => t.loanId === id)).toMatchObject({ amount: 500_000, fee: 2_500 });
    expect(db.loans.find((l) => l.id === id)?.principal).toBe(500_000);
    expect(monthMoney(db, "2026-12", "2026-12-06").expense).toBe(502_500);
    // deleting the loan gives the fee back too
    applyMutation(db, "loan.delete", { id });
    expect(balanceOf(db, "m")).toBe(1_000_000);
  });

  it("money lent leaves the chosen wallet as a spending, and a payment comes back in", () => {
    const db = base();
    const id = loan(db, "m");
    expect(balanceOf(db, "m")).toBe(1_000_000 - 500_000);
    const out = db.txns.find((t) => t.loanId === id)!;
    expect(out.kind).toBe("despesa");
    expect(db.categories.find((c) => c.id === out.categoryId)?.name).toBe("Empréstimos");
    expect(monthMoney(db, "2026-12", "2026-12-06").expense).toBe(500_000);

    // paid in cash: lands in the only cash wallet without being asked
    const p = applyMutation(db, "payment.create", { loanId: id, date: "2026-12-05", amount: 200_000, method: "dinheiro" }) as string;
    expect(balanceOf(db, "d")).toBe(200_000);
    expect(db.txns.find((t) => t.paymentId === p)?.kind).toBe("receita");

    // chosen wallet wins; "" keeps the wallets untouched
    applyMutation(db, "payment.create", { loanId: id, date: "2026-12-05", amount: 100_000, method: "dinheiro", walletId: "m" });
    expect(balanceOf(db, "m")).toBe(600_000);
    applyMutation(db, "payment.create", { loanId: id, date: "2026-12-05", amount: 100_000, method: "dinheiro", walletId: "" });
    expect(balanceOf(db, "m") + balanceOf(db, "d")).toBe(800_000);

    // undoing a payment takes it back out of the wallet
    applyMutation(db, "payment.delete", { id: p });
    expect(balanceOf(db, "d")).toBe(0);
  });

  it("deleting a loan removes its movements; no wallet means no movement", () => {
    const db = base();
    const id = loan(db, "m");
    const p = applyMutation(db, "payment.create", { loanId: id, date: "2026-12-05", amount: 100_000, method: "mpesa" }) as string;
    expect(balanceOf(db, "m")).toBe(600_000);
    applyMutation(db, "payment.delete", { id: p });
    applyMutation(db, "loan.delete", { id });
    expect(db.txns).toHaveLength(0);
    expect(balanceOf(db, "m")).toBe(1_000_000);

    const db2 = base();
    loan(db2, "");
    loan(db2);
    expect(db2.txns).toHaveLength(0);
  });
});
