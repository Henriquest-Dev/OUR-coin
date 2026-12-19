import { describe, expect, it } from "vitest";
import { emptyDb } from "./types.ts";
import { applyMutation, lastIds } from "../server/mutations.ts";
import { balanceOf, explainGap, runningBalance, billsOfMonth, dueIn, incomesOfMonth, monthMoney, personTotals, personTxns, pickWallet, totalBalance, walletViews } from "./money.ts";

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
    // wallets opened this month with money count as money in: 1 050 000 + 3 170 000
    expect(mm).toMatchObject({ income: 4_220_000, opening: 1_050_000, expense: 970_000, billsPaid: 800_000, billsLeft: 0 });
    // everything started this month: what is left = what is in the wallets
    expect(mm.net).toBe(totalBalance(views));
    expect(mm.expenses.find((e) => e.category?.id === food)).toMatchObject({ amount: 120_000, budget: 300_000, used: 0.4 });
    expect(mm.incomes.find((e) => e.category?.name === "Salário")?.amount).toBe(3_000_000);
    expect(personTotals(db, mana)).toMatchObject({ received: 20_000, given: 50_000 });
    // money she lent me (Estou a dever, typed by name) and what I paid back count under her name too
    const debt = applyMutation(db, "debt.create", { name: "mana rosa", amount: 100_000, toReturn: 110_000, date: "2026-12-05", walletId: cash })!;
    applyMutation(db, "debt.pay", { debtId: debt, amount: 110_000, date: "2026-12-20", walletId: cash });
    expect(personTxns(db, mana)).toHaveLength(4);
    expect(personTotals(db, mana)).toMatchObject({ received: 120_000, given: 160_000 });
    applyMutation(db, "debt.delete", { id: debt });
    expect(personTotals(db, mana)).toMatchObject({ received: 20_000, given: 50_000 });

    // wallet with history is archived, not deleted; person delete keeps the movements
    applyMutation(db, "wallet.delete", { id: emola });
    expect(db.wallets.find((w) => w.id === emola)?.archived).toBe(true);
    applyMutation(db, "person.delete", { id: mana });
    expect(db.txns.filter((t) => t.personId)).toHaveLength(0);
  });

  it("110 put in e-Mola, 60 spent on internet: 50 left, taken from e-Mola", () => {
    const db = emptyDb();
    applyMutation(db, "setup.personal", {});
    const emola = applyMutation(db, "wallet.upsert", { name: "e-Mola", kind: "emola", initialBalance: 11_000 })!;
    // no wallet said: the one with the money pays, not the empty bank
    expect(pickWallet(db, 6_000)).toBe(emola);
    applyMutation(db, "txn.upsert", { kind: "despesa", date: db.wallets[0].createdAt.slice(0, 10), amount: 6_000, walletId: emola });
    const month = db.wallets[0].createdAt.slice(0, 7);
    const views = walletViews(db, month);
    const mm = monthMoney(db, month);
    expect(totalBalance(views)).toBe(5_000);
    expect(mm).toMatchObject({ income: 11_000, expense: 6_000, net: 5_000 });
    expect(views.find((v) => v.wallet.id === emola)?.balance).toBe(5_000);
    expect(views.filter((v) => v.wallet.id !== emola).every((v) => v.balance === 0)).toBe(true);
    // nothing can pay 200 MT
    expect(pickWallet(db, 20_000)).toBeUndefined();
  });

  it("deleting an expense that a balance correction cancelled does not give the money back twice", () => {
    const db = emptyDb();
    applyMutation(db, "setup.personal", {});
    const banco = db.wallets.find((w) => w.kind === "banco")!.id;
    const emola = applyMutation(db, "wallet.upsert", { name: "e-Mola", kind: "emola", initialBalance: 11_000 })!;
    const day = db.wallets[0].createdAt.slice(0, 10);
    const month = day.slice(0, 7);
    const total = () => totalBalance(walletViews(db, month));
    // the wrong record: 60 out of an empty bank
    const wrong = applyMutation(db, "txn.upsert", { kind: "despesa", date: day, amount: 6_000, walletId: banco })!;
    expect(balanceOf(db, banco)).toBe(-6_000);
    // the owner types 0 on the bank: a visible correction, the opening balance stays as it was
    applyMutation(db, "wallet.setBalance", { id: banco, balance: 0 });
    expect(db.wallets.find((w) => w.id === banco)?.initialBalance).toBe(0);
    expect(db.txns.filter((t) => t.adjust)).toMatchObject([{ kind: "receita", amount: 6_000, walletId: banco, note: "Acerto de saldo" }]);
    expect(balanceOf(db, banco)).toBe(0);
    // then deletes the wrong record: the correction goes with it, the money does not come back again
    applyMutation(db, "txn.delete", { id: wrong });
    expect(db.txns).toHaveLength(0);
    expect(balanceOf(db, banco)).toBe(0);
    expect(total()).toBe(11_000);
    // the right record, from e-Mola, then deleted too: back to exactly 110
    const right = applyMutation(db, "txn.upsert", { kind: "despesa", date: day, amount: 6_000, walletId: emola })!;
    expect(total()).toBe(5_000);
    expect(monthMoney(db, month)).toMatchObject({ income: 11_000, expense: 6_000, net: 5_000 });
    applyMutation(db, "txn.delete", { id: right });
    expect(total()).toBe(11_000);
    expect(monthMoney(db, month).net).toBe(11_000);
    // a correction on its own counts in what is left, but not as income or spending
    applyMutation(db, "wallet.setBalance", { id: emola, balance: 10_000 });
    expect(monthMoney(db, month)).toMatchObject({ income: 11_000, expense: 0, adjust: -1_000, net: 10_000 });
    expect(monthMoney(db, month).net).toBe(total());
    // typing the same balance records nothing
    applyMutation(db, "wallet.setBalance", { id: emola, balance: 10_000 });
    expect(db.txns.filter((t) => t.adjust)).toHaveLength(1);
  });

  it("random records and deletes always keep wallets = opening + in − out", () => {
    const db = emptyDb();
    applyMutation(db, "setup.personal", {});
    const ids = db.wallets.map((w) => w.id);
    const day = db.wallets[0].createdAt.slice(0, 10);
    let seed = 7;
    const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2 ** 31), seed % n);
    const live = new Map<string, number>();
    for (let i = 0; i < 400; i++) {
      const op = rnd(4);
      if (op < 2 || !live.size) {
        const amount = 100 * (1 + rnd(5000));
        const kind = rnd(2) ? "despesa" : "receita";
        const id = applyMutation(db, "txn.upsert", { kind, date: day, amount, walletId: ids[rnd(ids.length)] })!;
        live.set(id, kind === "receita" ? amount : -amount);
      } else {
        const id = [...live.keys()][rnd(live.size)];
        applyMutation(db, "txn.delete", { id });
        live.delete(id);
      }
      const want = [...live.values()].reduce((s, x) => s + x, 0);
      expect(totalBalance(walletViews(db, day.slice(0, 7)))).toBe(want);
      expect(monthMoney(db, day.slice(0, 7)).net).toBe(want);
    }
  });

  it("changes made offline keep the ids the phone gave them", () => {
    const phone = emptyDb();
    applyMutation(phone, "setup.personal", {});
    const server = structuredClone(phone);
    const w = phone.wallets[0].id;
    // on the phone, offline: create, then edit the same record
    const id = applyMutation(phone, "txn.upsert", { kind: "despesa", date: "2026-12-06", amount: 3_700, walletId: w })!;
    const ids = lastIds();
    expect(ids).toEqual([id]);
    applyMutation(phone, "txn.upsert", { id, kind: "despesa", date: "2026-12-06", amount: 4_000, walletId: w });
    // back online: the server replays both with the same id
    expect(applyMutation(server, "txn.upsert", { kind: "despesa", date: "2026-12-06", amount: 3_700, walletId: w }, ids)).toBe(id);
    applyMutation(server, "txn.upsert", { id, kind: "despesa", date: "2026-12-06", amount: 4_000, walletId: w });
    expect(server.txns).toEqual(phone.txns.map((t) => ({ ...t, createdAt: expect.any(String) })));
    // an id already in use, or not an id at all, is never taken
    expect(applyMutation(server, "txn.upsert", { kind: "receita", date: "2026-12-06", amount: 100, walletId: w }, [id])).not.toBe(id);
    expect(applyMutation(server, "txn.upsert", { kind: "receita", date: "2026-12-06", amount: 100, walletId: w }, ["x"])).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("statement balance after each movement, and why the balance does not match", () => {
    const db = emptyDb();
    applyMutation(db, "setup.personal", { wallets: [{ provider: "mpesa", balance: 50_000 }, { provider: "emola", balance: 11_000 }] });
    const [mpesa, emola] = db.wallets.map((w) => w.id);
    const a = applyMutation(db, "txn.upsert", { kind: "despesa", date: "2026-12-01", amount: 6_000, walletId: mpesa })!;
    const b = applyMutation(db, "txn.upsert", { kind: "receita", date: "2026-12-02", amount: 10_000, walletId: mpesa })!;
    const c = applyMutation(db, "txn.upsert", { kind: "transferencia", date: "2026-12-03", amount: 4_000, walletId: mpesa, toWalletId: emola })!;
    const run = runningBalance(db, mpesa);
    expect([run.get(a), run.get(b), run.get(c)]).toEqual([44_000, 54_000, 50_000]);
    expect(runningBalance(db, emola).get(c)).toBe(15_000);
    // the phone says M-Pesa has 500: nothing to explain
    expect(explainGap(db, mpesa, 50_000, "2026-12-05")).toEqual({ gap: 0, hints: [] });
    // the 60 was really paid by e-Mola, recorded on M-Pesa: M-Pesa shows 60 more than the app
    const h = explainGap(db, mpesa, 56_000, "2026-12-05");
    expect(h.gap).toBe(6_000);
    expect(h.hints[0]).toMatchObject({ kind: "here", txn: { id: a } });
    // a spending recorded twice
    const d1 = applyMutation(db, "txn.upsert", { kind: "despesa", date: "2026-12-04", amount: 3_000, walletId: emola })!;
    const d2 = applyMutation(db, "txn.upsert", { kind: "despesa", date: "2026-12-04", amount: 3_000, walletId: emola })!;
    const e = explainGap(db, emola, balanceOf(db, emola) + 3_000, "2026-12-05");
    expect(e.hints[0]).toMatchObject({ kind: "double", txn: { id: d1 }, twin: { id: d2 } });
    // money in recorded in the wrong wallet: it belongs to e-Mola
    expect(explainGap(db, emola, balanceOf(db, emola) + 10_000, "2026-12-05").hints).toContainEqual(expect.objectContaining({ kind: "elsewhere", txn: expect.objectContaining({ id: b }) }));
  });
});
