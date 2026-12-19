/*
 * "Trocar ícone": about 1900 icons, grouped the way people think about spending (Comida e bebida,
 * Transporte, Desporto…), with a search that understands Portuguese ("bola", "pão", "skate").
 * The first tab shows the best matches for the field's name, then the common icons.
 */
import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { ICON_GROUPS, iconBank, searchIcons } from "../../shared/iconBank.ts";
import { ICON_KEYS } from "../../shared/icons.ts";
import { useIconPacks } from "../lib/iconPaths.ts";
import { IconById } from "./icons.tsx";
import { Search } from "./fa.tsx";

type Tab = "sug" | number;

export function IconPicker({ value, name, onPick }: { value: string; name: string; onPick: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<Tab>("sug");
  const counts = useMemo(() => {
    const c = ICON_GROUPS.map(() => 0);
    for (const i of iconBank()) c[i.group]++;
    return c;
  }, []);
  const suggestions = useMemo(() => [...new Set([...searchIcons(name, 24).map((i) => i.id), ...ICON_KEYS])], [name]);
  const shown = useMemo(() => {
    if (q.trim()) return searchIcons(q, 150).map((i) => i.id);
    if (tab === "sug") return suggestions;
    return iconBank()
      .filter((i) => i.group === tab)
      .map((i) => i.id);
  }, [q, tab, suggestions]);
  const ready = useIconPacks(shown.some((id) => id.startsWith("fab:")) ? ["solid", "brands"] : ["solid"]);
  const tabs: [Tab, string][] = [["sug", "Sugeridos"], ...ICON_GROUPS.map((g, i) => [i, `${g} · ${counts[i]}`] as [Tab, string])];

  return (
    <div className="grid gap-3 rounded-[22px] bg-[#f6f5f0] p-3">
      <div className="relative">
        <Search className="absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" />
        <input className="field !bg-white !pl-11" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Procurar: skate, bola, pão, igreja…" aria-label="Procurar ícone" />
      </div>
      {!q.trim() && (
        <div className="-mx-3 flex gap-1.5 overflow-x-auto px-3 pb-0.5 [scrollbar-width:none]" role="tablist" aria-label="Grupos de ícones">
          {tabs.map(([k, label]) => (
            <button key={String(k)} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${tab === k ? "bg-forest text-white" : "bg-white text-ink shadow-sm"}`}>
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="grid max-h-64 grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1.5 overflow-y-auto overscroll-contain pr-0.5" aria-busy={!ready}>
        {shown.map((id) => (
          <motion.button
            key={id}
            type="button"
            whileTap={{ scale: 0.88 }}
            title={id.slice(id.indexOf(":") + 1).replace(/-/g, " ")}
            aria-label={id.slice(id.indexOf(":") + 1).replace(/-/g, " ")}
            aria-pressed={value === id}
            onClick={() => onPick(id)}
            className={`grid aspect-square place-items-center rounded-2xl transition-colors ${value === id ? "bg-forest text-lime" : "bg-white text-forest hover:bg-lime/40"}`}
          >
            <IconById id={id} className="size-[1.15rem]" />
          </motion.button>
        ))}
      </div>
      {!shown.length && <p className="py-4 text-center text-sm text-muted">Nenhum ícone com “{q}”. Tenta outra palavra (em português ou inglês).</p>}
    </div>
  );
}
