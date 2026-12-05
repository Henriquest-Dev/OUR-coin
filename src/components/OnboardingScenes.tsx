import { useEffect, useState, type ReactNode } from "react";
import { animate, motion, useReducedMotion } from "motion/react";
import { AiFace, type AiMood } from "./AiFace.tsx";
import { Banknote, BellRing, Bus, Check, Landmark, MessageCircle, Mic, TrendingDown } from "./fa.tsx";

/*
 * Onboarding scenes made from the drawn characters (public/characters, cleaned and vectorised from the
 * asset pack) plus small UI props that pop in one after another. Everything sits in a square box and is
 * placed in percentages, so it scales with the screen.
 */

type Who = "ana" | "tomas" | "lucia" | "helder";
type View = "frente" | "34" | "perfil";

/** a character: drops in, then breathes and sways a little (from the feet, like a real stance) */
function Person({ who, view = "frente", className = "", flip = false, delay = 0 }: { who: Who; view?: View; className?: string; flip?: boolean; delay?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={`absolute bottom-0 h-[92%] ${className}`}
      initial={{ opacity: 0, y: 40, scale: 0.92 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay, type: "spring", stiffness: 170, damping: 18 }}
      style={{ transformOrigin: "50% 100%" }}
    >
      {/* soft floor shadow */}
      <motion.span
        className="absolute bottom-[-1.5%] left-1/2 h-[4%] w-[120%] -translate-x-1/2 rounded-[50%] bg-ink/10 blur-[2px]"
        animate={reduce ? undefined : { scaleX: [1, 0.94, 1] }}
        transition={{
          duration: 3.4,
          repeat: Infinity,
          ease: "easeInOut",
          delay,
        }}
      />
      <motion.img
        src={`/characters/${who}_${view}.svg`}
        alt=""
        draggable={false}
        className="relative h-full w-auto max-w-none"
        style={{ transformOrigin: "50% 100%", scaleX: flip ? -1 : 1 }}
        animate={reduce ? undefined : { scaleY: [1, 1.012, 1], rotate: [0, flip ? -1.2 : 1.2, 0] }}
        transition={{
          duration: 3.4,
          repeat: Infinity,
          ease: "easeInOut",
          delay,
        }}
      />
    </motion.div>
  );
}

/** a prop that pops in at `delay`, then floats */
function Pop({ children, className = "", delay = 0, amp = 6, dur = 4, rotate = 0 }: { children: ReactNode; className?: string; delay?: number; amp?: number; dur?: number; rotate?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={`absolute ${className}`}
      initial={{ opacity: 0, scale: 0.5, y: 24, rotate: rotate - 8 }}
      animate={{ opacity: 1, scale: 1, y: 0, rotate }}
      transition={{ delay, type: "spring", stiffness: 260, damping: 18 }}
    >
      <motion.div
        animate={reduce ? undefined : { y: [0, -amp, 0] }}
        transition={{
          duration: dur,
          repeat: Infinity,
          ease: "easeInOut",
          delay: delay + 0.6,
        }}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

/** number that counts up once it appears */
function Count({ to, delay = 0, prefix = "" }: { to: number; delay?: number; prefix?: string }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const c = animate(0, to, {
      duration: 1.1,
      delay,
      ease: [0.2, 0.8, 0.2, 1],
      onUpdate: (x) => setV(Math.round(x)),
    });
    return () => c.stop();
  }, [to, delay]);
  return (
    <span className="tabular-nums">
      {prefix}
      {String(v).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0")}{"\u00a0"}MT
    </span>
  );
}

/** text that types itself */
function Typed({ text, delay = 0 }: { text: string; delay?: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let i = 0;
    let t = window.setTimeout(function tick() {
      setN(++i);
      if (i < text.length) t = window.setTimeout(tick, 45 + Math.random() * 40);
    }, delay * 1000);
    return () => window.clearTimeout(t);
  }, [text, delay]);
  return (
    <span>
      {text.slice(0, n)}
      <span className={n < text.length ? "opacity-60" : "opacity-0"}>|</span>
    </span>
  );
}

/** decorative coins and sparkles in the background */
function Confetti({ dots }: { dots: { x: number; y: number; s: number; c: string; d?: number }[] }) {
  const reduce = useReducedMotion();
  return (
    <>
      {dots.map((p, i) => (
        <motion.span
          key={i}
          className="absolute rounded-full"
          style={{
            left: `${p.x}%`,
            top: `${p.y}%`,
            width: `${p.s}%`,
            height: `${p.s}%`,
            background: p.c,
          }}
          initial={{ scale: 0 }}
          animate={reduce ? { scale: 1 } : { scale: 1, y: [0, -6, 0] }}
          transition={{
            scale: {
              delay: 0.3 + i * 0.07,
              type: "spring",
              stiffness: 300,
              damping: 15,
            },
            y: {
              duration: 3 + (i % 3),
              repeat: Infinity,
              ease: "easeInOut",
              delay: p.d ?? i * 0.3,
            },
          }}
        />
      ))}
    </>
  );
}

