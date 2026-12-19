import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { motion } from "motion/react";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Briefcase,
  CalendarClock,
  ChevronRight,
  Eye,
  EyeOff,
  HandCoins,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Receipt,
  Trash2,
  UserPlus,
  Users,
} from "../components/fa.tsx";
import type { IncomeKind, Txn } from "../../shared/types.ts";
import { INCOME_KINDS } from "../../shared/types.ts";
import { addDays, formatDate, formatMonth, formatMT, formatPhone, initials, monthOf, relativeDay, waLink } from "../../shared/format.ts";
import { billsOfMonth, dailySpend, incomesOfMonth, monthMoney, personTotals, personTxns, totalBalance, walletViews, type BillView, type DueState } from "../../shared/money.ts";
import { useData } from "../lib/store.tsx";
import { debtTotals } from "../../shared/debts.ts";
import { useQuick } from "../components/forms.tsx";
import { NO_CATEGORY } from "../components/historySheet.tsx";
import { FirstWallets, StepsCard } from "../components/FirstSteps.tsx";
import { QuickBox } from "../components/QuickBox.tsx";
import { TxnList, TxnRow, WalletDot } from "../components/money.tsx";
import { CatIcon } from "../components/icons.tsx";
import { PanelSwitch } from "../components/Layout.tsx";
import { ReminderRow } from "../components/whatsapp.tsx";
import { InstallCard } from "../components/install.tsx";
import { AssistantIcon } from "../components/brand.tsx";
import { Avatar, Button, Empty, ProgressBar, SectionTitle, useCountUp } from "../components/ui.tsx";
import { Donut } from "../components/charts.tsx";
import { MonthPicker } from "./Money.tsx";
import { ask } from "../components/Confirm.tsx";

const HIDE_KEY = "ourcoin.hide";

function useHidden() {
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(HIDE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const toggle = () =>
    setHidden((h) => {
      try {
        localStorage.setItem(HIDE_KEY, h ? "0" : "1");
      } catch {
        /* ignore */
      }
      return !h;
    });
  return [hidden, toggle] as const;
}

function greeting() {
  const h = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "numeric",
      hour12: false,
      timeZone: "Africa/Maputo",
    }).format(new Date()),
  );
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

function Big({ cents: target, hidden }: { cents: number; hidden: boolean }) {
  const cents = useCountUp(target);
  if (hidden) return <span className="tracking-widest">••••••</span>;
  const neg = cents < 0;
  const [int, dec] = formatMT(Math.abs(cents)).replace(" MT", "").split(",");
  return (
    <span className="tabular">
      {neg ? "−" : ""}
      {int}
      <span className="text-[0.55em] opacity-70">,{dec ?? "00"}</span>
      <span className="ml-2 text-[0.42em] font-semibold opacity-70">MT</span>
    </span>
  );
}

const STATE_CHIP: Record<DueState, string> = {
  pago: "bg-leaf-soft text-leaf-dark",
  atrasado: "bg-coral-soft text-coral-dark",
  hoje: "bg-lime text-forest",
  breve: "bg-sun-soft text-sun-dark",
  depois: "bg-[#f0eee8] text-muted",
};
const stateLabel = (s: DueState, due?: string) =>
  s === "pago" ? "Pago" : s === "atrasado" ? `Venceu ${due ? formatDate(due) : ""}` : s === "hoje" ? "Hoje" : due ? relativeDay(due) : "Este mês";

function BillRow({ b }: { b: BillView }) {
  const quick = useQuick();
  const { db } = useData();
  const cat = db.categories.find((c) => c.id === b.bill.categoryId);
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <button type="button" onClick={() => quick.open("history", { history: { type: "bill", id: b.bill.id } })} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#f0eee8] text-forest">{cat ? <CatIcon category={cat} /> : <Receipt className="size-5" />}</span>
        <span className="min-w-0">
          <span className="block truncate font-semibold">{b.bill.name}</span>
          <span className="flex items-center gap-2 text-xs text-muted">
            <span className={`chip !py-0.5 ${STATE_CHIP[b.state]}`}>{stateLabel(b.state, b.due)}</span> dia {b.bill.day}
          </span>
        </span>
      </button>
      <span className="text-right">
        <span className="block font-bold tabular-nums">{formatMT(b.paid?.amount ?? b.bill.amount)}</span>
        {!b.paid && (
          <button type="button" onClick={() => quick.open("settle", { bill: b.bill })} className="mt-1 rounded-full bg-forest px-3 py-1 text-xs font-semibold text-white">
            Pagar
          </button>
        )}
      </span>
    </li>
  );
}

/* ───────── Início ───────── */

