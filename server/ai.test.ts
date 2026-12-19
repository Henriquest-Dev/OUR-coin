import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { buildSnapshot, toOpenAI, validateAiRequest } from "./ai.ts";
import { emptyDb } from "../shared/types.ts";

describe("ai", () => {
  it("builds a snapshot for an empty and a demo db", () => {
    expect(JSON.parse(buildSnapshot(emptyDb())).clientes).toEqual([]);
    if (existsSync(".data/db.json")) {
      const s = buildSnapshot(JSON.parse(readFileSync(".data/db.json", "utf8")));
      const parsed = JSON.parse(s);
      expect(parsed.emprestimos.length).toBeGreaterThan(0);
      console.log("snapshot chars:", s.length);
    }
  });
  it("validates chat requests", () => {
    expect(() => validateAiRequest({ kind: "chat", messages: [] })).toThrow();
    expect(() => validateAiRequest({ kind: "chat", messages: [{ role: "system", content: "x" }] })).toThrow();
    expect(validateAiRequest({ kind: "chat", messages: [{ role: "user", content: "olá" }] }).kind).toBe("chat");
  });
  it("converts block history to OpenAI messages, including tool calls and results", () => {
    const out = toOpenAI([
      { role: "user", content: "Lembra a Ana" },
      { role: "assistant", content: [{ type: "text", text: "Feito." }, { type: "tool_use", id: "t1", name: "draft_whatsapp", input: { phone: "258841234567" } }] },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "Enviado" }, { type: "text", text: "Obrigado" }] },
    ]);
    expect(out).toEqual([
      { role: "user", content: "Lembra a Ana" },
      { role: "assistant", content: "Feito.", tool_calls: [{ id: "t1", type: "function", function: { name: "draft_whatsapp", arguments: '{"phone":"258841234567"}' } }] },
      { role: "tool", tool_call_id: "t1", content: "Enviado" },
      { role: "user", content: "Obrigado" },
    ]);
  });
});

describe("speed and style", () => {
  it("sends only real analysis to the slower model", async () => {
    const { needsThinking } = await import("./ai.ts");
    for (const q of ["olá", "gastei 150 de chapa", "adiciona 1000 no M-Pesa", "quanto tenho no banco?"]) expect(needsThinking(q)).toBe(false);
    for (const q of ["faz um plano para poupar 5000 este mês", "compara os meus gastos com o mês passado", "porque gastei tanto?"]) expect(needsThinking(q)).toBe(true);
  });
  it("never shows emojis", async () => {
    const { noEmoji } = await import("./ai.ts");
    expect(noEmoji("Olá! 👋 Tudo bem? 💰").trim()).toBe("Olá! Tudo bem?");
  });
});

describe("backup models", async () => {
  const { backupTiers } = await import("./ai.ts");
  it("keeps the main models first, then free backups, the paid twins and other paid models", () => {
    const tiers = backupTiers({ models: ["nvidia/a:free", "nvidia/b:free"], tools: [1] }) as { models: string[]; tools: number[] }[];
    expect(tiers[0].models.every((m) => m.endsWith(":free"))).toBe(true);
    expect(tiers[1].models).toEqual(["nvidia/a", "nvidia/b"]);
    expect(tiers[2].models.some((m) => m.endsWith(":free"))).toBe(false);
    expect(tiers.every((t) => t.tools[0] === 1 && t.models.length <= 3)).toBe(true);
  });
  it("skips the free backups when the daily allowance is used up", () => {
    const tiers = backupTiers({ models: ["nvidia/a:free"] }, true) as { models: string[] }[];
    expect(tiers.flatMap((t) => t.models).some((m) => m.endsWith(":free"))).toBe(false);
  });
  it("turns a single model into a list", () => {
    const tiers = backupTiers({ model: "nvidia/a" }) as { model?: string; models: string[] }[];
    expect(tiers[0].model).toBeUndefined();
    expect(tiers).toHaveLength(1);
  });
});
