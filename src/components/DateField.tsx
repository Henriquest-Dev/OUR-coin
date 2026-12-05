import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, type PanInfo } from "motion/react";
import { CalendarClock, ChevronLeft, ChevronRight, X } from "./fa.tsx";

/*
 * Our own date and time pickers instead of the phone's black-and-white system boxes.
 * DateField: a calendar sheet that slides month to month. TimeField: two snapping wheels (hours, minutes)
 * with quick chips. Both keep the plain "YYYY-MM-DD" / "HH:MM" strings the forms already use.
 */

const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const DAYS = ["S", "T", "Q", "Q", "S", "S", "D"];
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const todayIso = () => {
  const t = new Date();
  return iso(t.getFullYear(), t.getMonth(), t.getDate());
};

export function niceDate(v: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return "";
  const [y, m, d] = v.split("-").map(Number);
  const t = todayIso();
  const diff = Math.round((Date.UTC(y, m - 1, d) - Date.parse(t + "T00:00:00Z")) / 864e5);
  const base = `${d} ${MONTHS[m - 1].slice(0, 3).toLowerCase()}${y !== new Date().getFullYear() ? ` ${y}` : ""}`;
  return diff === 0 ? `Hoje · ${base}` : diff === -1 ? `Ontem · ${base}` : diff === 1 ? `Amanhã · ${base}` : base;
}

const TRIGGER = {
  field: "field flex items-center gap-2 text-left",
  box: "flex w-full min-w-0 items-center gap-2 rounded-xl border border-black/10 bg-white px-3 py-2 text-left text-[0.95rem]",
};

/* ───────── shared sheet ───────── */

