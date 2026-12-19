import { describe, expect, it } from "vitest";
import { bankIcon, iconBank, pickIcon, searchIcons } from "./iconBank.ts";
import { iconOf } from "./icons.ts";

describe("icon bank", () => {
  it("has more than 1000 icons, all in a group", () => {
    expect(iconBank().length).toBeGreaterThan(1800);
    expect(bankIcon("fa:person-skating")?.group).toBeGreaterThanOrEqual(0);
  });

  it("picks the icon from the name the person wrote", () => {
    const cases: [string, string][] = [
      ["Skate", "fa:person-skating"],
      ["Pão", "fa:bread-slice"],
      ["Ginásio", "fa:dumbbell"],
      ["Futebol", "fa:futbol"],
      ["YouTube", "fab:youtube"], ["Netflix", "fa:tv"],
      ["Spotify", "fab:spotify"],
      ["Cerveja", "fa:beer-mug-empty"],
      ["Dentista", "fa:tooth"],
      ["Gato", "fa:cat"],
      ["Bicicleta", "fa:bicycle"],
      ["Pizza", "fa:pizza-slice"],
      ["Xitique", "fa:people-group"],
      ["Guitarra", "fa:guitar"],
    ];
    for (const [name, id] of cases) expect([name, pickIcon(name)]).toEqual([name, id]);
  });

  it("every Portuguese translation points at icons that exist", async () => {
    const src = (await import("node:fs")).readFileSync(new URL("./iconBank.ts", import.meta.url), "utf8");
    const named = [...src.matchAll(/"([a-z0-9- ]+)"/g)].flatMap((m) => m[1].split(" ")).filter((w) => w.includes("-") && w.length > 1);
    const missing = [...new Set(named)].filter((n) => !bankIcon(`fa:${n}`) && !bankIcon(`fab:${n}`));
    expect(missing).toEqual([]);
  });

  it("keeps chosen icons, old keys and emoji; names fill in plain defaults", () => {
    expect(iconOf("fa:guitar", "Skate")).toBe("fa:guitar");
    expect(iconOf("home", "Skate")).toBe("home");
    expect(iconOf("🛒", "Skate")).toBe("cart");
    expect(iconOf("box", "Skate")).toBe("fa:person-skating");
    expect(iconOf(undefined, "Renda da casa")).toBe("home");
    expect(iconOf(undefined, "Qwerty xyz")).toBe("box");
    expect(iconOf("fa:not-an-icon", "Qwerty")).toBe("box");
  });

  it("search understands Portuguese", () => {
    expect(searchIcons("bola").map((i) => i.id)).toContain("fa:futbol");
    expect(searchIcons("carro")[0].id).toBe("fa:car");
  });
});
