import type { Db, Payment } from "./types.ts";
import { PAYMENT_METHODS } from "./types.ts";
import type { ClientView, Kpis, LoanView, Mission, Portfolio } from "./finance.ts";
import { dueToday, upcoming } from "./finance.ts";
import { formatDate, formatMT, relativeDay } from "./format.ts";

const first = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/** Polite reminder. Respectful wording on purpose: no threats, no pressure tactics. */
export function reminderMessage(db: Db, c: ClientView, l: LoanView): string {
  const biz = db.settings.businessName;
  const amount = l.overdue > 0 ? l.overdue : (l.nextDue?.amount ?? l.balance);
  const when =
    l.daysLate > 0
      ? `estava prevista para ${formatDate(l.schedule.find((i) => i.status === "atrasado")?.dueDate ?? l.loan.firstDueDate, { day: "numeric", month: "long" })}`
      : `vence ${relativeDay(l.nextDue?.date ?? l.loan.firstDueDate)} (${formatDate(l.nextDue?.date ?? l.loan.firstDueDate, { day: "numeric", month: "long" })})`;
  return [
    `Olá ${first(c.client.name)}, tudo bem? 👋`,
    ``,
    `Passo só para lembrar que a prestação de *${formatMT(amount)}* ${when}.`,
    `Saldo total em aberto: ${formatMT(l.balance)}.`,
    ``,
    `Se já pagou, ignore esta mensagem. Se precisar de combinar outra data, responda aqui que falamos. 🙏`,
    `— ${biz}`,
  ].join("\n");
}

export function receiptMessage(db: Db, c: ClientView, l: LoanView, p: Payment): string {
  return [
    `✅ *Recibo de pagamento* — ${db.settings.businessName}`,
    ``,
    `Cliente: ${c.client.name}`,
    `Data: ${formatDate(p.date, { day: "numeric", month: "long", year: "numeric" })}`,
    `Valor recebido: *${formatMT(p.amount)}* (${PAYMENT_METHODS[p.method]})`,
    `Total pago até hoje: ${formatMT(l.paid)} de ${formatMT(l.totalDue)}`,
    l.balance > 0 ? `Saldo em aberto: ${formatMT(l.balance)}` : `🎉 Empréstimo totalmente pago. Obrigado!`,
    l.balance > 0 && l.nextDue ? `Próxima prestação: ${formatMT(l.nextDue.amount)} em ${formatDate(l.nextDue.date, { day: "numeric", month: "long" })}` : ``,
    ``,
    `Ref: ${p.id.slice(0, 8).toUpperCase()}`,
  ]
    .filter((s, i, a) => !(s === "" && a[i - 1] === ""))
    .join("\n");
}

export function statementMessage(db: Db, c: ClientView, l: LoanView): string {
  const lines = l.schedule.map((i) => {
    const icon = i.status === "pago" ? "✅" : i.status === "atrasado" ? "⚠️" : i.status === "hoje" ? "📌" : "▫️";
    return `${icon} ${i.n}ª — ${formatDate(i.dueDate)} — ${formatMT(i.amount)}${i.paid > 0 && i.remaining > 0 ? ` (pago ${formatMT(i.paid)})` : ""}`;
  });
  return [
    `📒 *Extrato* — ${db.settings.businessName}`,
    `Cliente: ${c.client.name}`,
    `Valor emprestado: ${formatMT(l.loan.principal)} em ${formatDate(l.loan.startDate, { day: "numeric", month: "long" })}`,
    `Total a pagar: ${formatMT(l.totalDue)}`,
    ``,
    ...lines,
    ``,
    `Pago: ${formatMT(l.paid)} · Em aberto: *${formatMT(l.balance)}*`,
  ].join("\n");
}

/** Rule-based daily report for the owner (works without AI). */
export function dailyReportMessage(db: Db, pf: Portfolio, k: Kpis, m: Mission): string {
  const due = dueToday(pf);
  const next = upcoming(pf, 3);
  const top = due.slice(0, 8).map((d) => `• ${d.client.client.name} — ${formatMT(d.amount)}${d.daysLate > 0 ? ` (${d.daysLate} dias de atraso)` : " (hoje)"}`);
  return [
    `📊 *Resumo de ${formatDate(pf.today, { weekday: "long", day: "numeric", month: "long" })}* — ${db.settings.businessName}`,
    ``,
    `💰 Recebido hoje: ${formatMT(k.receivedToday)}`,
    `🎯 Meta de hoje: ${formatMT(m.collected)} de ${formatMT(m.target)} (${Math.round(m.progress * 100)}%)`,
    m.streak > 0 ? `🔥 Sequência: ${m.streak} dia(s) de cobrança perfeita` : ``,
    ``,
    `📈 Este mês: recebido ${formatMT(k.receivedMonth)} · lucro ${formatMT(k.profitMonth)}`,
    `🏦 Caixa: ${formatMT(k.cash)} · Na rua: ${formatMT(k.capitalOnStreet)}`,
    `⚠️ Em atraso: ${formatMT(k.overdue)} (${k.lateClients} cliente(s))`,
    ``,
    due.length ? `*Para cobrar hoje (${due.length}):*` : `Nada para cobrar hoje. 🙌`,
    ...top,
    due.length > top.length ? `… e mais ${due.length - top.length}` : ``,
    next.length ? `\n*Próximos 3 dias:* ${next.map((n) => `${n.client.client.name} (${formatDate(n.dueDate)})`).join(", ")}` : ``,
  ]
    .filter((s) => s !== ``)
    .join("\n");
}
