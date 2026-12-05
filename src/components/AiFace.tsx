import { useEffect, useState, type CSSProperties } from "react";
import { motion, useReducedMotion } from "motion/react";

/*
 * The assistant's face: a little coin with eyes and a smile that blinks, glances around and reacts.
 * "solid" = the illustrated coin, put together from drawn layers (coin, cheeks, one eye frame, one mouth
 * frame) like a puzzle; "line" = drawn with currentColor (navigation icons).
 */
export type AiMood = "idle" | "thinking" | "talking" | "happy";

const MOUTH: Record<AiMood | "talk2", string> = {
  idle: "M8.6 14.2 Q12 17.2 15.4 14.2",
  happy: "M8 13.6 Q12 18.6 16 13.6",
  thinking: "M10.4 15.4 Q12 14.6 13.6 15.4",
  talking: "M9.4 14.4 Q12 17.6 14.6 14.4",
  talk2: "M9.8 14.8 Q12 15.8 14.2 14.8",
};

function useBlink(on: boolean) {
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    if (!on) return;
    let t: number;
    const loop = () => {
      t = window.setTimeout(
        () => {
          setClosed(true);
          window.setTimeout(() => setClosed(false), 130);
          // now and then a double blink
          if (Math.random() < 0.25) window.setTimeout(() => (setClosed(true), window.setTimeout(() => setClosed(false), 120)), 300);
          loop();
        },
        2200 + Math.random() * 3200,
      );
    };
    loop();
    return () => window.clearTimeout(t);
  }, [on]);
  return closed;
}

function useGlance(on: boolean) {
  const [g, setG] = useState({ x: 0, y: 0 });
  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => {
      const r = Math.random();
      setG(r < 0.45 ? { x: 0, y: 0 } : r < 0.7 ? { x: 0.9, y: -0.2 } : r < 0.9 ? { x: -0.9, y: -0.2 } : { x: 0, y: 0.5 });
    }, 2600);
    return () => window.clearInterval(id);
  }, [on]);
  return g;
}

/* frames in /ai/eyes.webp and /ai/mouths.webp (4×4 sheets, read left to right) */
const E = {
  open: 0,
  half: 1,
  almost: 2,
  closed: 3,
  left: 4,
  right: 5,
  up: 6,
  upRight: 7,
  happy: 8,
  wide: 9,
  wink: 10,
  sleepy: 11,
  sure: 12,
  sad: 13,
  love: 14,
  sparkle: 15,
};
const M = {
  smile: 0,
  big: 1,
  laugh: 2,
  flat: 3,
  o: 4,
  a: 5,
  e: 6,
  u: 7,
  m: 8,
  f: 9,
  half: 10,
  sad: 11,
  wavy: 12,
  smirk: 13,
  bigO: 14,
  tongue: 15,
};
const SPEAK = [M.a, M.e, M.o, M.m, M.half, M.u, M.a, M.smile, M.f, M.e];

type Face = {
  eye: number;
  mouth: number;
  x: number;
  y: number;
  cheeks: number;
};
const REST: Record<AiMood, Face> = {
  idle: { eye: E.open, mouth: M.smile, x: 0, y: 0, cheeks: 0.8 },
  talking: { eye: E.open, mouth: M.half, x: 0, y: 0, cheeks: 0.8 },
  thinking: { eye: E.upRight, mouth: M.wavy, x: 2.5, y: -2.5, cheeks: 0.5 },
  happy: { eye: E.happy, mouth: M.big, x: 0, y: 0, cheeks: 1 },
};
/* little moments while idle, so it feels alive */
const QUIRKS: Partial<Face>[] = [
  { eye: E.wink, mouth: M.smirk },
  { eye: E.sparkle, mouth: M.big, cheeks: 1 },
  { eye: E.happy, mouth: M.big, cheeks: 1 },
  { eye: E.left, mouth: M.smile, x: -3 },
  { eye: E.right, mouth: M.smile, x: 3 },
  { eye: E.up, mouth: M.o, y: -2.5 },
];

