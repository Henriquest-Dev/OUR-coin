import { useState } from "react";
import type { DayFlow } from "../../shared/finance.ts";
import { formatDate, formatMT } from "../../shared/format.ts";

const RECEIVED = "#1FA463";
const LENT = "#3B6FE0";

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
        <button type="button" onClick={() => setTable((t) => !t)} className="ml-auto text-xs font-extrabold text-sky-dark underline-offset-2 hover:underline">
          {table ? "Ver gráfico" : "Ver tabela"}
        </button>
      </div>

      {table ? (
        <div className="max-h-64 overflow-y-auto rounded-xl border-2 border-line">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-bg text-left text-xs text-muted uppercase">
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
              className="pointer-events-none absolute top-0 z-10 rounded-xl border-2 border-line bg-white px-3 py-2 text-sm shadow-lg"
              style={{ left: `${Math.min(70, Math.max(0, (hover / data.length) * 100 - 10))}%` }}
            >
              <p className="font-black">{formatDate(hv.date, { weekday: "long", day: "numeric", month: "short" })}</p>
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
export function RankedBars({ rows, color = "#3B6FE0" }: { rows: { label: string; value: number }[]; color?: string }) {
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
          <div className="h-3 rounded-full bg-line/70">
            <div className="h-full rounded-full" style={{ width: `${Math.max(2, (r.value / max) * 100)}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
