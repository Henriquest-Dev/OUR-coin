import webpush from "web-push";
import { buildPortfolio, kpis, mission } from "../shared/finance.ts";
import { normalizePhone, today } from "../shared/format.ts";
import { weekSummary } from "../shared/money.ts";
import { dueReminders, nowTime, reminderPhone, reminderRecipient, reminderText } from "../shared/reminders.ts";
import { decryptSecret, encryptSecret } from "./auth.ts";
import { HttpError, type Storage } from "./storage.ts";

/*
 * Reminder alerts that reach the phone with the app closed (Web Push, free, no WhatsApp API).
 * The server never sends WhatsApp itself: the alert carries the ready message and one tap opens WhatsApp with it.
 */

export interface PushSub {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface PushPayload {
  title: string;
  body: string;
  tag: string;
  /** page opened by a tap on the alert */
  url: string;
  /** wa.me link with the message, for the "Enviar no WhatsApp" button */
  wa?: string;
}

const SUBS = "push_subs";
const SENT = "push_sent";
const MAX_SUBS = 10;

/** VAPID keys: made once on first use and kept encrypted in the server config. */
export async function vapidKeys(store: Storage, secret: string): Promise<{ publicKey: string; privateKey: string }> {
  const saved = await store.getConfig("vapid");
  const plain = saved ? await decryptSecret(saved, secret) : null;
  if (plain) return JSON.parse(plain);
  const keys = webpush.generateVAPIDKeys();
  await store.setConfig("vapid", await encryptSecret(JSON.stringify(keys), secret));
  return keys;
}

async function readList<T>(store: Storage, accountId: string, name: string, secret: string): Promise<T[]> {
  const raw = await store.getAccountSecret(accountId, name);
  const plain = raw ? await decryptSecret(raw, secret) : null;
  try {
    return plain ? (JSON.parse(plain) as T[]) : [];
  } catch {
    return [];
  }
}

async function writeList<T>(store: Storage, accountId: string, name: string, list: T[], secret: string) {
  await store.setAccountSecret(accountId, name, list.length ? await encryptSecret(JSON.stringify(list), secret) : null);
}

/** the browsers' push services: the server only ever posts alerts there (never to any other address) */
const PUSH_HOSTS = /^(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|[\w-]+\.push\.services\.mozilla\.com|web\.push\.apple\.com|[\w-]+\.push\.apple\.com|[\w-]+\.notify\.windows\.com)$/i;

export function checkSub(v: unknown): PushSub {
  const s = v as Partial<PushSub> | null;
  const ok =
    s &&
    typeof s.endpoint === "string" &&
    /^https:\/\/[^\s]{8,800}$/.test(s.endpoint) &&
    PUSH_HOSTS.test(new URL(s.endpoint).hostname) &&
    typeof s.keys?.p256dh === "string" &&
    typeof s.keys?.auth === "string" &&
    s.keys.p256dh.length < 200 &&
    s.keys.auth.length < 100;
  if (!ok) throw new HttpError(400, "Subscrição de avisos inválida.");
  return { endpoint: s.endpoint!, keys: { p256dh: s.keys!.p256dh, auth: s.keys!.auth } };
}

export async function addSub(store: Storage, accountId: string, sub: PushSub, secret: string) {
  const list = (await readList<PushSub>(store, accountId, SUBS, secret)).filter((s) => s.endpoint !== sub.endpoint);
  await writeList(store, accountId, SUBS, [...list, sub].slice(-MAX_SUBS), secret);
}

export async function removeSub(store: Storage, accountId: string, endpoint: string, secret: string) {
  const list = await readList<PushSub>(store, accountId, SUBS, secret);
  await writeList(store, accountId, SUBS, list.filter((s) => s.endpoint !== endpoint), secret);
}

export async function hasSubs(store: Storage, accountId: string, secret: string) {
  return (await readList<PushSub>(store, accountId, SUBS, secret)).length;
}

/** Sends one alert to every device of the account; drops devices the browser says are gone. Returns how many got it. */
export async function sendToAccount(store: Storage, accountId: string, payload: PushPayload, secret: string, subject: string): Promise<number> {
  const subs = await readList<PushSub>(store, accountId, SUBS, secret);
  if (!subs.length) return 0;
  const { publicKey, privateKey } = await vapidKeys(store, secret);
  let ok = 0;
  const gone: string[] = [];
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(s, JSON.stringify(payload), { vapidDetails: { subject, publicKey, privateKey }, TTL: 6 * 3600, urgency: "high" });
        ok++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) gone.push(s.endpoint);
      }
    }),
  );
  if (gone.length) await writeList(store, accountId, SUBS, subs.filter((s) => !gone.includes(s.endpoint)), secret);
  return ok;
}