function useFace(mood: AiMood, alive: boolean): Face {
  const [face, setFace] = useState<Face>(REST[mood]);
  useEffect(() => {
    const rest = REST[mood];
    setFace(rest);
    if (!alive) return;
    const timers: number[] = [];
    const later = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms));
    let cur = rest;
    const show = (f: Partial<Face>) => setFace((cur = { ...rest, ...f }));

    // blink: half → closed → half → open (a hand-drawn 4-frame blink)
    const blink = () => {
      if (cur.eye === E.happy || cur.eye === E.wink) return;
      const keep = cur;
      setFace({ ...keep, eye: E.half });
      later(45, () => setFace({ ...keep, eye: E.closed }));
      later(120, () => setFace({ ...keep, eye: E.half }));
      later(165, () => setFace(keep));
    };
    const blinks = () =>
      later(2000 + Math.random() * 3200, () => {
        blink();
        if (Math.random() < 0.22) later(260, blink);
        blinks();
      });
    if (mood !== "happy") blinks();

    if (mood === "idle") {
      const quirk = () =>
        later(3200 + Math.random() * 4800, () => {
          show(QUIRKS[Math.floor(Math.random() * QUIRKS.length)]);
          later(900 + Math.random() * 700, () => show({}));
          quirk();
        });
      quirk();
    }
    if (mood === "talking") {
      const talk = () =>
        later(85 + Math.random() * 75, () => {
          setFace((f) => ({
            ...f,
            mouth: SPEAK[Math.floor(Math.random() * SPEAK.length)],
          }));
          talk();
        });
      talk();
    }
    if (mood === "thinking") {
      let i = 0;
      const steps: Partial<Face>[] = [{}, { eye: E.up, mouth: M.flat, x: 0, y: -3 }, { mouth: M.smirk }, { eye: E.sure, mouth: M.flat, x: -1, y: -1 }];
      const ponder = () =>
        later(800 + Math.random() * 500, () => {
          show(steps[(i = (i + 1) % steps.length)]);
          ponder();
        });
      ponder();
    }
    if (mood === "happy") {
      const laugh = () =>
        later(1400 + Math.random() * 1600, () => {
          show({
            mouth: Math.random() < 0.5 ? M.laugh : M.tongue,
            eye: Math.random() < 0.4 ? E.sparkle : E.happy,
          });
          later(700, () => show({}));
          laugh();
        });
      laugh();
    }
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [mood, alive]);
  return face;
}

const frame = (i: number) => `${((i % 4) * 100) / 3}% ${(Math.floor(i / 4) * 100) / 3}%`;
const layer = "pointer-events-none absolute inset-0 size-full select-none";

export function AiFace({
  mood = "idle",
  variant = "solid",
  className = "",
  still = false,
  title,
  style,
}: {
  mood?: AiMood;
  variant?: "solid" | "line";
  className?: string;
  still?: boolean;
  title?: string;
  style?: CSSProperties;
}) {
  const reduce = useReducedMotion();
  const alive = !still && !reduce;
  const face = useFace(mood, alive && variant === "solid");
  if (variant === "line") return <LineFace mood={mood} variant="line" className={className} still={still} title={title} />;
  const spring = { type: "spring" as const, stiffness: 420, damping: 28 };
  return (
    <motion.span
      className={`relative inline-block shrink-0 ${className}`}
      style={style}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      animate={
        alive
          ? {
              y: mood === "thinking" ? ["0%", "-4%", "0%"] : ["0%", "-2.5%", "0%"],
              rotate: mood === "thinking" ? [0, -6, 0] : mood === "happy" ? [0, 4, -4, 0] : 0,
            }
          : undefined
      }
      transition={{
        duration: mood === "thinking" ? 1.6 : mood === "happy" ? 1.2 : 3,
        repeat: Infinity,
        ease: "easeInOut",
      }}
    >
      <img src="/ai/coin.webp" alt="" draggable={false} className={layer} />
      <motion.img src="/ai/cheeks.webp" alt="" draggable={false} className={layer} initial={false} animate={{ opacity: face.cheeks, scale: face.cheeks > 0.9 ? 1.04 : 1 }} transition={{ duration: 0.3 }} />
      <motion.span className={layer} initial={false} animate={{ x: `${face.x}%`, y: `${face.y}%` }} transition={spring}>
        <span
          className={layer}
          style={{
            backgroundImage: "url(/ai/eyes.webp)",
            backgroundSize: "400% 400%",
            backgroundPosition: frame(face.eye),
          }}
        />
        <span
          className={layer}
          style={{
            backgroundImage: "url(/ai/mouths.webp)",
            backgroundSize: "400% 400%",
            backgroundPosition: frame(face.mouth),
            transform: `translate(${face.x * 0.4}%, ${face.y * 0.3}%)`,
          }}
        />
      </motion.span>
    </motion.span>
  );
}

