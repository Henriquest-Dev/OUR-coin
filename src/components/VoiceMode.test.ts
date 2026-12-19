import { describe, expect, it } from "vitest";
import { sentences } from "./VoiceMode.tsx";

describe("sentences", () => {
  it("splits replies into speakable chunks and merges tiny ones", () => {
    expect(sentences("Olá. Hoje tens sete cobranças, no total de 34 450 meticais. Começa pela Felizarda, que tem 68 dias de atraso!")).toEqual([
      "Olá. Hoje tens sete cobranças, no total de 34 450 meticais.",
      "Começa pela Felizarda, que tem 68 dias de atraso!",
    ]);
  });
});
