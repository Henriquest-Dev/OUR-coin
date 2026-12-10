import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { ArrowLeft, Bell, BookOpen, Check, FileText, HandCoins, MessageCircle, MoreHorizontal, Plus, RotateCcw, Trash2, XCircle } from "../components/fa.tsx";
import { annualRate, isOpen, type InstallmentState, type LoanStatus } from "../../shared/finance.ts";
import { FREQUENCIES, PAYMENT_METHODS } from "../../shared/types.ts";
import { formatDate, formatMT, relativeDay, waLink } from "../../shared/format.ts";
import { reminderMessage, statementMessage } from "../../shared/messages.ts";
import { useData } from "../lib/store.tsx";
import { ChargeSheet, useQuick } from "../components/forms.tsx";
import { DocButton } from "../components/whatsapp.tsx";
import { statementDoc } from "../lib/docs.ts";
import { Avatar, Button, Empty, LinkButton, Money, ProgressBar, SectionTitle, StateIcon, StatusChip } from "../components/ui.tsx";
import { ask } from "../components/Confirm.tsx";
import { DebtsPanel } from "./Debts.tsx";
import { debtTotals } from "../../shared/debts.ts";

type Filter = "abertos" | "atrasado" | "quitado" | "fechados" | "todos";

export function Loans() {
  const { db, pf, k } = useData();
  const quick = useQuick();
  const [params0, setParams] = useSearchParams();
  const side = params0.get("ver") === "devo" ? "devo" : "emprestei";
  const owe = debtTotals(db, pf.today);
  const nav = useNavigate();
  const [params] = useSearchParams();
  const clientId = params.get("cliente");
  const [filter, setFilter] = useState<Filter>("abertos");
  const match: Record<Filter, (s: LoanStatus) => boolean> = {
    abertos: (s) => s === "em_dia" || s === "atrasado",
    atrasado: (s) => s === "atrasado",
    quitado: (s) => s === "quitado",
    fechados: (s) => s === "perdido" || s === "cancelado",
    todos: () => true,
  };
  const list = useMemo(
    () =>
      pf.loans
        .filter((l) => !clientId || l.loan.clientId === clientId)
        .filter((l) => match[filter](l.status))
        .sort((a, b) => b.daysLate - a.daysLate || (a.nextDue?.date ?? "9").localeCompare(b.nextDue?.date ?? "9") || b.loan.startDate.localeCompare(a.loan.startDate)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pf, filter, clientId],
  );
  const total = list.reduce((s, l) => s + l.balance, 0);

  /** Emprestei (money I lent) | Estou a dever (money people lent me) */
  const sideSwitch = !clientId && (
    <div role="tablist" aria-label="Empréstimos" className="grid grid-cols-2 rounded-full bg-[#ebe9e2] p-1 text-sm font-semibold">
      {(
        [
          ["emprestei", "Emprestei", k.receivable],
          ["devo", "Estou a dever", owe.left],
        ] as const
      ).map(([key, label, amount]) => (
        <button key={key} type="button" role="tab" aria-selected={side === key} onClick={() => setParams(key === "devo" ? { ver: "devo" } : {}, { replace: true })} className="relative rounded-full px-3 py-2">
          {side === key && <motion.span layoutId="loan-side" className="absolute inset-0 rounded-full bg-forest shadow-sm" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
          <span className={`relative block leading-tight transition-colors ${side === key ? "text-white" : "text-muted"}`}>
            {label}
            {amount > 0 && <span className={`block text-xs ${side === key ? "text-lime" : ""}`}>{formatMT(amount, { compact: true })}</span>}
          </span>
        </button>
      ))}
    </div>
  );

  if (side === "devo" && !clientId)
    return (
      <div className="space-y-5">
        <h1 className="text-3xl font-bold">Empréstimos</h1>
        {sideSwitch}
        <DebtsPanel />
      </div>
    );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Empréstimos</h1>
          {clientId && <p className="font-bold text-muted">de {pf.clientById.get(clientId)?.client.name}</p>}
        </div>
        <div className="flex gap-2">
          {pf.loans.some(isOpen) && (
            <Button small tone="white" onClick={() => quick.open("payment")}>
              <HandCoins className="size-4" /> Recebi
            </Button>
          )}
          <Button small tone="sky" onClick={() => nav(`/emprestimos/novo${clientId ? `?cliente=${clientId}` : ""}`)}>
            <Plus className="size-4" strokeWidth={3} /> Emprestar
          </Button>
        </div>
      </div>
      {sideSwitch}
      {!clientId && pf.loans.some(isOpen) && (
        <section className="grid grid-cols-2 gap-2">
          <div className="rounded-[22px] bg-leaf-soft p-3">
            <p className="text-xs font-semibold text-muted">A receber</p>
            <Money cents={k.receivable} className="font-bold text-leaf-dark" />
          </div>
          <div className={`rounded-[22px] p-3 ${k.overdue ? "bg-coral-soft" : "bg-white shadow-sm"}`}>
            <p className="text-xs font-semibold text-muted">Em atraso{k.lateClients ? ` · ${k.lateClients} ${k.lateClients === 1 ? "pessoa" : "pessoas"}` : ""}</p>
            <Money cents={k.overdue} className="font-bold" />
          </div>
        </section>
      )}
      <div className="tabs">
        {(
          [
            ["abertos", "Abertos"],
            ["atrasado", "Atrasados"],
            ["quitado", "Pagos"],
            ["fechados", "Perdidos/cancelados"],
            ["todos", "Todos"],
          ] as [Filter, string][]
        ).map(([f, label]) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className="tab"
          >
            {label}
          </button>
        ))}
      </div>
      {list.length > 0 && (
        <p className="font-bold text-muted">
          {list.length} {list.length === 1 ? "empréstimo" : "empréstimos"} · <Money cents={total} className="text-ink" /> em aberto
        </p>
      )}
      {list.length === 0 ? (
        <Empty title="Nada por aqui" text="Os empréstimos que registares aparecem nesta lista." mascot={<StateIcon kind="empty"><BookOpen /></StateIcon>}>
          <Button tone="sky" onClick={() => nav("/emprestimos/novo")}>
            Novo empréstimo
          </Button>
        </Empty>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {list.map((l) => {
            const c = pf.clientById.get(l.loan.clientId);
            return (
              <li key={l.loan.id}>
                <Link to={`/emprestimos/${l.loan.id}`} className="card card-press block p-4">
                  <div className="flex items-center gap-3">
                    <Avatar name={c?.client.name ?? "?"} size={42} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{c?.client.name}</p>
                      <p className="text-sm font-bold text-muted">
                        {formatMT(l.loan.principal)} · {l.loan.installments}× {FREQUENCIES[l.loan.frequency].label.toLowerCase()}
                      </p>
                    </div>
                    <StatusChip status={l.status} daysLate={l.daysLate} />
                  </div>
                  <ProgressBar value={l.progress} tone={l.status === "atrasado" ? "coral" : l.status === "quitado" ? "sky" : "leaf"} className="mt-3 h-3" />
                  <div className="mt-2 flex justify-between text-sm font-bold">
                    <span className="text-muted">
                      {l.nextDue && isOpen(l) ? `Próxima ${relativeDay(l.nextDue.date, pf.today)}` : `Pago ${formatMT(l.paid)}`}
                    </span>
                    <span>
                      falta <Money cents={l.balance} className="font-bold" />
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ───────── detail ───────── */

function PathNode({ inst, today }: { inst: InstallmentState; today: string }) {
  const s = inst.status;
  const style =
    s === "pago" ? "bg-leaf border-leaf-dark text-white" : s === "atrasado" ? "bg-coral border-coral-dark text-white" : s === "hoje" ? "bg-sun border-sun-dark text-ink" : s === "parcial" ? "bg-sky-soft border-sky text-sky-dark" : "bg-white border-line-strong text-muted";
  return (
    <div className="flex items-center gap-3">
      <span className={`grid size-12 shrink-0 place-items-center rounded-full border-2 text-lg font-bold ${style}`}>{s === "pago" ? <Check strokeWidth={4} /> : inst.n}</span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {formatDate(inst.dueDate, { weekday: "short", day: "numeric", month: "short" })}{" "}
          <span className="text-sm font-bold text-muted">· {s === "pago" ? `pago ${formatDate(inst.paidAt!)}` : relativeDay(inst.dueDate, today)}</span>
        </p>
        {inst.paid > 0 && inst.remaining > 0 && <p className="text-xs font-bold text-sky-dark">pago {formatMT(inst.paid)}, falta {formatMT(inst.remaining)}</p>}
      </div>
      <Money cents={inst.amount} className={`font-bold ${s === "pago" ? "text-muted line-through" : ""}`} />
    </div>
  );
}

export function LoanDetail() {
  const { id } = useParams();
  const { pf, db, mutate } = useData();
  const quick = useQuick();
  const nav = useNavigate();
  const [charge, setCharge] = useState(false);
  const [more, setMore] = useState(false);
  const [notes, setNotes] = useState<string | null>(null);
  const v = id ? pf.loanById.get(id) : undefined;
  if (!v) return <Empty title="Empréstimo não encontrado" mascot={<StateIcon kind="empty"><BookOpen /></StateIcon>} />;
  const c = pf.clientById.get(v.loan.clientId)!;
  const l = v.loan;
  const payments = db.payments.filter((p) => p.loanId === l.id).sort((a, b) => b.date.localeCompare(a.date));
  const apr = annualRate(l);
  const open = isOpen(v);

  const close = async (as: "perdido" | "cancelado" | null) => {
    const q = as === "perdido" ? { title: "Dar como perdido?", text: "O saldo deixa de contar como “a receber” e entra como perda.", danger: true, ok: "Dar como perdido" } : as === "cancelado" ? { title: "Cancelar este empréstimo?", text: "O valor volta ao caixa.", danger: true, ok: "Cancelar empréstimo", cancel: "Voltar" } : { title: "Reabrir este empréstimo?", ok: "Reabrir" };
    if (!(await ask(q))) return;
    setMore(false);
    await mutate("loan.close", { id: l.id, as }, "Empréstimo atualizado");
  };
  const remove = async () => {
    if (!(await ask({ title: "Apagar este empréstimo?", text: "Esta ação não pode ser desfeita.", danger: true, ok: "Apagar" }))) return;
    await mutate("loan.delete", { id: l.id }, "Empréstimo apagado");
    nav(`/clientes/${c.client.id}`);
  };
  const removePayment = async (pid: string) => {
    if (!(await ask({ title: "Apagar este pagamento?", danger: true, ok: "Apagar" }))) return;
    await mutate("payment.delete", { id: pid }, "Pagamento apagado");
  };

  return (
    <div className="space-y-6">
      <button type="button" onClick={() => nav(-1)} className="flex items-center gap-1 font-semibold text-muted hover:text-ink">
        <ArrowLeft className="size-5" /> Voltar
      </button>

      <section className="card p-5">
        <div className="flex items-start gap-3">
          <Link to={`/clientes/${c.client.id}`} className="flex min-w-0 flex-1 items-center gap-3">
            <Avatar name={c.client.name} size={56} />
            <div className="min-w-0">
              <p className="truncate text-xl font-bold">{c.client.name}</p>
              <p className="text-sm font-bold text-muted">
                Emprestado {formatDate(l.startDate, { day: "numeric", month: "long", year: "numeric" })}
              </p>
            </div>
          </Link>
          <StatusChip status={v.status} daysLate={v.daysLate} />
        </div>

        <div className="mt-5">
          <div className="mb-2 flex items-end justify-between">
            <p className="text-3xl font-bold">
              <Money cents={v.paid} className="text-leaf-dark" />
            </p>
            <p className="font-bold text-muted">de {formatMT(v.totalDue)}</p>
          </div>
          <ProgressBar value={v.progress} tone={v.status === "atrasado" ? "coral" : v.status === "quitado" ? "sky" : "leaf"} />
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Capital", formatMT(l.principal)],
            ["Juros", `${formatMT(v.interest)} (${l.rate}%${l.interestMode === "periodo" ? "/período" : ""})`],
            ["Prestações", `${l.installments}× ${FREQUENCIES[l.frequency].label.toLowerCase()}`],
            ["Em aberto", formatMT(v.balance)],
          ].map(([k, val]) => (
            <div key={k} className="rounded-2xl bg-bg p-3">
              <dt className="text-xs font-semibold text-muted">{k}</dt>
              <dd className="font-bold">{val}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs font-bold text-muted">
          Taxa equivalente: ~{Math.round(apr)}% ao ano{apr > db.settings.rateWarningAnnualPercent ?  " (acima do limite legal)" : ""}
          {l.collateral ? ` · Garantia: ${l.collateral}` : ""}
        </p>

        {open && (
          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 [&>:first-child]:col-span-2 sm:[&>:first-child]:col-span-1">
            <Button onClick={() => quick.open("payment", { loanId: l.id })}>
              <HandCoins className="size-5" strokeWidth={3} /> Recebi
            </Button>
            <LinkButton href={waLink(c.client.phone, reminderMessage(db, c, v))} tone="white">
              <MessageCircle className="size-5 text-leaf" strokeWidth={3} /> Lembrete
            </LinkButton>
            <LinkButton href={waLink(c.client.phone, statementMessage(db, c, v))} tone="white">
              <FileText className="size-5 text-sky" strokeWidth={3} /> Extrato
            </LinkButton>
            <DocButton make={() => statementDoc(db, c, v)} phone={c.client.phone} text={`Olá ${c.client.name.split(/\s+/)[0]}, segue o extrato do seu empréstimo. Em aberto: ${formatMT(v.balance)}.`}>
              Extrato PDF
            </DocButton>
            <Button
              tone="white"
              onClick={() =>
                quick.open("reminder", {
                  reminder: { clientId: c.client.id, loanId: l.id, kind: "cobranca", title: `Cobrar ${c.client.name.split(/\s+/)[0]}`, date: v.daysLate > 0 || !v.nextDue ? pf.today : v.nextDue.date },
                })
              }
            >
              <Bell className="size-5 text-leaf" strokeWidth={2.6} /> Agendar
            </Button>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 [&>*]:min-w-0 lg:grid-cols-[1.2fr_1fr]">
        <section>
          <SectionTitle>Prestações</SectionTitle>
          <ol className="card relative space-y-4 p-5">
            <span className="absolute top-10 bottom-10 left-[44px] w-1 rounded-full bg-line" aria-hidden />
            {v.schedule.map((i) => (
              <li key={i.n} className="relative">
                <PathNode inst={i} today={pf.today} />
              </li>
            ))}
            {l.charges.map((ch) => (
              <li key={ch.id} className="relative flex items-center gap-3">
                <span className="grid size-12 shrink-0 place-items-center rounded-full border-2 border-sun-dark bg-sun-soft font-bold text-sun-dark">+</span>
                <div className="flex-1">
                  <p className="font-semibold">{ch.note}</p>
                  <p className="text-xs font-bold text-muted">{formatDate(ch.date)}</p>
                </div>
                <Money cents={ch.amount} className="font-bold" />
                {open && (
                  <button type="button" className="text-muted hover:text-coral" aria-label="Remover" onClick={() => mutate("loan.removeCharge", { loanId: l.id, chargeId: ch.id }, "Removido")}>
                    <XCircle className="size-5" />
                  </button>
                )}
              </li>
            ))}
          </ol>
        </section>

        <section className="space-y-6">
          <div>
            <SectionTitle>Pagamentos recebidos</SectionTitle>
            {payments.length === 0 ? (
              <p className="card p-4 font-bold text-muted">Ainda sem pagamentos.</p>
            ) : (
              <ul className="card divide-y divide-line">
                {payments.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 p-3">
                    <div className="flex-1">
                      <p className="font-semibold">{formatDate(p.date, { day: "numeric", month: "short", year: "numeric" })}</p>
                      <p className="text-xs font-bold text-muted">
                        {PAYMENT_METHODS[p.method]}
                        {p.collectorId ? ` · ${db.collectors.find((x) => x.id === p.collectorId)?.name ?? ""}` : ""}
                        {p.note ? ` · ${p.note}` : ""}
                      </p>
                    </div>
                    <Money cents={p.amount} className="font-bold text-leaf-dark" />
                    <button type="button" className="text-muted hover:text-coral" aria-label="Apagar pagamento" onClick={() => removePayment(p.id)}>
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <SectionTitle>Notas</SectionTitle>
            <textarea
              className="field min-h-24"
              value={notes ?? l.notes ?? ""}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => notes !== null && notes !== (l.notes ?? "") && mutate("loan.update", { id: l.id, notes, collateral: l.collateral }, "Notas guardadas")}
              placeholder="Combinações, garantias, contactos…"
            />
          </div>

          <div className="card p-3">
            <button type="button" onClick={() => setMore((x) => !x)} className="flex w-full items-center gap-2 p-1 font-semibold text-muted" aria-expanded={more}>
              <MoreHorizontal className="size-5" /> Mais ações
            </button>
            {more && (
              <div className="mt-2 grid gap-2">
                {open && v.overdue > 0 && (
                  <Button tone="sun" small onClick={() => setCharge(true)}>
                    Adicionar multa por atraso
                  </Button>
                )}
                {open && (
                  <Button tone="white" small onClick={() => close("perdido")}>
                    Dar como perdido
                  </Button>
                )}
                {open && payments.length === 0 && (
                  <Button tone="white" small onClick={() => close("cancelado")}>
                    Cancelar empréstimo
                  </Button>
                )}
                {(v.status === "perdido" || v.status === "cancelado") && (
                  <Button tone="white" small onClick={() => close(null)}>
                    <RotateCcw className="size-4" /> Reabrir
                  </Button>
                )}
                {payments.length === 0 && (
                  <Button tone="ghost" small className="!text-coral-dark" onClick={remove}>
                    <Trash2 className="size-4" /> Apagar empréstimo
                  </Button>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
      {charge && (
        <ChargeSheet
          open
          onClose={() => setCharge(false)}
          loanId={l.id}
          suggested={Math.round((v.schedule.filter((i) => i.status === "atrasado").reduce((s, i) => s + i.remaining, 0) * db.settings.suggestedLateFeePercent) / 100)}
        />
      )}
    </div>
  );
}