/** The alert for one reminder: title, who it goes to, and the WhatsApp link with today's text. */
export function reminderPayload(db: Parameters<typeof buildPortfolio>[0], r: ReturnType<typeof dueReminders>[number], day: string): PushPayload {
  const pf = buildPortfolio(db, day);
  const text = reminderText(db, pf, kpis(db, pf), mission(db, pf), r);
  const phone = reminderPhone(db, r);
  const sendable = Boolean(phone && (r.message || r.kind));
  return {
    title: r.title,
    body: sendable ? `${reminderRecipient(db, r)} · toque para enviar no WhatsApp` : "Lembrete",
    tag: `rem-${r.id}`,
    url: `/lembretes?enviar=${encodeURIComponent(r.id)}`,
    wa: sendable ? `https://wa.me/${normalizePhone(phone)}?text=${encodeURIComponent(text)}` : undefined,
  };
}

/**
 * One round of the scheduler: for every account with a device, alert each reminder that just became due.
 * Each reminder is alerted once per date (the log keeps the last 300 "id@date").
 */
export async function pushRound(store: Storage, secret: string, subject: string, now = new Date()): Promise<{ accounts: number; sent: number }> {
  const day = today(now);
  const time = nowTime(now);
  let accounts = 0;
  let sent = 0;
  for (const a of await store.listAccounts()) {
    try {
      if (!(await hasSubs(store, a.id, secret))) continue;
      accounts++;
      const { db } = await store.forAccount(a.id).readDb();
      const log = await readList<string>(store, a.id, SENT, secret);
      const fresh = dueReminders(db, day, time).filter((r) => !log.includes(`${r.id}@${r.date}`));
      const habits = habitAlerts(db, day, time).filter((h) => !log.includes(h.key));
      if (!fresh.length && !habits.length) continue;
      for (const r of fresh.slice(0, 5)) if (await sendToAccount(store, a.id, reminderPayload(db, r, day), secret, subject)) sent++;
      for (const h of habits) if (h.payload && (await sendToAccount(store, a.id, h.payload, secret, subject))) sent++;
      await writeList(store, a.id, SENT, [...log, ...fresh.map((r) => `${r.id}@${r.date}`), ...habits.map((h) => h.key)].slice(-300), secret);
    } catch (e) {
      console.error("push round failed for an account", e);
    }
  }
  return { accounts, sent };
}

/**
 * The evening nudge ("Gastaste alguma coisa hoje?", only when nothing was recorded today) and the
 * Sunday summary. Each is sent once per day, within 2 hours of its time; `payload` absent = nothing
 * to say today, but the key is still logged so it is not looked at again.
 */
export function habitAlerts(db: Parameters<typeof weekSummary>[0], day: string, time: string): { key: string; payload?: PushPayload }[] {
  const out: { key: string; payload?: PushPayload }[] = [];
  const within = (at: string) => {
    const [h, m] = at.split(":").map(Number);
    const [nh, nm] = time.split(":").map(Number);
    const d = nh * 60 + nm - (h * 60 + m);
    return d >= 0 && d < 120;
  };
  const nudge = db.settings.dailyNudge;
  if (nudge && within(nudge)) {
    const any = db.txns.some((t) => t.date === day && !t.adjust);
    out.push({
      key: `nudge@${day}`,
      payload: any ? undefined : { title: "Gastaste alguma coisa hoje?", body: "Toca para registar em segundos. Se não gastaste nada, ignora.", tag: "nudge", url: "/?registar=despesa" },
    });
  }
  // Sunday, from 18:00
  if (db.settings.weeklySummary && new Date(`${day}T12:00:00Z`).getUTCDay() === 0 && within("18:00")) {
    const w = weekSummary(db, day);
    out.push({ key: `week@${day}`, payload: { title: w.title, body: w.body, tag: "week", url: "/despesas" } });
  }
  return out;
}
