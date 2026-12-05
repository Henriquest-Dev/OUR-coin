import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AnimatePresence, animate, motion, useReducedMotion, type PanInfo } from "motion/react";
import { ArrowRight, Bell, Check, Coins, MessageCircle, Mic, Pencil, Sparkles } from "../components/fa.tsx";
import { AiFace } from "../components/AiFace.tsx";
import { BrandMark, Wordmark } from "../components/brand.tsx";

/*
 * Intro sliders: full-colour pastel screens, a big illustration that floats, bold title,
 * "Saltar" on the left and a round "seguinte" button with a progress ring on the right. Swipe works too.
 */

const SEEN = "ourcoin.intro.v1";
export const introSeen = () => {
  try {
    return localStorage.getItem(SEEN) === "1";
  } catch {
    return true;
  }
};
const markSeen = () => {
  try {
    localStorage.setItem(SEEN, "1");
  } catch {
    /* private mode */
  }
};

interface Slide {
  bg: string;
  title: string;
  text: string;
  art: ReactNode;
}

/* ── stage and floating pieces ── */

/** Every scene is drawn on a 340×340 stage, then scaled to the free space: same layout on every phone, nothing overlaps. */
const STAGE = 340;
function Stage({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      // layout size (not the on-screen box, which grows while the slide swings in)
      setK(Math.max(0.42, Math.min(el.clientWidth, el.clientHeight, 420) / STAGE));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className="absolute inset-0">
      <div className="absolute top-1/2 left-1/2" style={{ width: STAGE, height: STAGE, transform: `translate(-50%, -50%) scale(${k})` }}>
        {children}
      </div>
    </div>
  );
}

function Float({ children, style, delay = 0, amp = 7, dur = 4, rotate = 0, from = 24 }: { children: ReactNode; style: CSSProperties; delay?: number; amp?: number; dur?: number; rotate?: number; from?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div className="absolute" style={style} initial={{ opacity: 0, scale: 0.7, y: from }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ delay: 0.1 + delay, type: "spring", stiffness: 260, damping: 20 }}>
      <motion.div animate={reduce ? undefined : { y: [0, -amp, 0], rotate: [rotate, rotate + 2, rotate] }} transition={{ duration: dur, repeat: Infinity, ease: "easeInOut", delay: delay + 0.5 }}>
        {children}
      </motion.div>
    </motion.div>
  );
}

const Blob = ({ color }: { color: string }) => (
  <motion.div
    className="absolute top-[50px] left-[50px] size-[240px]"
    style={{ background: color }}
    initial={{ scale: 0, borderRadius: "50%" }}
    animate={{ scale: 1, borderRadius: ["50% 50% 50% 50%", "58% 42% 55% 45%", "45% 55% 42% 58%", "50% 50% 50% 50%"] }}
    transition={{ scale: { type: "spring", stiffness: 140, damping: 16 }, borderRadius: { duration: 7, repeat: Infinity, ease: "easeInOut" } }}
  />
);

/** after `ms`, true (for little "it happened" moments) */
function useAfter(ms: number) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setOn(true), ms);
    return () => window.clearTimeout(t);
  }, [ms]);
  return on;
}

