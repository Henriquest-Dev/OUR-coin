import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { AnimatePresence, animate, motion, useReducedMotion } from "motion/react";
import { X } from "./fa.tsx";
import { formatMT, initials } from "../../shared/format.ts";
import type { Grade, LoanStatus } from "../../shared/finance.ts";

/* ───────── Button ───────── */

type Tone = "leaf" | "sky" | "sun" | "coral" | "grape" | "white" | "ghost";
const toneClass: Record<Tone, string> = {
  leaf: "bg-forest text-white",
  sky: "bg-lime text-ink",
  sun: "bg-sun text-white",
  coral: "bg-coral text-white",
  grape: "bg-forest text-lime",
  white: "bg-white text-ink shadow-[0_1px_2px_rgb(15_26_21/0.06),0_4px_14px_-6px_rgb(15_26_21/0.12)]",
  ghost: "bg-transparent text-muted hover:bg-black/5",
};

export function Button({
  tone = "leaf",
  block,
  small,
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; block?: boolean; small?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      className={`btn ${toneClass[tone]} ${block ? "w-full" : ""} ${small ? "!px-4 !py-2.5 !text-sm" : ""} ${className}`}
    >
      {children}
    </button>
  );
}

/** Link styled as a button (used for WhatsApp deep links). */
export function LinkButton({ href, tone = "leaf", small, block, children, className = "" }: { href: string; tone?: Tone; small?: boolean; block?: boolean; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`btn ${toneClass[tone]} ${block ? "w-full" : ""} ${small ? "!px-4 !py-2.5 !text-sm" : ""} ${className}`}>
      {children}
    </a>
  );
}

/* ───────── Display ───────── */

const AVATAR_COLORS = [
  ["#dcefe2", "#136640"],
  ["#eef8d9", "#4a6b12"],
  ["#e4ece7", "#12382b"],
  ["#fbf1db", "#8a5b00"],
  ["#f3e5df", "#8c3b2a"],
  ["#e6e8f3", "#2d3a73"],
];
export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [bg, fg] = AVATAR_COLORS[h % AVATAR_COLORS.length];
  return (
    <span className="inline-grid shrink-0 place-items-center rounded-full font-bold" style={{ width: size, height: size, background: bg, color: fg, fontSize: size * 0.36 }} aria-hidden>
      {initials(name) || "?"}
    </span>
  );
}

/** Round icon badge used for list rows and quick actions (replaces illustrations). */
export function IconBadge({ children, tone = "light", size = 44 }: { children: ReactNode; tone?: "light" | "dark" | "lime" | "coral" | "sun"; size?: number }) {
  const cls = { light: "bg-[#f0eee8] text-forest", dark: "bg-forest text-lime", lime: "bg-lime text-forest", coral: "bg-coral-soft text-coral-dark", sun: "bg-sun-soft text-sun-dark" }[tone];
  return (
    <span className={`inline-grid shrink-0 place-items-center rounded-full [&>svg]:size-[46%] ${cls}`} style={{ width: size, height: size }} aria-hidden>
      {children}
    </span>
  );
}

export function Money({ cents, className = "", compact }: { cents: number; className?: string; compact?: boolean }) {
  return <span className={`tabular whitespace-nowrap ${className}`}>{formatMT(cents, { compact })}</span>;
}

const STATUS: Record<LoanStatus, { label: string; cls: string }> = {
  em_dia: { label: "Em dia", cls: "bg-leaf-soft text-leaf-dark" },
  atrasado: { label: "Atrasado", cls: "bg-coral-soft text-coral-dark" },
  quitado: { label: "Pago", cls: "bg-lime-soft text-[#4a6b12]" },
  perdido: { label: "Perdido", cls: "bg-ink/10 text-ink" },
  cancelado: { label: "Cancelado", cls: "bg-line text-muted" },
};
export function StatusChip({ status, daysLate }: { status: LoanStatus; daysLate?: number }) {
  const s = STATUS[status];
  return <span className={`chip ${s.cls}`}>{status === "atrasado" && daysLate ? `${daysLate}d atraso` : s.label}</span>;
}

const GRADE: Record<Grade, { cls: string; title: string }> = {
  A: { cls: "bg-forest text-lime", title: "Excelente pagador" },
  B: { cls: "bg-leaf-soft text-leaf-dark", title: "Bom pagador" },
  C: { cls: "bg-sun-soft text-sun-dark", title: "Atenção" },
  D: { cls: "bg-coral-soft text-coral-dark", title: "Risco alto" },
  Novo: { cls: "bg-[#f0eee8] text-muted", title: "Sem histórico" },
};
export function GradeBadge({ grade }: { grade: Grade }) {
  return (
    <span className={`chip ${GRADE[grade].cls}`} title={GRADE[grade].title}>
      {grade === "Novo" ? "Novo" : `Nível ${grade}`}
    </span>
  );
}

