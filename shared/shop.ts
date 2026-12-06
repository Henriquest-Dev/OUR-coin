/*
 * Negócio (shop CRM): what each customer owes on fiado, what is in the till by payment method,
 * stock, profit, best customers and products, and the WhatsApp texts (receipt, fiado reminder).
 * Everything is worked out from the records, so deleting a record undoes its effect exactly.
 */
import type { Cents, Db, ISODate, Product, Sale, Shop, ShopCustomer, ShopPay } from "./types.ts";
import { SHOP_PAY, emptyShop } from "./types.ts";
import { addDays, formatDate, formatMT, monthOf } from "./format.ts";

/** older data (or a phone's offline copy) may not have the shop yet */
export const shopOf = (db: Db): Shop => ({ ...emptyShop(), ...(db.shop ?? {}) });

export const owedOn = (s: Sale): Cents => Math.max(0, s.total - s.paid);
export const itemsTotal = (items: Sale["items"]): Cents => items.reduce((t, i) => t + Math.round(i.price * i.qty), 0);
export const saleCost = (s: Sale): Cents => s.items.reduce((t, i) => t + Math.round((i.cost ?? 0) * i.qty), 0);
/** profit of a sale; only items with a known cost count (the rest is shown as "sem custo") */
export const saleProfit = (s: Sale): Cents => {
  const known = s.items.filter((i) => i.cost !== undefined);
  if (!known.length) return 0;
  const gross = known.reduce((t, i) => t + Math.round((i.price - (i.cost ?? 0)) * i.qty), 0);
  // the discount comes off the profit in proportion to the items it was on
  const share = itemsTotal(known) / Math.max(1, itemsTotal(s.items));
  return gross - Math.round(s.discount * share);
};

export interface CustomerView {
  customer: ShopCustomer;
  /** fiado still owed */
  owes: Cents;
  spent: Cents;
  visits: number;
  lastVisit?: ISODate;
  /** oldest sale still not fully paid */
  owingSince?: ISODate;
}

export function customerViews(db: Db): CustomerView[] {
  const shop = shopOf(db);
  return shop.customers.map((c) => customerView(shop, c));
}

export function customerView(shop: Shop, c: ShopCustomer): CustomerView {
  const sales = shop.sales.filter((s) => s.customerId === c.id).sort((a, b) => a.date.localeCompare(b.date));
  const paid = shop.payments.filter((p) => p.customerId === c.id).reduce((t, p) => t + p.amount, 0);
  const onFiado = sales.reduce((t, s) => t + owedOn(s), 0);
  const owes = Math.max(0, onFiado - paid);
  // payments clear the oldest fiado first
  let left = paid;
  let owingSince: ISODate | undefined;
  for (const s of sales) {
    const o = owedOn(s);
    if (!o) continue;
    if (left >= o) left -= o;
    else {
      owingSince = s.date;
      break;
    }
  }
  return { customer: c, owes, spent: sales.reduce((t, s) => t + s.total, 0), visits: sales.length, lastVisit: sales.at(-1)?.date, owingSince: owes ? owingSince : undefined };
}

/** money that came into / went out of the shop, by payment method, between two dates (inclusive) */
export function cashBetween(db: Db, from: ISODate, to: ISODate) {
  const shop = shopOf(db);
  const by = Object.fromEntries(Object.keys(SHOP_PAY).map((k) => [k, 0])) as Record<ShopPay, Cents>;
  let sales = 0;
  let fiadoIn = 0;
  let otherIn = 0;
  let out = 0;
  const inRange = (d: ISODate) => d >= from && d <= to;
  for (const s of shop.sales) if (inRange(s.date) && s.paid) (by[s.method] += s.paid), (sales += s.paid);
  for (const p of shop.payments) if (inRange(p.date)) (by[p.method] += p.amount), (fiadoIn += p.amount);
  for (const m of shop.moves) {
    if (!inRange(m.date)) continue;
    if (m.kind === "entrada") (by[m.method] += m.amount), (otherIn += m.amount);
    else (by[m.method] -= m.amount), (out += m.amount);
  }
  return { by, sales, fiadoIn, otherIn, out, net: sales + fiadoIn + otherIn - out };
}

/** cash (notes and coins) that should be in the till on `day`: everything in cash up to that day */
export const tillExpected = (db: Db, day: ISODate): Cents => cashBetween(db, "0000-01-01", day).by.dinheiro;

export const lowStock = (db: Db): Product[] => shopOf(db).products.filter((p) => !p.archived && p.stock !== undefined && p.stock <= (p.lowAt ?? 0));