const card = "rounded-[18px] bg-white shadow-[0_14px_30px_-14px_rgb(15_26_21/0.35)]";

function WalletCard({ logo, icon, name, amount, delay, tint }: { logo?: string; icon?: ReactNode; name: string; amount: number; delay: number; tint: string }) {
  return (
    <div className={`${card} flex w-[10.5rem] items-center gap-2.5 p-2.5`}>
      {logo ? (
        <img src={logo} alt="" className="size-9 shrink-0 rounded-xl ring-1 ring-black/5" />
      ) : (
        <span className="grid size-9 shrink-0 place-items-center rounded-xl text-white" style={{ background: tint }}>
          {icon}
        </span>
      )}
      <span className="min-w-0 leading-tight">
        <span className="block text-[0.72rem] font-semibold text-ink/55">{name}</span>
        <span className="block text-[0.95rem] font-bold">
          <Count to={amount} delay={delay + 0.2} />
        </span>
      </span>
    </div>
  );
}

export function SceneWallets() {
  return (
    <div className="relative size-full">
      <Confetti
        dots={[
          { x: 6, y: 14, s: 4, c: "#c4f06a" },
          { x: 14, y: 6, s: 2.4, c: "#fff" },
          { x: 88, y: 4, s: 3, c: "#f49b8f" },
          { x: 4, y: 52, s: 2.6, c: "#fff" },
        ]}
      />
      <Person who="ana" className="left-[8%]" />
      <Pop className="top-[6%] right-0" delay={0.35} rotate={3}>
        <WalletCard logo="/brands/mpesa.png" name="M-Pesa" amount={12450} delay={0.35} tint="" />
      </Pop>
      <Pop className="top-[29%] right-[6%]" delay={0.55} rotate={-2} dur={4.6}>
        <WalletCard logo="/brands/emola.png" name="e-Mola" amount={3800} delay={0.55} tint="" />
      </Pop>
      <Pop className="top-[52%] right-[1%]" delay={0.75} rotate={2} dur={3.8}>
        <WalletCard icon={<Landmark className="size-4" />} name="Banco" amount={8900} delay={0.75} tint="#12382b" />
      </Pop>
      <Pop className="top-[75%] right-[9%]" delay={0.95} rotate={-3} dur={4.2}>
        <WalletCard icon={<Banknote className="size-4" />} name="Em mão" amount={2150} delay={0.95} tint="#1a8050" />
      </Pop>
    </div>
  );
}

export function SceneRecord() {
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setSaved(true), 2300);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div className="relative size-full">
      <Confetti
        dots={[
          { x: 90, y: 70, s: 4, c: "#fff" },
          { x: 80, y: 92, s: 2.6, c: "#c4f06a" },
          { x: 4, y: 8, s: 3, c: "#fff" },
        ]}
      />
      <Person who="tomas" view="34" className="left-[6%]" />
      <Pop className="top-[3%] right-0" delay={0.4} amp={4}>
        <div className={`${card} relative flex items-center gap-2 rounded-bl-md px-3.5 py-2.5 text-sm font-semibold`}>
          <motion.span className="grid size-7 shrink-0 place-items-center rounded-full bg-coral text-white" animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 0.9, repeat: Infinity }}>
            <Mic className="size-3.5" />
          </motion.span>
          <Typed text="Gastei 150 de chapa" delay={0.7} />
        </div>
      </Pop>
      <Pop className="top-[36%] right-[2%]" delay={1.7} amp={5} dur={4.4}>
        <div className={`${card} w-[11.5rem] p-3`}>
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sun-soft text-sun-dark">
              <Bus className="size-4" />
            </span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block text-sm font-bold">Chapa</span>
              <span className="block text-[0.72rem] text-ink/55">Transporte</span>
            </span>
            <span className="text-sm font-bold text-coral">−150</span>
          </div>
          <motion.div
            className="mt-2.5 flex items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-bold"
            initial={false}
            animate={{
              backgroundColor: saved ? "#e3f1e8" : "#f2f1ec",
              color: saved ? "#136640" : "#6b736e",
            }}
          >
            {saved ? (
              <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 18 }} className="flex items-center gap-1">
                <Check className="size-3" /> Registado
              </motion.span>
            ) : (
              "A registar…"
            )}
          </motion.div>
        </div>
      </Pop>
      <Pop className="bottom-[8%] right-[10%]" delay={2.5} amp={4} rotate={-3}>
        <span className={`${card} flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold`}>
          <TrendingDown className="size-3.5 text-leaf" /> Gastos de hoje: <Count to={650} delay={2.6} />
        </span>
      </Pop>
    </div>
  );
}

