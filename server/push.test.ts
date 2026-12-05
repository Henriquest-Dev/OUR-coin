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
const { addSub, hasSubs, pushRound, vapidKeys } = await import("./push.ts");
const { applyMutation } = await import("./mutations.ts");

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
