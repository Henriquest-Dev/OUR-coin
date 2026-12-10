/*
 * Documents (PDF) for clients and the owner: receipt, loan statement, monthly report,
 * client list. Built in the browser, then shared straight to WhatsApp (share sheet on phones)
 * or downloaded on computers.
 */
import type { Db, Payment } from "../../shared/types.ts";
import { FREQUENCIES, PAYMENT_METHODS } from "../../shared/types.ts";
import type { ClientView, Kpis, LoanView, Portfolio } from "../../shared/finance.ts";
import { monthReport, expensesByCategory } from "../../shared/finance.ts";
import { formatDate, formatMT, formatMonth, formatPhone, monthOf } from "../../shared/format.ts";
import { EXPENSE_CATEGORIES } from "../../shared/types.ts";

type JsPDF = import("jspdf").jsPDF;
let lib: Promise<typeof import("jspdf")> | null = null;
/** Load the PDF library ahead of a tap, so sharing stays inside the user's gesture. */
export const preloadDocs = () => (lib ??= import("jspdf"));

const FOREST: [number, number, number] = [18, 56, 43];
const LIME: [number, number, number] = [196, 240, 106];
const INK: [number, number, number] = [16, 26, 21];
const MUTED: [number, number, number] = [110, 118, 112];
const LINE: [number, number, number] = [226, 224, 216];
const CREAM: [number, number, number] = [246, 245, 240];

/** The built-in PDF fonts only cover Latin-1: drop emoji, normalise spaces and dashes. */
const clean = (s: string) =>
  s
    .replace(/[   ]/g, " ")
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, "...")
    .replace(/[^\x20-\xff\n]/g, "")
    .trim();

interface Table {
  head: string[];
  rows: string[][];
  /** relative column widths */
  widths: number[];
  right?: number[];
}

interface Spec {
  title: string;
  subtitle?: string;
  meta?: [string, string][];
  highlight?: { label: string; value: string; note?: string };
  sections: { title?: string; table?: Table; lines?: [string, string][] }[];
  note?: string;
}

async function render(db: Db, spec: Spec): Promise<Blob> {
  const { jsPDF } = await preloadDocs();
  const doc: JsPDF = new jsPDF({ unit: "mm", format: "a4" });
  const W = 210;
  const M = 16;
  let y = 0;

  const header = () => {
    doc.setFillColor(...FOREST);
    doc.rect(0, 0, W, 30, "F");
    // brand mark: two coins
    doc.setFillColor(...LIME);
    doc.circle(M + 4, 15, 4.2, "F");
    doc.setFillColor(255, 255, 255);
    doc.circle(M + 9, 15, 4.2, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.text("OurCoin", M + 17, 16.8);
    const biz = db.settings.businessName && db.settings.businessName !== "OurCoin" ? db.settings.businessName : db.settings.ownerName;
    if (biz) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(...LIME);
      doc.text(clean(biz), W - M, 13.5, { align: "right" });
    }
    if (db.settings.ownerPhone) {
      doc.setTextColor(220, 230, 224);
      doc.setFontSize(8.5);
      doc.text(clean(`WhatsApp ${formatPhone(db.settings.ownerPhone)}`), W - M, 19, { align: "right" });
    }
    y = 30;
  };
  const ensure = (h: number) => {
    if (y + h > 297 - 18) {
      doc.addPage();
      header();
      y += 10;
    }
  };

  header();
  y += 14;
  doc.setTextColor(...INK);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text(clean(spec.title), M, y);
  if (spec.subtitle) {
    y += 7;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10.5);
    doc.setTextColor(...MUTED);
    doc.text(clean(spec.subtitle), M, y);
  }
  y += 8;

  if (spec.meta?.length) {
    const colW = (W - 2 * M) / 2;
    spec.meta.forEach(([k, v], i) => {
      const x = M + (i % 2) * colW;
      if (i % 2 === 0 && i > 0) y += 11;
      doc.setFontSize(8.5);
      doc.setTextColor(...MUTED);
      doc.setFont("helvetica", "normal");
      doc.text(clean(k).toUpperCase(), x, y);
      doc.setFontSize(11);
      doc.setTextColor(...INK);
      doc.setFont("helvetica", "bold");
      doc.text(clean(v), x, y + 5, { maxWidth: colW - 4 });
    });
    y += 14;
  }

  if (spec.highlight) {
    ensure(26);
    doc.setFillColor(...CREAM);
    doc.roundedRect(M, y, W - 2 * M, 22, 4, 4, "F");
    doc.setFillColor(...LIME);
    doc.roundedRect(M, y, 3, 22, 1.5, 1.5, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text(clean(spec.highlight.label).toUpperCase(), M + 8, y + 7.5);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.setTextColor(...FOREST);
    doc.text(clean(spec.highlight.value), M + 8, y + 16.5);
    if (spec.highlight.note) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(...MUTED);
      doc.text(clean(spec.highlight.note), W - M - 6, y + 16.5, { align: "right" });
    }
    y += 30;
  }

  for (const s of spec.sections) {
    if (s.title) {
      ensure(14);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor(...INK);
      doc.text(clean(s.title), M, y);
      y += 5;
    }
    if (s.lines) {
      for (const [k, v] of s.lines) {
        ensure(8);
        doc.setDrawColor(...LINE);
        doc.line(M, y + 2.2, W - M, y + 2.2);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.setTextColor(...MUTED);
        doc.text(clean(k), M, y);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(...INK);
        doc.text(clean(v), W - M, y, { align: "right" });
        y += 7.5;
      }
      y += 4;
    }
    if (s.table) {
      const t = s.table;
      const total = t.widths.reduce((a, b) => a + b, 0);
      const ws = t.widths.map((w) => (w / total) * (W - 2 * M));
      const xs = ws.map((_, i) => M + ws.slice(0, i).reduce((a, b) => a + b, 0));
      const cell = (row: string[], bold: boolean) =>
        row.forEach((v, i) => {
          const right = t.right?.includes(i);
          doc.setFont("helvetica", bold ? "bold" : "normal");
          const txt = doc.splitTextToSize(clean(v), ws[i] - 3)[0] ?? "";
          doc.text(txt, right ? xs[i] + ws[i] - 1.5 : xs[i] + 1.5, y, right ? { align: "right" } : undefined);
        });
      ensure(16);
      y += 2;
      doc.setFillColor(...FOREST);
      doc.rect(M, y - 4.6, W - 2 * M, 7, "F");
      doc.setFontSize(8.5);
      doc.setTextColor(255, 255, 255);
      cell(t.head, true);
      y += 7;
      doc.setFontSize(9.5);
      t.rows.forEach((r, ri) => {
        ensure(7);
        if (ri % 2 === 1) {
          doc.setFillColor(...CREAM);
          doc.rect(M, y - 4.6, W - 2 * M, 6.8, "F");
        }
        doc.setTextColor(...INK);
        cell(r, false);
        y += 6.8;
      });
      if (!t.rows.length) {
        doc.setTextColor(...MUTED);
        doc.text("Sem registos.", M + 1.5, y);
        y += 6.8;
      }
      y += 6;
    }
  }

  if (spec.note) {
    ensure(14);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(...MUTED);
    doc.text(doc.splitTextToSize(clean(spec.note), W - 2 * M), M, y);
  }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(clean(`Emitido em ${formatDate(new Date().toISOString().slice(0, 10), { day: "numeric", month: "long", year: "numeric" })} com OurCoin`), M, 297 - 10);
    if (pages > 1) doc.text(`${i}/${pages}`, W - M, 297 - 10, { align: "right" });
  }
  return doc.output("blob");
}

