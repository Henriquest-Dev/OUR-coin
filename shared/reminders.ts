import type { Db, ISODate, Reminder } from "./types.ts";
import type { Kpis, Mission, Portfolio } from "./finance.ts";
import { dailyReportMessage, reminderMessage } from "./messages.ts";
import { formatPhone } from "./format.ts";

export type ReminderState = "atrasado" | "agora" | "hoje" | "proximo" | "feito";

/** "HH:MM" in Maputo time. */
export function nowTime(d = new Date()): string {
  return new Intl.DateTimeFormat("pt-PT", { timeZone: "Africa/Maputo", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
}

export function reminderState(r: Reminder, today: ISODate, time = nowTime()): ReminderState {
  if (r.doneAt) return "feito";
  if (r.date < today) return "atrasado";
  if (r.date > today) return "proximo";
  return !r.time || r.time <= time ? "agora" : "hoje";
}

/** Who gets it: explicit number, else the client's phone, else the owner's own WhatsApp. */
export function reminderPhone(db: Db, r: Reminder): string {
  if (r.phone) return r.phone;
  if (r.clientId) return db.clients.find((c) => c.id === r.clientId)?.phone ?? "";
  return db.settings.ownerPhone;
}

export function reminderRecipient(db: Db, r: Reminder): string {
  if (r.clientId) return db.clients.find((c) => c.id === r.clientId)?.name ?? "Cliente";
  if (r.phone && r.phone !== db.settings.ownerPhone) return formatPhone(r.phone);
  return "Para mim";
}

/** The text that goes out now (collection and daily-report reminders are written at send time, so they're never stale). */
export function reminderText(db: Db, pf: Portfolio, k: Kpis, m: Mission, r: Reminder): string {
  if (r.kind === "resumo") return dailyReportMessage(db, pf, k, m);
  if (r.kind === "cobranca" && r.loanId) {
    const l = pf.loanById.get(r.loanId);
    const c = l && pf.clientById.get(l.loan.clientId);
    if (l && c && l.balance > 0) return reminderMessage(db, c, l);
  }
  return r.message || r.title;
}

/** Open reminders that should be handled now (late ones first, then by time). */
export function dueReminders(db: Db, today: ISODate, time = nowTime()): Reminder[] {
  return db.reminders
    .filter((r) => {
      const s = reminderState(r, today, time);
      return s === "atrasado" || s === "agora";
    })
    .sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")));
}