export function ProgressBar({ value, tone = "leaf", className = "" }: { value: number; tone?: "leaf" | "sky" | "sun" | "coral" | "lime"; className?: string }) {
  const color = { leaf: "bg-leaf", sky: "bg-forest", sun: "bg-sun", coral: "bg-coral", lime: "bg-lime" }[tone];
  return (
    <div className={`h-2.5 overflow-hidden rounded-full bg-[#ebe9e2] ${className}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <motion.div
        className={`relative h-full rounded-full ${color}`}
        initial={{ width: 0 }}
        animate={{ width: `${Math.max(value > 0 ? 6 : 0, value * 100)}%` }}
        transition={{ type: "spring", stiffness: 90, damping: 18 }}
      >
      </motion.div>
    </div>
  );
}

export function Ring({ value, size = 120, stroke = 12, children, color = "var(--color-lime)" }: { value: number; size?: number; stroke?: number; children?: ReactNode; color?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(255 255 255 / 0.14)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - Math.min(1, value)) }}
          transition={{ type: "spring", stiffness: 60, damping: 16 }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

export function Empty({ title, text, children, mascot }: { title: string; text?: string; children?: ReactNode; mascot?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
      {mascot}
      <p className="text-lg font-bold tracking-tight">{title}</p>
      {text && <p className="max-w-sm text-muted">{text}</p>}
      {children}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-lg font-bold tracking-tight">{children}</h2>
      {action}
    </div>
  );
}

/* ───────── Forms ───────── */

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      {children(id)}
      {error ? <p className="mt-1 text-sm font-bold text-coral-dark">{error}</p> : hint ? <p className="mt-1 text-xs font-semibold text-muted">{hint}</p> : null}
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-full px-4 py-2 text-sm font-semibold transition ${value === o.value ? "bg-forest text-white" : "bg-[#f0eee8] text-muted hover:text-ink"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ───────── Sheet (bottom sheet on mobile, dialog on desktop) ───────── */

export function Sheet({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    window.setTimeout(() => ref.current?.querySelector<HTMLElement>("input,select,textarea,button:not([data-close])")?.focus(), 60);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
      prev?.focus?.();
    };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-ink/40" onClick={onClose} />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={`relative max-h-[92dvh] w-full overflow-y-auto rounded-t-[32px] bg-white p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[28px] ${wide ? "sm:max-w-2xl" : "sm:max-w-lg"}`}
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
          >
            <div className="mx-auto mb-4 h-1.5 w-11 rounded-full bg-line-strong sm:hidden" />
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-xl font-bold tracking-tight">{title}</h2>
              <button type="button" data-close onClick={onClose} className="grid size-10 place-items-center rounded-full bg-[#f0eee8] text-ink hover:bg-line" aria-label="Fechar">
                <X className="size-5" strokeWidth={2.5} />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Stat({ label, value, tone = "ink", icon, sub }: { label: string; value: ReactNode; tone?: "ink" | "leaf" | "coral" | "sky" | "sun"; icon?: ReactNode; sub?: ReactNode }) {
  const color = { ink: "text-ink", leaf: "text-leaf-dark", coral: "text-coral-dark", sky: "text-forest", sun: "text-sun-dark" }[tone];
  return (
    <div className="card p-5">
      <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-muted">
        {icon}
        {label}
      </div>
      <div className={`mt-2 text-[1.6rem] leading-tight font-bold tracking-tight ${color}`}>{value}</div>
      {sub && <div className="mt-0.5 text-sm font-bold text-muted">{sub}</div>}
    </div>
  );
}

/** Large round state icon (success, empty, error) — replaces mascot illustrations. */
export function StateIcon({ kind, children }: { kind: "ok" | "empty" | "error" | "ai"; children: ReactNode }) {
  const cls = { ok: "bg-lime text-forest", empty: "bg-[#e9e7e0] text-forest", error: "bg-coral-soft text-coral-dark", ai: "bg-forest text-lime" }[kind];
  return (
    <span className={`relative inline-grid size-20 place-items-center rounded-full [&>svg]:size-9 ${cls}`} aria-hidden>
      {kind === "ok" && <span className="absolute inset-0 animate-ping rounded-full bg-lime/40 [animation-iteration-count:2]" />}
      {children}
    </span>
  );
}

/** A number that rolls smoothly to its new value (balances on the big cards). */
export function useCountUp(target: number, duration = 0.9): number {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? target : 0);
  const from = useRef(reduce ? target : 0);
  useEffect(() => {
    if (reduce) {
      setShown(target);
      return;
    }
    const c = animate(from.current, target, { duration, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => setShown(Math.round(v)) });
    from.current = target;
    return () => c.stop();
  }, [target, duration, reduce]);
  return shown;
}

/** on/off switch */
export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={`relative h-8 w-[3.3rem] shrink-0 rounded-full transition-colors duration-300 ${on ? "bg-leaf" : "bg-[#e3e1da]"}`}>
      <motion.span className="absolute top-1 left-1 size-6 rounded-full bg-white shadow" animate={{ x: on ? 21 : 0 }} transition={{ type: "spring", stiffness: 600, damping: 32 }} />
    </button>
  );
}
