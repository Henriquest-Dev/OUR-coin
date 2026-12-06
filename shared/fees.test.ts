import { describe, expect, it } from "vitest";
import { emptyDb, type Db, type Txn } from "./types.ts";
import { balanceOf, monthMoney, runningBalance } from "./money.ts";
import { applyMutation } from "../server/mutations.ts";

const base = (): Db => {
  const db = emptyDb();
  db.wallets.push({ id: "m", name: "M-Pesa", kind: "mpesa", provider: "mpesa", initialBalance: 500000, createdAt: "2026-11-01T00:00:00Z" });
  db.wallets.push({ id: "e", name: "e-Mola", kind: "emola", provider: "emola", initialBalance: 0, createdAt: "2026-11-01T00:00:00Z" });
  return db;
};
const tx = (t: Partial<Txn>): Txn => ({ id: Math.random().toString(36).slice(2), date: "2026-12-05", kind: "despesa", amount: 0, walletId: "m", createdAt: "2026-12-05T10:00:00Z", ...t });

describe("fees", () => {
  it("come off the same wallet as the money, in every kind of movement", () => {
    const db = base();
    db.txns.push(tx({ kind: "despesa", amount: 100000, fee: 1000 })); // 1 000 + 10
    expect(balanceOf(db, "m")).toBe(500000 - 101000);
    db.txns.push(tx({ kind: "transferencia", amount: 50000, fee: 500, toWalletId: "e" })); // 500 + 5 → 500 arrive
    expect(balanceOf(db, "m")).toBe(500000 - 101000 - 50500);
    expect(balanceOf(db, "e")).toBe(50000);
    db.txns.push(tx({ kind: "receita", amount: 20000, fee: 300, walletId: "e" })); // 200 − 3
    expect(balanceOf(db, "e")).toBe(50000 + 19700);
  });

  it("count as spending (Taxas) so the month adds up to the wallets", () => {
    const db = base();
    db.txns.push(tx({ kind: "despesa", amount: 100000, fee: 1000 }));
    db.txns.push(tx({ kind: "transferencia", amount: 50000, fee: 500, toWalletId: "e" }));
    db.txns.push(tx({ kind: "receita", amount: 20000, fee: 300, walletId: "e" }));
    const mm = monthMoney(db, "2026-12", "2026-12-06");
    expect(mm.expenses.find((e) => e.category?.id === "__taxas")?.amount).toBe(1800);
    expect(mm.expense).toBe(100000 + 1800);
    // what the month says is left = what the wallets moved
    const moved = balanceOf(db, "m") + balanceOf(db, "e") - 500000;
    expect(mm.net).toBe(moved);
    const after = runningBalance(db, "m");
    expect([...after.values()].at(-1)).toBe(balanceOf(db, "m"));
  });

  it("is saved, edited and removed with the movement", () => {
    const db = base();
    const id = applyMutation(db, "txn.upsert", { kind: "despesa", amount: 100000, fee: 1000, walletId: "m", date: "2026-12-05" }) as string;
    expect(balanceOf(db, "m")).toBe(399000);
    applyMutation(db, "txn.upsert", { id, kind: "despesa", amount: 100000, walletId: "m", date: "2026-12-04", note: "renda ao Sr. Jó" });
    expect(balanceOf(db, "m")).toBe(400000);
    expect(db.txns[0]).toMatchObject({ date: "2026-12-04", note: "renda ao Sr. Jó" });
    expect(db.txns[0].fee).toBeUndefined();
    applyMutation(db, "txn.delete", { id });
    expect(balanceOf(db, "m")).toBe(500000);
  });

  it("income keeps its justification; receiving can carry a note and a fee", () => {
    const db = base();
    const inc = applyMutation(db, "income.upsert", { name: "Comissões", kind: "comissao", amount: 450000, day: 5, notes: "Vendas de terrenos; metade para a poupança" }) as string;
    expect(db.incomes[0].notes).toBe("Vendas de terrenos; metade para a poupança");
    applyMutation(db, "income.receive", { id: inc, amount: 450000, walletId: "m", note: "Venda do lote 12", fee: 2000 });
    expect(db.txns[0]).toMatchObject({ note: "Venda do lote 12", fee: 2000 });
    expect(balanceOf(db, "m")).toBe(500000 + 450000 - 2000);
  });
});
