import { useCallback, useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from "motion/react";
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

const Blob = ({ className, color }: { className: string; color: string }) => (
  <motion.div
    className={`absolute rounded-full ${className}`}
    style={{ background: color }}
    initial={{ scale: 0 }}
    animate={{ scale: 1, borderRadius: ["50% 50% 50% 50%", "58% 42% 55% 45%", "45% 55% 42% 58%", "50% 50% 50% 50%"] }}
    transition={{ scale: { type: "spring", stiffness: 140, damping: 16 }, borderRadius: { duration: 7, repeat: Infinity, ease: "easeInOut" } }}
  />
);

function WalletChip({ logo, name, amount, className }: { logo: string; name: string; amount: string; className?: string }) {
  return (
    <div className={`flex w-52 items-center gap-3 rounded-[22px] bg-white p-3 shadow-[0_18px_40px_-18px_rgb(15_26_21/0.35)] ${className ?? ""}`}>
      <img src={logo} alt="" className="size-10 rounded-xl ring-1 ring-black/5" />
      <div className="min-w-0">
        <p className="text-xs font-semibold text-muted">{name}</p>
        <p className="text-lg font-bold tabular-nums">{amount}</p>
      </div>
    </div>
  );
}

const SLIDES: Slide[] = [
  {
    bg: "#e5f4c9",
    title: "O teu dinheiro, todo num só lugar",
    text: "M-Pesa, e-Mola, banco e dinheiro em mão. Vê quanto tens em cada carteira, num só ecrã.",
    art: (
      <>
        <Blob className="top-[12%] left-[14%] size-56" color="#d4ee9f" />
        <Float className="top-[16%] left-[8%]" delay={0.05} rotate={-4}>
          <WalletChip logo="/brands/mpesa.png" name="M-Pesa" amount="4 250 MT" />
        </Float>
        <Float className="top-[40%] right-[6%]" delay={0.18} amp={10} dur={4.6} rotate={3}>
          <WalletChip logo="/brands/emola.png" name="e-Mola" amount="1 300 MT" />
        </Float>
        <Float className="top-[64%] left-[14%]" delay={0.3} amp={6} dur={5} rotate={-2}>
          <WalletChip logo="/brands/bci.png" name="BCI" amount="18 900 MT" />
        </Float>
        <Float className="top-[8%] right-[12%]" delay={0.4} amp={12} dur={3.4}>
          <span className="grid size-14 place-items-center rounded-full bg-forest text-lime shadow-lg">
            <Coins className="size-7" />
          </span>
        </Float>
      </>
    ),
  },
  {
    bg: "#ffe2c7",
    title: "Regista em segundos, à tua maneira",
    text: "Escreve, fala ou preenche à mão. Tu decides cada campo e podes corrigir tudo quando quiseres.",
    art: (
      <>
        <Blob className="top-[18%] left-[20%] size-60" color="#ffd2a8" />
        <Float className="top-[18%] left-[10%] right-[10%]" delay={0.05} amp={6} dur={5}>
          <div className="mx-auto w-64 rounded-[26px] bg-white p-4 shadow-[0_22px_50px_-20px_rgb(15_26_21/0.4)]">
            <p className="text-xs font-bold tracking-wide text-muted uppercase">Nova despesa</p>
            <p className="mt-1 text-3xl font-bold tabular-nums">150 MT</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {["Transporte", "M-Pesa", "Hoje"].map((t, i) => (
                <motion.span
                  key={t}
                  className="rounded-full bg-[#f0eee8] px-3 py-1 text-sm font-semibold"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.5 + i * 0.12 }}
                >
                  {t}
                </motion.span>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-2 rounded-full bg-forest px-3 py-2 text-sm font-semibold text-white">
              <Check className="size-4 text-lime" /> Guardar
            </div>
          </div>
        </Float>
        <Float className="top-[76%] left-[4%]" delay={0.3} amp={8} dur={3.6}>
          <span className="flex items-center gap-2 rounded-full bg-white px-4 py-3 font-semibold shadow-lg">
            <Mic className="size-5 text-coral" /> "Gastei 150 de chapa"
          </span>
        </Float>
        <Float className="top-[60%] right-[4%]" delay={0.42} amp={8} dur={4.2}>
          <span className="grid size-14 place-items-center rounded-full bg-forest text-lime shadow-lg">
            <Pencil className="size-6" />
          </span>
        </Float>
      </>
    ),
  },
  {
    bg: "#e4def8",
    title: "Um assistente que faz as contas contigo",
    text: "Pergunta quanto gastaste ou pede para registar. Se mudares de ideias, um toque desfaz.",
    art: (
      <>
        <Blob className="top-[16%] left-[18%] size-64" color="#d3c9f4" />
        <Float className="top-[22%] left-1/2 -translate-x-1/2" delay={0.05} amp={10} dur={3.8}>
          <AiFace mood="happy" className="size-40 drop-shadow-[0_24px_30px_rgb(18_56_43/0.25)]" />
        </Float>
        <Float className="top-[12%] left-[8%]" delay={0.3} amp={7} dur={4.4} rotate={-3}>
          <span className="block rounded-[20px] rounded-bl-md bg-white px-4 py-2.5 text-sm font-semibold shadow-lg">Quanto gastei esta semana?</span>
        </Float>
        <Float className="top-[72%] right-[4%]" delay={0.45} amp={7} dur={4} rotate={2}>
          <span className="block max-w-56 rounded-[20px] rounded-br-md bg-forest px-4 py-2.5 text-sm font-semibold text-white shadow-lg">
            2 350 MT. A maior parte foi em <span className="text-lime">transporte</span>.
          </span>
        </Float>
        <Float className="top-[58%] left-[8%]" delay={0.55} amp={12} dur={3.2}>
          <span className="grid size-12 place-items-center rounded-full bg-lime text-forest shadow-lg">
            <Sparkles className="size-5" />
          </span>
        </Float>
      </>
    ),
  },
  {
    bg: "#fbdbe4",
    title: "Lembretes que chegam ao WhatsApp",
    text: "Recebes o aviso na hora certa e envias com um toque: cobranças, contas e o resumo do dia.",
    art: (
      <>
        <Blob className="top-[14%] left-[16%] size-64" color="#f7c6d4" />
        <Float className="top-[16%] left-[10%] right-[10%]" delay={0.05} amp={6} dur={4.8}>
          <div className="mx-auto flex w-72 items-start gap-3 rounded-[24px] bg-white/95 p-3.5 shadow-[0_22px_50px_-20px_rgb(15_26_21/0.4)] backdrop-blur">
            <BrandMark size={38} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">Cobrar Ana · 08:00</p>
              <p className="text-sm text-muted">Prestação de 2 500 MT vence hoje</p>
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#25d366] px-3 py-1.5 text-xs font-bold text-white">
                <MessageCircle className="size-3.5" /> Enviar no WhatsApp
              </p>
            </div>
          </div>
        </Float>
        <Float className="top-[56%] right-[14%]" delay={0.3} amp={12} dur={3.2} rotate={8}>
          <span className="grid size-20 place-items-center rounded-full bg-forest text-lime shadow-xl">
            <Bell className="size-9" />
          </span>
        </Float>
        <Float className="top-[66%] left-[14%]" delay={0.45} amp={8} dur={4}>
          <span className="grid size-14 place-items-center rounded-full bg-[#25d366] text-white shadow-lg">
            <MessageCircle className="size-7" />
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