export function SceneAssistant() {
  const [mood, setMood] = useState<AiMood>("thinking");
  useEffect(() => {
    const a = window.setTimeout(() => setMood("talking"), 1700);
    const b = window.setTimeout(() => setMood("happy"), 3300);
    return () => (window.clearTimeout(a), window.clearTimeout(b));
  }, []);
  const bars = [38, 62, 30, 80, 48, 26, 54];
  return (
    <div className="relative size-full">
      <Confetti
        dots={[
          { x: 4, y: 40, s: 3, c: "#fff" },
          { x: 46, y: 4, s: 2.6, c: "#c4f06a" },
          { x: 94, y: 30, s: 2.4, c: "#fff" },
        ]}
      />
      <Person who="lucia" view="34" flip className="right-[4%]" />
      <Pop className="top-[1%] right-[2%]" delay={0.35} amp={4}>
        <span className={`${card} block rounded-br-md px-3.5 py-2 text-sm font-semibold`}>Quanto gastei esta semana?</span>
      </Pop>
      <Pop className="top-[18%] left-[4%]" delay={0.7} amp={9} dur={3.4}>
        <AiFace mood={mood} className="size-[6.5rem] drop-shadow-[0_16px_20px_rgb(18_56_43/0.28)]" />
      </Pop>
      <Pop className="top-[52%] left-0" delay={1.8} amp={5} dur={4.4}>
        <div className={`${card} w-[11rem] rounded-tl-md p-3`}>
          <p className="text-[0.72rem] font-semibold text-ink/55">Esta semana</p>
          <p className="text-lg leading-tight font-bold">
            <Count to={3200} delay={2} />
          </p>
          <div className="mt-2 flex h-10 items-end gap-1">
            {bars.map((h, i) => (
              <motion.span
                key={i}
                className={`flex-1 rounded-t-[4px] ${i === 3 ? "bg-forest" : "bg-lime"}`}
                initial={{ height: 0 }}
                animate={{ height: `${h}%` }}
                transition={{
                  delay: 2.1 + i * 0.07,
                  type: "spring",
                  stiffness: 200,
                  damping: 16,
                }}
              />
            ))}
          </div>
          <p className="mt-1.5 text-[0.72rem] font-bold text-leaf">12% menos que a passada</p>
        </div>
      </Pop>
    </div>
  );
}

export function SceneReminders() {
  const reduce = useReducedMotion();
  return (
    <div className="relative size-full">
      <Confetti
        dots={[
          { x: 92, y: 88, s: 3, c: "#fff" },
          { x: 50, y: 6, s: 2.6, c: "#fff" },
          { x: 6, y: 20, s: 3.4, c: "#c4f06a" },
        ]}
      />
      <Person who="helder" view="34" className="left-0" />
      <Pop className="top-0 right-0" delay={0.4} amp={4}>
        <div className={`${card} w-[10.5rem] p-3`}>
          <div className="flex items-center gap-2">
            <motion.span
              className="grid size-8 shrink-0 place-items-center rounded-full bg-forest text-lime"
              animate={reduce ? undefined : { rotate: [0, -16, 14, -10, 6, 0] }}
              transition={{
                duration: 0.9,
                repeat: Infinity,
                repeatDelay: 1.6,
                delay: 0.9,
              }}
            >
              <BellRing className="size-3.5" />
            </motion.span>
            <span className="text-[0.72rem] font-semibold text-ink/55">Lembrete · 18:00</span>
          </div>
          <p className="mt-1.5 text-sm leading-snug font-bold">Cobrar ao João</p>
          <p className="text-[0.78rem] text-ink/60">2 000 MT · vence hoje</p>
        </div>
      </Pop>
      <Pop className="top-[41%] right-[3%]" delay={1.3} amp={5} dur={4.2}>
        <div className={`${card} w-[10.5rem] rounded-tr-md bg-[#dcf8c6] p-2.5 text-[0.78rem] leading-snug`}>
          Olá João, lembrete dos 2 000 MT de hoje. Obrigado!
          <span className="mt-1 flex justify-end gap-0.5 text-[#34b7f1]">
            <Check className="size-3" />
            <Check className="-ml-2 size-3" />
          </span>
        </div>
      </Pop>
      <Pop className="bottom-[7%] right-[2%]" delay={2} amp={4}>
        <motion.span
          className="flex items-center gap-2 rounded-full bg-[#25d366] px-4 py-2.5 text-sm font-bold text-white shadow-lg"
          animate={reduce ? undefined : { scale: [1, 0.94, 1] }}
          transition={{
            duration: 0.4,
            repeat: Infinity,
            repeatDelay: 2.4,
            delay: 2.6,
          }}
        >
          <MessageCircle className="size-4" /> Enviar no WhatsApp
        </motion.span>
      </Pop>
    </div>
  );
}
