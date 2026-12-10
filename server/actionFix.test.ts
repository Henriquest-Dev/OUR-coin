import { describe, expect, it } from "vitest";
import { claimsDone, fixActions, matchId, namedProvider } from "./actionFix.ts";
import type { Db } from "../shared/types.ts";

const w = (id: string, name: string, kind: string, provider?: string) => ({ id, name, kind, provider, initialBalance: 0, createdAt: "" });
const db = {
  wallets: [w("w1", "M-Pesa", "mpesa", "mpesa"), w("w2", "Dinheiro em mão", "dinheiro", "dinheiro"), w("w3", "Banco", "banco", "banco")],
  categories: [{ id: "c1", name: "Saúde", kind: "despesa" }],
  people: [],
  txns: [],
} as unknown as Db;
const tx = (input: Record<string, unknown>) => [{ type: "tool_use" as const, id: "t", name: "propose_transaction", input }];

describe("assistant action checks", () => {
  it("understands misheard names", () => {
    expect(namedProvider("adiciona 1000 no M-I-emola")).toBe("emola");
    expect(namedProvider("põe 500 no em pesa")).toBe("mpesa");
    expect(namedProvider("transfere do mpesa para o emola")).toBeUndefined();
    expect(matchId("dinheiro em mao", db.wallets)).toBe("w2");
    expect(matchId("saude", db.categories)).toBe("c1");
  });
  it("creates the named wallet instead of using another one", () => {
    const [b] = fixActions(db, "adiciona 1000 meticais no M-I-emola", tx({ kind: "receita", amount_mt: 1000, wallet_id: "w3" }));
    expect(b).toMatchObject({ name: "propose_wallet", input: { name: "e-Mola", provider: "emola", balance_mt: 1000 } });
  });
  it("moves to the named wallet when it exists, and turns names into ids", () => {
    const [b] = fixActions(db, "gastei 100 no mpesa na farmácia", tx({ kind: "despesa", amount_mt: 100, wallet_id: "Dinheiro em mão", category_id: "Saúde" }));
    expect(b).toMatchObject({ input: { wallet_id: "w1", category_id: "c1" } });
  });
  it("puts money in an existing wallet instead of creating a copy", () => {
    const wl = [{ type: "tool_use" as const, id: "t", name: "propose_wallet", input: { name: "Banco", provider: "banco", kind: "banco", balance_mt: 2000 } }];
    expect(fixActions(db, "põe 2000 no banco", wl)[0]).toMatchObject({ name: "propose_transaction", input: { kind: "receita", amount_mt: 2000, wallet_id: "w3" } });
    expect(fixActions(db, "cria uma carteira banco com 2000", wl)[0]).toMatchObject({ name: "propose_wallet" });
  });
  it("spots a reply that says it did something", () => {
    expect(claimsDone("Feito: registei 100 MT.")).toBe(true);
    expect(claimsDone("Quanto foi?")).toBe(false);
  });
  it("takes a payment from the wallet that has the money when none is said", () => {
    const rich = { ...db, wallets: [...db.wallets, { ...w("w4", "e-Mola", "emola", "emola"), initialBalance: 11_000, createdAt: "2026-12-05T10:00:00Z" }] } as unknown as Db;
    const [b] = fixActions(rich, "gastei 60 meticais em internet", tx({ kind: "despesa", amount_mt: 60, wallet_id: "w3" }));
    expect(b).toMatchObject({ input: { wallet_id: "w4" } });
    // the person said the bank: it stays the bank, even if it is empty
    const [c] = fixActions(rich, "gastei 60 do banco em internet", tx({ kind: "despesa", amount_mt: 60, wallet_id: "w3" }));
    expect(c).toMatchObject({ input: { wallet_id: "w3" } });
  });
});