function LineFace({ mood = "idle", variant = "solid", className = "", still = false, title }: { mood?: AiMood; variant?: "solid" | "line"; className?: string; still?: boolean; title?: string }) {
  const reduce = useReducedMotion();
  const alive = !still && !reduce;
  const closed = useBlink(alive);
  const glance = useGlance(alive && mood === "idle");
  const look = mood === "thinking" ? { x: 0.9, y: -0.9 } : glance;
  const [talk, setTalk] = useState(false);
  useEffect(() => {
    if (!alive || mood !== "talking") return;
    const id = window.setInterval(() => setTalk((x) => !x), 180);
    return () => window.clearInterval(id);
  }, [alive, mood]);

  const line = variant === "line";
  const ink = line ? "currentColor" : "var(--color-forest)";
  const mouth = mood === "talking" && talk ? MOUTH.talk2 : MOUTH[mood];
  const spring = { type: "spring" as const, stiffness: 380, damping: 26 };
  const eyeRy = closed ? 0.25 : mood === "happy" ? 0.9 : 1.55;

  return (
    <motion.svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      animate={
        alive
          ? {
              y: mood === "thinking" ? [0, -0.8, 0] : [0, -0.5, 0],
              rotate: mood === "thinking" ? [0, -4, 0] : 0,
            }
          : undefined
      }
      transition={{
        duration: mood === "thinking" ? 1.4 : 3,
        repeat: Infinity,
        ease: "easeInOut",
      }}
    >
      {title && <title>{title}</title>}
      {line ? (
        <circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" strokeWidth="2" />
      ) : (
        <>
          <circle cx="12" cy="12" r="11" fill="var(--color-lime)" />
          <circle cx="12" cy="12" r="9.4" fill="none" stroke="var(--color-forest)" strokeOpacity=".14" strokeWidth="1.1" />
          {/* shine */}
          <path d="M6.2 7.4 A7.6 7.6 0 0 1 9.4 4.9" stroke="#fff" strokeOpacity=".7" strokeWidth="1.3" strokeLinecap="round" fill="none" />
        </>
      )}
      <motion.g animate={{ x: look.x, y: look.y }} transition={spring}>
        {mood === "happy" ? (
          <>
            <path d="M7.7 10.6 Q9 8.8 10.3 10.6" stroke={ink} strokeWidth="1.6" strokeLinecap="round" fill="none" />
            <path d="M13.7 10.6 Q15 8.8 16.3 10.6" stroke={ink} strokeWidth="1.6" strokeLinecap="round" fill="none" />
          </>
        ) : (
          <>
            <motion.ellipse cx="9" cy="10" rx="1.35" fill={ink} initial={false} animate={{ ry: eyeRy }} transition={{ duration: 0.08 }} />
            <motion.ellipse cx="15" cy="10" rx="1.35" fill={ink} initial={false} animate={{ ry: eyeRy }} transition={{ duration: 0.08 }} />
          </>
        )}
      </motion.g>
      {!line && (
        <>
          <circle cx="6.6" cy="13.4" r="1.25" fill="#f49b8f" opacity={mood === "happy" ? 0.75 : 0.45} />
          <circle cx="17.4" cy="13.4" r="1.25" fill="#f49b8f" opacity={mood === "happy" ? 0.75 : 0.45} />
        </>
      )}
      <motion.path d={mouth} initial={false} animate={{ d: mouth }} transition={{ duration: 0.18 }} stroke={ink} strokeWidth="1.7" strokeLinecap="round" fill="none" />
    </motion.svg>
  );
}

/** Round avatar for chat rows and status. */
export function AiAvatar({ size = 32, mood = "idle", still }: { size?: number; mood?: AiMood; still?: boolean }) {
  return <AiFace mood={mood} still={still} className="drop-shadow-[0_2px_3px_rgb(18_56_43/0.18)]" style={{ width: size, height: size }} />;
}
