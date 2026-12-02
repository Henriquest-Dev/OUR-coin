import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, ArrowLeft, Check, MessageCircle, Search, UserPlus, X } from "lucide-react";
import type { Frequency, InterestMode } from "../../shared/types.ts";
import { FREQUENCIES } from "../../shared/types.ts";
import { addPeriods, annualRate, buildSchedule, interestFor } from "../../shared/finance.ts";
import { formatDate, formatMT, parseMT, today, waLink } from "../../shared/format.ts";
import { useData } from "../lib/store.tsx";
import { ClientSheet } from "../components/forms.tsx";
import { Avatar, Button, Field, GradeBadge, LinkButton, Money, ProgressBar, Segmented } from "../components/ui.tsx";
import { Mascot } from "../components/Mascot.tsx";

const QUICK = [500, 1000, 2000, 5000, 10000, 20000];
const STEPS = ["Cliente", "Valor", "Condições", "Rever"];

/** Lesson-style wizard: one question per screen, progress bar on top, celebration at the end. */
export function NewLoan() {
  const { db, pf, k, mutate } = useData();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const s = db.settings;
  const [step, setStep] = useState(params.get("cliente") ? 1 : 0);
  const [clientId, setClientId] = useState(params.get("cliente") ?? "");
  const [q, setQ] = useState("");
  const [newClient, setNewClient] = useState(false);
  const [amount, setAmount] = useState("");
  const [rate, setRate] = useState(String(s.defaultRate));
  const [mode, setMode] = useState<InterestMode>(s.defaultInterestMode);
  const [freq, setFreq] = useState<Frequency>(s.defaultFrequency);
  const [n, setN] = useState(String(s.defaultInstallments));
  const [startDate, setStartDate] = useState(today());
  const [firstDue, setFirstDue] = useState<string | null>(null);
  const [collateral, setCollateral] = useState("");
  const [busy, setBusy] = useState(false);
  const [doneId, setDoneId] = useState<string | null>(null);

  const principal = parseMT(amount) ?? 0;
  const installments = Math.max(1, Math.min(365, Number(n) || 1));
  const rateNum = Math.max(0, Number(rate.replace(",", ".")) || 0);
  const due = firstDue ?? addPeriods(startDate, freq, 1);
  const terms = { principal, interestMode: mode, rate: rateNum, frequency: freq, installments, startDate, firstDueDate: due };
  const schedule = useMemo(() => (principal > 0 ? buildSchedule(terms) : []), [principal, mode, rateNum, freq, installments, due]); // eslint-disable-line react-hooks/exhaustive-deps
  const interest = principal > 0 ? interestFor(principal, mode, rateNum, installments) : 0;
  const apr = principal > 0 ? annualRate(terms) : 0;
  const client = pf.clientById.get(clientId);

  const clients = pf.clients
    .filter((c) => !q || `${c.client.name} ${c.client.phone} ${c.client.nickname ?? ""}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.client.name.localeCompare(b.client.name));

  const canNext = [!!client, principal > 0, rateNum >= 0 && installments >= 1 && due >= startDate, true][step];
  const save = async () => {
    setBusy(true);
    try {
      const id = await mutate("loan.create", { clientId, ...terms, collateral }, "Empréstimo registado ✓");
      setDoneId(id ?? null);
    } catch {
      /* toast shown */
    } finally {
      setBusy(false);
    }
  };

  if (doneId && client) {
    const msg = [
      `Olá ${client.client.name.split(" ")[0]}! 👋`,
      `Fica aqui o registo do nosso acordo (${s.businessName}):`,
      ``,
      `Valor emprestado: *${formatMT(principal)}* em ${formatDate(startDate, { day: "numeric", month: "long" })}`,
      `Total a devolver: *${formatMT(principal + interest)}*`,
      ...schedule.map((i) => `• ${i.n}ª prestação: ${formatMT(i.amount)} até ${formatDate(i.dueDate, { day: "numeric", month: "long" })}`),
      ``,
      `Qualquer dúvida, é só falar. Obrigado pela confiança! 🙏`,
    ].join("\n");
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-10 text-center">
        <Mascot mood="festa" size={150} />
        <h1 className="text-3xl font-black text-leaf-dark">Empréstimo registado!</h1>
        <p className="font-bold text-muted">
          {formatMT(principal)} para {client.client.name}. Primeira prestação em {formatDate(due, { day: "numeric", month: "long" })}.
        </p>
        <LinkButton href={waLink(client.client.phone, msg)} block>
          <MessageCircle className="size-5" strokeWidth={3} /> Enviar acordo ao cliente
        </LinkButton>
        <Button tone="white" block onClick={() => nav(`/emprestimos/${doneId}`)}>
          Ver empréstimo
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      {/* lesson header */}
      <div className="mb-6 flex items-center gap-4">
        <button type="button" onClick={() => (step > 0 ? setStep(step - 1) : nav(-1))} className="grid size-10 place-items-center rounded-xl text-muted hover:bg-line/60" aria-label={step > 0 ? "Passo anterior" : "Sair"}>
          {step > 0 ? <ArrowLeft strokeWidth={3} /> : <X strokeWidth={3} />}
        </button>
        <ProgressBar value={(step + 1) / STEPS.length} className="flex-1" />
        <span className="text-sm font-black text-muted">
          {step + 1}/{STEPS.length}
        </span>
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.2 }}>
          {step === 0 && (
            <section className="space-y-4">
              <h1 className="text-2xl font-black">Para quem é o empréstimo?</h1>
              <div className="relative">
                <Search className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
                <input className="field pl-12" placeholder="Procurar cliente" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Procurar cliente" autoFocus />
              </div>
              <button type="button" onClick={() => setNewClient(true)} className="card card-press flex w-full items-center gap-3 border-dashed p-4 text-left">
                <span className="grid size-11 place-items-center rounded-2xl border-b-4 border-grape-dark bg-grape text-white">
                  <UserPlus strokeWidth={2.5} />
                </span>
                <span className="font-black">Novo cliente</span>
              </button>
              <ul className="grid max-h-[50dvh] gap-2 overflow-y-auto">
                {clients.map((c) => (
                  <li key={c.client.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setClientId(c.client.id);
                        setStep(1);
                      }}
                      className={`card card-press flex w-full items-center gap-3 p-3 text-left ${clientId === c.client.id ? "!border-sky bg-sky-soft" : ""}`}
                    >
                      <Avatar name={c.client.name} size={40} />
                      <span className="min-w-0 flex-1 truncate font-black">{c.client.name}</span>
                      {c.balance > 0 && <span className="text-sm font-bold text-muted">deve {formatMT(c.balance)}</span>}
                      <GradeBadge grade={c.grade} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {step === 1 && client && (
            <section className="space-y-5">
              <h1 className="text-2xl font-black">Quanto vais emprestar a {client.client.name.split(" ")[0]}?</h1>
              {(client.grade === "C" || client.grade === "D" || client.daysLate > 0) && (
                <p className="flex items-start gap-2 rounded-2xl bg-coral-soft p-3 text-sm font-bold text-coral-dark">
                  <AlertTriangle className="size-5 shrink-0" />
                  {client.daysLate > 0 ? `Este cliente tem ${client.daysLate} dias de atraso noutro empréstimo (${formatMT(client.overdue)}).` : `Confiança ${client.grade}: histórico de atrasos.`}
                </p>
              )}
              <div className="relative">
                <input className="field py-5 pr-16 text-center text-4xl font-black" inputMode="decimal" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus aria-label="Valor" />
                <span className="absolute top-1/2 right-5 -translate-y-1/2 text-xl font-black text-muted">MT</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {QUICK.map((v) => (
                  <button key={v} type="button" onClick={() => setAmount(String(v))} className="rounded-2xl border-2 border-b-4 border-line bg-white py-3 font-black hover:border-line-strong active:translate-y-0.5">
                    {formatMT(v * 100)}
                  </button>
                ))}
              </div>
              <p className={`text-sm font-bold ${principal > k.cash ? "text-coral-dark" : "text-muted"}`}>
                Caixa disponível: {formatMT(k.cash)}
                {principal > k.cash ? " — o valor é maior do que o caixa." : ""}
              </p>
            </section>
          )}

          {step === 2 && (
            <section className="space-y-5">
              <h1 className="text-2xl font-black">Como vai ser pago?</h1>
              <Field label="Frequência das prestações">
                {() => (
                  <Segmented
                    label="Frequência"
                    value={freq}
                    onChange={(f) => {
                      setFreq(f);
                      setFirstDue(null);
                    }}
                    options={(Object.keys(FREQUENCIES) as Frequency[]).map((f) => ({ value: f, label: FREQUENCIES[f].label }))}
                  />
                )}
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Nº de prestações">{(id) => <input id={id} className="field" inputMode="numeric" value={n} onChange={(e) => setN(e.target.value)} />}</Field>
                <Field label="Juros (%)">{(id) => <input id={id} className="field" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />}</Field>
              </div>
              <Field label="Os juros são…">
                {() => (
                  <Segmented
                    label="Tipo de juros"
                    value={mode}
                    onChange={setMode}
                    options={[
                      { value: "total", label: `${rateNum}% sobre o total` },
                      { value: "periodo", label: `${rateNum}% por prestação` },
                    ]}
                  />
                )}
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Data do empréstimo">{(id) => <input id={id} type="date" className="field" value={startDate} onChange={(e) => setStartDate(e.target.value)} />}</Field>
                <Field label="1ª prestação">{(id) => <input id={id} type="date" className="field" value={due} min={startDate} onChange={(e) => setFirstDue(e.target.value)} />}</Field>
              </div>
              <Field label="Garantia / penhor">{(id) => <input id={id} className="field" value={collateral} onChange={(e) => setCollateral(e.target.value)} placeholder="Opcional (ex.: telemóvel Samsung A15)" />}</Field>
            </section>
          )}

          {step === 3 && client && (
            <section className="space-y-5">
              <h1 className="text-2xl font-black">Confirma o acordo</h1>
              <div className="card p-5">
                <div className="flex items-center gap-3">
                  <Avatar name={client.client.name} />
                  <p className="font-black">{client.client.name}</p>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-2xl bg-sky-soft p-3">
                    <p className="text-xs font-extrabold text-sky-dark uppercase">Empresta</p>
                    <Money cents={principal} className="font-black" />
                  </div>
                  <div className="rounded-2xl bg-sun-soft p-3">
                    <p className="text-xs font-extrabold text-sun-dark uppercase">Juros</p>
                    <Money cents={interest} className="font-black" />
                  </div>
                  <div className="rounded-2xl bg-leaf-soft p-3">
                    <p className="text-xs font-extrabold text-leaf-dark uppercase">Recebe</p>
                    <Money cents={principal + interest} className="font-black" />
                  </div>
                </div>
                <ul className="mt-4 divide-y-2 divide-line">
                  {schedule.map((i) => (
                    <li key={i.n} className="flex justify-between py-2 font-bold">
                      <span>
                        {i.n}ª · {formatDate(i.dueDate, { weekday: "short", day: "numeric", month: "short" })}
                      </span>
                      <Money cents={i.amount} className="font-black" />
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs font-bold text-muted">Taxa equivalente: ~{Math.round(apr)}% ao ano.</p>
              </div>
              {apr > s.rateWarningAnnualPercent && (
                <p className="flex items-start gap-2 rounded-2xl bg-sun-soft p-3 text-sm font-bold">
                  <AlertTriangle className="size-5 shrink-0 text-sun-dark" />
                  Esta taxa é muito alta quando convertida para um ano. Juros excessivos podem ser considerados usurários (Código Civil, art. 1146.º). Confirma as regras com um jurista.
                </p>
              )}
            </section>
          )}
        </motion.div>
      </AnimatePresence>

      {step > 0 && (
        <div className="sticky bottom-24 mt-8 lg:bottom-4">
          {step < 3 ? (
            <Button block disabled={!canNext} onClick={() => setStep(step + 1)}>
              Continuar
            </Button>
          ) : (
            <Button block disabled={busy} onClick={save}>
              <Check className="size-5" strokeWidth={3.5} /> {busy ? "A guardar…" : "Confirmar empréstimo"}
            </Button>
          )}
        </div>
      )}
      {newClient && (
        <ClientSheet
          open
          onClose={() => setNewClient(false)}
          onSaved={(id) => {
            setClientId(id);
            setStep(1);
          }}
        />
      )}
    </div>
  );
}