const mt = (n: number) => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} MT`;

/** a number that counts up to `to` */
function Count({ to, delay = 0, dur = 1 }: { to: number; delay?: number; dur?: number }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const c = animate(0, to, { duration: dur, delay, ease: [0.2, 0.8, 0.2, 1], onUpdate: (x) => setV(Math.round(x)) });
    return () => c.stop();
  }, [to, delay, dur]);
  return <span className="tabular-nums">{mt(v)}</span>;
}

/** text that types itself */
function Typed({ text, delay = 0, speed = 45 }: { text: string; delay?: number; speed?: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let i = 0;
    let t = window.setTimeout(function tick() {
      setN(++i);
      if (i < text.length) t = window.setTimeout(tick, speed + Math.random() * speed * 0.8);
    }, delay * 1000);
    return () => window.clearTimeout(t);
  }, [text, delay, speed]);
  return (
    <span className="inline-grid">
      <span className="invisible [grid-area:1/1]">{text}</span>
      <span className="[grid-area:1/1]">
        {text.slice(0, n)}
        {n < text.length && <span className="ml-px inline-block h-[1em] w-[2px] translate-y-[2px] animate-pulse bg-current" />}
      </span>
    </span>
  );
}

const shadow = "shadow-[0_18px_40px_-18px_rgb(15_26_21/0.4)]";

function WalletChip({ logo, name, amount, delay }: { logo: string; name: string; amount: number; delay: number }) {
  return (
    <div className={`flex w-[200px] items-center gap-3 rounded-[22px] bg-white p-3 ${shadow}`}>
      <img src={logo} alt="" className="size-10 rounded-xl ring-1 ring-black/5" />
      <div className="min-w-0">
        <p className="text-xs font-semibold text-muted">{name}</p>
        <p className="text-lg font-bold">
          <Count to={amount} delay={delay} />
        </p>
      </div>
    </div>
  );
}

/* ── the four scenes ── */

function SceneWallets() {
  return (
    <>
      <Blob color="#d4ee9f" />
      <Float style={{ top: 4, left: 20 }} amp={4} dur={5}>
        <div className={`w-[300px] rounded-[24px] bg-forest px-5 py-4 text-white ${shadow}`}>
          <p className="text-xs font-semibold text-lime">Saldo total</p>
          <p className="text-[28px] leading-tight font-bold">
            <Count to={24450} delay={0.9} dur={1.4} />
          </p>
          <p className="mt-1 text-xs text-white/60">3 carteiras · atualizado agora</p>
        </div>
      </Float>
      <Float style={{ top: 118, left: 8 }} delay={0.2} rotate={-3}>
        <WalletChip logo="/brands/mpesa.png" name="M-Pesa" amount={4250} delay={0.4} />
      </Float>
      <Float style={{ top: 186, right: 6 }} delay={0.35} amp={9} dur={4.6} rotate={3}>
        <WalletChip logo="/brands/emola.png" name="e-Mola" amount={1300} delay={0.55} />
      </Float>
      <Float style={{ top: 256, left: 22 }} delay={0.5} amp={6} dur={5} rotate={-2}>
        <WalletChip logo="/brands/bci.png" name="BCI" amount={18900} delay={0.7} />
      </Float>
      <Float style={{ top: 268, right: 26 }} delay={0.65} amp={10} dur={3.4}>
        <span className="grid size-14 place-items-center rounded-full bg-lime text-forest shadow-lg">
          <Coins className="size-7" />
        </span>
      </Float>
    </>
  );
}

function SceneRecord() {
  const heard = useAfter(1500);
  const saved = useAfter(3000);
  const reduce = useReducedMotion();
  return (
    <>
      <Blob color="#ffd2a8" />
      <Float style={{ top: 6, left: 14 }} amp={4}>
        <span className={`flex items-center gap-2 rounded-full rounded-bl-md bg-white py-2.5 pr-4 pl-2.5 font-semibold ${shadow}`}>
          <motion.span className="grid size-8 place-items-center rounded-full bg-coral text-white" animate={reduce || heard ? { scale: 1 } : { scale: [1, 1.15, 1] }} transition={{ duration: 0.8, repeat: heard ? 0 : Infinity }}>
            <Mic className="size-4" />
          </motion.span>
          <Typed text="Gastei 150 de chapa" delay={0.4} />
        </span>
      </Float>
      <Float style={{ top: 14, right: 14 }} delay={0.3} amp={9} dur={3.6}>
        <span className="grid size-12 place-items-center rounded-full bg-forest text-lime shadow-lg">
          <Pencil className="size-5" />
        </span>
      </Float>
      <Float style={{ top: 70, left: 38 }} delay={0.15} amp={5} dur={5}>
        <div className={`w-[264px] rounded-[26px] bg-white p-4 ${shadow}`}>
          <p className="text-xs font-bold tracking-wide text-muted uppercase">Nova despesa</p>
          <p className="mt-1 text-3xl font-bold">{heard ? <Count to={150} dur={0.5} /> : <span className="text-ink/25">0 MT</span>}</p>
          <div className="mt-3 flex h-[28px] gap-1.5">
            {heard &&
              ["Transporte", "M-Pesa", "Hoje"].map((t, i) => (
                <motion.span key={t} className="rounded-full bg-[#f0eee8] px-2.5 py-1 text-[13px] font-semibold whitespace-nowrap" initial={{ opacity: 0, y: 8, scale: 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 0.3 + i * 0.15, type: "spring", stiffness: 400, damping: 20 }}>
                  {t}
                </motion.span>
              ))}
          </div>
          <motion.div className="mt-3 flex items-center justify-center gap-2 rounded-full py-2.5 text-sm font-bold" initial={false} animate={{ backgroundColor: saved ? "#1a8050" : "#12382b", scale: saved ? [1, 0.94, 1] : 1 }} transition={{ duration: 0.35 }}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={saved ? "y" : "n"} className="flex items-center gap-2 text-white" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
                <Check className="size-4 text-lime" /> {saved ? "Guardado" : "Guardar"}
              </motion.span>
            </AnimatePresence>
          </motion.div>
        </div>
      </Float>
      {saved && (
        <Float style={{ top: 280, left: 62 }} amp={4} from={14}>
          <span className={`flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold ${shadow}`}>
            <img src="/brands/mpesa.png" alt="" className="size-5 rounded-md" /> M-Pesa agora: <b>{mt(4100)}</b>
          </span>
        </Float>
      )}
    </>
  );
}

function SceneAssistant() {
  const talking = useAfter(1400);
  const done = useAfter(3600);
  return (
    <>
      <Blob color="#d3c9f4" />
      <Float style={{ top: 8, left: 14 }} amp={5} rotate={-2}>
        <span className={`block rounded-[20px] rounded-bl-md bg-white px-4 py-2.5 text-sm font-semibold ${shadow}`}>Quanto gastei esta semana?</span>
      </Float>
      <Float style={{ top: 70, left: 106 }} delay={0.2} amp={9} dur={3.8}>
        <AiFace mood={done ? "happy" : talking ? "talking" : "thinking"} className="size-32 drop-shadow-[0_24px_30px_rgb(18_56_43/0.25)]" />
      </Float>
      <Float style={{ top: 196, left: 28 }} delay={0.5} amp={11} dur={3.2}>
        <span className="grid size-11 place-items-center rounded-full bg-lime text-forest shadow-lg">
          <Sparkles className="size-5" />
        </span>
      </Float>
      {talking && (
        <Float style={{ top: 226, right: 12 }} amp={6} dur={4} from={16}>
          <div className={`w-[236px] rounded-[20px] rounded-br-md bg-forest px-4 py-3 text-sm font-semibold text-white ${shadow}`}>
            <Typed text="2 350 MT. A maior parte foi em transporte." speed={32} />
            {done && (
              <motion.div className="mt-2 flex h-7 items-end gap-1" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                {[40, 70, 30, 100, 55, 35, 60].map((h, i) => (
                  <motion.span key={i} className={`flex-1 rounded-t-[3px] ${i === 3 ? "bg-lime" : "bg-white/25"}`} initial={{ height: 0 }} animate={{ height: `${h}%` }} transition={{ delay: i * 0.05, type: "spring", stiffness: 260, damping: 18 }} />
                ))}
              </motion.div>
            )}
          </div>
        </Float>
      )}
    </>
  );
}

function SceneReminders() {
  const sent = useAfter(2300);
  const reduce = useReducedMotion();
  return (
    <>
      <Blob color="#f7c6d4" />
      <Float style={{ top: 6, left: 22 }} amp={4} dur={4.8} from={-40}>
        <div className={`flex w-[296px] items-start gap-3 rounded-[24px] bg-white/95 p-3.5 backdrop-blur ${shadow}`}>
          <BrandMark size={38} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">Cobrar Ana · 08:00</p>
            <p className="text-sm text-muted">Prestação de 2 500 MT vence hoje</p>
            <motion.p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#25d366] px-3 py-1.5 text-xs font-bold text-white" animate={reduce ? undefined : { scale: [1, 1, 0.9, 1] }} transition={{ duration: 0.5, delay: 1.7, times: [0, 0.4, 0.7, 1] }}>
              {sent ? <Check className="size-3.5" /> : <MessageCircle className="size-3.5" />} {sent ? "Enviado" : "Enviar no WhatsApp"}
            </motion.p>
          </div>
        </div>
      </Float>
      {sent && (
        <Float style={{ top: 152, right: 16 }} amp={5} dur={4.4} from={16}>
          <div className={`w-[228px] rounded-[18px] rounded-tr-md bg-[#dcf8c6] px-3.5 py-2.5 text-sm leading-snug ${shadow}`}>
            Olá Ana, lembrete da prestação de 2&nbsp;500&nbsp;MT de hoje. Obrigado!
            <span className="mt-0.5 flex justify-end text-[11px] text-ink/50">
              08:00 <Check className="ml-1 size-3 text-[#34b7f1]" />
              <Check className="-ml-1.5 size-3 text-[#34b7f1]" />
            </span>
          </div>
        </Float>
      )}
      <Float style={{ top: 238, left: 34 }} delay={0.3} amp={12} dur={3.2} rotate={8}>
        <motion.span className="grid size-20 place-items-center rounded-full bg-forest text-lime shadow-xl" animate={reduce ? undefined : { rotate: [0, -14, 12, -8, 5, 0] }} transition={{ duration: 0.9, delay: 0.6, repeat: Infinity, repeatDelay: 2.2 }}>
          <Bell className="size-9" />
        </motion.span>
      </Float>
      <Float style={{ top: 262, right: 54 }} delay={0.45} amp={8} dur={4}>
        <span className="grid size-14 place-items-center rounded-full bg-[#25d366] text-white shadow-lg">
          <MessageCircle className="size-7" />
        </span>
      </Float>
    </>
  );
}

