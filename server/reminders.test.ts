import { describe, expect, it } from "vitest";
import { emptyDb } from "../shared/types.ts";
import { applyMutation } from "./mutations.ts";
import { dueReminders, reminderPhone, reminderState } from "../shared/reminders.ts";
import { today } from "../shared/format.ts";

describe("reminders", () => {
  it("one-off closes, repeating moves on, phone falls back to client then owner", () => {
    const db = emptyDb();
    db.settings.ownerPhone = "258840000001";
    const cid = applyMutation(db, "client.upsert", { name: "Ana", phone: "84 123 4567" })!;
    const t = today();
    const a = applyMutation(db, "reminder.upsert", { title: "Cobrar Ana", clientId: cid, date: "2026-01-01", time: "08:00" })!;
    const b = applyMutation(db, "reminder.upsert", { title: "Renda", message: "Pagar a renda", date: "2026-01-01", repeat: "mensal" })!;
    const ra = db.reminders.find((r) => r.id === a)!;
    const rb = db.reminders.find((r) => r.id === b)!;
    expect(reminderPhone(db, ra)).toBe("258841234567");
    expect(reminderPhone(db, rb)).toBe("258840000001");
    expect(dueReminders(db, t).map((r) => r.id)).toEqual([b, a]); // no time first, then by time

    applyMutation(db, "reminder.done", { id: a });
    expect(ra.doneAt).toBeTruthy();
    expect(ra.lastSentAt).toBeTruthy();
    expect(reminderState(ra, t)).toBe("feito");

    applyMutation(db, "reminder.done", { id: b, sent: false });
    expect(rb.doneAt).toBeUndefined();
    expect(rb.date > t).toBe(true);
    expect(rb.date.slice(8)).toBe("01");

    applyMutation(db, "reminder.reopen", { id: a });
    expect(ra.doneAt).toBeUndefined();
    expect(() => applyMutation(db, "client.delete", { id: cid })).not.toThrow();
    expect(db.reminders.map((r) => r.id)).toEqual([b]);
    expect(() => applyMutation(db, "reminder.upsert", { title: "x", date: "2026-13-01" })).toThrow();
  });
});
