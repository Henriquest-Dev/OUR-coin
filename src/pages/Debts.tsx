/*
 * "Estou a dever": everyone who lent me money, what is left, and "Paguei" in one tap.
 * Lives inside the Empréstimos page of Finanças (switch Emprestei | Estou a dever).
 */
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CalendarClock, Check, ChevronDown, HandCoins, Handshake, MessageCircle, Plus, Trash2, X } from "../components/fa.tsx";
import { debtTotals, debtViews, type DebtView } from "../../shared/debts.ts";
import { formatDate, formatMT, parseMT, relativeDay, waLink } from "../../shared/format.ts";
import { useData } from "../lib/store.tsx";
import { useQuick } from "../components/forms.tsx";
import { DateField } from "../components/DateField.tsx";
import { MoneyInput } from "../components/money.tsx";
import { ask } from "../components/Confirm.tsx";
import { Avatar, Button, Empty, LinkButton, Money, ProgressBar, StateIcon } from "../components/ui.tsx";

export function DebtsPanel() {
  const { db, pf } = useData();
  const quick = useQuick();
  const [show, setShow] = useState<"abertas" | "pagas">("abertas");
  const all = debtViews(db, pf.today);
  const t = debtTotals(db, pf.today);
  const list = all.filter((v) => (show === "abertas" ? !v.done : v.done));
  const paidCount = all.filter((v) => v.done).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        <Button small tone="sky" onClick={() => quick.open("debt")}>
          <Plus className="size-4" strokeWidth={3} /> Alguém me emprestou
        </Button>
        {t.open > 0 && (
          <Button small tone="white" onClick={() => quick.open("debtPay")}>
            <HandCoins className="size-4" /> Paguei
          </Button>
        )}
      </div>

      {all.length > 0 && (
        <section className="grid grid-cols-2 gap-2">
          <div className="rounded-[22px] bg-coral-soft p-3">
            <p className="text-xs font-semibold text-muted">
              Estou a dever
              {t.open ? ` · ${t.open} ${t.open === 1 ? "pessoa" : "pessoas"}` : ""}
            </p>
            <Money cents={t.left} className="font-bold text-coral-dark" />
          </div>
          <div className={`rounded-[22px] p-3 ${t.late ? "bg-sun-soft" : "bg-white shadow-sm"}`}>
            <p className="text-xs font-semibold text-muted">Já paguei</p>
            <Money cents={all.reduce((s, v) => s + v.paid, 0)} className="font-bold" />
            {t.late > 0 && <p className="text-xs font-bold text-sun-dark">{t.late} com o prazo passado</p>}
          </div>
        </section>
      )}

      {paidCount > 0 && (
        <div className="tabs">
          {(
            [
              ["abertas", "Por pagar"],
              ["pagas", `Pagas · ${paidCount}`],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)} className="tab">
              {label}
            </button>
          ))}
        </div>
      )}

      {list.length === 0 ? (
        <Empty
          title={show === "pagas" ? "Nada pago ainda" : all.length ? "Não deves nada a ninguém" : "Ninguém te emprestou dinheiro"}
          text={show === "pagas" ? undefined : "Quando alguém te emprestar, regista aqui: o dinheiro entra na carteira e depois carregas em Paguei."}
          mascot={
            <StateIcon kind={all.length ? "ok" : "empty"}>
              <Handshake />
            </StateIcon>
          }
        >
          {show === "abertas" && (
            <Button tone="sky" onClick={() => quick.open("debt")}>
              Alguém me emprestou
            </Button>
          )}
        </Empty>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {list.map((v) => (
            <DebtCard key={v.debt.id} v={v} />
          ))}
        </ul>
      )}
    </div>
  );
}

