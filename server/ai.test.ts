import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { buildSnapshot, validateAiRequest } from "./ai.ts";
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
});
