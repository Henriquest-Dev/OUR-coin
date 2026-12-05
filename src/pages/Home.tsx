import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { motion } from "motion/react";
import { ArrowDownLeft, Banknote, Bell, ChevronRight, Eye, EyeOff, Flame, HandCoins, Leaf, MessageCircle, Receipt, Search, Send, AlertTriangle, TrendingDown, TrendingUp, UserPlus, Check } from "../components/fa.tsx";
import { cashflow, dueToday, isOpen, monthReport, upcoming } from "../../shared/finance.ts";
import { addDays, addMonths, formatDate, formatMT, initials, monthOf, relativeDay, waLink } from "../../shared/format.ts";
import { dailyReportMessage, reminderMessage } from "../../shared/messages.ts";
import { useData } from "../lib/store.tsx";
import { useQuick } from "../components/forms.tsx";
import { Avatar, IconBadge, LinkButton, Money, ProgressBar, SectionTitle, useCountUp } from "../components/ui.tsx";
import { CashflowChart, Donut, TrendBars } from "../components/charts.tsx";
import { AssistantIcon } from "../components/brand.tsx";
import { ReminderRow } from "../components/whatsapp.tsx";
import { InstallCard } from "../components/install.tsx";
import { PanelSwitch } from "../components/Layout.tsx";

const HIDE_KEY = "ourcoin.hide";

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Africa/Maputo" }).format(new Date()));
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

/** "160 178,32 MT" with the cents smaller, like a banking balance. */
function BigMoney({ cents: target, hidden }: { cents: number; hidden: boolean }) {
  const cents = useCountUp(target);
  if (hidden) return <span className="tracking-widest">••••••</span>;
  const [int, dec] = formatMT(cents).replace(" MT", "").split(",");
  return (
    <span className="tabular">
      {int}
      <span className="text-[0.55em] opacity-70">,{dec ?? "00"}</span>
      <span className="ml-2 text-[0.42em] font-semibold opacity-70">MT</span>
    </span>
  );
}

