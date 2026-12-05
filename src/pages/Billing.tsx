import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Bell, Check, ChevronRight, CreditCard, FileText, History, MessageCircle, Plus, Receipt, Sparkles, X, Zap } from "../components/fa.tsx";
import { BrandMark } from "../components/brand.tsx";
import { Sheet } from "../components/ui.tsx";

/*
 * A minha assinatura: clean fintech layout (one plan card, a few actions, a settings list).
 * Payments are not switched on yet: everything is shown, the pay actions explain it comes soon.
 */

const PRICE = 250;
const INCLUDED = ["Carteiras", "Assistente", "Voz", "Lembretes", "WhatsApp", "Empréstimos", "Relatórios", "Equipa"];
const FAQ = [
  { q: "Quando começo a pagar?", a: "Ainda não. Os pagamentos estão a ser preparados. Até lá tens todas as funções, sem custo." },
  { q: "Como vou pagar?", a: "Por M-Pesa, e-Mola ou cartão, aqui na app. Avisamos antes de qualquer cobrança." },
  { q: "Posso cancelar?", a: "Sim, quando quiseres. Pagas mês a mês, sem fidelização." },
  { q: "E os meus dados se parar?", a: "Ficam guardados e são teus. Podes exportar uma cópia quando quiseres." },
];
const METHODS = [
  { id: "mpesa", name: "M-Pesa", logo: "/brands/mpesa.png" },
  { id: "emola", name: "e-Mola", logo: "/brands/emola.png" },
  { id: "card", name: "Cartão", logo: "" },
];

const rise = (i: number) => ({ initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.04 * i, type: "spring" as const, stiffness: 320, damping: 30 } });

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={`relative h-8 w-[3.3rem] shrink-0 rounded-full transition-colors duration-300 ${on ? "bg-leaf" : "bg-[#e3e1da]"}`}>
      <motion.span className="absolute top-1 left-1 size-6 rounded-full bg-white shadow" animate={{ x: on ? 21 : 0 }} transition={{ type: "spring", stiffness: 600, damping: 32 }} />
    </button>
  );
}

function Row({ icon, label, right, onClick }: { icon: ReactNode; label: string; right?: ReactNode; onClick?: () => void }) {
  const inner = (
    <>
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#f2f1ec] text-ink [&>svg]:size-[1.05rem]">{icon}</span>
      <span className="min-w-0 flex-1 text-left font-medium">{label}</span>
      {right ?? <ChevronRight className="size-4 text-muted" />}
    </>
  );
  return onClick ? (
    <motion.button type="button" whileTap={{ scale: 0.98 }} onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3">
      {inner}
    </motion.button>
  ) : (
    <div className="flex items-center gap-3 px-4 py-3">{inner}</div>
  );
}

const card = "rounded-[24px] bg-white";

