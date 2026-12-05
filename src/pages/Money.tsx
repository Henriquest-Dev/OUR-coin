import { useMemo, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, Download, Minus, Plus, Receipt, Trash2, Upload } from "../components/fa.tsx";
import { cashflow, collectorStats, dueToday, expensesByCategory, monthReport } from "../../shared/finance.ts";
import { addDays, formatDate, formatMonth, formatMT, monthOf } from "../../shared/format.ts";
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from "../../shared/types.ts";
import { useData } from "../lib/store.tsx";
import { DocButton } from "../components/whatsapp.tsx";
import { debtorsDoc, monthReportDoc } from "../lib/docs.ts";
import { CashSheet, ExpenseSheet } from "../components/forms.tsx";
import { Button, Money, SectionTitle, Stat } from "../components/ui.tsx";
import { CashflowChart, RankedBars } from "../components/charts.tsx";
import { ask, notice } from "../components/Confirm.tsx";

/* ───────── Caixa ───────── */

interface Movement {
  id: string;
  date: string;
  label: string;
  sub: string;
  amount: number; // signed
  kind: "aporte" | "retirada" | "emprestimo" | "pagamento" | "despesa";
  del?: () => void;
  edit?: () => void;
}

export function Cash() {
  const { db, pf, k, mutate } = useData();
  const [sheet, setSheet] = useState<null | "aporte" | "retirada" | "despesa">(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [month, setMonth] = useState(monthOf(pf.today));
  const name = (loanId: string) => pf.clientById.get(pf.loanById.get(loanId)?.loan.clientId ?? "")?.client.name ?? "Cliente";

  const moves = useMemo<Movement[]>(() => {
    const m: Movement[] = [
      ...db.cash.map((c) => ({
        id: c.id,
        date: c.date,
        label: c.type === "aporte" ? "Dinheiro posto no caixa" : "Retirada do caixa",
        sub: c.note ?? "",
        amount: c.type === "aporte" ? c.amount : -c.amount,
        kind: c.type,
        del: () => void ask({ title: "Apagar este movimento?", danger: true, ok: "Apagar" }).then((ok) => void (ok && mutate("cash.delete", { id: c.id }, "Movimento apagado"))),
      })),
      ...db.loans.filter((l) => l.closedAs !== "cancelado").map((l) => ({ id: l.id, date: l.startDate, label: `Empréstimo a ${pf.clientById.get(l.clientId)?.client.name ?? ""}`, sub: "saída", amount: -l.principal, kind: "emprestimo" as const })),
      ...db.payments.map((p) => ({ id: p.id, date: p.date, label: `Pagamento de ${name(p.loanId)}`, sub: PAYMENT_METHODS[p.method], amount: p.amount, kind: "pagamento" as const })),
      ...db.expenses.map((e) => ({
        id: e.id,
        date: e.date,
        label: e.description,
        sub: EXPENSE_CATEGORIES[e.category],
        amount: -e.amount,
        kind: "despesa" as const,
        edit: () => setEditing(e.id),
        del: () => void ask({ title: "Apagar esta despesa?", danger: true, ok: "Apagar" }).then((ok) => void (ok && mutate("expense.delete", { id: e.id }, "Despesa apagada"))),
      })),
    ];
    return m.filter((x) => monthOf(x.date) === month).sort((a, b) => b.date.localeCompare(a.date));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, pf, month]);

  const inM = moves.filter((x) => x.amount > 0).reduce((s, x) => s + x.amount, 0);
  const outM = moves.filter((x) => x.amount < 0).reduce((s, x) => s - x.amount, 0);
  const cats = expensesByCategory(db, month);

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Caixa</h1>
      <section className="hero overflow-hidden p-2">
        <div className="p-4 pb-5">
          <p className="text-sm font-semibold text-white/70">Dinheiro disponível</p>
          <p className="mt-2 text-[2.4rem] leading-none font-bold tracking-tight">
            <Money cents={k.cash} />
          </p>
          <p className="mt-2 text-sm text-white/65">
            + {formatMT(k.capitalOnStreet)} emprestado na rua · {formatMT(k.receivable)} a receber
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2 rounded-[22px] bg-white/[0.07] p-2">
          <Button tone="white" small onClick={() => setSheet("aporte")}>
            <Plus className="size-4 text-leaf" strokeWidth={3} /> Pôr
          </Button>
          <Button tone="white" small onClick={() => setSheet("retirada")}>
            <Minus className="size-4 text-sun-dark" strokeWidth={3} /> Tirar
          </Button>
          <Button tone="white" small onClick={() => setSheet("despesa")}>
            <Receipt className="size-4 text-coral" strokeWidth={3} /> Despesa
          </Button>
        </div>
      </section>

      <MonthPicker month={month} setMonth={setMonth} max={monthOf(pf.today)} />

      <div className="grid grid-cols-2 gap-3">
        <Stat label="Entrou" value={<Money cents={inM} compact />} tone="leaf" icon={<ArrowDownLeft className="size-4" />} />
        <Stat label="Saiu" value={<Money cents={outM} compact />} tone="coral" icon={<ArrowUpRight className="size-4" />} />
      </div>

      <div className="grid grid-cols-1 gap-6 [&>*]:min-w-0 lg:grid-cols-[1.4fr_1fr]">
        <section>
          <SectionTitle>Movimentos</SectionTitle>
          {moves.length === 0 ? (
            <p className="card p-5 font-bold text-muted">Sem movimentos neste mês.</p>
          ) : (
            <ul className="card divide-y divide-line">
              {moves.map((x) => (
                <li key={`${x.kind}-${x.id}`} className="flex items-center gap-3 p-3">
                  <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${x.amount >= 0 ? "bg-leaf-soft text-leaf-dark" : "bg-coral-soft text-coral-dark"}`}>
                    {x.amount >= 0 ? <ArrowDownLeft className="size-5" strokeWidth={3} /> : <ArrowUpRight className="size-5" strokeWidth={3} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    {x.edit ? (
                      <button type="button" onClick={x.edit} className="block max-w-full truncate text-left font-semibold hover:underline">
                        {x.label}
                      </button>
                    ) : (
                      <p className="truncate font-semibold">{x.label}</p>
                    )}
                    <p className="text-xs font-bold text-muted">
                      {formatDate(x.date)} {x.sub ? `· ${x.sub}` : ""}
                    </p>
                  </div>
                  <span className={`tabular font-bold ${x.amount >= 0 ? "text-leaf-dark" : "text-ink"}`}>
                    {x.amount >= 0 ? "+" : "−"}
                    {formatMT(Math.abs(x.amount))}
                  </span>
                  {x.del && (
                    <button type="button" onClick={x.del} className="text-muted hover:text-coral" aria-label="Apagar">
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <SectionTitle>Despesas por categoria</SectionTitle>
          <div className="card p-5">{cats.length ? <RankedBars rows={cats.map((c) => ({ label: EXPENSE_CATEGORIES[c.category], value: c.amount }))} color="#EF4F4C" /> : <p className="font-bold text-muted">Sem despesas neste mês.</p>}</div>
        </section>
      </div>

      {sheet === "despesa" && <ExpenseSheet open onClose={() => setSheet(null)} />}
      {editing && <ExpenseSheet open expense={db.expenses.find((e) => e.id === editing)} onClose={() => setEditing(null)} />}
      {(sheet === "aporte" || sheet === "retirada") && <CashSheet open type={sheet} onClose={() => setSheet(null)} />}
    </div>
  );
}

export function MonthPicker({ month, setMonth, max }: { month: string; setMonth: (m: string) => void; max: string }) {
  const shift = (d: number) => setMonth(monthOf(d < 0 ? addDays(`${month}-01`, -1) : addDays(`${month}-28`, 5)));
  return (
    <div className="flex items-center justify-between gap-2">
      <button type="button" onClick={() => shift(-1)} className="grid size-11 place-items-center rounded-full bg-white shadow-sm" aria-label="Mês anterior">
        <ChevronLeft strokeWidth={3} />
      </button>
      <p className="text-lg font-bold">{formatMonth(month)}</p>
      <button type="button" onClick={() => shift(1)} disabled={month >= max} className="grid size-11 place-items-center rounded-full bg-white shadow-sm disabled:opacity-40" aria-label="Mês seguinte">
        <ChevronRight strokeWidth={3} />
      </button>
    </div>
  );
}

/* ───────── Relatórios ───────── */

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const csv = (rows: (string | number)[][]) => "﻿" + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");

export function Reports() {
  const { db, pf, k, mutate } = useData();
  const [month, setMonth] = useState(monthOf(pf.today));
  const file = useRef<HTMLInputElement>(null);
  const r = monthReport(db, pf, month);
  const prev = monthReport(db, pf, monthOf(addDays(`${month}-01`, -1)));
  const lastDay = month === monthOf(pf.today) ? pf.today : addDays(monthOf(addDays(`${month}-28`, 5)) + "-01", -1);
  const days = Number(lastDay.slice(8, 10));
  const collectors = collectorStats(db, month);
  const cats = expensesByCategory(db, month);
  const late = dueToday(pf).filter((d) => d.daysLate > 0).slice(0, 10);
  const delta = (a: number, b: number) => (a === 0 || b === 0 ? null : Math.round(((a - b) / Math.abs(b)) * 100));

  const exportPayments = () => {
    const rows = db.payments
      .filter((p) => monthOf(p.date) === month)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((p) => {
        const l = pf.loanById.get(p.loanId);
        return [p.date, pf.clientById.get(l?.loan.clientId ?? "")?.client.name ?? "", (p.amount / 100).toFixed(2).replace(".", ","), PAYMENT_METHODS[p.method], db.collectors.find((c) => c.id === p.collectorId)?.name ?? "", p.note ?? ""];
      });
    download(`pagamentos-${month}.csv`, csv([["Data", "Cliente", "Valor (MT)", "Método", "Cobrador", "Nota"], ...rows]), "text/csv;charset=utf-8");
  };
  const exportLoans = () => {
    const rows = pf.loans.map((l) => [l.loan.startDate, pf.clientById.get(l.loan.clientId)?.client.name ?? "", (l.loan.principal / 100).toFixed(2).replace(".", ","), (l.totalDue / 100).toFixed(2).replace(".", ","), (l.paid / 100).toFixed(2).replace(".", ","), (l.balance / 100).toFixed(2).replace(".", ","), l.status, l.daysLate]);
    download(`emprestimos-${pf.today}.csv`, csv([["Início", "Cliente", "Capital", "Total", "Pago", "Em aberto", "Estado", "Dias de atraso"], ...rows]), "text/csv;charset=utf-8");
  };
  const backup = () => download(`ourcoin-copia-${pf.today}.json`, JSON.stringify(db, null, 1), "application/json");
  const restore = async (f: File) => {
    try {
      const data = JSON.parse(await f.text());
      if (!(await ask({ title: "Substituir todos os dados?", text: `A cópia "${f.name}" tem ${data.clients?.length ?? 0} clientes e ${data.loans?.length ?? 0} empréstimos. Os dados atuais são substituídos.`, danger: true, ok: "Substituir" }))) return;
      await mutate("db.import", { db: data }, "Cópia de segurança restaurada ✓");
    } catch {
      void notice("Ficheiro inválido", "Escolhe uma cópia de segurança exportada pela app.");
    }
  };

  const tiles: [string, number, number, "leaf" | "sky" | "coral" | "ink"][] = [
    ["Recebido", r.received, prev.received, "leaf"],
    ["Emprestado", r.lent, prev.lent, "sky"],
    ["Juros e multas", r.income, prev.income, "leaf"],
    ["Despesas", r.expenses, prev.expenses, "coral"],
    ["Perdas", r.losses, prev.losses, "coral"],
    ["Lucro", r.profit, prev.profit, r.profit >= 0 ? "leaf" : "coral"],
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Relatórios</h1>
        <div className="flex flex-wrap gap-2">
          <DocButton small tone="leaf" make={() => monthReportDoc(db, pf, k, month)} phone={db.settings.ownerPhone || undefined} text={`Relatório de ${formatMonth(month)}`}>
            Relatório PDF
          </DocButton>
          <DocButton small make={() => debtorsDoc(db, pf)} text="Lista de cobranças em aberto">
            Cobranças PDF
          </DocButton>
          <Button tone="white" small onClick={exportPayments}>
            <Download className="size-4" /> Pagamentos CSV
          </Button>
          <Button tone="white" small onClick={exportLoans}>
            <Download className="size-4" /> Empréstimos CSV
          </Button>
        </div>
      </div>
      <MonthPicker month={month} setMonth={setMonth} max={monthOf(pf.today)} />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {tiles.map(([label, v, p, tone]) => {
          const d = delta(v, p);
          return <Stat key={label} label={label} value={<Money cents={v} compact />} tone={tone} sub={d === null ? "este mês" : `${d >= 0 ? "▲" : "▼"} ${Math.abs(d)}% vs mês anterior`} />;
        })}
      </section>

      <section className="card p-5">
        <SectionTitle>Entradas e saídas do mês</SectionTitle>
        <CashflowChart data={cashflow(db, lastDay, days)} />
      </section>

      <div className="grid grid-cols-1 gap-6 [&>*]:min-w-0 lg:grid-cols-2">
        <section>
          <SectionTitle>Resumo</SectionTitle>
          <dl className="card divide-y divide-line">
            {[
              ["Pagamentos recebidos", r.payments],
              ["Empréstimos novos", r.loansOpened],
              ["Empréstimos pagos na totalidade", r.loansClosed],
              ["Clientes novos", r.newClients],
            ].map(([k2, v]) => (
              <div key={k2} className="flex justify-between p-3 font-bold">
                <dt className="text-muted">{k2}</dt>
                <dd className="font-bold">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section>
          <SectionTitle>Despesas por categoria</SectionTitle>
          <div className="card p-5">{cats.length ? <RankedBars rows={cats.map((c) => ({ label: EXPENSE_CATEGORIES[c.category], value: c.amount }))} color="#EF4F4C" /> : <p className="font-bold text-muted">Sem despesas.</p>}</div>
        </section>
        {collectors.length > 0 && (
          <section>
            <SectionTitle>Cobradores</SectionTitle>
            <div className="card p-5">
              <RankedBars rows={collectors.map((c) => ({ label: `${c.collector.name} (comissão ${formatMT(c.commission)})`, value: c.collected }))} color="#1FA463" />
            </div>
          </section>
        )}
        <section>
          <SectionTitle>Maiores atrasos agora</SectionTitle>
          {late.length === 0 ? (
            <p className="card p-5 font-bold text-muted">Sem atrasos.</p>
          ) : (
            <ul className="card divide-y divide-line">
              {late.map((d) => (
                <li key={d.loan.loan.id} className="flex justify-between gap-3 p-3 font-bold">
                  <span className="truncate">{d.client.client.name}</span>
                  <span className="shrink-0 text-coral-dark">
                    {formatMT(d.amount)} · {d.daysLate}d
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card p-5">
        <SectionTitle>Cópia de segurança</SectionTitle>
        <p className="mb-4 font-bold text-muted">Guarda um ficheiro com todos os dados no teu telemóvel ou computador. Faz isto uma vez por semana.</p>
        <div className="flex flex-wrap gap-2">
          <Button tone="sky" small onClick={backup}>
            <Download className="size-4" /> Descarregar cópia
          </Button>
          <Button tone="white" small onClick={() => file.current?.click()}>
            <Upload className="size-4" /> Restaurar cópia
          </Button>
          <input ref={file} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && void restore(e.target.files[0])} />
        </div>
      </section>
    </div>
  );
}