export function Home() {
  const { db, pf, k, m } = useData();
  const quick = useQuick();
  const nav = useNavigate();
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(HIDE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const toggleHidden = () => {
    setHidden((h) => {
      try {
        localStorage.setItem(HIDE_KEY, h ? "0" : "1");
      } catch {
        /* ignore */
      }
      return !h;
    });
  };
  const [tab, setTab] = useState<"carteira" | "fluxo" | "tendencia">("carteira");

  const due = dueToday(pf);
  const todayReminders = db.reminders
    .filter((r) => !r.doneAt && r.date <= pf.today)
    .sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")));
  const next = upcoming(pf, 7);
  const owner = db.settings.ownerName || db.settings.businessName;
  const month = monthOf(pf.today);
  // month-to-date vs the same days of last month (a fair comparison early in the month)
  const prevMonth = monthOf(addDays(`${month}-01`, -1));
  const dayNum = pf.today.slice(8, 10);
  const prevSame = db.payments.filter((p) => monthOf(p.date) === prevMonth && p.date.slice(8, 10) <= dayNum).reduce((s, p) => s + p.amount, 0);
  const growth = prevSame > 0 && k.receivedMonth > 0 ? Math.round(((k.receivedMonth - prevSame) / prevSame) * 100) : null;

  // portfolio split by risk (ordered: healthy → worst)
  const open = pf.loans.filter(isOpen);
  const slices = [
    { label: "Em dia", value: open.filter((l) => l.daysLate === 0).reduce((s, l) => s + l.balance, 0), color: "#168F57" },
    { label: "Atraso até 30 dias", value: open.filter((l) => l.daysLate > 0 && l.daysLate <= 30).reduce((s, l) => s + l.balance, 0), color: "#C98A12" },
    { label: "Atraso +30 dias", value: open.filter((l) => l.daysLate > 30).reduce((s, l) => s + l.balance, 0), color: "#D2453F" },
  ];
  const trend = Array.from({ length: 6 }, (_, i) => {
    const ym = monthOf(addMonths(`${month}-01`, i - 5));
    return { label: new Intl.DateTimeFormat("pt-PT", { month: "short", timeZone: "UTC" }).format(new Date(`${ym}-15T00:00:00Z`)).replace(".", ""), value: monthReport(db, pf, ym).received };
  });

  const insight =
    db.loans.length === 0
      ? { tone: "lime" as const, title: "Vamos começar", text: "Põe o capital no caixa e regista o primeiro cliente." }
      : k.par30 > 0.15
        ? { tone: "coral" as const, title: `${(k.par30 * 100).toFixed(0)}% da carteira com +30 dias de atraso`, text: "Pede ao assistente um plano de cobrança para estes clientes." }
        : m.target > 0 && m.progress >= 1
          ? { tone: "lime" as const, title: "Meta de hoje cumprida", text: `Recebeste ${formatMT(m.collected)} hoje. Continua assim.` }
          : growth !== null && growth >= 0
            ? { tone: "lime" as const, title: `Recebeste ${growth}% mais do que no mês passado`, text: "Ótimo ritmo de cobrança este mês." }
            : { tone: "lime" as const, title: `${due.length} ${due.length === 1 ? "cobrança" : "cobranças"} para hoje`, text: "Começa pelos atrasos mais antigos." };

  const actions = [
    { label: "Recebi", icon: <HandCoins />, run: () => quick.open("payment"), lime: true },
    { label: "Emprestar", icon: <Banknote />, run: () => nav("/emprestimos/novo") },
    { label: "Cliente", icon: <UserPlus />, run: () => quick.open("client") },
    { label: "Despesa", icon: <Receipt />, run: () => quick.open("expense") },
  ];

  const setup = [
    { done: db.cash.length > 0, label: "Capital no caixa", run: () => quick.open("cash") },
    { done: db.clients.length > 0, label: "Primeiro cliente", run: () => quick.open("client") },
    { done: db.loans.length > 0, label: "Primeiro empréstimo", run: () => nav("/emprestimos/novo") },
    { done: !!db.settings.ownerPhone, label: "O teu WhatsApp", run: () => nav("/definicoes") },
  ];
  const setupLeft = setup.filter((s) => !s.done);

  return (
    <div className="space-y-6">
      <PanelSwitch className="lg:hidden" />
      {/* header */}
      <header className="flex items-center gap-3">
        <span className="grid size-12 place-items-center rounded-full bg-forest font-bold text-lime">{initials(owner) || "C"}</span>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted">Empréstimos e cobranças</p>
          <h1 className="truncate text-lg leading-tight font-bold tracking-tight">{db.settings.businessName || `${greeting()}${db.settings.ownerName ? `, ${db.settings.ownerName.split(/\s+/)[0]}` : ""}`}</h1>
        </div>
        <Link to="/clientes" className="grid size-11 place-items-center rounded-full bg-white shadow-sm" aria-label="Procurar clientes">
          <Search className="size-5" />
        </Link>
        <Link to="/assistente" className="relative grid size-11 place-items-center rounded-full bg-white shadow-sm" aria-label="Assistente e alertas">
          <Bell className="size-5" />
          {k.lateClients > 0 && <span className="absolute top-2.5 right-3 size-2 rounded-full bg-coral ring-2 ring-white" />}
        </Link>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.25fr_1fr]">
        <div className="min-w-0 space-y-6">
          {/* balance hero */}
          <section className="hero relative overflow-hidden p-6">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-2 text-sm font-semibold text-white/75">
                <span className="grid size-7 place-items-center rounded-full bg-white/12">
                  <ArrowDownLeft className="size-4 text-lime" />
                </span>
                Caixa disponível
                <button type="button" onClick={toggleHidden} className="text-white/70 hover:text-white" aria-label={hidden ? "Mostrar valores" : "Esconder valores"}>
                  {hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </p>
              <span className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold" title="Dias seguidos com toda a cobrança feita">
                <Flame className={`size-3.5 ${m.streak > 0 ? "animate-flame fill-lime text-lime" : "text-white/60"}`} /> {m.streak} {m.streak === 1 ? "dia" : "dias"}
              </span>
            </div>
            <p className="mt-3 text-[2.6rem] leading-none font-bold tracking-tight">
              <BigMoney cents={k.cash} hidden={hidden} />
            </p>
            {growth !== null && (
              <p className="mt-3 flex items-center gap-2 text-sm text-white/70">
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${growth >= 0 ? "bg-lime text-forest" : "bg-coral text-white"}`}>
                  {growth >= 0 ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />} {growth >= 0 ? "+" : ""}
                  {growth}%
                </span>
                vs mês passado (mesmos dias)
              </p>
            )}
            <div className="mt-5 grid grid-cols-3 gap-2 rounded-[20px] bg-white/[0.07] p-3 text-sm">
              {[
                ["Na rua", k.capitalOnStreet],
                ["A receber", k.receivable],
                ["Lucro do mês", k.profitMonth],
              ].map(([label, v]) => (
                <div key={label as string}>
                  <p className="text-xs text-white/60">{label}</p>
                  <p className="tabular font-bold">{hidden ? "•••" : formatMT(v as number, { compact: true })}</p>
                </div>
              ))}
            </div>
          </section>

          {/* quick actions */}
          <section className="grid grid-cols-4 gap-2">
            {actions.map((a) => (
              <button key={a.label} type="button" onClick={a.run} className="group flex flex-col items-center gap-2">
                <span className={`grid size-16 place-items-center rounded-full shadow-sm transition group-active:scale-95 [&>svg]:size-6 ${a.lime ? "bg-lime text-forest" : "bg-white text-forest"}`}>{a.icon}</span>
                <span className="text-[0.8rem] font-semibold">{a.label}</span>
              </button>
            ))}
          </section>

          {/* daily goal — lime card */}
          <section className="rounded-[26px] bg-lime p-5 text-forest">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold opacity-75">Meta de cobrança de hoje</p>
                <p className="mt-1 text-2xl font-bold tracking-tight">
                  {hidden ? "•••" : formatMT(m.collected)} <span className="text-base font-semibold opacity-60">/ {hidden ? "•••" : formatMT(m.target)}</span>
                </p>
              </div>
              <span className="rounded-full bg-forest px-3 py-1 text-sm font-bold text-lime">{m.target > 0 ? `${Math.round(m.progress * 100)}%` : "—"}</span>
            </div>
            {/* dotted track like a slider */}
            <div className="relative mt-4 flex items-center gap-1.5" aria-hidden>
              {Array.from({ length: 24 }, (_, i) => (
                <span key={i} className={`h-2 flex-1 rounded-full ${i / 24 < m.progress ? "bg-forest" : "bg-forest/20"}`} />
              ))}
            </div>
            {setupLeft.length > 0 && (
              <div className="mt-4 rounded-[20px] bg-white/55 p-3">
                <p className="mb-2 text-sm font-bold">
                  Configuração ({setup.length - setupLeft.length} de {setup.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {setup.map((s) => (
                    <button key={s.label} type="button" disabled={s.done} onClick={s.run} className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold ${s.done ? "bg-forest/10 text-forest/50 line-through" : "bg-forest text-white"}`}>
                      {s.done && <Check className="size-3.5" />} {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* collect today — transaction list */}
          <section className="card p-5">
            <SectionTitle action={due.length > 0 && <span className="chip bg-coral-soft text-coral-dark">{due.length} pendentes</span>}>Cobrar hoje</SectionTitle>
            {due.length > 0 && <p className="-mt-2 mb-2 text-sm text-muted">Toca num cliente para registar o pagamento.</p>}
            {due.length === 0 ? (
              <p className="py-4 text-center text-muted">Ninguém para cobrar hoje. Tudo em dia.</p>
            ) : (
              <ul className="-mx-2">
                {due.map((d, i) => (
                  <motion.li key={d.loan.loan.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.03 }} className="flex items-center gap-2 rounded-[20px] p-2 hover:bg-[#f7f6f2]">
                    <Link to={`/clientes/${d.client.client.id}`} aria-label={`Ficha de ${d.client.client.name}`}>
                      <Avatar name={d.client.client.name} />
                    </Link>
                    <button type="button" onClick={() => quick.open("payment", { loanId: d.loan.loan.id, amount: d.amount })} className="flex min-w-0 flex-1 items-center gap-2 px-1 text-left" aria-label={`Registar pagamento de ${d.client.client.name}`}>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{d.client.client.name}</span>
                        <span className={`block text-sm ${d.daysLate > 0 ? "text-coral-dark" : "text-muted"}`}>{d.daysLate > 0 ? `${d.daysLate} ${d.daysLate === 1 ? "dia" : "dias"} de atraso` : "Vence hoje"}</span>
                      </span>
                      <Money cents={d.amount} className="font-bold" />
                    </button>
                    <a href={waLink(d.client.client.phone, reminderMessage(db, d.client, d.loan))} target="_blank" rel="noopener noreferrer" className="grid size-10 shrink-0 place-items-center rounded-full bg-[#f0eee8] text-leaf hover:bg-leaf-soft" aria-label={`Lembrar ${d.client.client.name} no WhatsApp`}>
                      <MessageCircle className="size-[1.1rem]" />
                    </a>
                  </motion.li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="min-w-0 space-y-6">
          {todayReminders.length > 0 && (
            <section className="card overflow-hidden">
              <div className="px-5 pt-5">
                <SectionTitle action={<Link to="/lembretes" className="text-sm font-semibold text-muted hover:text-ink">Ver todos</Link>}>Lembretes de hoje</SectionTitle>
              </div>
              <ul className="-mt-2 divide-y divide-line">
                {todayReminders.slice(0, 4).map((r) => (
                  <ReminderRow key={r.id} r={r} />
                ))}
              </ul>
            </section>
          )}
          <InstallCard compact dismissible />
          {/* upcoming — horizontal cards */}
          <section>
            <SectionTitle action={<Link to="/emprestimos" className="text-sm font-semibold text-muted hover:text-ink">Ver todos</Link>}>Próximos vencimentos</SectionTitle>
            {next.length === 0 ? (
              <p className="card p-5 text-muted">Sem prestações nos próximos 7 dias.</p>
            ) : (
              <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0">
                {next.slice(0, 8).map((n, i) => (
                  <Link key={n.loan.loan.id} to={`/emprestimos/${n.loan.loan.id}`} className={`w-44 shrink-0 snap-start rounded-[24px] p-4 ${i === 0 ? "bg-forest text-white" : "bg-white shadow-sm"}`}>
                    <span className={`grid size-10 place-items-center rounded-full text-sm font-bold ${i === 0 ? "bg-lime text-forest" : "bg-[#f0eee8] text-forest"}`}>{initials(n.client.client.name)}</span>
                    <p className="mt-3 truncate font-semibold">{n.client.client.name}</p>
                    <p className="tabular text-lg font-bold">{formatMT(n.amount)}</p>
                    <p className={`mt-1 text-xs ${i === 0 ? "text-white/65" : "text-muted"}`}>
                      {relativeDay(n.dueDate, pf.today)} · {formatDate(n.dueDate)}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* insight banner */}
          <Link to="/assistente" className="flex items-center gap-3 rounded-[24px] bg-[#e6eee3] p-4 transition hover:brightness-[0.98]">
            <IconBadge tone={insight.tone === "coral" ? "coral" : "dark"}>{insight.tone === "coral" ? <AlertTriangle /> : <Leaf />}</IconBadge>
            <div className="min-w-0 flex-1">
              <p className="font-bold">{insight.title}</p>
              <p className="text-sm text-muted">{insight.text}</p>
            </div>
            <ChevronRight className="size-5 text-muted" />
          </Link>

          {/* analytics */}
          <section className="card p-5">
            <div className="tabs mb-5" role="group" aria-label="Análise">
              {(
                [
                  ["carteira", "Carteira"],
                  ["fluxo", "Fluxo 30 dias"],
                  ["tendencia", "Tendência"],
                ] as const
              ).map(([v, label]) => (
                <button key={v} type="button" className="tab" aria-pressed={tab === v} onClick={() => setTab(v)}>
                  {label}
                </button>
              ))}
            </div>
            {tab === "carteira" && <Donut slices={slices} center={formatMT(k.receivable, { compact: true })} sub="a receber" size={190} />}
            {tab === "fluxo" && <CashflowChart data={cashflow(db, pf.today, 30)} />}
            {tab === "tendencia" && (
              <>
                <p className="mb-4 text-sm text-muted">Recebido por mês</p>
                <TrendBars data={trend} />
              </>
            )}
          </section>

          {/* risk + report to WhatsApp */}
          <section className="card space-y-4 p-5">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold text-muted">Carteira em risco (+30 dias)</p>
                <p className={`font-bold ${k.par30 > 0.15 ? "text-coral-dark" : k.par30 > 0.05 ? "text-sun-dark" : "text-leaf-dark"}`}>{(k.par30 * 100).toFixed(1)}%</p>
              </div>
              <ProgressBar value={k.par30} tone={k.par30 > 0.15 ? "coral" : k.par30 > 0.05 ? "sun" : "leaf"} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              {db.settings.ownerPhone ? (
                <LinkButton href={waLink(db.settings.ownerPhone, dailyReportMessage(db, pf, k, m))} tone="white" small>
                  <Send className="size-4 shrink-0" /> <span className="whitespace-nowrap">Resumo WhatsApp</span>
                </LinkButton>
              ) : (
                <Link to="/definicoes" className="btn bg-white !px-4 !py-2.5 !text-sm text-ink shadow-sm">
                  Pôr o meu WhatsApp
                </Link>
              )}
              <Link to="/assistente?resumo=1" className="btn bg-forest !px-4 !py-2.5 !text-sm text-white">
                <AssistantIcon className="size-4 text-lime" /> Pedir análise
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
