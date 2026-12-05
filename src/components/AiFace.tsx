import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";

/*
 * The assistant's face: a little coin with eyes and a smile that blinks, glances around and reacts.
 * "solid" = lime coin with a dark face (avatars); "line" = drawn with currentColor (navigation icons).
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

export function AiFace({ mood = "idle", variant = "solid", className = "", still = false, title }: { mood?: AiMood; variant?: "solid" | "line"; className?: string; still?: boolean; title?: string }) {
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
      animate={alive ? { y: mood === "thinking" ? [0, -0.8, 0] : [0, -0.5, 0], rotate: mood === "thinking" ? [0, -4, 0] : 0 } : undefined}
      transition={{ duration: mood === "thinking" ? 1.4 : 3, repeat: Infinity, ease: "easeInOut" }}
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
  return (
    <span className="inline-grid shrink-0 place-items-center rounded-full bg-forest" style={{ width: size, height: size }}>
      <AiFace mood={mood} still={still} className="size-[84%]" />
    </span>
  );
}
