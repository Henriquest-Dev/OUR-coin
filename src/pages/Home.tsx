import { Link, useNavigate } from "react-router";
import { motion } from "motion/react";
import { AlertTriangle, Check, ChevronRight, Flame, HandCoins, Landmark, MessageCircle, PiggyBank, Send, Sparkles, TrendingUp, Wallet } from "lucide-react";
import { cashflow, dueToday, upcoming } from "../../shared/finance.ts";
import { formatDate, formatMT, relativeDay, waLink } from "../../shared/format.ts";
import { dailyReportMessage, reminderMessage } from "../../shared/messages.ts";
import { useData } from "../lib/store.tsx";
import { useQuick } from "../components/forms.tsx";
import { Avatar, Button, LinkButton, Money, ProgressBar, Ring, SectionTitle, Stat } from "../components/ui.tsx";
import { Mascot, type Mood } from "../components/Mascot.tsx";
import { CashflowChart } from "../components/charts.tsx";

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Africa/Maputo" }).format(new Date()));
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

export function Home() {
  const { db, pf, k, m } = useData();
  const quick = useQuick();
  const nav = useNavigate();
  const due = dueToday(pf);
  const next = upcoming(pf, 7);
  const name = db.settings.ownerName.split(" ")[0];

  const setup = [
    { done: db.cash.length > 0, label: "Pôr o capital inicial no caixa", run: () => quick.open("cash") },
    { done: db.clients.length > 0, label: "Adicionar o primeiro cliente", run: () => quick.open("client") },
    { done: db.loans.length > 0, label: "Registar o primeiro empréstimo", run: () => nav("/emprestimos/novo") },
    { done: !!db.settings.ownerPhone, label: "Pôr o teu WhatsApp nas definições", run: () => nav("/definicoes") },
  ];
  const setupDone = setup.every((s) => s.done);

  const mood: Mood = !setupDone && db.loans.length === 0 ? "feliz" : m.progress >= 1 && m.target > 0 ? "festa" : k.lateClients > 0 && due.some((d) => d.daysLate > 7) ? "preocupado" : "feliz";
  const bubble =
    db.loans.length === 0
      ? "Olá! Eu sou o Cofrinho. Vamos organizar o teu negócio passo a passo?"
      : due.length === 0
        ? "Hoje não há nada para cobrar. Bom dia para conseguir clientes novos! 🙌"
        : m.progress >= 1
          ? "Meta de hoje cumprida! Que máquina. 🎉"
          : `Hoje tens ${due.length} ${due.length === 1 ? "cobrança" : "cobranças"}: ${formatMT(m.target - m.collected)} por receber.`;

  return (
    <div className="space-y-6">
      {/* hero */}
      <section className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="card relative overflow-hidden p-5">
          <p className="text-sm font-extrabold tracking-wide text-muted uppercase">{formatDate(pf.today, { weekday: "long", day: "numeric", month: "long" })}</p>
          <h1 className="mt-1 text-3xl font-black">
            {greeting()}
            {name ? `, ${name}` : ""}!
          </h1>
          <div className="mt-4 flex items-end gap-3">
            <Mascot mood={mood} size={104} className="shrink-0" />
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="relative mb-6 rounded-2xl border-2 border-line bg-bg px-4 py-3 font-bold">
              <span className="absolute bottom-3 -left-[9px] size-4 rotate-45 border-b-2 border-l-2 border-line bg-bg" />
              {bubble}
            </motion.div>
          </div>
        </div>

        {/* daily mission */}
        <div className="card flex items-center gap-5 p-5">
          <Ring value={m.target > 0 ? m.progress : 0} size={124}>
            <div>
              <p className="text-2xl leading-none font-black">{m.target > 0 ? `${Math.round(m.progress * 100)}%` : "—"}</p>
              <p className="text-[0.7rem] font-extrabold text-muted uppercase">da meta</p>
            </div>
          </Ring>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-extrabold tracking-wide text-muted uppercase">Meta de hoje</p>
            <p className="text-xl font-black">
              <Money cents={m.collected} className="text-leaf-dark" /> <span className="text-base text-muted">de</span> <Money cents={m.target} />
            </p>
            <div className="mt-3 flex items-center gap-2 rounded-2xl bg-sun-soft px-3 py-2">
              <Flame className={`size-6 shrink-0 ${m.streak > 0 ? "animate-flame fill-sun text-sun-dark" : "text-muted"}`} strokeWidth={2.5} />
              <p className="text-sm leading-tight font-extrabold">
                {m.streak > 0 ? `${m.streak} ${m.streak === 1 ? "dia" : "dias"} de cobrança perfeita` : "Cobra tudo hoje para começar a sequência"}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* onboarding path */}
      {!setupDone && (
        <section className="card p-5">
          <SectionTitle>Primeiros passos</SectionTitle>
          <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {setup.map((s, i) => (
              <li key={s.label}>
                <button type="button" onClick={s.run} disabled={s.done} className={`card card-press flex w-full items-center gap-3 p-3 text-left ${s.done ? "opacity-70" : ""}`}>
                  <span className={`grid size-11 shrink-0 place-items-center rounded-full border-b-4 text-lg font-black text-white ${s.done ? "border-leaf-dark bg-leaf" : "border-sky-dark bg-sky"}`}>
                    {s.done ? <Check strokeWidth={4} /> : i + 1}
                  </span>
                  <span className={`font-extrabold ${s.done ? "text-muted line-through" : ""}`}>{s.label}</span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* KPIs */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Caixa" icon={<Wallet className="size-4" />} value={<Money cents={k.cash} compact />} tone={k.cash < 0 ? "coral" : "ink"} sub="dinheiro disponível" />
        <Stat label="Na rua" icon={<Landmark className="size-4" />} value={<Money cents={k.capitalOnStreet} compact />} tone="sky" sub={`${k.activeLoans} empréstimos ativos`} />
        <Stat label="Em atraso" icon={<AlertTriangle className="size-4" />} value={<Money cents={k.overdue} compact />} tone={k.overdue > 0 ? "coral" : "leaf"} sub={`${k.lateClients} ${k.lateClients === 1 ? "cliente" : "clientes"}`} />
        <Stat label="Lucro do mês" icon={<TrendingUp className="size-4" />} value={<Money cents={k.profitMonth} compact />} tone={k.profitMonth >= 0 ? "leaf" : "coral"} sub={`recebido ${formatMT(k.receivedMonth, { compact: true })}`} />
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        {/* collect today */}
        <section>
          <SectionTitle
            action={
              due.length > 0 && (
                <span className="chip bg-coral-soft text-coral-dark">
                  {due.length} {due.length === 1 ? "pendente" : "pendentes"}
                </span>
              )
            }
          >
            Cobrar hoje
          </SectionTitle>
          {due.length === 0 ? (
            <div className="card flex items-center gap-4 p-5">
              <Mascot mood="festa" size={72} />
              <p className="font-bold text-muted">Ninguém para cobrar hoje. Tudo em dia! ✨</p>
            </div>
          ) : (
            <ul className="space-y-3">
              {due.map((d, i) => (
                <motion.li key={d.loan.loan.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.03 }} className="card p-4">
                  <div className="flex items-center gap-3">
                    <Link to={`/clientes/${d.client.client.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                      <Avatar name={d.client.client.name} />
                      <div className="min-w-0">
                        <p className="truncate font-black">{d.client.client.name}</p>
                        <p className={`text-sm font-bold ${d.daysLate > 0 ? "text-coral-dark" : "text-muted"}`}>
                          {d.daysLate > 0 ? `${d.daysLate} ${d.daysLate === 1 ? "dia" : "dias"} de atraso` : "vence hoje"}
                        </p>
                      </div>
                    </Link>
                    <Money cents={d.amount} className="text-lg font-black" />
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <LinkButton href={waLink(d.client.client.phone, reminderMessage(db, d.client, d.loan))} tone="white" small>
                      <MessageCircle className="size-4 text-leaf" strokeWidth={3} /> Lembrar
                    </LinkButton>
                    <Button small onClick={() => quick.open("payment", { loanId: d.loan.loan.id, amount: d.amount })}>
                      <HandCoins className="size-4" strokeWidth={3} /> Recebi
                    </Button>
                  </div>
                </motion.li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-6">
          {/* send report */}
          <section className="card overflow-hidden">
            <div className="flex items-center gap-3 bg-grape-soft p-4">
              <span className="grid size-11 place-items-center rounded-2xl border-b-4 border-grape-dark bg-grape text-white">
                <Sparkles className="size-6" strokeWidth={2.5} />
              </span>
              <div>
                <p className="font-black">Resumo do dia</p>
                <p className="text-sm font-bold text-muted">Recebe tudo no teu WhatsApp</p>
              </div>
            </div>
            <div className="grid gap-2 p-4">
              {db.settings.ownerPhone ? (
                <LinkButton href={waLink(db.settings.ownerPhone, dailyReportMessage(db, pf, k, m))} tone="leaf" block small>
                  <Send className="size-4" strokeWidth={3} /> Enviar resumo para mim
                </LinkButton>
              ) : (
                <Button tone="white" small block onClick={() => nav("/definicoes")}>
                  Pôr o meu WhatsApp
                </Button>
              )}
              <Button tone="grape" small block onClick={() => nav("/assistente?resumo=1")}>
                <Sparkles className="size-4" strokeWidth={3} /> Análise com IA
              </Button>
            </div>
          </section>

          {/* upcoming */}
          <section>
            <SectionTitle>Próximos 7 dias</SectionTitle>
            {next.length === 0 ? (
              <p className="card p-4 font-bold text-muted">Sem prestações nos próximos dias.</p>
            ) : (
              <ul className="card divide-y-2 divide-line">
                {next.slice(0, 8).map((n) => (
                  <li key={n.loan.loan.id}>
                    <Link to={`/emprestimos/${n.loan.loan.id}`} className="flex items-center gap-3 p-3 hover:bg-bg">
                      <Avatar name={n.client.client.name} size={36} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-extrabold">{n.client.client.name}</p>
                        <p className="text-xs font-bold text-muted">
                          {relativeDay(n.dueDate, pf.today)} · {formatDate(n.dueDate, { weekday: "short", day: "numeric" })}
                        </p>
                      </div>
                      <Money cents={n.amount} className="font-black" />
                      <ChevronRight className="size-4 text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* PAR meter */}
          <section className="card p-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="flex items-center gap-2 text-sm font-extrabold tracking-wide text-muted uppercase">
                <PiggyBank className="size-4" /> Carteira em risco (+30 dias)
              </p>
              <p className={`text-lg font-black ${k.par30 > 0.15 ? "text-coral-dark" : k.par30 > 0.05 ? "text-sun-dark" : "text-leaf-dark"}`}>{(k.par30 * 100).toFixed(1)}%</p>
            </div>
            <ProgressBar value={k.par30} tone={k.par30 > 0.15 ? "coral" : k.par30 > 0.05 ? "sun" : "leaf"} />
            <p className="mt-2 text-xs font-bold text-muted">{k.par30 > 0.15 ? "⚠️ Risco alto: muito dinheiro parado em atrasos longos." : k.par30 > 0.05 ? "Atenção aos atrasos longos." : "✓ Carteira saudável."}</p>
          </section>
        </div>
      </div>

      <section className="card p-5">
        <SectionTitle>Últimos 30 dias</SectionTitle>
        <CashflowChart data={cashflow(db, pf.today, 30)} />
      </section>
    </div>
  );
}