const SLIDES: Slide[] = [
  {
    bg: "#e5f4c9",
    title: "O teu dinheiro, todo num só lugar",
    text: "M-Pesa, e-Mola, banco e dinheiro em mão. Vê quanto tens em cada carteira, num só ecrã.",
    art: <SceneWallets />,
  },
  {
    bg: "#ffe2c7",
    title: "Regista em segundos, à tua maneira",
    text: "Escreve, fala ou preenche à mão. Tu decides cada campo e podes corrigir tudo quando quiseres.",
    art: <SceneRecord />,
  },
  {
    bg: "#e4def8",
    title: "Um assistente que faz as contas contigo",
    text: "Pergunta quanto gastaste ou pede para registar. Se mudares de ideias, um toque desfaz.",
    art: <SceneAssistant />,
  },
  {
    bg: "#fbdbe4",
    title: "Lembretes que chegam ao WhatsApp",
    text: "Recebes o aviso na hora certa e envias com um toque: cobranças, contas e o resumo do dia.",
    art: <SceneReminders />,
  },
];

/** Round "next" button with a ring that fills as you go. */
function NextButton({ step, total, onClick, last }: { step: number; total: number; onClick: () => void; last: boolean }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-label={last ? "Começar" : "Seguinte"}
      className="relative grid place-items-center"
      layout
      whileTap={{ scale: 0.92 }}
      transition={{ type: "spring", stiffness: 400, damping: 28 }}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {last ? (
          <motion.span
            key="go"
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.6 }}
            className="flex h-16 items-center gap-2 rounded-full bg-forest px-7 text-lg font-bold text-white shadow-[0_14px_30px_-12px_rgb(15_26_21/0.6)]"
          >
            Começar <ArrowRight className="size-5 text-lime" />
          </motion.span>
        ) : (
          <motion.span key="next" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} className="relative grid size-[72px] place-items-center">
            <svg viewBox="0 0 72 72" className="absolute inset-0 -rotate-90">
              <circle cx="36" cy="36" r={r} fill="none" stroke="rgb(15 26 21 / 0.12)" strokeWidth="3" />
              <motion.circle cx="36" cy="36" r={r} fill="none" stroke="var(--color-forest)" strokeWidth="3" strokeLinecap="round" strokeDasharray={c} animate={{ strokeDashoffset: c * (1 - (step + 1) / total) }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
            </svg>
            <span className="grid size-[54px] place-items-center rounded-full bg-forest text-white shadow-[0_12px_26px_-10px_rgb(15_26_21/0.6)]">
              <ArrowRight className="size-5" />
            </span>
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

export function Onboarding({ onDone }: { onDone: () => void }) {
  const [[step, dir], setStep] = useState<[number, number]>([0, 1]);
  const s = SLIDES[step];
  const last = step === SLIDES.length - 1;
  const finish = useCallback(() => {
    markSeen();
    onDone();
  }, [onDone]);
  const go = useCallback((d: number) => setStep(([i]) => [Math.min(SLIDES.length - 1, Math.max(0, i + d)), d]), []);
  const next = () => (last ? finish() : go(1));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -60 || info.velocity.x < -400) go(1);
    else if (info.offset.x > 60 || info.velocity.x > 400) go(-1);
  };

  return (
    <motion.div className="fixed inset-0 z-50 overflow-hidden" animate={{ backgroundColor: s.bg }} initial={{ backgroundColor: SLIDES[0].bg }} transition={{ duration: 0.6, ease: "easeInOut" }}>
      <div className="mx-auto flex h-full max-w-md flex-col px-6 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-lg">
            <BrandMark size={32} />
            <Wordmark />
          </span>
          <span className="text-sm font-semibold text-ink/50 tabular-nums">
            {step + 1}/{SLIDES.length}
          </span>
        </div>

        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.div
            key={step}
            custom={dir}
            className="flex min-h-0 flex-1 cursor-grab touch-pan-y flex-col active:cursor-grabbing"
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.5}
            onDragEnd={onDragEnd}
            variants={{
              in: (d: number) => ({ x: d * 260, opacity: 0, rotate: d * 4 }),
              center: { x: 0, opacity: 1, rotate: 0 },
              out: (d: number) => ({ x: d * -260, opacity: 0, rotate: d * -4 }),
            }}
            initial="in"
            animate="center"
            exit="out"
            transition={{ type: "spring", stiffness: 260, damping: 30 }}
          >
            <div className="pointer-events-none relative min-h-0 flex-1 select-none">
              <Stage>{s.art}</Stage>
            </div>
            <div className="pt-2">
              <motion.h1
                className="text-[2.1rem] leading-[1.08] font-bold tracking-tight text-ink [@media(max-height:720px)]:text-[1.6rem]"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.12, type: "spring", stiffness: 220, damping: 24 }}
              >
                {s.title}
              </motion.h1>
              <motion.p className="mt-3 text-[1.02rem] leading-relaxed text-ink/65 [@media(max-height:720px)]:mt-1.5 [@media(max-height:720px)]:text-[0.9rem] [@media(max-height:720px)]:leading-snug" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.22 }}>
                {s.text}
              </motion.p>
            </div>
          </motion.div>
        </AnimatePresence>

        <div className="mt-6 flex items-center justify-between gap-4">
          {last ? (
            <button type="button" onClick={() => go(-1)} className="h-12 rounded-full px-1 font-semibold text-ink/60">
              Voltar
            </button>
          ) : (
            <button type="button" onClick={finish} className="h-12 rounded-full px-1 font-semibold text-ink/60">
              Saltar
            </button>
          )}
          <div className="flex gap-1.5" aria-hidden>
            {SLIDES.map((_, i) => (
              <motion.span key={i} className="h-2 rounded-full bg-ink" animate={{ width: i === step ? 22 : 8, opacity: i === step ? 0.9 : 0.2 }} transition={{ type: "spring", stiffness: 300, damping: 26 }} />
            ))}
          </div>
          <NextButton step={step} total={SLIDES.length} onClick={next} last={last} />
        </div>
      </div>
    </motion.div>
  );
}
