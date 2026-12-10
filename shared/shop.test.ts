import { describe, expect, it } from "vitest";
import { emptyDb } from "./types.ts";
import { applyMutation } from "../server/mutations.ts";
import { cashBetween, customerViews, fiadoReminder, lowStock, receiptText, shopOf, shopReport, shopSummary, tillExpected } from "./shop.ts";

const D = "2026-12-07";
const setup = () => {
  const db = emptyDb();
  applyMutation(db, "shop.settings", { name: "Loja da Mamã Rosa" });
  const arroz = applyMutation(db, "shop.product.upsert", { name: "Arroz 1kg", price: 9_000, cost: 7_000, stock: 10, lowAt: 3 })!;
  const oleo = applyMutation(db, "shop.product.upsert", { name: "Óleo 1L", price: 15_000, cost: 12_000, stock: 4, lowAt: 2 })!;
  const ana = applyMutation(db, "shop.customer.upsert", { name: "Ana Cossa", phone: "84 123 4567", tags: ["Vizinha"] })!;
  return { db, arroz, oleo, ana };
};

describe("Negócio", () => {
  it("a cash sale: stock goes down, till goes up, profit from the cost", () => {
    const { db, arroz, oleo } = setup();
    applyMutation(db, "shop.sale", { items: [{ productId: arroz, name: "Arroz 1kg", qty: 2, price: 9_000 }, { productId: oleo, name: "Óleo 1L", qty: 1, price: 15_000 }], discount: 1_000, paid: 32_000, method: "dinheiro", date: D });
    const sh = shopOf(db);
    expect(sh.products.map((p) => p.stock)).toEqual([8, 3]);
    expect(sh.sales[0]).toMatchObject({ total: 32_000, paid: 32_000 });
    const s = shopSummary(db, D);
    expect(s).toMatchObject({ todaySales: 32_000, todayCount: 1, fiado: 0 });
    // profit: (2×20 + 30) − 10 of discount = 60 MT
    expect(s.todayProfit).toBe(6_000);
    expect(tillExpected(db, D)).toBe(32_000);
  });

  it("fiado: owed per customer, payments clear the oldest first, can't overpay, receipt and reminder", () => {
    const { db, arroz, ana } = setup();
    const s1 = applyMutation(db, "shop.sale", { customerId: ana, items: [{ productId: arroz, name: "Arroz 1kg", qty: 3, price: 9_000 }], paid: 7_000, method: "mpesa", date: "2026-12-01" })!;
    applyMutation(db, "shop.sale", { customerId: ana, items: [{ name: "Pão", qty: 5, price: 1_000 }], paid: 0, method: "dinheiro", date: "2026-12-05" });
    let v = customerViews(db)[0];
    expect(v).toMatchObject({ owes: 20_000 + 5_000, spent: 32_000, visits: 2, owingSince: "2026-12-01" });
    expect(() => applyMutation(db, "shop.payment", { customerId: ana, amount: 30_000, method: "emola" })).toThrow(/só deve 250/);
    applyMutation(db, "shop.payment", { customerId: ana, amount: 20_000, method: "emola", date: D });
    v = customerViews(db)[0];
    expect(v).toMatchObject({ owes: 5_000, owingSince: "2026-12-05" });
    // till by method: 70 M-Pesa at the sale, 200 e-Mola paying fiado
    const cash = cashBetween(db, "2026-12-01", D);
    expect(cash.by).toMatchObject({ mpesa: 7_000, emola: 20_000, dinheiro: 0 });
    expect(cash).toMatchObject({ sales: 7_000, fiadoIn: 20_000, net: 27_000 });
    // fiado without a customer is refused; paying more than the sale too
    expect(() => applyMutation(db, "shop.sale", { items: [{ name: "Pão", qty: 1, price: 1_000 }], paid: 0 })).toThrow(/escolha o cliente/);
    expect(() => applyMutation(db, "shop.sale", { items: [{ name: "Pão", qty: 1, price: 1_000 }], paid: 2_000 })).toThrow(/Pago a mais/);
    // texts
    const sale = shopOf(db).sales.find((s) => s.id === s1)!;
    expect(receiptText(db, sale)).toContain("*Loja da Mamã Rosa*");
    expect(receiptText(db, sale)).toContain("Fica a dever: 200,00 MT".replace(",00", ""));
    expect(fiadoReminder(db, v)).toMatch(/Olá Ana.*50 MT/);
    // can't remove a customer who still owes
    expect(() => applyMutation(db, "shop.customer.delete", { id: ana })).toThrow(/ainda deve/);
  });

  it("deleting undoes exactly: sale returns stock, stock purchase returns money and units", () => {
    const { db, arroz } = setup();
    const before = JSON.stringify(shopOf(db).products);
    const sale = applyMutation(db, "shop.sale", { items: [{ productId: arroz, name: "Arroz 1kg", qty: 4, price: 9_000 }], paid: 36_000 })!;
    applyMutation(db, "shop.sale.delete", { id: sale });
    expect(JSON.stringify(shopOf(db).products)).toBe(before);
    // bought 20 bags for 1 300 MT: stock +20, new unit cost 65, money out of the till
    const buy = applyMutation(db, "shop.stock", { productId: arroz, qty: 20, cost: 130_000, method: "dinheiro", date: D })!;
    expect(shopOf(db).products[0]).toMatchObject({ stock: 30, cost: 6_500 });
    expect(cashBetween(db, D, D)).toMatchObject({ out: 130_000, net: -130_000 });
    applyMutation(db, "shop.move.delete", { id: buy });
    expect(shopOf(db).products[0].stock).toBe(10);
    expect(cashBetween(db, D, D).net).toBe(0);
  });

  it("low stock, reports, day closing and tasks", () => {
    const { db, arroz, oleo, ana } = setup();
    applyMutation(db, "shop.sale", { customerId: ana, items: [{ productId: oleo, name: "Óleo 1L", qty: 2, price: 15_000 }], paid: 30_000, date: D });
    applyMutation(db, "shop.sale", { items: [{ productId: arroz, name: "Arroz 1kg", qty: 1, price: 9_000 }], paid: 9_000, date: D });
    expect(lowStock(db).map((p) => p.name)).toEqual(["Óleo 1L"]);
    const r = shopReport(db, D, 7);
    expect(r).toMatchObject({ total: 39_000, count: 2, average: 19_500, profit: 6_000 + 2_000 });
    expect(r.products[0]).toMatchObject({ name: "Óleo 1L", qty: 2, total: 30_000 });
    expect(r.customers[0]).toMatchObject({ customer: { name: "Ana Cossa" }, total: 30_000 });
    expect(r.days.at(-1)).toEqual({ date: D, total: 39_000 });
    applyMutation(db, "shop.close", { date: D, counted: 38_000 });
    expect(shopOf(db).closings).toEqual([expect.objectContaining({ date: D, counted: 38_000, expected: 39_000 })]);
    const t = applyMutation(db, "shop.task.upsert", { title: "Ligar à Ana sobre a encomenda", due: D, customerId: ana })!;
    expect(shopSummary(db, D).tasks).toHaveLength(1);
    applyMutation(db, "shop.task.done", { id: t, done: true });
    expect(shopSummary(db, D).tasks).toHaveLength(0);
  });

  it("customers: same phone refused, removed with history = archived", () => {
    const { db, ana } = setup();
    expect(() => applyMutation(db, "shop.customer.upsert", { name: "Outra", phone: "841234567" })).toThrow(/Já existe/);
    applyMutation(db, "shop.sale", { customerId: ana, items: [{ name: "Pão", qty: 1, price: 1_000 }], paid: 1_000 });
    applyMutation(db, "shop.customer.delete", { id: ana });
    expect(shopOf(db).customers[0].archived).toBe(true);
    const bob = applyMutation(db, "shop.customer.upsert", { name: "Bob" })!;
    applyMutation(db, "shop.customer.delete", { id: bob });
    expect(shopOf(db).customers.map((c) => c.name)).toEqual(["Ana Cossa"]);
  });
});