function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const uid = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = prev;
    };
  }, [open, onClose]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div className="absolute inset-0 bg-ink/35 backdrop-blur-[2px]" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={uid}
            className="relative w-full overflow-hidden rounded-t-[32px] bg-white px-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-sm sm:rounded-[28px]"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_: unknown, i: PanInfo) => (i.offset.y > 90 || i.velocity.y > 500) && onClose()}
          >
            <div className="flex justify-center pt-3 pb-1">
              <span className="h-1.5 w-11 rounded-full bg-line-strong" />
            </div>
            <div className="flex items-center justify-between gap-3 px-1 pt-1 pb-3">
              <h2 id={uid} className="text-lg font-bold tracking-tight">
                {title}
              </h2>
              <button type="button" onClick={onClose} className="grid size-9 place-items-center rounded-full bg-[#f0eee8]" aria-label="Fechar">
                <X className="size-4" />
              </button>
            </div>
            <div onPointerDownCapture={(e) => e.stopPropagation()}>{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/* ───────── date ───────── */

export function DateField({
  value,
  onChange,
  min,
  max,
  id,
  title = "Escolher data",
  variant = "field",
  className = "",
  required,
}: {
  value: string;
  onChange: (v: string) => void;
  min?: string;
  max?: string;
  id?: string;
  title?: string;
  variant?: "field" | "box";
  className?: string;
  required?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const label = niceDate(value);
  return (
    <>
      <motion.button id={id} type="button" whileTap={{ scale: 0.97 }} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`${title}: ${label || "nenhuma"}`} className={`${TRIGGER[variant]} outline-none focus-visible:ring-2 focus-visible:ring-forest ${className}`}>
        <CalendarClock className="size-4 shrink-0 text-forest" />
        <span className={`min-w-0 flex-1 truncate ${label ? "" : "text-muted"}`}>{label || "Escolher…"}</span>
      </motion.button>
      {/* keeps native "required" validation for forms */}
      {required && <input tabIndex={-1} aria-hidden value={value} required onChange={() => {}} className="pointer-events-none absolute size-0 opacity-0" />}
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        <Calendar
          value={value}
          min={min}
          max={max}
          onPick={(v) => {
            onChange(v);
            window.setTimeout(() => setOpen(false), 160);
          }}
        />
      </Sheet>
    </>
  );
}

function Calendar({ value, min, max, onPick }: { value: string; min?: string; max?: string; onPick: (v: string) => void }) {
  const start = /^\d{4}-\d{2}/.test(value) ? value : todayIso();
  const [[y, m, dir], setYm] = useState<[number, number, number]>([+start.slice(0, 4), +start.slice(5, 7) - 1, 0]);
  const move = (d: number) => setYm(([yy, mm]) => {
    const n = mm + d;
    return [yy + Math.floor(n / 12), ((n % 12) + 12) % 12, d];
  });
  const cells = useMemo(() => {
    const first = (new Date(y, m, 1).getDay() + 6) % 7; // monday first
    const len = new Date(y, m + 1, 0).getDate();
    return [...Array(first).fill(0), ...Array.from({ length: len }, (_, i) => i + 1)] as number[];
  }, [y, m]);
  const today = todayIso();
  const off = (d: string) => (min && d < min) || (max && d > max);
  const quick = [
    { l: "Hoje", v: today },
    { l: "Ontem", v: shift(today, -1) },
    { l: "Amanhã", v: shift(today, 1) },
  ].filter((q) => !off(q.v));

  return (
    <div className="pb-1">
      <div className="mb-3 flex gap-2">
        {quick.map((q) => (
          <motion.button key={q.l} type="button" whileTap={{ scale: 0.94 }} onClick={() => onPick(q.v)} className={`rounded-full px-4 py-2 text-sm font-semibold ${value === q.v ? "bg-forest text-white" : "bg-[#f2f1ec]"}`}>
            {q.l}
          </motion.button>
        ))}
      </div>
      <div className="flex items-center justify-between px-1">
        <motion.button type="button" whileTap={{ scale: 0.85 }} onClick={() => move(-1)} className="grid size-10 place-items-center rounded-full bg-[#f2f1ec]" aria-label="Mês anterior">
          <ChevronLeft className="size-4" />
        </motion.button>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.p key={`${y}-${m}`} initial={{ opacity: 0, y: dir * 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: dir * -12 }} className="text-base font-bold">
            {MONTHS[m]} {y}
          </motion.p>
        </AnimatePresence>
        <motion.button type="button" whileTap={{ scale: 0.85 }} onClick={() => move(1)} className="grid size-10 place-items-center rounded-full bg-[#f2f1ec]" aria-label="Mês seguinte">
          <ChevronRight className="size-4" />
        </motion.button>
      </div>
      <div className="mt-3 grid grid-cols-7 text-center text-xs font-bold text-muted">
        {DAYS.map((d, i) => (
          <span key={i} className="py-1">
            {d}
          </span>
        ))}
      </div>
      <div className="relative overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.div
            key={`${y}-${m}`}
            className="grid grid-cols-7 gap-y-1"
            initial={{ x: dir * 60, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: dir * -60, opacity: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 36 }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.3}
            onDragEnd={(_: unknown, i: PanInfo) => (i.offset.x < -50 ? move(1) : i.offset.x > 50 ? move(-1) : null)}
          >
            {cells.map((d, i) => {
              if (!d) return <span key={`e${i}`} />;
              const v = iso(y, m, d);
              const sel = v === value;
              const dis = !!off(v);
              return (
                <motion.button
                  key={v}
                  type="button"
                  disabled={dis}
                  onClick={() => onPick(v)}
                  whileTap={{ scale: 0.85 }}
                  className={`relative mx-auto grid size-10 place-items-center rounded-full text-[0.95rem] tabular-nums ${dis ? "text-black/20" : sel ? "font-bold text-white" : v === today ? "font-bold text-forest" : "font-medium"}`}
                >
                  {sel && <motion.span layoutId="cal-sel" className="absolute inset-0 rounded-full bg-forest" transition={{ type: "spring", stiffness: 500, damping: 32 }} />}
                  {!sel && v === today && <span className="absolute inset-0 rounded-full ring-2 ring-lime" />}
                  <span className="relative">{d}</span>
                </motion.button>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

function shift(v: string, days: number) {
  const d = new Date(v + "T12:00:00");
  d.setDate(d.getDate() + days);
  return iso(d.getFullYear(), d.getMonth(), d.getDate());
}

/* ───────── time ───────── */

export function TimeField({ value, onChange, id, title = "Escolher hora", variant = "field", className = "" }: { value: string; onChange: (v: string) => void; id?: string; title?: string; variant?: "field" | "box"; className?: string }) {
  const [open, setOpen] = useState(false);
  const ok = /^\d{2}:\d{2}$/.test(value);
  return (
    <>
      <motion.button id={id} type="button" whileTap={{ scale: 0.97 }} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`${title}: ${ok ? value : "nenhuma"}`} className={`${TRIGGER[variant]} outline-none focus-visible:ring-2 focus-visible:ring-forest ${className}`}>
        <span className="grid size-4 shrink-0 place-items-center rounded-full border-2 border-forest">
          <span className="h-1 w-0.5 -translate-y-[1px] rounded bg-forest" />
        </span>
        <span className={`min-w-0 flex-1 truncate tabular-nums ${ok ? "" : "text-muted"}`}>{ok ? value : "Escolher…"}</span>
      </motion.button>
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        <TimeWheels
          value={ok ? value : "08:00"}
          onDone={(v) => {
            onChange(v);
            setOpen(false);
          }}
        />
      </Sheet>
    </>
  );
}

const ROW = 44;

function Wheel({ count, step = 1, value, onChange, label }: { count: number; step?: number; value: number; onChange: (v: number) => void; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const items = useMemo(() => Array.from({ length: count / step }, (_, i) => i * step), [count, step]);
  const idx = Math.max(0, items.indexOf(value - (value % step)));
  const settle = useRef<number>(0);
  useEffect(() => {
    ref.current?.scrollTo({ top: idx * ROW });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="relative h-[220px] flex-1">
      <div
        ref={ref}
        role="listbox"
        aria-label={label}
        className="no-scrollbar h-full snap-y snap-mandatory overflow-y-auto overscroll-contain py-[88px] [mask-image:linear-gradient(transparent,black_30%,black_70%,transparent)]"
        onScroll={(e) => {
          const el = e.currentTarget;
          window.clearTimeout(settle.current);
          settle.current = window.setTimeout(() => {
            const i = Math.round(el.scrollTop / ROW);
            const v = items[Math.min(items.length - 1, Math.max(0, i))];
            if (v !== value) onChange(v);
          }, 90);
        }}
      >
        {items.map((v, i) => (
          <button
            key={v}
            type="button"
            role="option"
            aria-selected={i === idx}
            onClick={() => ref.current?.scrollTo({ top: i * ROW, behavior: "smooth" })}
            className={`block h-11 w-full snap-center text-center text-2xl tabular-nums transition-[color,transform,opacity] duration-200 ${i === idx ? "scale-110 font-bold text-ink" : "font-medium text-black/35"}`}
          >
            {pad(v)}
          </button>
        ))}
      </div>
    </div>
  );
}

function TimeWheels({ value, onDone }: { value: string; onDone: (v: string) => void }) {
  const [h, setH] = useState(+value.slice(0, 2));
  const [mi, setMi] = useState(+value.slice(3, 5));
  const quick = ["06:00", "08:00", "12:00", "18:00", "21:00"];
  const [k, setK] = useState(0); // remount wheels after a quick chip
  return (
    <div>
      <div className="no-scrollbar mb-2 flex gap-2 overflow-x-auto">
        {quick.map((q) => (
          <motion.button
            key={q}
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => {
              setH(+q.slice(0, 2));
              setMi(0);
              setK((x) => x + 1);
            }}
            className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-semibold tabular-nums ${h === +q.slice(0, 2) && mi === 0 ? "bg-forest text-white" : "bg-[#f2f1ec]"}`}
          >
            {q}
          </motion.button>
        ))}
      </div>
      <div className="relative flex items-center" key={k}>
        <span className="pointer-events-none absolute inset-x-2 top-1/2 h-11 -translate-y-1/2 rounded-2xl bg-lime-soft" />
        <div className="relative flex w-full items-center">
          <Wheel count={24} value={h} onChange={setH} label="Horas" />
          <span className="relative text-2xl font-bold">:</span>
          <Wheel count={60} step={5} value={mi} onChange={setMi} label="Minutos" />
        </div>
      </div>
      <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={() => onDone(`${pad(h)}:${pad(mi)}`)} className="mt-3 w-full rounded-full bg-forest py-3.5 font-bold text-white">
        Definir {pad(h)}:{pad(mi)}
      </motion.button>
    </div>
  );
}