export function Billing() {
  const nav = useNavigate();
  const [sheet, setSheet] = useState<null | "soon" | "methods" | "history" | "faq" | "receipts">(null);
  const [method, setMethod] = useState("mpesa");
  const [warn, setWarn] = useState(true);
  const [waReceipt, setWaReceipt] = useState(false);
  const [chips, setChips] = useState(INCLUDED);

  return (
    <div className="mx-auto max-w-md space-y-3 pb-6">
      <motion.header {...rise(0)} className="relative flex items-center justify-center py-1">
        <motion.button type="button" whileTap={{ scale: 0.9 }} onClick={() => nav(-1)} aria-label="Voltar" className="absolute left-0 grid size-11 place-items-center rounded-full bg-white shadow-sm">
          <ArrowLeft className="size-4" />
        </motion.button>
        <h1 className="text-lg font-bold">A minha assinatura</h1>
      </motion.header>

      {/* plan */}
      <motion.section {...rise(1)} className={`${card} flex items-center gap-4 p-4`}>
        <motion.span className="grid size-[4.5rem] shrink-0 place-items-center rounded-[20px] bg-forest" whileTap={{ scale: 0.94, rotate: 4 }}>
          <BrandMark size={46} />
        </motion.span>
        <div className="min-w-0">
          <p className="text-lg font-bold">OurCoin Completo</p>
          <p className="flex items-baseline gap-1">
            <span className="rounded-md bg-lime px-1.5 text-2xl font-black tracking-tight tabular-nums">{PRICE} MT</span>
            <span className="text-muted">/ mês</span>
          </p>
          <p className="mt-0.5 text-sm text-muted">Todas as funções, o mês inteiro</p>
        </div>
      </motion.section>

      {/* status */}
      <motion.button {...rise(2)} type="button" whileTap={{ scale: 0.98 }} onClick={() => setSheet("soon")} className={`${card} flex w-full items-center gap-3 px-4 py-3.5`}>
        <span className="grid size-10 place-items-center rounded-full bg-[#f2f1ec]">
          <Sparkles className="size-[1.05rem]" />
        </span>
        <span className="font-medium">Fase de testes</span>
        <span className="rounded-full bg-lime px-2.5 py-0.5 text-sm font-bold">Grátis</span>
        <ChevronRight className="ml-auto size-4 text-muted" />
      </motion.button>

      <motion.p {...rise(3)} className="py-1 text-center text-sm text-muted">
        Próxima cobrança — ainda não ativa
      </motion.p>

      {/* actions */}
      <motion.div {...rise(4)} className="grid grid-cols-2 gap-3">
        <motion.button type="button" whileTap={{ scale: 0.96 }} onClick={() => setSheet("soon")} className={`${card} flex items-center gap-3 p-4 text-left`}>
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-forest text-lime">
            <Zap className="size-[1.05rem]" />
          </span>
          <span className="text-sm leading-tight font-semibold">Ativar pagamento</span>
        </motion.button>
        <motion.button type="button" whileTap={{ scale: 0.96 }} onClick={() => setSheet("methods")} className={`${card} flex items-center gap-3 p-4 text-left`}>
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#f2f1ec]">
            <CreditCard className="size-[1.05rem]" />
          </span>
          <span className="text-sm leading-tight font-semibold">Método de pagamento</span>
        </motion.button>
      </motion.div>

      {/* included */}
      <motion.section {...rise(5)} className={`${card} p-4`}>
        <div className="flex items-center justify-between">
          <p className="font-medium">Incluído no plano</p>
          <motion.button type="button" whileTap={{ scale: 0.85, rotate: 90 }} onClick={() => setChips(INCLUDED)} aria-label="Mostrar tudo" className="grid size-9 place-items-center rounded-full bg-[#f2f1ec]">
            <Plus className="size-4" />
          </motion.button>
        </div>
        <motion.div layout className="mt-3 flex flex-wrap gap-2">
          <AnimatePresence initial={false}>
            {chips.map((c) => (
              <motion.span key={c} layout initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} className="flex items-center gap-1.5 rounded-full bg-[#f2f1ec] py-1.5 pr-2 pl-3.5 text-sm font-medium">
                <Check className="size-3 text-leaf" />
                {c}
                <button type="button" aria-label={`Esconder ${c}`} onClick={() => setChips((x) => x.filter((y) => y !== c))} className="grid size-5 place-items-center rounded-full text-muted">
                  <X className="size-3" />
                </button>
              </motion.span>
            ))}
          </AnimatePresence>
        </motion.div>
      </motion.section>

      {/* settings */}
      <motion.section {...rise(6)} className={`${card} py-1`}>
        <Row icon={<Bell />} label="Avisar antes de cobrar" right={<Toggle on={warn} onChange={setWarn} label="Avisar antes de cobrar" />} />
        <Row icon={<MessageCircle />} label="Recibo no WhatsApp" right={<Toggle on={waReceipt} onChange={setWaReceipt} label="Recibo no WhatsApp" />} />
        <Row icon={<Receipt />} label="Recibos" onClick={() => setSheet("receipts")} />
        <Row icon={<History />} label="Histórico de pagamentos" onClick={() => setSheet("history")} />
        <Row icon={<FileText />} label="Perguntas frequentes" onClick={() => setSheet("faq")} />
      </motion.section>

      <Sheet open={sheet === "soon"} onClose={() => setSheet(null)} title="Pagamentos em breve">
        <p className="text-muted">Ainda não é possível pagar. Até lá, todas as funções estão abertas para ti, sem custo. Vamos avisar-te antes de qualquer cobrança de {PRICE} MT por mês.</p>
        <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={() => setSheet(null)} className="mt-5 w-full rounded-full bg-forest py-3.5 font-bold text-white">
          Entendi
        </motion.button>
      </Sheet>

      <Sheet open={sheet === "methods"} onClose={() => setSheet(null)} title="Método de pagamento">
        <div className="space-y-2">
          {METHODS.map((m) => (
            <motion.button key={m.id} type="button" whileTap={{ scale: 0.98 }} onClick={() => setMethod(m.id)} className="relative flex w-full items-center gap-3 rounded-[18px] px-3 py-3 text-left">
              {method === m.id && <motion.span layoutId="pay-method" className="absolute inset-0 rounded-[18px] bg-lime-soft" transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
              {m.logo ? (
                <img src={m.logo} alt="" className="relative size-10 rounded-xl ring-1 ring-black/5" />
              ) : (
                <span className="relative grid size-10 place-items-center rounded-xl bg-forest text-lime">
                  <CreditCard className="size-5" />
                </span>
              )}
              <span className="relative flex-1 font-semibold">{m.name}</span>
              {method === m.id && (
                <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="relative grid size-7 place-items-center rounded-full bg-forest text-lime">
                  <Check className="size-3.5" />
                </motion.span>
              )}
            </motion.button>
          ))}
        </div>
        <p className="mt-3 text-center text-sm text-muted">Fica como preferido. Ativamos em breve.</p>
      </Sheet>

      <Sheet open={sheet === "history" || sheet === "receipts"} onClose={() => setSheet(null)} title={sheet === "receipts" ? "Recibos" : "Histórico de pagamentos"}>
        <div className="py-6 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-[#f2f1ec]">{sheet === "receipts" ? <Receipt className="size-6" /> : <History className="size-6" />}</span>
          <p className="mt-3 font-semibold">Ainda não há pagamentos</p>
          <p className="text-sm text-muted">Aparecem aqui quando os pagamentos forem ativados.</p>
        </div>
      </Sheet>

      <Sheet open={sheet === "faq"} onClose={() => setSheet(null)} title="Perguntas frequentes">
        <div className="space-y-4">
          {FAQ.map((f) => (
            <div key={f.q}>
              <p className="font-semibold">{f.q}</p>
              <p className="text-sm text-muted">{f.a}</p>
            </div>
          ))}
        </div>
      </Sheet>
    </div>
  );
}
