import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const sent: { endpoint: string; payload: string }[] = [];
const gone = new Set<string>();
vi.mock("web-push", async (orig) => {
  const real = ((await orig()) as { default: typeof import("web-push") }).default;
  return {
    default: {
      generateVAPIDKeys: real.generateVAPIDKeys,
      sendNotification: async (sub: { endpoint: string }, payload: string) => {
        if (gone.has(sub.endpoint)) throw Object.assign(new Error("gone"), { statusCode: 410 });
        sent.push({ endpoint: sub.endpoint, payload });
      },
    },
  };
});

const { fileStorage, updateDb } = await import("./storage.ts");
const { addSub, habitAlerts, hasSubs, pushRound, vapidKeys } = await import("./push.ts");
const { applyMutation } = await import("./mutations.ts");
const { emptyDb } = await import("../shared/types.ts");

const dir = await mkdtemp(join(tmpdir(), "oc-push-"));
afterAll(() => rm(dir, { recursive: true, force: true }));
const SECRET = "x".repeat(32);
const sub = (n: string) => ({ endpoint: `https://push.example.com/${n}`, keys: { p256dh: "BPk", auth: "au" } });

describe("phone alerts", () => {
  beforeEach(() => {
    sent.length = 0;
    gone.clear();
  });

  it("alerts each due reminder once, with the WhatsApp link, and drops dead devices", async () => {
    const store = await fileStorage(dir);
    await store.createAccount({ id: "acc1", email: "a@x.mz", name: "A", passwordHash: "h", createdAt: new Date().toISOString() } as never);
    await updateDb(store.forAccount("acc1"), (db) => {
      db.settings.ownerPhone = "258840000001";
      applyMutation(db, "reminder.upsert", { title: "Pagar renda", message: "Renda de Dezembro", date: "2026-12-01", time: "08:00" });
      applyMutation(db, "reminder.upsert", { title: "Mais tarde", message: "x", date: "2099-01-01" });
    });

    // no devices: nothing goes out
    expect(await pushRound(store, SECRET, "https://ourcoin.space")).toEqual({ accounts: 0, sent: 0 });

    await addSub(store, "acc1", sub("a"), SECRET);
    await addSub(store, "acc1", sub("b"), SECRET);
    await addSub(store, "acc1", sub("a"), SECRET); // same device twice counts once
    expect(await hasSubs(store, "acc1", SECRET)).toBe(2);

    const r1 = await pushRound(store, SECRET, "https://ourcoin.space");
    expect(r1).toEqual({ accounts: 1, sent: 1 });
    expect(sent).toHaveLength(2);
    const p = JSON.parse(sent[0].payload);
    expect(p.title).toBe("Pagar renda");
    expect(p.url).toMatch(/^\/lembretes\?enviar=/);
    expect(p.wa).toBe(`https://wa.me/258840000001?text=${encodeURIComponent("Renda de Dezembro")}`);

    // next round: already alerted
    sent.length = 0;
    expect((await pushRound(store, SECRET, "https://ourcoin.space")).sent).toBe(0);

    // a device the browser dropped is forgotten
    await updateDb(store.forAccount("acc1"), (db) => void applyMutation(db, "reminder.upsert", { title: "Outro", message: "y", date: "2026-12-02" }));
    gone.add(sub("b").endpoint);
    expect((await pushRound(store, SECRET, "https://ourcoin.space")).sent).toBe(1);
    expect(await hasSubs(store, "acc1", SECRET)).toBe(1);
  });

  it("keeps the same keys once made", async () => {
    const store = await fileStorage(dir);
    const a = await vapidKeys(store, SECRET);
    expect((await vapidKeys(store, SECRET)).publicKey).toBe(a.publicKey);
  });
});

describe("habit alerts", () => {
  const base = () => {
    const db = emptyDb();
    applyMutation(db, "setup.personal", { wallets: [{ provider: "emola", balance: 11_000 }] });
    return db;
  };
  it("evening nudge only when nothing was recorded today, within 2 hours of its time", () => {
    const db = base();
    expect(habitAlerts(db, "2026-12-09", "20:10")).toEqual([]); // off
    applyMutation(db, "settings.update", { dailyNudge: "20:00" });
    expect(habitAlerts(db, "2026-12-09", "19:59")).toEqual([]);
    expect(habitAlerts(db, "2026-12-09", "20:05")).toMatchObject([{ key: "nudge@2026-12-09", payload: { title: "Gastaste alguma coisa hoje?", url: "/?registar=despesa" } }]);
    expect(habitAlerts(db, "2026-12-09", "22:30")).toEqual([]);
    applyMutation(db, "txn.upsert", { kind: "despesa", date: "2026-12-09", amount: 6_000, walletId: db.wallets[0].id });
    expect(habitAlerts(db, "2026-12-09", "20:05")).toEqual([{ key: "nudge@2026-12-09" }]); // already recorded: nothing sent
    applyMutation(db, "settings.update", { dailyNudge: "" });
    expect(db.settings.dailyNudge).toBeUndefined();
  });
  it("Sunday summary in simple words", () => {
    const db = base();
    applyMutation(db, "settings.update", { weeklySummary: true });
    const cats = Object.fromEntries(db.categories.map((c) => [c.name, c.id]));
    const w = db.wallets[0].id;
    applyMutation(db, "txn.upsert", { kind: "despesa", date: "2026-12-08", amount: 60_000, walletId: w, categoryId: cats["Transporte"] });
    applyMutation(db, "txn.upsert", { kind: "despesa", date: "2026-12-10", amount: 60_000, walletId: w, categoryId: cats["Alimentação"] });
    applyMutation(db, "txn.upsert", { kind: "despesa", date: "2026-11-30", amount: 99_900, walletId: w }); // last week: not counted
    expect(habitAlerts(db, "2026-12-12", "18:30")).toEqual([]); // Saturday
    const [a] = habitAlerts(db, "2026-12-13", "18:30");
    expect(a.key).toBe("week@2026-12-13");
    expect(a.payload?.body).toMatch(/^Esta semana gastaste 1\s200 MT, metade em (Transporte|Alimentação) \(600 MT\)\.$/);
  });
  it("first start makes only the wallets the person chose, with what they have", () => {
    const db = emptyDb();
    applyMutation(db, "setup.personal", { wallets: [] });
    expect(db.wallets).toHaveLength(0);
    expect(db.categories.length).toBeGreaterThan(5);
    applyMutation(db, "setup.personal", { wallets: [{ provider: "emola", balance: 11_000 }, { provider: "bci", balance: 0 }, { provider: "emola", balance: 5 }] });
    expect(db.wallets.map((w) => [w.name, w.kind, w.initialBalance])).toEqual([
      ["e-Mola", "emola", 11_000],
      ["BCI", "banco", 0],
    ]);
    expect(() => applyMutation(db, "setup.personal", { wallets: [{ provider: "nada", balance: 0 }] })).toThrow(/desconhecida/);
  });
});
