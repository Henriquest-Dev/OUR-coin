import { useState } from "react";
import type { DayFlow } from "../../shared/finance.ts";
import { formatDate, formatMT } from "../../shared/format.ts";

const RECEIVED = "#1A8050";
const LENT = "#6FA61C";

/**
 * Money in vs money out per day, as a polarity chart on ONE axis:
 * received grows up from the baseline, lent grows down. Hover/tap a day for exact values.
 */
export function CashflowChart({ data }: { data: DayFlow[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const W = 640;
  const H = 220;
  const pad = { top: 12, bottom: 22, left: 4, right: 4 };
  const max = Math.max(1, ...data.map((d) => Math.max(d.received, d.lent)));
  const mid = pad.top + (H - pad.top - pad.bottom) / 2;
  const half = (H - pad.top - pad.bottom) / 2 - 2;
  const slot = (W - pad.left - pad.right) / data.length;
  const bw = Math.max(3, slot - 4); // 2px surface gap each side
  const h = (v: number) => (v / max) * half;
  const totalIn = data.reduce((s, d) => s + d.received, 0);
  const totalOut = data.reduce((s, d) => s + d.lent, 0);
  const hv = hover !== null ? data[hover] : null;

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-bold text-muted">
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-[4px]" style={{ background: RECEIVED }} /> Recebido <b className="tabular text-ink">{formatMT(totalIn, { compact: true })}</b>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-[4px]" style={{ background: LENT }} /> Emprestado <b className="tabular text-ink">{formatMT(totalOut, { compact: true })}</b>
        </span>
        <button type="button" onClick={() => setTable((t) => !t)} className="ml-auto rounded-full bg-[#f0eee8] px-3 py-1 text-xs font-semibold text-ink hover:bg-line">
          {table ? "Ver gráfico" : "Ver tabela"}
        </button>
      </div>

      {table ? (
        <div className="max-h-64 overflow-y-auto rounded-2xl bg-[#f6f5f1]">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-bg text-left text-xs text-muted">
              <tr>
                <th className="px-3 py-2">Dia</th>
                <th className="px-3 py-2 text-right">Recebido</th>
                <th className="px-3 py-2 text-right">Emprestado</th>
              </tr>
            </thead>
            <tbody>
              {[...data].reverse().map((d) => (
                <tr key={d.date} className="border-t border-line">
                  <td className="px-3 py-1.5">{formatDate(d.date, { weekday: "short", day: "numeric", month: "short" })}</td>
                  <td className="tabular px-3 py-1.5 text-right">{formatMT(d.received)}</td>
                  <td className="tabular px-3 py-1.5 text-right">{formatMT(d.lent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full touch-none select-none" role="img" aria-label={`Fluxo dos últimos ${data.length} dias: recebido ${formatMT(totalIn)}, emprestado ${formatMT(totalOut)}`} onMouseLeave={() => setHover(null)}>
            {/* recessive grid */}
            <line x1={0} x2={W} y1={mid} y2={mid} stroke="var(--color-line-strong)" strokeWidth={1.5} />
            <line x1={0} x2={W} y1={mid - half} y2={mid - half} stroke="var(--color-line)" strokeDasharray="3 5" />
            <line x1={0} x2={W} y1={mid + half} y2={mid + half} stroke="var(--color-line)" strokeDasharray="3 5" />
            {data.map((d, i) => {
              const x = pad.left + i * slot + (slot - bw) / 2;
              const hi = h(d.received);
              const lo = h(d.lent);
              const dim = hover !== null && hover !== i;
              return (
                <g key={d.date} opacity={dim ? 0.45 : 1}>
                  {hi > 0 && <path d={roundedBar(x, mid - 1 - hi, bw, hi, "up")} fill={RECEIVED} />}
                  {lo > 0 && <path d={roundedBar(x, mid + 1, bw, lo, "down")} fill={LENT} />}
                  {/* hit target taller than the bars */}
                  <rect x={pad.left + i * slot} y={0} width={slot} height={H} fill="transparent" onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} onTouchStart={() => setHover(i)} />
                </g>
              );
            })}
            {[...new Set([0, Math.floor(data.length / 2), data.length - 1])].map((i) => (
              <text key={i} x={pad.left + i * slot + slot / 2} y={H - 6} textAnchor={i === 0 ? "start" : i === data.length - 1 ? "end" : "middle"} fontSize="12" fontWeight="700" fill="var(--color-muted)">
                {formatDate(data[i].date)}
              </text>
            ))}
          </svg>
          {hv && hover !== null && (
            <div
              className="pointer-events-none absolute top-0 z-10 rounded-2xl bg-forest px-3.5 py-2.5 text-sm text-white shadow-xl"
              style={{ left: `${Math.min(70, Math.max(0, (hover / data.length) * 100 - 10))}%` }}
            >
              <p className="font-bold text-lime">{formatDate(hv.date, { weekday: "long", day: "numeric", month: "short" })}</p>
              <p className="flex items-center gap-1.5 font-bold">
                <span className="size-2.5 rounded-[3px]" style={{ background: RECEIVED }} /> Recebido <span className="tabular ml-auto pl-3">{formatMT(hv.received)}</span>
              </p>
              <p className="flex items-center gap-1.5 font-bold">
                <span className="size-2.5 rounded-[3px]" style={{ background: LENT }} /> Emprestado <span className="tabular ml-auto pl-3">{formatMT(hv.lent)}</span>
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Bar with 4px rounded data-end, square at the baseline. */
function roundedBar(x: number, y: number, w: number, h: number, dir: "up" | "down"): string {
  const r = Math.min(4, w / 2, h);
  if (dir === "up") return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
  return `M${x},${y} V${y + h - r} Q${x},${y + h} ${x + r},${y + h} H${x + w - r} Q${x + w},${y + h} ${x + w},${y + h - r} V${y} Z`;
}

/** Ranked horizontal bars, one series → one colour, values labelled in text ink. */
export function RankedBars({ rows, color = "#1A8050" }: { rows: { label: string; value: number }[]; color?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const total = rows.reduce((s, r) => s + r.value, 0);
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label} title={`${r.label}: ${formatMT(r.value)} (${Math.round((r.value / total) * 100)}%)`}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm font-bold">
            <span>{r.label}</span>
            <span className="tabular text-ink">
              {formatMT(r.value)} <span className="text-muted">· {Math.round((r.value / total) * 100)}%</span>
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-[#ebe9e2]">
            <div className="h-full rounded-full" style={{ width: `${Math.max(2, (r.value / max) * 100)}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/* ───────── Donut (part-to-whole, ≤4 segments, always with a labelled legend) ───────── */

export interface Slice {
  label: string;
  value: number;
  color: string;
}

export function Donut({ slices, center, sub, size = 200 }: { slices: Slice[]; center: string; sub: string; size?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const total = slices.reduce((s, x) => s + x.value, 0);
  const stroke = size * 0.15;
  const r = (size - stroke) / 2 - 2;
  const c = 2 * Math.PI * r;
  const gap = total > 0 && slices.filter((x) => x.value > 0).length > 1 ? 6 : 0; // 2px-ish surface gap between segments
  let acc = 0;
  const hv = hover !== null ? slices[hover] : null;
  return (
    <div className="@container"><div className="flex flex-col items-center gap-5 @[30rem]:flex-row @[30rem]:gap-8">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" role="img" aria-label={slices.map((x) => `${x.label}: ${formatMT(x.value)}`).join(", ")}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#ebe9e2" strokeWidth={stroke} />
          {total > 0 &&
            slices.map((x, i) => {
              const len = (x.value / total) * c;
              const dash = Math.max(0, len - gap);
              const el =
                x.value > 0 ? (
                  <circle
                    key={x.label}
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    fill="none"
                    stroke={x.color}
                    strokeWidth={hover === i ? stroke + 6 : stroke}
                    strokeDasharray={`${dash} ${c - dash}`}
                    strokeDashoffset={-acc}
                    strokeLinecap="butt"
                    style={{ transition: "stroke-width .15s" }}
                    onMouseEnter={() => setHover(i)}
                    onMouseLeave={() => setHover(null)}
                    onClick={() => setHover(hover === i ? null : i)}
                  />
                ) : null;
              acc += len;
              return el;
            })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="tabular text-[1.35rem] leading-tight font-bold tracking-tight">{hv ? formatMT(hv.value, { compact: true }) : center}</p>
            <p className="text-xs font-semibold text-muted">{hv ? hv.label : sub}</p>
          </div>
        </div>
      </div>
      <ul className="grid w-full grid-cols-1 gap-2.5 text-sm">
        {slices.map((x, i) => (
          <li key={x.label} className="flex items-center gap-2.5" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <span className="size-3 shrink-0 rounded-full" style={{ background: x.color }} />
            <span className="flex-1 font-semibold">{x.label}</span>
            <span className="tabular whitespace-nowrap text-muted">{formatMT(x.value, { compact: true })}</span>
            <span className="tabular w-11 text-right font-bold">{total > 0 ? Math.round((x.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div></div>
  );
}

/* ───────── Monthly trend: one series, current month emphasised, the rest recessive ───────── */

export function TrendBars({ data, height = 170 }: { data: { label: string; value: number }[]; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const active = hover ?? data.length - 1;
  return (
    <div>
      <div className="flex items-end gap-2.5" style={{ height }} role="img" aria-label={data.map((d) => `${d.label}: ${formatMT(d.value)}`).join(", ")}>
        {data.map((d, i) => {
          const h = Math.max(4, (d.value / max) * (height - 34));
          const on = i === active;
          return (
            <button
              key={d.label}
              type="button"
              className="relative flex h-full flex-1 flex-col items-center justify-end"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onClick={() => setHover(i)}
              aria-label={`${d.label}: ${formatMT(d.value)}`}
            >
              {on && <span className="tabular absolute -translate-y-full rounded-full bg-forest px-2 py-0.5 text-[0.7rem] font-bold whitespace-nowrap text-lime" style={{ bottom: h + 6 }}>{formatMT(d.value, { compact: true })}</span>}
              <span className={`w-full max-w-11 rounded-t-[10px] rounded-b-[4px] transition-colors ${on ? "bg-forest" : "bg-[#c9d9ce]"}`} style={{ height: h }} />
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex gap-2.5">
        {data.map((d, i) => (
          <span key={d.label} className={`flex-1 text-center text-xs font-semibold ${i === active ? "text-ink" : "text-muted"}`}>
            {d.label}
          </span>
        ))}
      </div>
    </div>
  );
}