const long = (d: string) => formatDate(d, { day: "numeric", month: "long", year: "numeric" });
const STATUS: Record<string, string> = { pago: "Pago", atrasado: "Em atraso", hoje: "Vence hoje", futuro: "Por vencer", parcial: "Parcial" };
const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();

export interface DocFile {
  blob: Blob;
  name: string;
  title: string;
}

export async function receiptDoc(db: Db, c: ClientView, l: LoanView, p: Payment): Promise<DocFile> {
  const blob = await render(db, {
    title: "Recibo de pagamento",
    subtitle: `Ref. ${p.id.slice(0, 8).toUpperCase()}`,
    meta: [
      ["Cliente", c.client.name],
      ["Telefone", formatPhone(c.client.phone)],
      ["Data do pagamento", long(p.date)],
      ["Forma de pagamento", PAYMENT_METHODS[p.method]],
    ],
    highlight: { label: "Valor recebido", value: formatMT(p.amount), note: l.balance > 0 ? `Saldo em aberto: ${formatMT(l.balance)}` : "Empréstimo totalmente pago" },
    sections: [
      {
        title: "Empréstimo",
        lines: [
          ["Valor emprestado", formatMT(l.loan.principal)],
          ["Total a pagar", formatMT(l.totalDue)],
          ["Total pago até hoje", formatMT(l.paid)],
          ["Em aberto", formatMT(l.balance)],
          ...(l.balance > 0 && l.nextDue ? ([["Próxima prestação", `${formatMT(l.nextDue.amount)} em ${long(l.nextDue.date)}`]] as [string, string][]) : []),
        ],
      },
    ],
    note: p.note ? `Nota: ${p.note}` : "Obrigado pelo pagamento.",
  });
  return { blob, name: `recibo-${slug(c.client.name)}-${p.date}.pdf`, title: "Recibo" };
}

