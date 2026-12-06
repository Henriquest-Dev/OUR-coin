/*
 * The first minute: which wallets the person really uses and how much is in each today, then a
 * short list of next steps on the home page.
 */
import { useState } from "react";
import { motion } from "motion/react";
import { PROVIDERS, type Provider } from "../../shared/providers.ts";
import { formatMT } from "../../shared/format.ts";
import { useData } from "../lib/store.tsx";
import { Button } from "./ui.tsx";
import { ProviderMark } from "./icons.tsx";
import { MoneyInput, parseSigned } from "./money.tsx";
import { useQuick } from "./forms.tsx";
import { Check, ChevronDown, X } from "./fa.tsx";
import { enablePush, pushActive, pushSupport } from "../lib/pwa.ts";

const COMMON = ["dinheiro", "mpesa", "emola", "mkesh"];
const pick = (id: string) => PROVIDERS.find((p) => p.id === id)!;

/** "Onde tens dinheiro hoje?": tap the wallets you use, then say how much each has. */
export function FirstWallets() {
  const { mutate } = useData();
  const [chosen, setChosen] = useState<string[]>([]);
  const [banks, setBanks] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const bankList = PROVIDERS.filter((p) => p.group === "Bancos");
  const extra = PROVIDERS.filter((p) => p.id === "poupanca" || p.id === "empresa");
  const values = chosen.map((id) => ({ id, cents: parseSigned(amounts[id] ?? "") }));
  const bad = values.some((v) => v.cents === null);
  const total = values.reduce((s, v) => s + (v.cents ?? 0), 0);

  const Tile = ({ p }: { p: Provider }) => {
    const on = chosen.includes(p.id);
    return (
      <button
        type="button"
        aria-pressed={on}
        onClick={() => toggle(p.id)}
        className={`relative flex items-center gap-3 rounded-[20px] border-2 p-3 text-left transition active:scale-[0.98] ${on ? "border-forest bg-forest/5" : "border-transparent bg-white shadow-sm"}`}
      >
        <ProviderMark p={p} size={40} />
        <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
        <span className={`grid size-6 shrink-0 place-items-center rounded-full ${on ? "bg-forest text-lime" : "border-2 border-line-strong"}`}>{on && <Check className="size-3.5" />}</span>
      </button>
    );
  };

  const save = async () => {
    setBusy(true);
    try {
      await mutate("setup.personal", { wallets: values.map((v) => ({ provider: v.id, balance: v.cents ?? 0 })) }, "Carteiras prontas ✓");
    } catch {
      setBusy(false);
    }
  };

  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-lg space-y-5">
      <div>
        <p className="text-sm font-semibold text-muted">Passo {step} de 2</p>
        <h1 className="mt-1 text-[1.7rem] leading-tight font-bold">{step === 1 ? "Onde tens dinheiro hoje?" : "Quanto tens em cada uma?"}</h1>
        <p className="mt-1 text-muted">
          {step === 1 ? "Toca nas que usas. Podes juntar outras depois." : "Vê no teu telefone ou na carteira. Se não sabes, deixa vazio e acertas depois."}
        </p>
      </div>

      {step === 1 ? (
        <>
          <div className="grid gap-2.5">
            {COMMON.map((id) => (
              <Tile key={id} p={pick(id)} />
            ))}
          </div>
          <div className="grid gap-2.5">
            <button type="button" onClick={() => setBanks((b) => !b)} aria-expanded={banks} className="flex items-center justify-between rounded-[20px] bg-white p-4 font-semibold shadow-sm">
              <span>
                Conta no banco
                {chosen.some((id) => bankList.some((b) => b.id === id)) && <span className="ml-2 text-sm font-normal text-muted">{chosen.filter((id) => bankList.some((b) => b.id === id)).length} escolhida(s)</span>}
              </span>
              <ChevronDown className={`size-4 transition ${banks ? "rotate-180" : ""}`} />
            </button>
            {banks && bankList.map((p) => <Tile key={p.id} p={p} />)}
            {extra.map((p) => (
              <Tile key={p.id} p={p} />
            ))}
          </div>
          <div className="sticky bottom-28 lg:bottom-4">
            <Button block disabled={!chosen.length} onClick={() => setStep(2)}>
              {chosen.length ? `Continuar com ${chosen.length}` : "Escolhe pelo menos uma"}
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="grid gap-3">
            {chosen.map((id, i) => {
              const p = pick(id);
              return (
                <label key={id} className="flex items-center gap-3 rounded-[20px] bg-white p-3 shadow-sm">
                  <ProviderMark p={p} size={40} />
                  <span className="w-24 shrink-0 truncate font-semibold">{p.name}</span>
                  <span className="min-w-0 flex-1">
                    <MoneyInput id={`w-${id}`} value={amounts[id] ?? ""} onChange={(v) => setAmounts((a) => ({ ...a, [id]: v }))} autoFocus={i === 0} allowNegative />
                  </span>
                </label>
              );
            })}
          </div>
          {bad ? <p className="font-semibold text-coral-dark">Há um valor que não percebi. Escreve só números, ex.: 1 500.</p> : <p className="text-muted">Total: <b className="text-ink">{formatMT(total)}</b></p>}
          <div className="sticky bottom-28 grid gap-2 lg:bottom-4">
            <Button block disabled={bad || busy} onClick={() => void save()}>
              {busy ? "A preparar…" : "Começar"}
            </Button>
            <Button block tone="ghost" onClick={() => setStep(1)}>
              Voltar
            </Button>
          </div>
        </>
      )}
    </motion.section>
  );
}

