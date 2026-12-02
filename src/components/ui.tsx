import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { formatMT, initials } from "../../shared/format.ts";
import type { Grade, LoanStatus } from "../../shared/finance.ts";

/* ───────── Button ───────── */

type Tone = "leaf" | "sky" | "sun" | "coral" | "grape" | "white" | "ghost";
const toneClass: Record<Tone, string> = {
  leaf: "bg-leaf text-white border-leaf-dark",
  sky: "bg-sky text-white border-sky-dark",
  sun: "bg-sun text-ink border-sun-dark",
  coral: "bg-coral text-white border-coral-dark",
  grape: "bg-grape text-white border-grape-dark",
  white: "bg-white text-ink border-line-strong border-2 border-b-4",
  ghost: "bg-transparent text-muted border-transparent border-b-0 hover:bg-line/60",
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
      className={`btn ${toneClass[tone]} ${block ? "w-full" : ""} ${small ? "!px-3 !py-2 !text-xs !rounded-xl" : ""} ${className}`}
    >
      {children}
    </button>
  );
}

/** Link styled as a button (used for WhatsApp deep links). */
export function LinkButton({ href, tone = "leaf", small, block, children, className = "" }: { href: string; tone?: Tone; small?: boolean; block?: boolean; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`btn ${toneClass[tone]} ${block ? "w-full" : ""} ${small ? "!px-3 !py-2 !text-xs !rounded-xl" : ""} ${className}`}>
      {children}
    </a>
  );
}

/* ───────── Display ───────── */

const AVATAR_COLORS = ["#1fa463", "#3b6fe0", "#7c4dea", "#ff8f3d", "#e2486f", "#0fa3b1", "#c77d0a"];
export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const bg = AVATAR_COLORS[h % AVATAR_COLORS.length];
  return (
    <span
      className="inline-grid shrink-0 place-items-center rounded-2xl font-black text-white"
      style={{ width: size, height: size, background: bg, fontSize: size * 0.38, boxShadow: `inset 0 -${Math.round(size / 11)}px 0 rgb(0 0 0 / 0.18)` }}
      aria-hidden
    >
      {initials(name) || "?"}
    </span>
  );
}

export function Money({ cents, className = "", compact }: { cents: number; className?: string; compact?: boolean }) {
  return <span className={`tabular whitespace-nowrap ${className}`}>{formatMT(cents, { compact })}</span>;
}

const STATUS: Record<LoanStatus, { label: string; cls: string }> = {
  em_dia: { label: "Em dia", cls: "bg-leaf-soft text-leaf-dark" },
  atrasado: { label: "Atrasado", cls: "bg-coral-soft text-coral-dark" },
  quitado: { label: "Pago", cls: "bg-sky-soft text-sky-dark" },
  perdido: { label: "Perdido", cls: "bg-ink/10 text-ink" },
  cancelado: { label: "Cancelado", cls: "bg-line text-muted" },
};
export function StatusChip({ status, daysLate }: { status: LoanStatus; daysLate?: number }) {
  const s = STATUS[status];
  return <span className={`chip ${s.cls}`}>{status === "atrasado" && daysLate ? `${daysLate}d atraso` : s.label}</span>;
}

const GRADE: Record<Grade, { cls: string; title: string }> = {
  A: { cls: "bg-leaf text-white", title: "Excelente pagador" },
  B: { cls: "bg-sky text-white", title: "Bom pagador" },
  C: { cls: "bg-sun text-ink", title: "Atenção" },
  D: { cls: "bg-coral text-white", title: "Risco alto" },
  Novo: { cls: "bg-line text-muted", title: "Sem histórico" },
};
export function GradeBadge({ grade }: { grade: Grade }) {
  return (
    <span className={`chip ${GRADE[grade].cls}`} title={GRADE[grade].title}>
      {grade === "Novo" ? "Novo" : `Confiança ${grade}`}
    </span>
  );
}

export function ProgressBar({ value, tone = "leaf", className = "" }: { value: number; tone?: "leaf" | "sky" | "sun" | "coral"; className?: string }) {
  const color = { leaf: "bg-leaf", sky: "bg-sky", sun: "bg-sun", coral: "bg-coral" }[tone];
  return (
    <div className={`h-4 overflow-hidden rounded-full bg-line ${className}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <motion.div
        className={`relative h-full rounded-full ${color}`}
        initial={{ width: 0 }}
        animate={{ width: `${Math.max(value > 0 ? 6 : 0, value * 100)}%` }}
        transition={{ type: "spring", stiffness: 90, damping: 18 }}
      >
        <span className="absolute inset-x-2 top-1 h-1 rounded-full bg-white/35" />
      </motion.div>
    </div>
  );
}

export function Ring({ value, size = 120, stroke = 14, children, color = "var(--color-leaf)" }: { value: number; size?: number; stroke?: number; children?: ReactNode; color?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-line)" strokeWidth={stroke} />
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
    <div className="card flex flex-col items-center gap-3 px-6 py-10 text-center">
      {mascot}
      <p className="text-lg font-black">{title}</p>
      {text && <p className="max-w-sm text-muted">{text}</p>}
      {children}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-lg font-black">{children}</h2>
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
          className={`rounded-2xl border-2 border-b-4 px-3.5 py-2 text-sm font-extrabold transition ${
            value === o.value ? "border-sky bg-sky-soft text-sky-dark" : "border-line bg-white text-muted hover:border-line-strong"
          }`}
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
            className={`relative max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[28px] ${wide ? "sm:max-w-2xl" : "sm:max-w-lg"}`}
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
          >
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-line sm:hidden" />
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-xl font-black">{title}</h2>
              <button type="button" data-close onClick={onClose} className="grid size-10 place-items-center rounded-xl text-muted hover:bg-line/60" aria-label="Fechar">
                <X strokeWidth={3} />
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
  const color = { ink: "text-ink", leaf: "text-leaf-dark", coral: "text-coral-dark", sky: "text-sky-dark", sun: "text-sun-dark" }[tone];
  return (
    <div className="card p-4">
      <div className="flex items-center gap-2 text-xs font-extrabold tracking-wide text-muted uppercase">
        {icon}
        {label}
      </div>
      <div className={`mt-1.5 text-2xl font-black ${color}`}>{value}</div>
      {sub && <div className="mt-0.5 text-sm font-bold text-muted">{sub}</div>}
    </div>
  );
}
