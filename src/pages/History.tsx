/*
 * Histórico: every movement ever recorded, by day, with search and filters (what, when, which
 * wallet, which category). Any day can be opened and corrected, and a spending forgotten on an
 * earlier day can be added with its real date.
 */
import { useMemo, useState } from "react";
import type { Txn } from "../../shared/types.ts";
import { feeOf } from "../../shared/money.ts";
import { addDays, addMonths, formatDate, formatMT, monthOf } from "../../shared/format.ts";
import { useData } from "../lib/store.tsx";
import { useQuick } from "../components/forms.tsx";
import { TxnList } from "../components/money.tsx";
import { Picker } from "../components/Picker.tsx";
import { DateField } from "../components/DateField.tsx";
import { CatIcon, WalletMark } from "../components/icons.tsx";
import { Button } from "../components/ui.tsx";
import { CalendarClock, Plus, Search } from "../components/fa.tsx";

type Kind = "tudo" | "despesa" | "receita" | "transferencia";
type Period = "hoje" | "ontem" | "7" | "mes" | "passado" | "datas" | "tudo";

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

export function HistoryPage() {
  const { db, pf } = useData();
  const quick = useQuick();
  const qs = new URLSearchParams(window.location.search);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<Kind>((qs.get("tipo") as Kind) || "tudo");
  const [period, setPeriod] = useState<Period>((qs.get("periodo") as Period) || "mes");
  const [from, setFrom] = useState(addDays(pf.today, -30));
  const [to, setTo] = useState(pf.today);
  const [walletId, setWallet] = useState("");
  const [categoryId, setCategory] = useState("");

  const range = useMemo((): [string, string] => {
    const t = pf.today;
    switch (period) {
      case "hoje":
        return [t, t];
      case "ontem":
        return [addDays(t, -1), addDays(t, -1)];
      case "7":
        return [addDays(t, -6), t];
      case "mes":
        return [`${monthOf(t)}-01`, t];
      case "passado": {
        const m = monthOf(addMonths(`${monthOf(t)}-01`, -1));
        return [`${m}-01`, addDays(`${monthOf(t)}-01`, -1)];
      }
      case "datas":
        return from <= to ? [from, to] : [to, from];
      default:
        return ["0000-01-01", "9999-12-31"];
    }
  }, [period, from, to, pf.today]);

  const list = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean);
    const wallet = new Map(db.wallets.map((w) => [w.id, w.name]));
    const cat = new Map(db.categories.map((c) => [c.id, c.name]));
    const person = new Map(db.people.map((p) => [p.id, p.name]));
    return db.txns.filter((t) => {
      if (t.date < range[0] || t.date > range[1]) return false;
      if (kind !== "tudo" && t.kind !== kind) return false;
      if (walletId && t.walletId !== walletId && t.toWalletId !== walletId) return false;
      if (categoryId && t.categoryId !== categoryId) return false;
      if (!words.length) return true;
      const hay = norm(
        [t.note, cat.get(t.categoryId ?? ""), wallet.get(t.walletId), wallet.get(t.toWalletId ?? ""), person.get(t.personId ?? ""), t.adjust ? "acerto de saldo" : "", feeOf(t) ? "taxa" : "", (t.amount / 100).toString(), formatMT(t.amount)].join(" "),
      );
      return words.every((w) => hay.includes(w) || hay.replace(/\s/g, "").includes(w));
    });
  }, [db, q, kind, range, walletId, categoryId]);

  const totals = useMemo(() => {
    let inn = 0;
    let out = 0;
    let fees = 0;
    for (const t of list as Txn[]) {
      if (t.adjust) continue;
      fees += feeOf(t);
      if (t.kind === "receita") inn += t.amount;
      else if (t.kind === "despesa") out += t.amount;
    }
    return { inn, out: out + fees, fees };
  }, [list]);

  const periods: [Period, string][] = [
    ["hoje", "Hoje"],
    ["ontem", "Ontem"],
    ["7", "7 dias"],
    ["mes", "Este mês"],
    ["passado", "Mês passado"],
    ["datas", "Escolher datas"],
    ["tudo", "Tudo"],
  ];
  const kinds: [Kind, string][] = [
    ["tudo", "Tudo"],
    ["despesa", "Despesas"],
    ["receita", "Receitas"],
    ["transferencia", "Transferências"],
  ];
  const chip = (on: boolean) => `shrink-0 rounded-full px-3.5 py-2 text-sm font-semibold transition ${on ? "bg-forest text-white" : "bg-white shadow-sm"}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Histórico</h1>
          <p className="text-sm text-muted">Tudo o que entrou e saiu. Toca num movimento para o ver ou corrigir.</p>
        </div>
        <Button small onClick={() => quick.open("txn", { txnPreset: { kind: "despesa", date: addDays(pf.today, -1) } })}>
          <CalendarClock className="size-4" /> Gasto de outro dia
        </Button>
      </div>

      <div className="relative">
        <Search className="absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" />
        <input className="field !pl-11" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Procurar: pão, chapa, renda, 500, M-Pesa…" aria-label="Procurar no histórico" />
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="radiogroup" aria-label="Período">
        {periods.map(([k, l]) => (
          <button key={k} type="button" role="radio" aria-checked={period === k} onClick={() => setPeriod(k)} className={chip(period === k)}>
            {l}
          </button>
        ))}
      </div>
      {period === "datas" && (
        <div className="grid grid-cols-2 gap-3">
          <label className="grid gap-1 text-sm font-semibold text-muted">
            De
            <DateField value={from} onChange={setFrom} max={pf.today} title="Desde" />
          </label>
          <label className="grid gap-1 text-sm font-semibold text-muted">
            Até
            <DateField value={to} onChange={setTo} max={pf.today} title="Até" />
          </label>
        </div>
      )}

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="radiogroup" aria-label="Tipo">
        {kinds.map(([k, l]) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={chip(kind === k)}>
            {l}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Picker
          value={walletId}
          onChange={setWallet}
          title="Carteira"
          variant="box"
          options={[{ value: "", label: "Todas as carteiras" }, ...db.wallets.map((w) => ({ value: w.id, label: w.name, icon: <WalletMark wallet={w} size={28} /> }))]}
        />
        <Picker
          value={categoryId}
          onChange={setCategory}
          title="Categoria"
          variant="box"
          options={[{ value: "", label: "Todas as categorias" }, ...db.categories.map((c) => ({ value: c.id, label: c.name, icon: <CatIcon category={c} /> }))]}
        />
      </div>

      <section className="grid grid-cols-3 gap-2">
        <div className="rounded-[22px] bg-leaf-soft p-3">
          <p className="text-xs font-semibold text-muted">Entrou</p>
          <p className="font-bold text-leaf-dark tabular-nums">{formatMT(totals.inn, { compact: true })}</p>
        </div>
        <div className="rounded-[22px] bg-coral-soft p-3">
          <p className="text-xs font-semibold text-muted">Saiu</p>
          <p className="font-bold tabular-nums">{formatMT(totals.out, { compact: true })}</p>
        </div>
        <div className="rounded-[22px] bg-white p-3 shadow-sm">
          <p className="text-xs font-semibold text-muted">Taxas</p>
          <p className="font-bold tabular-nums">{formatMT(totals.fees, { compact: true })}</p>
        </div>
      </section>
      <p className="-mt-2 text-xs text-muted">
        {list.length} movimento(s){period !== "tudo" ? ` · ${range[0] === range[1] ? formatDate(range[0]) : `${formatDate(range[0])} a ${formatDate(range[1])}`}` : ""}. “Saiu” inclui as taxas.
      </p>

      <TxnList
        txns={list}
        dayTotals
        onPick={(t) => quick.open("txn", { txn: t })}
        empty={
          <div className="card grid justify-items-center gap-3 p-6 text-center">
            <p className="text-muted">Nada encontrado com estes filtros.</p>
            <Button small tone="white" onClick={() => quick.open("txn", { txnPreset: { kind: "despesa", date: range[0] === range[1] ? range[0] : pf.today } })}>
              <Plus className="size-4" /> Registar {range[0] === range[1] && range[0] !== pf.today ? `em ${formatDate(range[0])}` : "um movimento"}
            </Button>
          </div>
        }
      />
    </div>
  );
}
