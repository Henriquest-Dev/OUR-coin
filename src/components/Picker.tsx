import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, type PanInfo } from "motion/react";
import { Check, ChevronDown, Plus, Search, X } from "./fa.tsx";

/*
 * Our own picker instead of the phone's grey system list: a sheet that springs up from the bottom,
 * options with their icon or logo, a highlight that slides to the chosen one, search for long lists
 * and an optional "+ Novo…" at the end.
 */

export interface PickOption {
  value: string;
  label: string;
  icon?: ReactNode;
  hint?: string;
}

export function Picker({
  value,
  onChange,
  options,
  title,
  placeholder = "Escolher…",
  variant = "field",
  create,
  disabled,
  id,
  className = "",
}: {
  value: string;
  onChange: (v: string) => void;
  options: PickOption[];
  title: string;
  placeholder?: string;
  /** "field": full-width box; "pill": small rounded chip; "box": compact box for cards */
  variant?: "field" | "pill" | "box";
  /** extra row at the end, e.g. "+ Novo campo" */
  create?: { label: string; onPick: () => void };
  disabled?: boolean;
  id?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const cur = options.find((o) => o.value === value);
  const trigger = {
    field: "field flex items-center gap-2 text-left",
    box: "flex w-full min-w-0 items-center gap-2 rounded-xl border border-black/10 bg-white px-3 py-2 text-left text-[0.95rem]",
    pill: "inline-flex max-w-full items-center gap-1.5 rounded-full border border-black/10 bg-white px-2.5 py-1 text-sm font-semibold",
  }[variant];
  return (
    <>
      <motion.button
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        whileTap={{ scale: 0.97 }}
        aria-haspopup="dialog"
        aria-label={`${title}: ${cur?.label ?? placeholder}`}
        className={`${trigger} outline-none focus-visible:ring-2 focus-visible:ring-forest disabled:opacity-60 ${className}`}
      >
        {cur?.icon && <span className="shrink-0 [&>*]:size-5">{cur.icon}</span>}
        <span className={`min-w-0 flex-1 truncate ${cur ? "" : "text-muted"}`}>{cur?.label ?? placeholder}</span>
        <ChevronDown className="size-3.5 shrink-0 text-muted" />
      </motion.button>
      <PickerSheet
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        options={options}
        value={value}
        create={create}
        onPick={(v) => {
          onChange(v);
          setOpen(false);
        }}
      />
    </>
  );
}

function PickerSheet({
  open,
  onClose,
  title,
  options,
  value,
  onPick,
  create,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  options: PickOption[];
  value: string;
  onPick: (v: string) => void;
  create?: { label: string; onPick: () => void };
}) {
  const [q, setQ] = useState("");
  const uid = useId();
  const list = useRef<HTMLDivElement>(null);
  const searchable = options.length > 8;
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? options.filter((o) => o.label.toLowerCase().includes(s) || o.hint?.toLowerCase().includes(s)) : options;
  }, [options, q]);

  useEffect(() => {
    if (!open) return;
    setQ("");
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    // bring the chosen option into view
    window.setTimeout(() => list.current?.querySelector<HTMLElement>("[aria-selected=true]")?.scrollIntoView({ block: "center" }), 40);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = prev;
    };
  }, [open, onClose]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 90 || info.velocity.y > 500) onClose();
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div className="absolute inset-0 bg-ink/35 backdrop-blur-[2px]" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={uid}
            className="relative flex max-h-[78dvh] w-full flex-col overflow-hidden rounded-t-[32px] bg-white pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-md sm:rounded-[28px]"
            initial={{ y: "100%", borderRadius: "48px 48px 0 0" }}
            animate={{ y: 0, borderRadius: "32px 32px 0 0" }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={onDragEnd}
          >
            <div className="flex cursor-grab justify-center pt-3 pb-1 active:cursor-grabbing">
              <span className="h-1.5 w-11 rounded-full bg-line-strong" />
            </div>
            <div className="flex items-center justify-between gap-3 px-5 pt-1 pb-3">
              <h2 id={uid} className="text-lg font-bold tracking-tight">
                {title}
              </h2>
              <button type="button" onClick={onClose} className="grid size-9 place-items-center rounded-full bg-[#f0eee8]" aria-label="Fechar">
                <X className="size-4" strokeWidth={2.5} />
              </button>
            </div>
            {searchable && (
              <div className="relative mx-5 mb-2">
                <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Procurar" className="w-full rounded-full bg-[#f2f1ec] py-2.5 pr-4 pl-10 text-[0.95rem] outline-none focus-visible:ring-2 focus-visible:ring-forest" />
              </div>
            )}
            <div ref={list} role="listbox" aria-labelledby={uid} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-2" onPointerDownCapture={(e) => e.stopPropagation()}>
              {shown.map((o, i) => {
                const sel = o.value === value;
                return (
                  <motion.button
                    key={o.value || "_none"}
                    type="button"
                    role="option"
                    aria-selected={sel}
                    onClick={() => onPick(o.value)}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(i, 10) * 0.025, type: "spring", stiffness: 420, damping: 32 }}
                    whileTap={{ scale: 0.98 }}
                    className="relative flex w-full items-center gap-3 rounded-[18px] px-3 py-3 text-left"
                  >
                    {sel && <motion.span layoutId={`${uid}-sel`} className="absolute inset-0 rounded-[18px] bg-lime-soft" transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
                    {o.icon !== undefined && <span className="relative grid size-9 shrink-0 place-items-center rounded-full bg-[#f2f1ec] text-forest [&>img]:size-9 [&>img]:rounded-full [&>svg]:size-[1.1rem]">{o.icon}</span>}
                    <span className="relative min-w-0 flex-1">
                      <span className={`block truncate text-[1rem] ${sel ? "font-bold" : "font-semibold"}`}>{o.label}</span>
                      {o.hint && <span className="block truncate text-sm text-muted">{o.hint}</span>}
                    </span>
                    <AnimatePresence>
                      {sel && (
                        <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="relative grid size-7 place-items-center rounded-full bg-forest text-lime">
                          <Check className="size-3.5" />
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </motion.button>
                );
              })}
              {!shown.length && <p className="px-3 py-6 text-center text-sm text-muted">Nada encontrado.</p>}
              {create && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    create.onPick();
                  }}
                  className="mt-1 flex w-full items-center gap-3 rounded-[18px] border-2 border-dashed border-line-strong px-3 py-3 text-left font-semibold text-forest"
                >
                  <span className="grid size-9 place-items-center rounded-full bg-lime text-forest">
                    <Plus className="size-4" />
                  </span>
                  {create.label}
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