export function shopSummary(db: Db, day: ISODate) {
  const shop = shopOf(db);
  const today = shop.sales.filter((s) => s.date === day);
  const month = monthOf(day);
  const monthSales = shop.sales.filter((s) => monthOf(s.date) === month);
  const views = customerViews(db);
  return {
    todaySales: today.reduce((t, s) => t + s.total, 0),
    todayCount: today.length,
    todayProfit: today.reduce((t, s) => t + saleProfit(s), 0),
    todayCash: cashBetween(db, day, day),
    monthSales: monthSales.reduce((t, s) => t + s.total, 0),
    monthProfit: monthSales.reduce((t, s) => t + saleProfit(s), 0),
    fiado: views.reduce((t, v) => t + v.owes, 0),
    debtors: views.filter((v) => v.owes > 0).sort((a, b) => (a.owingSince ?? "").localeCompare(b.owingSince ?? "")),
    low: lowStock(db),
    tasks: shop.tasks.filter((t) => !t.doneAt && t.due <= day),
  };
}

/** best sellers and best customers over the last `days` days */
export function shopReport(db: Db, day: ISODate, days = 30) {
  const shop = shopOf(db);
  const from = addDays(day, -(days - 1));
  const sales = shop.sales.filter((s) => s.date >= from && s.date <= day);
  const prod = new Map<string, { name: string; qty: number; total: Cents; profit: Cents }>();
  for (const s of sales)
    for (const i of s.items) {
      const k = i.productId ?? `nome:${i.name.toLowerCase()}`;
      const p = prod.get(k) ?? { name: i.name, qty: 0, total: 0, profit: 0 };
      p.qty += i.qty;
      p.total += Math.round(i.price * i.qty);
      if (i.cost !== undefined) p.profit += Math.round((i.price - i.cost) * i.qty);
      prod.set(k, p);
    }
  const cust = new Map<string, Cents>();
  for (const s of sales) if (s.customerId) cust.set(s.customerId, (cust.get(s.customerId) ?? 0) + s.total);
  const daysList = Array.from({ length: days }, (_, i) => addDays(from, i)).map((d) => ({ date: d, total: sales.filter((s) => s.date === d).reduce((t, s) => t + s.total, 0) }));
  const total = sales.reduce((t, s) => t + s.total, 0);
  return {
    total,
    count: sales.length,
    average: sales.length ? Math.round(total / sales.length) : 0,
    profit: sales.reduce((t, s) => t + saleProfit(s), 0),
    products: [...prod.values()].sort((a, b) => b.total - a.total),
    customers: [...cust.entries()]
      .map(([id, t]) => ({ customer: shop.customers.find((c) => c.id === id), total: t }))
      .filter((x) => x.customer)
      .sort((a, b) => b.total - a.total),
    days: daysList,
    byMethod: cashBetween(db, from, day).by,
  };
}

export function receiptText(db: Db, s: Sale): string {
  const shop = shopOf(db);
  const name = shop.name || db.settings.businessName || "a nossa loja";
  const c = shop.customers.find((x) => x.id === s.customerId);
  const lines = s.items.map((i) => `• ${i.qty} × ${i.name} — ${formatMT(Math.round(i.price * i.qty))}`);
  const owed = owedOn(s);
  return [
    `*${name}*`,
    `Recibo · ${formatDate(s.date)}${c ? ` · ${c.name}` : ""}`,
    "",
    ...lines,
    ...(s.discount ? [`Desconto: −${formatMT(s.discount)}`] : []),
    `*Total: ${formatMT(s.total)}*`,
    s.paid ? `Pago (${SHOP_PAY[s.method]}): ${formatMT(s.paid)}` : "",
    owed ? `Fica a dever: ${formatMT(owed)}` : "",
    "",
    "Obrigado pela preferência!",
  ]
    .filter((l, i, a) => l !== "" || (a[i - 1] !== "" && i > 0))
    .join("\n")
    .trim();
}

export function fiadoReminder(db: Db, v: CustomerView): string {
  const shop = shopOf(db);
  const name = shop.name || db.settings.businessName || "a loja";
  const first = v.customer.name.split(/\s+/)[0];
  return `Olá ${first}, tudo bem? Aqui é da ${name}. Fica um lembrete simpático: o seu saldo em aberto é de ${formatMT(v.owes)}${v.owingSince ? ` (desde ${formatDate(v.owingSince)})` : ""}. Pode pagar por M-Pesa, e-Mola ou aqui na loja. Obrigado!`;
}
