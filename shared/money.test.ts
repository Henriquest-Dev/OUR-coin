import { describe, expect, it } from "vitest";
import { emptyDb } from "./types.ts";
import { applyMutation } from "../server/mutations.ts";
import { billsOfMonth, dueIn, incomesOfMonth, monthMoney, personTotals, totalBalance, walletViews } from "./money.ts";

describe("personal finance", () => {
  it("wallets, movements, fixed bills, salary, commissions and people", () => {
    const db = emptyDb();
    applyMutation(db, "setup.personal", {});
    applyMutation(db, "setup.personal", {}); // idempotent
    expect(db.wallets.map((w) => w.name)).toEqual(["Dinheiro em mão", "M-Pesa", "Banco"]);
    const [cash, mpesa, bank] = db.wallets.map((w) => w.id);
    applyMutation(db, "wallet.upsert", { id: bank, name: "BCI", kind: "banco", initialBalance: 1_000_000 });
    const emola = applyMutation(db, "wallet.upsert", { name: "e-Mola", kind: "emola", initialBalance: 50_000 })!;
    const food = db.categories.find((c) => c.name === "Alimentação")!.id;
    applyMutation(db, "category.upsert", { id: food, name: "Alimentação", kind: "despesa", budget: 300_000 });
    expect(applyMutation(db, "category.upsert", { name: "alimentação", kind: "despesa" })).toBe(food); // no duplicate field
    const mana = applyMutation(db, "person.upsert", { name: "Mana Rosa", phone: "84 111 2222", relation: "Família" })!;

    applyMutation(db, "txn.upsert", { kind: "despesa", date: "2026-12-02", amount: 120_000, walletId: cash, categoryId: food });
    applyMutation(db, "txn.upsert", { kind: "transferencia", date: "2026-12-02", amount: 200_000, walletId: bank, toWalletId: mpesa });
    applyMutation(db, "txn.upsert", { kind: "despesa", date: "2026-12-03", amount: 50_000, walletId: mpesa, personId: mana });
    applyMutation(db, "txn.upsert", { kind: "receita", date: "2026-12-03", amount: 20_000, walletId: emola, personId: mana });
    expect(() => applyMutation(db, "txn.upsert", { kind: "transferencia", date: "2026-12-02", amount: 1, walletId: bank })).toThrow();

    const rent = applyMutation(db, "bill.upsert", { name: "Renda", amount: 800_000, day: 31, walletId: bank })!;
    const salary = applyMutation(db, "income.upsert", { name: "Salário", kind: "salario", amount: 3_000_000, day: 25, walletId: bank })!;
    applyMutation(db, "income.upsert", { name: "Comissões", kind: "comissao", amount: 0 });
    expect(dueIn("2027-02", 31)).toBe("2027-02-28");
    expect(billsOfMonth(db, "2026-12", "2026-12-04")[0]).toMatchObject({ due: "2026-12-31", state: "depois" });
    applyMutation(db, "bill.pay", { id: rent, date: "2026-12-04" });
    expect(billsOfMonth(db, "2026-12", "2026-12-04")[0].state).toBe("pago");
    applyMutation(db, "income.receive", { id: salary, date: "2026-12-25" });
    const com = db.incomes.find((i) => i.kind === "comissao")!.id;
    expect(() => applyMutation(db, "income.receive", { id: com })).toThrow(/valor/);
    applyMutation(db, "income.receive", { id: com, amount: 150_000, walletId: cash, date: "2026-12-10" });
    expect(incomesOfMonth(db, "2026-12", "2026-12-26").find((i) => i.income.id === salary)?.state).toBe("pago");

    const views = walletViews(db, "2026-12");
    const bal = Object.fromEntries(views.map((v) => [v.wallet.name, v.balance]));
    expect(bal).toEqual({ "Dinheiro em mão": -120_000 + 150_000, "M-Pesa": 200_000 - 50_000, BCI: 1_000_000 - 200_000 - 800_000 + 3_000_000, "e-Mola": 70_000 });
    expect(totalBalance(views)).toBe(1_050_000 + 3_000_000 - 120_000 - 800_000 - 50_000 + 20_000 + 150_000);

    const mm = monthMoney(db, "2026-12", "2026-12-26");
    expect(mm).toMatchObject({ income: 3_170_000, expense: 970_000, billsPaid: 800_000, billsLeft: 0 });
    expect(mm.expenses.find((e) => e.category?.id === food)).toMatchObject({ amount: 120_000, budget: 300_000, used: 0.4 });
    expect(mm.incomes.find((e) => e.category?.name === "Salário")?.amount).toBe(3_000_000);
    expect(personTotals(db, mana)).toMatchObject({ received: 20_000, given: 50_000 });

    // wallet with history is archived, not deleted; person delete keeps the movements
    applyMutation(db, "wallet.delete", { id: emola });
    expect(db.wallets.find((w) => w.id === emola)?.archived).toBe(true);
    applyMutation(db, "person.delete", { id: mana });
    expect(db.txns.filter((t) => t.personId)).toHaveLength(0);
  });
});
