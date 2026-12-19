import type { Cents, ISODate } from "./types.ts";

export const TIMEZONE = "Africa/Maputo";

/** Today's calendar date in Mozambique, whatever the device clock zone. */
export function today(now = new Date()): ISODate {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

function toUTC(d: ISODate): Date {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}
function fromUTC(d: Date): ISODate {
  return d.toISOString().slice(0, 10);
}

export function addDays(d: ISODate, n: number): ISODate {
  const x = toUTC(d);
  x.setUTCDate(x.getUTCDate() + n);
  return fromUTC(x);
}

/** Adds months, clamping to the last day of the target month (31 Jan + 1 → 28/29 Feb). */
export function addMonths(d: ISODate, n: number): ISODate {
  const x = toUTC(d);
  const day = x.getUTCDate();
  const target = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + n, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, last));
  return fromUTC(target);
}

export function daysBetween(from: ISODate, to: ISODate): number {
  return Math.round((toUTC(to).getTime() - toUTC(from).getTime()) / 86_400_000);
}

export function monthOf(d: ISODate): string {
  return d.slice(0, 7);
}

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** Default: "3 nov". Other options go through Intl (e.g. weekday, long month). */
export function formatDate(d: ISODate, opts?: Intl.DateTimeFormatOptions): string {
  if (!opts) return `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
  if (opts.month === "short") {
    const wd = opts.weekday ? `${new Intl.DateTimeFormat("pt-PT", { timeZone: "UTC", weekday: opts.weekday }).format(toUTC(d)).replace("-feira", "")}, ` : "";
    return `${wd}${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}${opts.year ? ` ${d.slice(0, 4)}` : ""}`;
  }
  return new Intl.DateTimeFormat("pt-PT", { timeZone: "UTC", ...opts }).format(toUTC(d));
}

export function formatMonth(ym: string): string {
  const s = new Intl.DateTimeFormat("pt-PT", { timeZone: "UTC", month: "long", year: "numeric" }).format(toUTC(`${ym}-01`));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Relative label used in lists: "hoje", "amanhã", "há 3 dias", "em 5 dias". */
export function relativeDay(d: ISODate, ref: ISODate = today()): string {
  const n = daysBetween(ref, d);
  if (n === 0) return "hoje";
  if (n === 1) return "amanhã";
  if (n === -1) return "ontem";
  return n > 0 ? `em ${n} dias` : `há ${-n} dias`;
}

/** Thousands with a space, decimals with a comma (Mozambican usage), grouping even 4-digit numbers. */
function group(v: number, decimals: number): string {
  const neg = v < 0;
  const [int, dec] = Math.abs(v).toFixed(decimals).split(".");
  const g = int.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return (neg ? "-" : "") + g + (dec ? `,${dec}` : "");
}

/** 125000 → "1 250 MT"; 125050 → "1 250,50 MT". */
export function formatMT(cents: Cents, { compact = false }: { compact?: boolean } = {}): string {
  const v = cents / 100;
  if (compact && Math.abs(v) >= 1_000_000) return `${group(Math.round(v / 100_000) / 10, 1).replace(/,0$/, "")} M MT`;
  if (compact && Math.abs(v) >= 10_000) return `${group(Math.round(v / 1000), 0)} mil MT`;
  return `${group(v, Number.isInteger(v) ? 0 : 2)} MT`;
}

/** Parses "1 250,50", "1250.5", "1.250,50" into centavos. Returns null when not a positive number. */
export function parseMT(input: string): Cents | null {
  let s = input.trim().replace(/\s|mt|mzn/gi, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

/** Mozambican numbers: "84 123 4567" → "258841234567". Leaves other international numbers as digits. */
export function normalizePhone(input: string): string {
  let d = input.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 9 && /^[2-8]/.test(d)) d = `258${d}`;
  return d;
}

export function formatPhone(digits: string): string {
  const d = normalizePhone(digits);
  if (d.startsWith("258") && d.length === 12) return `+258 ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8)}`;
  return d ? `+${d}` : "";
}

/** WhatsApp click-to-chat link with a pre-written message. */
export function waLink(phone: string, text: string): string {
  const d = normalizePhone(phone);
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
}

export function initials(name: string): string {
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
}