function DebtCard({ v }: { v: DebtView }) {
  const { db, pf, mutate } = useData();
  const quick = useQuick();
  const [open, setOpen] = useState(false);
  const [back, setBack] = useState<string | null>(null);
  const d = v.debt;
  const progress = v.owed ? v.paid / v.owed : 0;
  const wallet = (paymentId: string) => db.wallets.find((w) => w.id === db.txns.find((t) => t.debtPaymentId === paymentId)?.walletId)?.name;
  const inWallet = db.wallets.find((w) => w.id === db.txns.find((t) => t.debtId === d.id && !t.debtPaymentId)?.walletId)?.name;
  const msg = `Olá ${d.name.split(/\s+/)[0]}! ${v.done ? `Já te paguei tudo (${formatMT(v.owed)}). Obrigado pela ajuda!` : `Já te paguei ${formatMT(v.paid)} dos ${formatMT(v.owed)}. Falta ${formatMT(v.left)}${d.dueDate ? `, até ${formatDate(d.dueDate, { day: "numeric", month: "long" })}` : ""}. Obrigado pela paciência!`}`;

  const saveBack = async () => {
    const c = back === null ? null : parseMT(back);
    if (c == null) return;
    await mutate("debt.update", { id: d.id, toReturn: c }, "Valor a devolver atualizado ✓").catch(() => {});
    setBack(null);
  };

  return (
    <li className="card p-4">
      <div className="flex w-full items-center gap-3">
        <button type="button" onClick={() => quick.open("history", { history: { type: "debt", id: d.id } })} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <Avatar name={d.name} size={42} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold">{d.name}</p>
            <p className="text-sm font-semibold text-muted">
              Recebi {formatMT(d.amount)}
              {v.interest > 0 ? ` · devolvo ${formatMT(v.owed)}` : ""}
            </p>
          </div>
          {v.done ? (
            <span className="rounded-full bg-leaf-soft px-2.5 py-1 text-xs font-bold text-leaf-dark">Pago</span>
          ) : v.late ? (
            <span className="rounded-full bg-coral-soft px-2.5 py-1 text-xs font-bold text-coral-dark">{v.daysLate}d atrasado</span>
          ) : d.dueDate ? (
            <span className="rounded-full bg-[#f0eee8] px-2.5 py-1 text-xs font-bold text-muted">{relativeDay(d.dueDate, pf.today)}</span>
          ) : null}
        </button>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label="Mais detalhes"
          className="grid size-9 shrink-0 place-items-center rounded-full bg-[#f0eee8]"
        >
          <ChevronDown className={`size-4 text-muted transition ${open ? "rotate-180" : ""}`} />
        </button>
      </div>
      <ProgressBar value={progress} tone={v.done ? "leaf" : v.late ? "coral" : "sun"} className="mt-3 h-3" />
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="text-sm font-bold text-muted">Paguei {formatMT(v.paid)}</span>
        {v.done ? (
          <span className="flex items-center gap-1 text-sm font-bold text-leaf-dark">
            <Check className="size-4" strokeWidth={3} /> Tudo pago
          </span>
        ) : (
          <span className="text-sm font-bold">
            falta <Money cents={v.left} className="font-bold text-coral-dark" />
          </span>
        )}
      </div>
      {!v.done && (
        <Button block className="mt-3" onClick={() => quick.open("debtPay", { debtId: d.id })}>
          <HandCoins className="size-5" /> Paguei
        </Button>
      )}

      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-4 grid gap-3 border-t border-line pt-4 text-sm">
              <p className="font-semibold text-muted">
                Recebido em {formatDate(d.date)}
                {inWallet ? ` · entrou em ${inWallet}` : " · fora das carteiras"}
                {d.notes ? ` · ${d.notes}` : ""}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <label className="grid gap-1 font-semibold text-muted">
                  Prometi pagar até
                  <DateField
                    value={d.dueDate ?? ""}
                    min={d.date}
                    title="Prometi pagar até"
                    onChange={(x) => void mutate("debt.update", { id: d.id, dueDate: x }, "Prazo guardado ✓").catch(() => {})}
                  />
                </label>
                <div className="grid gap-1 font-semibold text-muted">
                  Vou devolver
                  {back === null ? (
                    <button type="button" onClick={() => setBack(String(v.owed / 100).replace(".", ","))} className="field text-left font-bold text-ink">
                      {formatMT(v.owed)}
                    </button>
                  ) : (
                    <div className="flex gap-1">
                      <MoneyInput id={`back-${d.id}`} value={back} onChange={setBack} autoFocus />
                      <button
                        type="button"
                        aria-label="Guardar"
                        onClick={() => void saveBack()}
                        className="grid size-12 shrink-0 place-items-center rounded-full bg-forest text-lime"
                      >
                        <Check className="size-4" strokeWidth={3} />
                      </button>
                    </div>
                  )}
                </div>
              </div>
              {d.payments.length > 0 && (
                <div>
                  <p className="mb-1 font-bold">Pagamentos</p>
                  <ul className="divide-y divide-line">
                    {[...d.payments]
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map((p) => (
                        <li key={p.id} className="flex items-center gap-3 py-2">
                          <span className="min-w-0 flex-1">
                            <span className="font-bold">{formatMT(p.amount)}</span>
                            <span className="block truncate text-xs text-muted">
                              {formatDate(p.date)}
                              {wallet(p.id) ? ` · saiu de ${wallet(p.id)}` : ""}
                              {p.note ? ` · ${p.note}` : ""}
                            </span>
                          </span>
                          <button
                            type="button"
                            aria-label="Desfazer pagamento"
                            onClick={async () => {
                              if (
                                await ask({
                                  title: `Desfazer o pagamento de ${formatMT(p.amount)}?`,
                                  text: "O dinheiro volta para a carteira de onde saiu.",
                                  ok: "Desfazer",
                                  danger: true,
                                })
                              )
                                await mutate("debt.unpay", { debtId: d.id, paymentId: p.id }, "Pagamento desfeito").catch(() => {});
                            }}
                            className="grid size-9 place-items-center rounded-full bg-[#f0eee8] text-muted hover:text-coral-dark"
                          >
                            <X className="size-4" strokeWidth={3} />
                          </button>
                        </li>
                      ))}
                  </ul>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {d.phone && (
                  <LinkButton href={waLink(d.phone, msg)} small tone="leaf">
                    <MessageCircle className="size-4" /> WhatsApp
                  </LinkButton>
                )}
                <Button
                  small
                  tone="white"
                  onClick={async () => {
                    if (
                      await ask({
                        title: `Apagar a dívida a ${d.name}?`,
                        text: "Os movimentos que ela fez nas carteiras (o dinheiro que entrou e o que pagaste) também são apagados.",
                        ok: "Apagar",
                        danger: true,
                      })
                    )
                      await mutate("debt.delete", { id: d.id }, "Dívida apagada").catch(() => {});
                  }}
                >
                  <Trash2 className="size-4" /> Apagar
                </Button>
              </div>
              {d.dueDate && !v.done && (
                <p className="flex items-center gap-1.5 text-xs font-semibold text-muted">
                  <CalendarClock className="size-3.5" /> Prometeste pagar até{" "}
                  {formatDate(d.dueDate, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  })}
                  .
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}