export function PersonalHome() {
  const { db, pf, k, mutate } = useData();
  const quick = useQuick();
  const nav = useNavigate();
  const [hidden, toggleHidden] = useHidden();
  const month = monthOf(pf.today);
  const views = walletViews(db, month).filter((v) => !v.wallet.archived);
  const total = totalBalance(views);
  const mm = monthMoney(db, month, pf.today);
  const bills = billsOfMonth(db, month, pf.today);
  const billsDue = bills.filter((b) => b.state !== "pago" && b.state !== "depois");
  const incomes = incomesOfMonth(db, month, pf.today).filter((i) => i.state !== "pago");
  const recent = [...db.txns].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).slice(0, 6);
  const todayReminders = db.reminders.filter((r) => !r.doneAt && r.date <= pf.today).sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")));
  const spentToday = db.txns.filter((t) => t.date === pf.today && t.kind === "despesa").reduce((s, t) => s + t.amount, 0);
  const days = dailySpend(db, pf.today, 14);
  const maxDay = Math.max(1, ...days.map((d) => d.out));
  const overBudget = mm.expenses.filter((e) => e.used !== undefined && e.used >= 0.9);
  const owner = db.settings.ownerName;
  const hasLending = db.loans.length > 0 || db.clients.length > 0;
  const owe = debtTotals(db, pf.today);
  const openTxn = (t: Txn) => quick.open("txn", { txn: t });
  // from the evening notification: straight to "Nova despesa"
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const k = params.get("registar");
    if (k === "despesa" || k === "receita") {
      quick.open("txn", { txnPreset: { kind: k } });
      setParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const actions = [
    {
      label: "Gastei",
      icon: <ArrowUpRight />,
      run: () => quick.open("txn", { txnPreset: { kind: "despesa" } }),
      lime: true,
    },
    {
      label: "Recebi",
      icon: <ArrowDownLeft />,
      run: () => quick.open("txn", { txnPreset: { kind: "receita" } }),
    },
    {
      label: "Passar",
      icon: <ArrowLeftRight />,
      run: () => quick.open("txn", { txnPreset: { kind: "transferencia" } }),
    },
    {
      label: "Conta fixa",
      icon: <Receipt />,
      run: () => nav("/despesas?tab=fixas"),
    },
  ];

  // first start: ask which wallets and how much, before anything else
  if (!views.length && !db.wallets.length) return <FirstWallets />;

  return (
    <div className="space-y-6">
      <PanelSwitch className="lg:hidden" />
      <header className="flex items-center gap-3">
        <span className="grid size-12 place-items-center rounded-full bg-forest font-bold text-lime">{initials(owner || "Eu") || "EU"}</span>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted">{greeting()}</p>
          <h1 className="truncate text-xl font-bold">{owner ? owner.split(/\s+/)[0] : "Bem-vindo"}</h1>
        </div>
        <Link to="/assistente" className="grid size-12 place-items-center rounded-full bg-white text-forest shadow-sm" aria-label="Assistente">
          <AssistantIcon className="size-6" />
        </Link>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <div className="min-w-0 space-y-6">
          {/* total across wallets */}
          <section className="hero relative overflow-hidden p-5">
            <span className="absolute -top-16 -right-10 size-52 rounded-full bg-lime/15 blur-3xl" aria-hidden />
            <div className="relative flex items-center justify-between">
              <p className="text-sm font-semibold text-white/70">Total nas carteiras</p>
              <button
                type="button"
                onClick={toggleHidden}
                aria-label={hidden ? "Mostrar valores" : "Esconder valores"}
                className="grid size-9 place-items-center rounded-full bg-white/10 text-white/80"
              >
                {hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            <p className="relative mt-1 text-[2.4rem] leading-tight font-bold">
              <Big cents={total} hidden={hidden} />
            </p>
            <div className="relative mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-white/75">
              <span>
                <ArrowDownLeft className="mr-1 inline size-4 text-lime" />
                {hidden ? "•••" : formatMT(mm.income, { compact: true })} este mês
              </span>
              <span>
                <ArrowUpRight className="mr-1 inline size-4 text-coral" />
                {hidden ? "•••" : formatMT(mm.expense, { compact: true })} gastos
              </span>
            </div>
            {views.length > 0 ? (
              <div className="relative -mx-5 mt-4 flex gap-2.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
                {views.map((v) => (
                  <button
                    key={v.wallet.id}
                    type="button"
                    onClick={() =>
                      quick.open("history", {
                        history: { type: "wallet", id: v.wallet.id },
                      })
                    }
                    className="flex min-w-36 shrink-0 items-center gap-2.5 rounded-[20px] bg-white/10 p-3 text-left transition hover:bg-white/15"
                  >
                    <WalletDot wallet={v.wallet} size={34} />
                    <span className="min-w-0">
                      <span className="block truncate text-xs text-white/70">{v.wallet.name}</span>
                      <span className={`block font-bold tabular-nums ${v.balance < 0 ? "text-coral" : ""}`}>{hidden ? "•••" : formatMT(v.balance, { compact: true })}</span>
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => quick.open("wallet")}
                  className="grid min-w-14 shrink-0 place-items-center rounded-[20px] border border-dashed border-white/30 text-white/80"
                  aria-label="Nova carteira"
                >
                  <Plus className="size-5" />
                </button>
              </div>
            ) : (
              <div className="relative mt-4 rounded-[20px] bg-white/10 p-4">
                <p className="font-semibold">Comece pelas carteiras</p>
                <p className="mb-3 text-sm text-white/70">Dinheiro em mão, M-Pesa e Banco — depois pode juntar e-Mola, empresa ou outras.</p>
                <Button tone="sky" small onClick={() => void mutate("setup.personal", {}, "Carteiras criadas ✓").catch(() => {})}>
                  Criar as minhas carteiras
                </Button>
              </div>
            )}
          </section>

          <QuickBox />

          <StepsCard />

          <section className="grid grid-cols-4 gap-2">
            {actions.map((a) => (
              <button
                key={a.label}
                type="button"
                onClick={a.run}
                className="flex flex-col items-center gap-1.5 rounded-[22px] py-2 text-sm font-semibold transition active:scale-95"
              >
                <span className={`grid size-14 place-items-center rounded-full [&>svg]:size-6 ${a.lime ? "bg-lime text-forest" : "bg-white text-forest shadow-sm"}`}>{a.icon}</span>
                {a.label}
              </button>
            ))}
          </section>

          {/* month */}
          <section className="card p-5">
            <SectionTitle
              action={
                <Link to="/despesas" className="text-sm font-semibold text-muted hover:text-ink">
                  Detalhes
                </Link>
              }
            >
              {formatMonth(month)}
            </SectionTitle>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl bg-leaf-soft p-3">
                <p className="text-xs font-semibold text-leaf-dark">Entrou</p>
                <p className="font-bold tabular-nums">{formatMT(mm.income, { compact: true })}</p>
              </div>
              <div className="rounded-2xl bg-coral-soft p-3">
                <p className="text-xs font-semibold text-coral-dark">Saiu</p>
                <p className="font-bold tabular-nums">{formatMT(mm.expense, { compact: true })}</p>
              </div>
              <div className="rounded-2xl bg-bg p-3">
                <p className="text-xs font-semibold text-muted">Sobra</p>
                <p className={`font-bold tabular-nums ${mm.net < 0 ? "text-coral-dark" : ""}`}>{formatMT(mm.net, { compact: true })}</p>
              </div>
            </div>
            {mm.adjust !== 0 && (
              <p className="mt-2 text-center text-xs text-muted">
                A sobra inclui acertos de saldo de {mm.adjust > 0 ? "+" : "−"}
                {formatMT(Math.abs(mm.adjust))}.
              </p>
            )}
            <div className="mt-4">
              <div className="mb-2 flex items-baseline justify-between text-sm">
                <span className="font-semibold text-muted">Gastos dos últimos 14 dias</span>
                <span className="text-muted">hoje {formatMT(spentToday)}</span>
              </div>
              <div className="flex h-20 items-end gap-1" role="img" aria-label="Gastos por dia nos últimos 14 dias">
                {days.map((d) => (
                  <span
                    key={d.date}
                    title={`${formatDate(d.date)}: ${formatMT(d.out)}`}
                    className={`flex-1 rounded-t-md ${d.date === pf.today ? "bg-forest" : "bg-forest/25"}`}
                    style={{
                      height: `${Math.max(4, (d.out / maxDay) * 100)}%`,
                    }}
                  />
                ))}
              </div>
            </div>
            {mm.expenses.filter((e) => e.amount > 0 || e.budget).slice(0, 4).length > 0 && (
              <ul className="mt-4 space-y-3">
                {mm.expenses
                  .filter((e) => e.amount > 0 || e.budget)
                  .slice(0, 4)
                  .map((e) => (
                    <li key={e.category?.id ?? "sem"}>
                      <button
                        type="button"
                        onClick={() =>
                          quick.open("history", {
                            history: { type: "category", id: e.category?.id ?? NO_CATEGORY },
                          })
                        }
                        className="block w-full text-left"
                      >
                        <div className="mb-1 flex justify-between text-sm">
                          <span className="flex items-center gap-1.5 font-semibold">
                            <CatIcon category={e.category} className="size-4 text-forest" /> {e.category?.name ?? "Sem categoria"}
                          </span>
                          <span className="tabular-nums text-muted">
                            {formatMT(e.amount)}
                            {e.budget ? ` de ${formatMT(e.budget)}` : ""}
                          </span>
                        </div>
                        {e.budget ? <ProgressBar value={Math.min(1, e.used ?? 0)} tone={(e.used ?? 0) >= 1 ? "coral" : (e.used ?? 0) >= 0.8 ? "sun" : "leaf"} /> : null}
                      </button>
                    </li>
                  ))}
              </ul>
            )}
            {overBudget.length > 0 && (
              <p className="mt-3 rounded-2xl bg-sun-soft p-3 text-sm font-semibold text-sun-dark">
                {overBudget.map((e) => e.category?.name).join(", ")} {overBudget.length === 1 ? "está" : "estão"} perto ou acima do limite do mês.
              </p>
            )}
          </section>

          <section>
            <SectionTitle
              action={
                <Link to="/historico" className="text-sm font-semibold text-muted hover:text-ink">
                  Ver histórico
                </Link>
              }
            >
              Últimos movimentos
            </SectionTitle>
            {recent.length ? (
              <ul className="card divide-y divide-line overflow-hidden">
                {recent.map((t) => (
                  <TxnRow key={t.id} t={t} onClick={() => openTxn(t)} />
                ))}
              </ul>
            ) : (
              <p className="card p-5 text-muted">Ainda sem movimentos. Registe a primeira despesa ou receita.</p>
            )}
          </section>
        </div>

        <div className="min-w-0 space-y-6">
          {(billsDue.length > 0 || bills.length === 0) && (
            <section className="card overflow-hidden">
              <div className="px-5 pt-5">
                <SectionTitle
                  action={
                    <Link to="/despesas?tab=fixas" className="text-sm font-semibold text-muted hover:text-ink">
                      Todas
                    </Link>
                  }
                >
                  Contas a pagar
                </SectionTitle>
              </div>
              {bills.length === 0 ? (
                <div className="px-5 pb-5">
                  <p className="mb-3 text-sm text-muted">Renda, luz, água, internet, escola… registe uma vez e a app lembra-o todos os meses.</p>
                  <Button small onClick={() => quick.open("bill")}>
                    <Plus className="size-4" /> Despesa fixa
                  </Button>
                </div>
              ) : (
                <ul className="-mt-2 divide-y divide-line">
                  {billsDue.slice(0, 5).map((b) => (
                    <BillRow key={b.bill.id} b={b} />
                  ))}
                </ul>
              )}
            </section>
          )}

          <section className="card overflow-hidden">
            <div className="px-5 pt-5">
              <SectionTitle
                action={
                  <Link to="/rendimentos" className="text-sm font-semibold text-muted hover:text-ink">
                    Ver
                  </Link>
                }
              >
                Salário e comissões
              </SectionTitle>
            </div>
            {db.incomes.length === 0 ? (
              <div className="flex flex-wrap gap-2 px-5 pb-5">
                <Button small onClick={() => quick.open("income", { incomeKind: "salario" })}>
                  <Briefcase className="size-4" /> Pôr o meu salário
                </Button>
                <Button small tone="white" onClick={() => quick.open("income", { incomeKind: "comissao" })}>
                  Comissões
                </Button>
              </div>
            ) : incomes.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-muted">Tudo recebido este mês.</p>
            ) : (
              <ul className="-mt-2 divide-y divide-line">
                {incomes.slice(0, 4).map((i) => (
                  <li key={i.income.id} className="flex items-center gap-3 px-4 py-3">
                    <button
                      type="button"
                      onClick={() =>
                        quick.open("history", {
                          history: { type: "income", id: i.income.id },
                        })
                      }
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-leaf-soft text-leaf-dark">
                        <Briefcase className="size-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{i.income.name}</span>
                        <span className="block text-xs text-muted">
                          {i.income.kind === "comissao" ? `${formatMT(i.received)} este mês` : i.due ? `Entra ${relativeDay(i.due)}` : INCOME_KINDS[i.income.kind]}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => quick.open("settle", { income: i.income })}
                      className="rounded-full bg-forest px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Recebi
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {todayReminders.length > 0 && (
            <section className="card overflow-hidden">
              <div className="px-5 pt-5">
                <SectionTitle
                  action={
                    <Link to="/lembretes" className="text-sm font-semibold text-muted hover:text-ink">
                      Ver todos
                    </Link>
                  }
                >
                  Lembretes de hoje
                </SectionTitle>
              </div>
              <ul className="-mt-2 divide-y divide-line">
                {todayReminders.slice(0, 4).map((r) => (
                  <ReminderRow key={r.id} r={r} />
                ))}
              </ul>
            </section>
          )}

          {hasLending || owe.open > 0 ? (
            <Link to={hasLending ? "/emprestimos" : "/emprestimos?ver=devo"} className="card flex items-center gap-4 p-5 transition hover:bg-white/70">
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-forest text-lime">
                <HandCoins className="size-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold">Empréstimos</span>
                <span className="block text-sm text-muted">
                  {[
                    k.receivable ? `A receber ${formatMT(k.receivable, { compact: true })}` : "",
                    k.lateClients ? `${k.lateClients} em atraso` : "",
                    owe.left ? `Devo ${formatMT(owe.left, { compact: true })}` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Tudo em dia"}
                </span>
              </span>
              <ChevronRight className="text-muted" />
            </Link>
          ) : null}

          <InstallCard compact dismissible />
        </div>
      </div>
    </div>
  );
}

/* ───────── Carteiras ───────── */

export function WalletsPage() {
  const { db, pf } = useData();
  const quick = useQuick();
  const [month, setMonth] = useState(monthOf(pf.today));
  const [kind, setKind] = useState<"todos" | "despesa" | "receita" | "transferencia">("todos");
  const views = walletViews(db, month);
  const live = views.filter((v) => !v.wallet.archived);
  const pick = (id: string) => quick.open("history", { history: { type: "wallet", id } });
  // links like /carteiras?w=<id> open that wallet's history
  useEffect(() => {
    const w = new URLSearchParams(window.location.search).get("w");
    if (w) {
      window.history.replaceState(null, "", window.location.pathname);
      pick(w);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const txns = db.txns.filter((t) => monthOf(t.date) === month && (kind === "todos" || t.kind === kind));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Carteiras</h1>
          <p className="text-sm text-muted">
            Total: <b className="text-ink">{formatMT(totalBalance(views))}</b> em {live.length} carteira(s)
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            tone="white"
            small
            onClick={() =>
              quick.open("txn", {
                txnPreset: {
                  kind: "transferencia",
                },
              })
            }
          >
            <ArrowLeftRight className="size-4" /> Transferir
          </Button>
          <Button small onClick={() => quick.open("wallet")}>
            <Plus className="size-4" /> Carteira
          </Button>
        </div>
      </div>

      {live.length === 0 ? (
        <Empty title="Sem carteiras" text="Crie as carteiras onde guarda o dinheiro: em mão, M-Pesa, e-Mola, banco, empresa…">
          <Button onClick={() => quick.open("wallet")}>
            <Plus className="size-5" /> Nova carteira
          </Button>
        </Empty>
      ) : (
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {live.map((v) => (
            <motion.button layout key={v.wallet.id} type="button" onClick={() => pick(v.wallet.id)} className={`relative rounded-[24px] p-4 text-left transition card`}>
              <div className="flex items-center gap-2 pr-9">
                <WalletDot wallet={v.wallet} size={30} />
                <span className={`truncate text-sm font-semibold text-muted`}>{v.wallet.name}</span>
              </div>
              <p className={`mt-3 text-xl font-bold tabular-nums ${v.balance < 0 ? "text-coral" : ""}`}>{formatMT(v.balance)}</p>
              <p className={`text-xs text-muted`}>
                {v.inMonth || v.outMonth
                  ? [v.inMonth ? `entrou ${formatMT(v.inMonth, { compact: true })}` : "", v.outMonth ? `saiu ${formatMT(v.outMonth, { compact: true })}` : ""]
                      .filter(Boolean)
                      .join(" · ")
                  : "nada este mês"}
              </p>
              <span
                role="button"
                tabIndex={0}
                aria-label={`Editar ${v.wallet.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  quick.open("wallet", { wallet: v.wallet });
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.stopPropagation();
                    quick.open("wallet", { wallet: v.wallet });
                  }
                }}
                className={`absolute top-3 right-3 grid size-8 place-items-center rounded-full bg-[#f0eee8] text-muted`}
              >
                <Pencil className="size-3.5" />
              </span>
            </motion.button>
          ))}
        </section>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SectionTitle>Movimentos</SectionTitle>
          <div className="flex gap-2">
            <Button
              small
              tone="white"
              onClick={() =>
                quick.open("txn", {
                  txnPreset: { kind: "receita" },
                })
              }
            >
              <ArrowDownLeft className="size-4 text-leaf" /> Recebi
            </Button>
            <Button
              small
              onClick={() =>
                quick.open("txn", {
                  txnPreset: { kind: "despesa" },
                })
              }
            >
              <ArrowUpRight className="size-4" /> Gastei
            </Button>
          </div>
        </div>
        <MonthPicker month={month} setMonth={setMonth} max={monthOf(addDays(pf.today, 31))} />
        <div className="tabs">
          {(
            [
              ["todos", "Todos"],
              ["despesa", "Despesas"],
              ["receita", "Receitas"],
              ["transferencia", "Transferências"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" className="tab" aria-pressed={kind === k} onClick={() => setKind(k)}>
              {l}
            </button>
          ))}
        </div>
        <TxnList txns={txns} onPick={(t) => quick.open("txn", { txn: t })} empty={<p className="card p-6 text-center text-muted">Sem movimentos neste mês.</p>} />
      </section>
    </div>
  );
}

/* ───────── Despesas ───────── */

export function ExpensesPage() {
  const { db, pf } = useData();
  const quick = useQuick();
  const [tab, setTab] = useState<"mes" | "fixas" | "campos">(() => (new URLSearchParams(window.location.search).get("tab") as "fixas" | "campos") || "mes");
  const [month, setMonth] = useState(monthOf(pf.today));
  const mm = monthMoney(db, month, pf.today);
  const bills = billsOfMonth(db, month, pf.today);
  const palette = ["#12382b", "#1a8050", "#c98a12", "#d2453f", "#2d3a73", "#8c3b2a", "#4a6b12", "#0f766e", "#6b736e"];
  const slices = mm.expenses
    .filter((e) => e.amount > 0)
    .map((e, i) => ({
      label: e.category?.name ?? "Sem categoria",
      value: e.amount,
      color: palette[i % palette.length],
    }));
  const inactive = db.bills.filter((b) => !b.active);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Despesas</h1>
        <Button onClick={() => (tab === "fixas" ? quick.open("bill") : tab === "campos" ? quick.open("category") : quick.open("txn", { txnPreset: { kind: "despesa" } }))}>
          <Plus className="size-5" /> {tab === "fixas" ? "Despesa fixa" : tab === "campos" ? "Nova categoria" : "Despesa"}
        </Button>
      </div>
      <div className="tabs">
        {(
          [
            ["mes", "Este mês"],
            ["fixas", "Fixas"],
            ["campos", "Categorias"],
          ] as const
        ).map(([k, l]) => (
          <button key={k} type="button" className="tab" aria-pressed={tab === k} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </div>

      {tab === "mes" && (
        <>
          <MonthPicker month={month} setMonth={setMonth} max={monthOf(pf.today)} />
          <section className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
            <div className="card p-5">
              {slices.length ? (
                <Donut slices={slices} center={formatMT(mm.expense, { compact: true })} sub="gastos" size={200} />
              ) : (
                <p className="py-10 text-center text-muted">Sem despesas neste mês.</p>
              )}
              <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                <p className="rounded-2xl bg-bg p-3">
                  <span className="block text-xs text-muted">Despesas fixas pagas</span>
                  <b>{formatMT(mm.billsPaid)}</b>
                </p>
                <p className="rounded-2xl bg-bg p-3">
                  <span className="block text-xs text-muted">Fixas por pagar</span>
                  <b className={mm.billsLeft ? "text-coral-dark" : ""}>{formatMT(mm.billsLeft)}</b>
                </p>
              </div>
            </div>
            <ul className="card divide-y divide-line overflow-hidden">
              {mm.expenses.length === 0 && <li className="p-5 text-muted">Nada registado.</li>}
              {mm.expenses.map((e) => (
                <li key={e.category?.id ?? "sem"} className="px-4 py-3">
                  <button
                    type="button"
                    className="w-full text-left"
                    onClick={() =>
                      quick.open("history", {
                        history: { type: "category", id: e.category?.id ?? NO_CATEGORY },
                      })
                    }
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2 font-semibold">
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#f0eee8] text-forest">
                          <CatIcon category={e.category} className="size-[18px]" />
                        </span>
                        <span className="truncate">{e.category?.name ?? "Sem categoria"}</span>
                      </span>
                      <span className="shrink-0 text-right text-sm tabular-nums">
                        <b>{formatMT(e.amount)}</b>
                        {e.budget ? <span className="block text-xs text-muted">de {formatMT(e.budget)}</span> : null}
                      </span>
                    </div>
                    {e.budget ? <ProgressBar value={Math.min(1, e.used ?? 0)} tone={(e.used ?? 0) >= 1 ? "coral" : (e.used ?? 0) >= 0.8 ? "sun" : "leaf"} /> : null}
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <SectionTitle
              action={
                <Link to="/historico?tipo=despesa&periodo=tudo" className="text-sm font-semibold text-muted hover:text-ink">
                  Histórico completo
                </Link>
              }
            >
              Despesas do mês, dia a dia
            </SectionTitle>
            <TxnList
              dayTotals
              txns={db.txns.filter((t) => t.kind === "despesa" && monthOf(t.date) === month)}
              onPick={(t) => quick.open("txn", { txn: t })}
              empty={<p className="card p-6 text-center text-muted">Sem despesas neste mês.</p>}
            />
          </section>
        </>
      )}

      {tab === "fixas" && (
        <>
          <p className="text-sm text-muted">
            Este mês: <b className="text-ink">{formatMT(bills.reduce((s, b) => s + b.bill.amount, 0))}</b> em despesas fixas · pago {formatMT(mm.billsPaid)} · falta{" "}
            {formatMT(mm.billsLeft)}
          </p>
          {bills.length === 0 ? (
            <Empty title="Sem despesas fixas" text="Renda, luz, água, internet, propinas, crédito… registe uma vez e fica a saber todos os meses o que falta pagar.">
              <Button onClick={() => quick.open("bill")}>
                <Plus className="size-5" /> Despesa fixa
              </Button>
            </Empty>
          ) : (
            <ul className="card divide-y divide-line overflow-hidden">
              {bills.map((b) => (
                <BillRow key={b.bill.id} b={b} />
              ))}
            </ul>
          )}
          {inactive.length > 0 && (
            <section>
              <SectionTitle>Pausadas</SectionTitle>
              <ul className="card divide-y divide-line overflow-hidden">
                {inactive.map((b) => (
                  <li key={b.id}>
                    <button
                      type="button"
                      onClick={() =>
                        quick.open("history", {
                          history: { type: "bill", id: b.id },
                        })
                      }
                      className="flex w-full items-center justify-between px-4 py-3 text-left text-muted"
                    >
                      {b.name} <span>{formatMT(b.amount)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {tab === "campos" && (
        <>
          <p className="text-sm text-muted">
            Os campos organizam as despesas (ex.: Alimentação, Escola, Igreja). Pode pôr um limite por mês. Também pode pedir ao assistente: “cria campos para a minha casa”.
          </p>
          {(["despesa", "receita"] as const).map((kind) => (
            <section key={kind}>
              <SectionTitle
                action={
                  <Button small tone="white" onClick={() => quick.open("category", { categoryKind: kind })}>
                    <Plus className="size-4" /> Novo
                  </Button>
                }
              >
                {kind === "despesa" ? "Campos de despesa" : "Tipos de receita"}
              </SectionTitle>
              <ul className="card divide-y divide-line overflow-hidden">
                {db.categories.filter((c) => c.kind === kind).length === 0 && <li className="p-4 text-sm text-muted">Nenhum ainda.</li>}
                {db.categories
                  .filter((c) => c.kind === kind)
                  .map((c) => {
                    const spent = mm.expenses.find((e) => e.category?.id === c.id)?.amount ?? 0;
                    return (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() =>
                            quick.open("history", {
                              history: { type: "category", id: c.id },
                            })
                          }
                          className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-bg"
                        >
                          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#f0eee8] text-forest">
                            <CatIcon category={c} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold">{c.name}</span>
                            {kind === "despesa" && (
                              <span className="block text-xs text-muted">
                                {c.budget ? `Limite ${formatMT(c.budget)} · gasto ${formatMT(spent)}` : `Gasto este mês ${formatMT(spent)}`}
                              </span>
                            )}
                          </span>
                          <ChevronRight className="size-4 text-muted" />
                        </button>
                      </li>
                    );
                  })}
              </ul>
            </section>
          ))}
        </>
      )}
    </div>
  );
}

/* ───────── Rendimentos ───────── */

export function IncomePage() {
  const { db, pf } = useData();
  const quick = useQuick();
  const month = monthOf(pf.today);
  const [shown, setShown] = useState(month);
  const views = incomesOfMonth(db, month, pf.today);
  const received = db.txns.filter((t) => t.kind === "receita" && !t.adjust && monthOf(t.date) === shown);
  const add = (k: IncomeKind) => quick.open("income", { incomeKind: k });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Salário e comissões</h1>
          <p className="text-sm text-muted">Dinheiro que entra todos os meses.</p>
        </div>
        <Button onClick={() => add("salario")}>
          <Plus className="size-5" /> Rendimento
        </Button>
      </div>
      {db.incomes.length === 0 ? (
        <Empty title="Sem rendimentos" text="Registe o salário (e o dia em que entra) e as comissões. A app mostra quanto já entrou e quanto falta.">
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={() => add("salario")}>
              <Briefcase className="size-5" /> Salário
            </Button>
            <Button tone="white" onClick={() => add("comissao")}>
              Comissões
            </Button>
          </div>
        </Empty>
      ) : (
        <section className="grid gap-3 sm:grid-cols-2">
          {db.incomes.map((inc) => {
            const v = views.find((x) => x.income.id === inc.id);
            return (
              <div key={inc.id} className={`card p-5 ${inc.active ? "" : "opacity-60"}`}>
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      quick.open("history", {
                        history: { type: "income", id: inc.id },
                      })
                    }
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="text-xs font-semibold tracking-wide text-muted uppercase">{INCOME_KINDS[inc.kind]}</p>
                    <p className="truncate text-lg font-bold">{inc.name}</p>
                    <p className="text-xs font-semibold text-muted underline">Ver histórico</p>
                  </button>
                  <button
                    type="button"
                    aria-label={`Editar ${inc.name}`}
                    onClick={() => quick.open("income", { income: inc })}
                    className="grid size-9 place-items-center rounded-full bg-[#f0eee8] text-muted"
                  >
                    <Pencil className="size-4" />
                  </button>
                </div>
                <p className="mt-2 text-2xl font-bold tabular-nums">{inc.amount ? formatMT(inc.amount) : "Valor variável"}</p>
                <p className="text-sm text-muted">
                  {inc.day ? `Dia ${inc.day} de cada mês` : "Sem dia certo"}
                  {inc.walletId ? ` · entra em ${db.wallets.find((w) => w.id === inc.walletId)?.name}` : ""}
                </p>
                {inc.notes ? (
                  <p className="mt-2 rounded-2xl bg-bg px-3 py-2 text-sm whitespace-pre-line">{inc.notes}</p>
                ) : (
                  <button type="button" onClick={() => quick.open("income", { income: inc })} className="mt-2 text-sm font-semibold text-muted underline">
                    + Escrever a justificação
                  </button>
                )}
                <div className="mt-4 flex items-center justify-between gap-2">
                  <span className={`chip ${v?.received ? "bg-leaf-soft text-leaf-dark" : v?.state === "atrasado" ? "bg-coral-soft text-coral-dark" : "bg-[#f0eee8] text-muted"}`}>
                    {v?.received ? `Recebido ${formatMT(v.received)} este mês` : v?.due ? `Previsto ${formatDate(v.due)}` : "Ainda nada este mês"}
                  </span>
                  {inc.active && (
                    <Button small onClick={() => quick.open("settle", { income: inc })}>
                      Recebi
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}
      <section>
        <SectionTitle>Receitas de {formatMonth(shown).toLowerCase()}</SectionTitle>
        <div className="mb-3">
          <MonthPicker month={shown} setMonth={setShown} max={month} />
        </div>
        <TxnList
          txns={received}
          onPick={(t) => quick.open("txn", { txn: t })}
          empty={<p className="card p-6 text-center text-muted">{shown === month ? "Ainda sem receitas este mês." : "Sem receitas neste mês."}</p>}
        />
      </section>
    </div>
  );
}

/* ───────── Pessoas ───────── */

export function PeoplePage() {
  const { db } = useData();
  const quick = useQuick();
  const [q, setQ] = useState("");
  const people = useMemo(
    () =>
      db.people
        .filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()) || (p.relation ?? "").toLowerCase().includes(q.toLowerCase()))
        .map((p) => ({ p, t: personTotals(db, p.id) }))
        .sort((a, b) => (b.t.last?.date ?? b.p.createdAt).localeCompare(a.t.last?.date ?? a.p.createdAt)),
    [db, q],
  );
  // like categories: Família → tio, primo…; people without a relation go last
  const groups = useMemo(() => {
    const by = new Map<string, typeof people>();
    for (const x of people) {
      const rel = x.p.relation?.trim() || "Outros";
      const key = [...by.keys()].find((k) => k.toLowerCase() === rel.toLowerCase()) ?? rel;
      by.set(key, [...(by.get(key) ?? []), x]);
    }
    return [...by.entries()].sort((a, b) => (a[0] === "Outros" ? 1 : b[0] === "Outros" ? -1 : a[0].localeCompare(b[0])));
  }, [people]);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Pessoas</h1>
          <p className="text-sm text-muted">De quem recebe e a quem dá dinheiro.</p>
        </div>
        <Button onClick={() => quick.open("person")}>
          <UserPlus className="size-5" /> Pessoa
        </Button>
      </div>
      {db.people.length > 4 && <input className="field" placeholder="Procurar…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Procurar pessoa" />}
      {db.people.length === 0 ? (
        <Empty title="Sem pessoas" text="Junte família, patrão, fornecedores… e registe o que recebe e o que dá a cada um." mascot={<Users className="size-10 text-forest" />}>
          <Button onClick={() => quick.open("person")}>
            <UserPlus className="size-5" /> Adicionar pessoa
          </Button>
        </Empty>
      ) : (
        <div className="space-y-5">
          {groups.map(([rel, list]) => (
            <section key={rel}>
              {groups.length > 1 && (
                <p className="mb-1.5 flex justify-between px-1 text-xs font-semibold tracking-wide text-muted uppercase">
                  <span>{rel}</span>
                  <span className="normal-case tabular-nums">
                    {list.length} pessoa(s)
                    {list.some((x) => x.t.given) ? ` · −${formatMT(list.reduce((s, x) => s + x.t.given, 0), { compact: true })}` : ""}
                  </span>
                </p>
              )}
              <ul className="card divide-y divide-line overflow-hidden">
                {list.map(({ p, t }) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => quick.open("history", { history: { type: "person", id: p.id } })}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-bg"
                    >
                      <Avatar name={p.name} size={44} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{p.name}</span>
                        <span className="block truncate text-xs text-muted">
                          {[groups.length > 1 ? "" : p.relation, t.last ? `último ${formatDate(t.last.date)}` : "sem movimentos"].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <span className="text-right text-xs tabular-nums">
                        <span className="block font-semibold text-leaf-dark">+{formatMT(t.received, { compact: true })}</span>
                        <span className="block text-muted">−{formatMT(t.given, { compact: true })}</span>
                      </span>
                      <ChevronRight className="size-4 text-muted" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export function PersonDetail() {
  const { id } = useParams();
  const { db, mutate } = useData();
  const quick = useQuick();
  const nav = useNavigate();
  const p = db.people.find((x) => x.id === id);
  if (!p) return <Empty title="Pessoa não encontrada" />;
  const t = personTotals(db, p.id);
  const txns = personTxns(db, p.id);
  const bills = db.bills.filter((b) => b.personId === p.id);
  const remove = async () => {
    if (
      !(await ask({
        title: `Apagar ${p.name}?`,
        text: "Os movimentos ficam registados, sem o nome.",
        danger: true,
        ok: "Apagar",
      }))
    )
      return;
    await mutate("person.delete", { id: p.id }, "Pessoa apagada").catch(() => {});
    nav("/pessoas");
  };
  return (
    <div className="space-y-6">
      <button type="button" onClick={() => nav(-1)} className="flex items-center gap-1 font-semibold text-muted hover:text-ink">
        <ArrowLeft className="size-5" /> Voltar
      </button>
      <section className="card p-5">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={p.name} size={64} />
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold">{p.name}</h1>
            <p className="text-sm text-muted">{[p.relation, p.phone ? formatPhone(p.phone) : undefined].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="flex gap-2">
            {p.phone && (
              <>
                <a
                  href={waLink(p.phone, `Olá ${p.name.split(/\s+/)[0]}! `)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn bg-forest !px-3 !py-2 text-white"
                  aria-label="WhatsApp"
                >
                  <MessageCircle className="size-4" />
                </a>
                <a href={`tel:+${p.phone}`} className="btn border-2 border-line-strong bg-white !px-3 !py-2 text-ink" aria-label="Ligar">
                  <Phone className="size-4" />
                </a>
              </>
            )}
            <button type="button" onClick={() => quick.open("person", { person: p })} className="btn border-2 border-line-strong bg-white !px-3 !py-2 text-ink" aria-label="Editar">
              <Pencil className="size-4" />
            </button>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-leaf-soft p-4">
            <p className="text-xs font-semibold text-leaf-dark">Recebi desta pessoa</p>
            <p className="text-xl font-bold tabular-nums">{formatMT(t.received)}</p>
          </div>
          <div className="rounded-2xl bg-coral-soft p-4">
            <p className="text-xs font-semibold text-coral-dark">Dei a esta pessoa</p>
            <p className="text-xl font-bold tabular-nums">{formatMT(t.given)}</p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button
            onClick={() =>
              quick.open("txn", {
                txnPreset: { kind: "receita", personId: p.id },
              })
            }
          >
            <ArrowDownLeft className="size-5" /> Recebi
          </Button>
          <Button
            tone="white"
            onClick={() =>
              quick.open("txn", {
                txnPreset: { kind: "despesa", personId: p.id },
              })
            }
          >
            <ArrowUpRight className="size-5" /> Dei / paguei
          </Button>
        </div>
      </section>
      {bills.length > 0 && (
        <section>
          <SectionTitle>Despesas fixas com {p.name.split(/\s+/)[0]}</SectionTitle>
          <ul className="card divide-y divide-line overflow-hidden">
            {bills.map((b) => (
              <li key={b.id}>
                <button
                  type="button"
                  onClick={() =>
                    quick.open("history", {
                      history: { type: "bill", id: b.id },
                    })
                  }
                  className="flex w-full items-center justify-between px-4 py-3 text-left"
                >
                  <span className="flex items-center gap-2 font-semibold">
                    <CalendarClock className="size-4 text-muted" /> {b.name} · dia {b.day}
                  </span>
                  <span className="font-bold">{formatMT(b.amount)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <SectionTitle>Movimentos</SectionTitle>
        <TxnList txns={txns} onPick={(x) => quick.open("txn", { txn: x })} empty={<p className="card p-6 text-center text-muted">Ainda sem movimentos com esta pessoa.</p>} />
      </section>
      <Button tone="ghost" onClick={() => void remove()} className="!text-coral-dark">
        <Trash2 className="size-4" /> Apagar pessoa
      </Button>
    </div>
  );
}