export async function statementDoc(db: Db, c: ClientView, l: LoanView): Promise<DocFile> {
  const pays = db.payments.filter((p) => p.loanId === l.loan.id).sort((a, b) => a.date.localeCompare(b.date));
  const blob = await render(db, {
    title: "Extrato do empréstimo",
    subtitle: `${c.client.name} · desde ${long(l.loan.startDate)}`,
    meta: [
      ["Cliente", c.client.name],
      ["Telefone", formatPhone(c.client.phone)],
      ["Valor emprestado", formatMT(l.loan.principal)],
      ["Prestações", `${l.loan.installments} × ${FREQUENCIES[l.loan.frequency].label.toLowerCase()}`],
    ],
    highlight: { label: "Em aberto", value: formatMT(l.balance), note: `Pago ${formatMT(l.paid)} de ${formatMT(l.totalDue)}` },
    sections: [
      {
        title: "Prestações",
        table: {
          head: ["N.º", "Vencimento", "Valor", "Pago", "Estado"],
          widths: [1, 3, 2.4, 2.4, 2.4],
          right: [2, 3],
          rows: l.schedule.map((i) => [`${i.n}`, long(i.dueDate), formatMT(i.amount), formatMT(i.paid), STATUS[i.status] ?? i.status]),
        },
      },
      ...(l.loan.charges.length
        ? [{ title: "Multas e encargos", table: { head: ["Data", "Descrição", "Valor"], widths: [3, 5, 2.4], right: [2], rows: l.loan.charges.map((ch) => [long(ch.date), ch.note, formatMT(ch.amount)]) } }]
        : []),
      {
        title: "Pagamentos recebidos",
        table: { head: ["Data", "Forma", "Valor"], widths: [3, 4, 2.4], right: [2], rows: pays.map((p) => [long(p.date), PAYMENT_METHODS[p.method], formatMT(p.amount)]) },
      },
    ],
  });
  return { blob, name: `extrato-${slug(c.client.name)}.pdf`, title: "Extrato" };
}

export async function monthReportDoc(db: Db, pf: Portfolio, k: Kpis, month: string): Promise<DocFile> {
  const r = monthReport(db, pf, month);
  const pays = db.payments.filter((p) => monthOf(p.date) === month).sort((a, b) => a.date.localeCompare(b.date));
  const cats = expensesByCategory(db, month);
  const blob = await render(db, {
    title: `Relatório de ${formatMonth(month)}`,
    subtitle: "Entradas, saídas e carteira",
    highlight: { label: "Lucro do mês", value: formatMT(r.profit), note: `Recebido ${formatMT(r.received)}` },
    sections: [
      {
        title: "Resumo do mês",
        lines: [
          ["Recebido", formatMT(r.received)],
          ["Emprestado", formatMT(r.lent)],
          ["Juros e multas", formatMT(r.income)],
          ["Despesas", formatMT(r.expenses)],
          ["Perdas", formatMT(r.losses)],
          ["Empréstimos novos", String(r.loansOpened)],
          ["Empréstimos fechados", String(r.loansClosed)],
          ["Clientes novos", String(r.newClients)],
        ],
      },
      {
        title: "Situação atual",
        lines: [
          ["Em caixa", formatMT(k.cash)],
          ["Dinheiro na rua", formatMT(k.capitalOnStreet)],
          ["A receber", formatMT(k.receivable)],
          ["Em atraso", `${formatMT(k.overdue)} (${k.lateClients} cliente(s))`],
        ],
      },
      ...(cats.length
        ? [{ title: "Despesas por categoria", table: { head: ["Categoria", "Valor"], widths: [6, 3], right: [1], rows: cats.map((x) => [EXPENSE_CATEGORIES[x.category], formatMT(x.amount)]) } }]
        : []),
      {
        title: "Pagamentos recebidos",
        table: {
          head: ["Data", "Cliente", "Forma", "Valor"],
          widths: [2.2, 5, 2.2, 2.4],
          right: [3],
          rows: pays.map((p) => [formatDate(p.date), pf.clientById.get(pf.loanById.get(p.loanId)?.loan.clientId ?? "")?.client.name ?? "", PAYMENT_METHODS[p.method], formatMT(p.amount)]),
        },
      },
    ],
  });
  return { blob, name: `relatorio-${month}.pdf`, title: `Relatório de ${formatMonth(month)}` };
}

export async function debtorsDoc(db: Db, pf: Portfolio): Promise<DocFile> {
  const open = pf.loans.filter((l) => l.balance > 0 && l.status !== "perdido" && l.status !== "cancelado").sort((a, b) => b.daysLate - a.daysLate || b.balance - a.balance);
  const total = open.reduce((s, l) => s + l.balance, 0);
  const blob = await render(db, {
    title: "Lista de cobranças",
    subtitle: `Situação a ${long(pf.today)}`,
    highlight: { label: "Total a receber", value: formatMT(total), note: `${open.length} empréstimo(s) em aberto` },
    sections: [
      {
        table: {
          head: ["Cliente", "Telefone", "Próximo", "Atraso", "Em aberto"],
          widths: [4.5, 3.2, 2.4, 1.6, 2.6],
          right: [3, 4],
          rows: open.map((l) => {
            const c = pf.clientById.get(l.loan.clientId);
            return [c?.client.name ?? "", formatPhone(c?.client.phone ?? ""), l.nextDue ? formatDate(l.nextDue.date) : "-", l.daysLate ? `${l.daysLate} d` : "-", formatMT(l.balance)];
          }),
        },
      },
    ],
  });
  return { blob, name: `cobrancas-${pf.today}.pdf`, title: "Lista de cobranças" };
}