/** turns the evening nudge on: it arrives as a notification, so this phone must allow them */
export function useNudge() {
  const { mutate, toast } = useData();
  return async (on: boolean, time = "20:00") => {
    if (on && !(await pushActive().catch(() => false))) {
      const r = await enablePush().catch(() => "indisponivel" as const);
      if (r === "negado") return toast("O telefone não deixou mostrar notificações. Permite nas definições do navegador e tenta outra vez.", "erro");
      if (r === "indisponivel") return toast(pushSupport() === "instalar" ? "Para receber o lembrete, instala primeiro a app no ecrã principal (Partilhar → Adicionar ao ecrã principal)." : "Este telefone não recebe notificações da app.", "erro");
    }
    await mutate("settings.update", { dailyNudge: on ? time : "" }, on ? `Lembrete às ${time} ligado ✓` : "Lembrete à noite desligado").catch(() => {});
  };
}

/** Three steps on the home page until they are done (or closed). */
export function StepsCard() {
  const { db, mutate } = useData();
  const quick = useQuick();
  const nudge = useNudge();
  if (db.settings.stepsHidden) return null;
  const steps = [
    { done: db.wallets.some((w) => !w.archived), label: "Carteiras com o que tens hoje", run: () => quick.open("wallet") },
    { done: db.txns.some((t) => t.kind === "despesa"), label: "Regista o teu primeiro gasto", run: () => quick.open("txn", { txnPreset: { kind: "despesa" } }) },
    { done: !!db.settings.dailyNudge, label: "Lembrete à noite para não te esqueceres", run: () => void nudge(true) },
  ];
  const left = steps.filter((s) => !s.done).length;
  if (!left) return null;
  return (
    <section className="card p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="font-bold">
          Primeiros passos <span className="font-normal text-muted">· {3 - left}/3</span>
        </p>
        <button type="button" aria-label="Fechar primeiros passos" onClick={() => void mutate("settings.update", { stepsHidden: true }).catch(() => {})} className="grid size-8 place-items-center rounded-full text-muted hover:bg-black/5">
          <X className="size-4" />
        </button>
      </div>
      <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-[#ebe9e2]">
        <div className="h-full rounded-full bg-leaf transition-all" style={{ width: `${((3 - left) / 3) * 100}%` }} />
      </div>
      <ul className="grid gap-1">
        {steps.map((s) => (
          <li key={s.label}>
            <button type="button" disabled={s.done} onClick={s.run} className="flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left enabled:hover:bg-[#f4f3ee]">
              <span className={`grid size-6 shrink-0 place-items-center rounded-full ${s.done ? "bg-leaf text-white" : "border-2 border-line-strong"}`}>{s.done && <Check className="size-3.5" />}</span>
              <span className={`flex-1 font-semibold ${s.done ? "text-muted line-through" : ""}`}>{s.label}</span>
              {!s.done && <span className="text-sm font-bold text-forest">Fazer</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
