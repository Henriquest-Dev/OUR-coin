import { useCallback, useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from "motion/react";
import { ArrowRight, MessageCircle, Mic } from "../components/fa.tsx";
import { AiFace } from "../components/AiFace.tsx";
import { ArtAssistant, ArtRecord, ArtReminders, ArtWallets } from "../components/Illustrations.tsx";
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

/* ── floating pieces ── */

function Float({ children, className = "", delay = 0, amp = 8, dur = 4, rotate = 0 }: { children: ReactNode; className?: string; delay?: number; amp?: number; dur?: number; rotate?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={`absolute ${className}`}
      initial={{ opacity: 0, scale: 0.6, y: 30 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ delay: 0.12 + delay, type: "spring", stiffness: 260, damping: 20 }}
    >
      <motion.div animate={reduce ? undefined : { y: [0, -amp, 0], rotate: [rotate, rotate + 3, rotate] }} transition={{ duration: dur, repeat: Infinity, ease: "easeInOut", delay }}>
        {children}
      </motion.div>
    </motion.div>
  );
}

/** the illustration, popping in, centred in the free space */
function Scene({ children }: { children: ReactNode }) {
  return (
    <motion.div className="absolute inset-0 mx-auto flex max-w-[380px] items-center justify-center" initial={{ scale: 0.85, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 200, damping: 20, delay: 0.05 }}>
      <div className="aspect-square h-full max-h-full w-auto max-w-full">{children}</div>
    </motion.div>
  );
}

const SLIDES: Slide[] = [
  {
    bg: "#fbd3e3",
    title: "O teu dinheiro, todo num só lugar",
    text: "M-Pesa, e-Mola, banco e dinheiro em mão. Vê quanto tens em cada carteira, num só ecrã.",
    art: (
      <>
        <Scene>
          <ArtWallets />
        </Scene>
      </>
    ),
  },
  {
    bg: "#ffdcb5",
    title: "Regista em segundos, à tua maneira",
    text: "Escreve, fala ou preenche à mão. Tu decides cada campo e podes corrigir tudo quando quiseres.",
    art: (
      <>
        <Scene>
          <ArtRecord />
        </Scene>
        <Float className="bottom-[4%] left-0" delay={0.5} amp={6} dur={3.8}>
          <span className="flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-semibold shadow-lg">
            <Mic className="size-4 text-coral" /> "Gastei 150 de chapa"
          </span>
        </Float>
      </>
    ),
  },
  {
    bg: "#e2dcfa",
    title: "Um assistente que faz as contas contigo",
    text: "Pede e ele faz: regista, cria e analisa. Se mudares de ideias, um toque desfaz.",
    art: (
      <>
        <Scene>
          <ArtAssistant />
        </Scene>
        <Float className="top-[16%] right-[6%]" delay={0.3} amp={10} dur={3.6}>
          <AiFace mood="happy" className="size-28 drop-shadow-[0_20px_24px_rgb(18_56_43/0.25)]" />
        </Float>
        <Float className="top-[2%] left-0" delay={0.6} amp={6} dur={4.2} rotate={-2}>
          <span className="block rounded-[18px] rounded-bl-md bg-white px-3.5 py-2 text-sm font-semibold shadow-lg">Quanto gastei esta semana?</span>
        </Float>
      </>
    ),
  },
  {
    bg: "#d7f0c6",
    title: "Lembretes que chegam ao WhatsApp",
    text: "Recebes o aviso na hora certa e envias com um toque: cobranças, contas e o resumo do dia.",
    art: (
      <>
        <Scene>
          <ArtReminders />
        </Scene>
        <Float className="bottom-[2%] right-0" delay={0.5} amp={6} dur={4.6}>
          <span className="flex items-center gap-2 rounded-full bg-[#25d366] px-4 py-2.5 text-sm font-bold text-white shadow-lg">
            <MessageCircle className="size-4" /> Enviar no WhatsApp
          </span>
        </Float>
      </>
    ),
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
            <div className="pointer-events-none relative min-h-0 flex-1 select-none">{s.art}</div>
            <div className="pt-2">
              <motion.h1
                className="text-[2.1rem] leading-[1.08] font-bold tracking-tight text-ink"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.12, type: "spring", stiffness: 220, damping: 24 }}
              >
                {s.title}
              </motion.h1>
              <motion.p className="mt-3 text-[1.02rem] leading-relaxed text-ink/65" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.22 }}>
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
