import { describe, expect, it } from "vitest";
import { emptyDb } from "./types.ts";
import { applyMutation } from "../server/mutations.ts";
import { quickParse, readAmount } from "./quickParse.ts";

const setup = () => {
  const db = emptyDb();
  applyMutation(db, "setup.personal", { wallets: [{ provider: "emola", balance: 11_000 }, { provider: "mpesa", balance: 0 }, { provider: "bci", balance: 500_000 }, { provider: "dinheiro", balance: 2_000 }] });
  const w = Object.fromEntries(db.wallets.map((x) => [x.name, x.id]));
  const c = Object.fromEntries(db.categories.map((x) => [x.name, x.id]));
  return { db, w, c };
};

describe("quick sentences", () => {
  it("reads amounts the way people write them", () => {
    expect(readAmount("60")?.cents).toBe(6_000);
    expect(readAmount("1 500 de renda")?.cents).toBe(150_000);
    expect(readAmount("1.500")?.cents).toBe(150_000);
    expect(readAmount("12,50")?.cents).toBe(1_250);
    expect(readAmount("2 mil")?.cents).toBe(200_000);
    expect(readAmount("15k")?.cents).toBe(1_500_000);
    expect(readAmount("60mt")?.cents).toBe(6_000);
    expect(readAmount("dia 5 paguei 300")?.cents).toBe(30_000);
    expect(readAmount("sem número")).toBeNull();
  });

  it("gastei 60 meticais em internet: from e-Mola, the only wallet with money", () => {
    const db = emptyDb();
    applyMutation(db, "setup.personal", { wallets: [{ provider: "emola", balance: 11_000 }, { provider: "mpesa", balance: 0 }, { provider: "banco", balance: 0 }] });
    const emola = db.wallets[0].id;
    const internet = db.categories.find((x) => x.name === "Crédito e internet")!.id;
    expect(quickParse(db, "gastei 60 meticais em internet")).toEqual({ kind: "despesa", amount: 6_000, walletId: emola, categoryId: internet, note: "internet" });
  });

  it("several wallets could pay: the one this category was last paid from, else the form asks", () => {
    const { db, w, c } = setup();
    expect(quickParse(db, "gastei 60 em internet")?.walletId).toBeUndefined(); // e-Mola and BCI both could
    applyMutation(db, "txn.upsert", { kind: "despesa", date: "2026-12-01", amount: 1_000, walletId: w["e-Mola"], categoryId: c["Crédito e internet"] });
    expect(quickParse(db, "gastei 60 em internet")?.walletId).toBe(w["e-Mola"]);
  });

  it("the wallet said wins, spelled any way", () => {
    const { db, w, c } = setup();
    expect(quickParse(db, "paguei 150 de chapa do mpesa")).toMatchObject({ kind: "despesa", amount: 15_000, walletId: w["M-Pesa"], categoryId: c["Transporte"] });
    expect(quickParse(db, "Comprei pão 25 com dinheiro em mão")).toMatchObject({ kind: "despesa", walletId: w["Dinheiro em mão"], categoryId: c["Alimentação"] });
    expect(quickParse(db, "gastei 50 de megas no e mola")).toMatchObject({ walletId: w["e-Mola"], categoryId: c["Crédito e internet"] });
  });

  it("money in, top-ups and transfers", () => {
    const { db, w, c } = setup();
    expect(quickParse(db, "recebi 15 mil de salário no BCI")).toMatchObject({ kind: "receita", amount: 1_500_000, walletId: w["BCI"], categoryId: c["Salário"] });
    expect(quickParse(db, "carreguei 110 no e-mola")).toMatchObject({ kind: "receita", amount: 11_000, walletId: w["e-Mola"] });
    expect(quickParse(db, "carreguei 50 de crédito")).toMatchObject({ kind: "despesa", amount: 5_000, categoryId: c["Crédito e internet"] });
    expect(quickParse(db, "passei 500 do bci para o mpesa")).toEqual({ kind: "transferencia", amount: 50_000, walletId: w["BCI"], toWalletId: w["M-Pesa"] });
  });

  it("no verb but a clear category is spending; questions and no amount go to the assistant", () => {
    const { db, c } = setup();
    expect(quickParse(db, "chapa 30")).toMatchObject({ kind: "despesa", amount: 3_000, categoryId: c["Transporte"] });
    expect(quickParse(db, "quanto gastei esta semana?")).toBeNull();
    expect(quickParse(db, "gastei em pão")).toBeNull();
    expect(quickParse(db, "olá")).toBeNull();
  });

  it("never picks an empty wallet when none is said", () => {
    const { db, w } = setup();
    expect(quickParse(db, "gastei 3000 na renda")).toMatchObject({ walletId: w["BCI"] }); // only BCI has 3 000
    expect(quickParse(db, "gastei 99999 na renda")?.walletId).toBeUndefined(); // nobody has it: the form asks
  });
});

describe("fees in a sentence", () => {
  it("reads the fee apart from the amount", async () => {
    const { quickParse } = await import("./quickParse.ts");
    const { emptyDb } = await import("./types.ts");
    const db = emptyDb();
    db.wallets.push({ id: "m", name: "M-Pesa", kind: "mpesa", provider: "mpesa", initialBalance: 500000, createdAt: "2026-01-01" });
    expect(quickParse(db, "enviei 1000 pelo mpesa com taxa de 10")).toMatchObject({ kind: "despesa", amount: 100000, fee: 1000, walletId: "m" });
    expect(quickParse(db, "paguei 2 mil de renda no mpesa, cobraram 25 de taxa")).toMatchObject({ amount: 200000, fee: 2500 });
    expect(quickParse(db, "gastei 60 de chapa")?.fee).toBeUndefined();
  });
});
