/*
 * Cards for what the assistant does in the personal-finance area. A fresh action is carried out at
 * once (the person already asked for it in the chat) and the card shows what was done, with
 * "Desfazer" to take it back. Older or incomplete ones keep the Confirmar / Descartar buttons and
 * every field can be changed in the card (pencil).
 */
import { DateField, TimeField } from "./DateField.tsx";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowDownLeft, ArrowLeftRight, ArrowRight, ArrowUpRight, Bell, Briefcase, CalendarClock, Check, Pencil, Plus, Tags, Trash2, Undo2, UserPlus, Wallet as WalletIcon, X } from "./fa.tsx";
import { INCOME_KINDS, REPEATS, WALLET_KINDS, type IncomeKind, type ReminderRepeat, type TxnKind, type WalletKind } from "../../shared/types.ts";
import { formatDate, formatMT, formatPhone, normalizePhone, parseMT, today } from "../../shared/format.ts";
import { walletViews } from "../../shared/money.ts";
import { useData } from "../lib/store.tsx";
import { Button } from "./ui.tsx";
import { CatIcon, ProviderMark, WalletMark } from "./icons.tsx";
import { Picker } from "./Picker.tsx";
import { iconOf } from "../../shared/icons.ts";
import { PROVIDERS, provider as providerById } from "../../shared/providers.ts";

type Input = Record<string, unknown>;
export const PERSONAL_TOOLS = ["propose_transaction", "propose_categories", "propose_wallet", "propose_fixed_bill", "propose_income", "propose_person", "propose_reminder"];

const toCents = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
};
const isoDate = (v: unknown, fallback = today()) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : fallback);
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const dayOf = (v: unknown) => {
  const n = Math.round(Number(v));
  return n >= 1 && n <= 31 ? n : undefined;
};
/** letters and digits only, no accents: "M-I-emola" → "miemola" */
const squash = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
/** an id, or failing that the closest name ("emola", "M-I-emola", "e mola" → e-Mola) */
function matchId(v: unknown, list: { id: string; name: string }[]): string {
  if (typeof v !== "string" || !v) return "";
  if (list.some((x) => x.id === v)) return v;
  const q = squash(v);
  if (!q) return "";
  const exact = list.find((x) => squash(x.name) === q);
  if (exact) return exact.id;
  const part = list.find((x) => {
    const n = squash(x.name);
    return n.length >= 3 && (q.includes(n) || n.includes(q));
  });
  return part?.id ?? "";
}
/** cents → "1250,5" for an input box */
const mtText = (c: number) => (c ? String(c / 100).replace(".", ",") : "");
const NEW = "__novo";
/** actions already carried out in this tab (guards against running one twice) */
const RAN = new Set<string>();

/* ── small editable pieces ── */

const box = "w-full min-w-0 rounded-xl border border-black/10 bg-white px-3 py-2 text-[0.95rem] outline-none focus-visible:ring-2 focus-visible:ring-forest disabled:opacity-60";

function F({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`grid gap-1 ${wide ? "col-span-2" : ""}`}>
      <span className="text-xs font-semibold text-muted">{label}</span>
      {children}
    </label>
  );
}

/** "Registar despesa?" → "Despesa registada" */
function doneTitle(t: string) {
  const map: [RegExp, string][] = [
    [/^Registar despesa\?$/, "Despesa registada"],
    [/^Registar receita\?$/, "Receita registada"],
    [/^Transferir entre carteiras\?$/, "Transferência feita"],
    [/^Criar carteira\?$/, "Carteira criada"],
    [/^Criar despesa fixa\?$/, "Despesa fixa criada"],
    [/^Adicionar pessoa\?$/, "Pessoa adicionada"],
    [/^Criar lembrete\?$/, "Lembrete criado"],
    [/^Criar categoria\?$/, "Categoria criada"],
    [/^Criar (\d+) categorias\?$/, "$1 categorias criadas"],
    [/^Registar (.+)\?$/, "Registado: $1"],
  ];
  for (const [re, out] of map) if (re.test(t)) return t.replace(re, out);
  return t.replace(/\?$/, "");
}

function Shell({
  tone,
  icon,
  title,
  children,
  edit,
  state,
  onConfirm,
  onDiscard,
  editing,
  setEditing,
  confirmLabel = "Confirmar",
  disabled,
  auto,
  onUndo,
  runKey,
}: {
  tone: "lime" | "coral" | "leaf" | "sky";
  icon: ReactNode;
  title: string;
  children: ReactNode;
  /** the same proposal as fields the person can change */
  edit?: ReactNode;
  state?: string;
  onConfirm: () => Promise<string>;
  onDiscard: () => void;
  editing: boolean;
  setEditing: (v: boolean) => void;
  confirmLabel?: string;
  disabled?: boolean;
  /** carry it out right away (a fresh request from the chat) */
  auto?: boolean;
  /** takes back what was done; absent when there is nothing to undo */
  onUndo?: () => Promise<void>;
  runKey?: string;
}) {
  const [busy, setBusy] = useState(false);
  const started = useRef(false);
  useEffect(() => {
    if (!auto || state || disabled || started.current || (runKey && RAN.has(runKey))) return;
    started.current = true;
    if (runKey) RAN.add(runKey);
    setBusy(true);
    void onConfirm().finally(() => setBusy(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);
  const bg = { lime: "bg-lime-soft", coral: "bg-coral-soft", leaf: "bg-leaf-soft", sky: "bg-[#e8eefb]" }[tone];
  const done = state?.startsWith("Confirmado");
  const undone = state?.startsWith("Desfeito");
  const working = busy && !state;
  return (
    <motion.div layout initial={{ opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 320, damping: 28 }} className={`mt-3 overflow-hidden rounded-[20px] p-3 ${bg}`}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-forest uppercase [&>svg]:size-4">
          {icon} {done ? doneTitle(title) : undone ? "Desfeito" : working ? "A fazer…" : title}
        </p>
        {!state && !working && edit && (
          <button
            type="button"
            onClick={() => setEditing(!editing)}
            className={`flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition ${editing ? "bg-forest text-white" : "bg-white/80 text-forest hover:bg-white"}`}
            aria-pressed={editing}
          >
            {editing ? <Check className="size-3.5" /> : <Pencil className="size-3.5" />} {editing ? "Pronto" : "Editar"}
          </button>
        )}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={editing && !state ? "e" : "v"} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }} className="text-[0.95rem]">
          {editing && !state ? edit : children}
        </motion.div>
      </AnimatePresence>
      {working ? (
        <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-muted">
          <motion.span className="size-3.5 rounded-full border-2 border-forest border-t-transparent" animate={{ rotate: 360 }} transition={{ duration: 0.8, repeat: Infinity, ease: "linear" }} /> A guardar…
        </p>
      ) : state ? (
        <div className="mt-2 flex items-center justify-between gap-2">
          <p className={`flex items-center gap-1.5 text-sm font-semibold ${done ? "text-leaf-dark" : state.startsWith("Erro") ? "text-coral-dark" : "text-muted"}`}>
            {done ? (
              <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 600, damping: 16 }} className="grid size-5 place-items-center rounded-full bg-leaf text-white">
                <Check className="size-3" strokeWidth={3} />
              </motion.span>
            ) : null}
            {done ? "Feito" : undone ? "Desfeito" : state.startsWith("Descartado") ? "Descartado" : state}
          </p>
          {done && onUndo && (
            <motion.button
              type="button"
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              whileTap={{ scale: 0.94 }}
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onUndo();
                } finally {
                  setBusy(false);
                }
              }}
              className="flex h-8 items-center gap-1.5 rounded-full bg-white/90 px-3 text-xs font-bold text-forest"
            >
              <Undo2 className="size-3.5" /> {busy ? "A desfazer…" : "Desfazer"}
            </motion.button>
          )}
        </div>
      ) : (
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <Button
            small
            disabled={busy || disabled}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
              } finally {
                setBusy(false);
              }
            }}
          >
            <Check className="size-4" strokeWidth={3} /> {busy ? "A guardar…" : confirmLabel}
          </Button>
          <Button small tone="white" onClick={onDiscard}>
            <X className="size-4" strokeWidth={3} /> Descartar
          </Button>
        </div>
      )}
    </motion.div>
  );
}

export function PersonalToolCard({ name, input: i, state, mark, auto, runKey }: { name: string; input: Input; state?: string; mark: (outcome: string) => void; auto?: boolean; runKey?: string }) {
  const { db, pf, mutate: rawMutate } = useData();
  // what this card created, so "Desfazer" can remove it again
  const created = useRef<{ op: string; id: string }[]>([]);
  const mutate: typeof rawMutate = async (op, data, ok) => {
    const id = await rawMutate(op, data, ok);
    if (op.endsWith(".upsert") && !(data as { id?: string }).id && id) created.current.push({ op: op.replace(".upsert", ".delete"), id });
    return id;
  };
  const undo = async () => {
    for (const c of [...created.current].reverse()) await rawMutate(c.op as "txn.delete", { id: c.id }).catch(() => {});
    created.current = [];
    mark("Desfeito pelo dono: o que tinhas feito foi apagado. Não voltes a fazer sem a pessoa pedir.");
  };
  const [editing, setEditing] = useState(false);
  const [changed, setChanged] = useState(false);
  const wallets = walletViews(db, pf.today.slice(0, 7)).filter((v) => !v.wallet.archived);
  // the assistant should send ids, but a name (even misheard: "M-I-emola") is understood too
  const walletOk = (id: unknown) => matchId(id, wallets.map((w) => w.wallet));
  const catOk = (id: unknown) => matchId(id, db.categories);
  const personOk = (id: unknown) => matchId(id, db.people);

  // every field the assistant filled, kept as text so the person can change it
  const [f, setF] = useState(() => {
    const kind: TxnKind = (["despesa", "receita", "transferencia"] as const).includes(i.kind as TxnKind) ? (i.kind as TxnKind) : "despesa";
    const walletId = walletOk(i.wallet_id) || wallets.find((w) => w.wallet.kind === "dinheiro")?.wallet.id || wallets[0]?.wallet.id || "";
    const txDate = isoDate(i.date) > today() ? today() : isoDate(i.date);
    const remDate = isoDate(i.date) < today() ? today() : isoDate(i.date);
    return {
      kind,
      amount: mtText(name === "propose_wallet" ? Math.round(Number(i.balance_mt) * 100) || 0 : Math.max(0, Math.round(Number(i.amount_mt) * 100) || 0)),
      walletId: name === "propose_transaction" ? walletId : walletOk(i.wallet_id),
      toWalletId: walletOk(i.to_wallet_id) || wallets.find((w) => w.wallet.id !== walletId)?.wallet.id || "",
      categoryId: catOk(i.category_id),
      newCategory: "",
      personId: personOk(i.person_id),
      note: str(i.note),
      fee: mtText(Math.max(0, Math.round(Number(i.fee_mt) * 100) || 0)),
      notes: str(i.notes).slice(0, 500),
      date: name === "propose_reminder" ? remDate : txDate,
      name: str(i.name).slice(0, 80),
      day: String(dayOf(i.day) ?? (name === "propose_fixed_bill" ? 1 : "")),
      phone: str(i.phone) ? formatPhone(normalizePhone(str(i.phone))) : "",
      relation: str(i.relation).slice(0, 40),
      title: str(i.title).slice(0, 120),
      time: /^\d{2}:\d{2}$/.test(str(i.time)) ? str(i.time) : "",
      repeat: (str(i.repeat) in REPEATS ? str(i.repeat) : "nunca") as ReminderRepeat,
      message: str(i.message).slice(0, 2000),
      incomeKind: (str(i.kind) in INCOME_KINDS ? str(i.kind) : "outro") as IncomeKind,
      report: i.report === true || i.kind === "resumo",
    };
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setChanged(true);
    setF((x) => ({ ...x, [k]: v }));
  };
  const txt = (k: "amount" | "note" | "name" | "day" | "phone" | "relation" | "title" | "message" | "newCategory" | "date" | "time" | "fee" | "notes") => ({
    value: f[k],
    onChange: (e: { target: { value: string } }) => set(k, e.target.value),
  });
  const cents = parseMT(f.amount) ?? 0;
  const day = dayOf(f.day);
  const ph = f.phone ? normalizePhone(f.phone) : "";
  const phoneOk = !ph || ph.length >= 9;
  const by = () => (changed ? " (ajustado pelo dono)" : "");

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      mark(`Confirmado: ${ok}${by()}`);
      return ok;
    } catch (e) {
      mark(`Erro ao guardar: ${(e as Error).message}`);
      return "";
    }
  };
  const discard = () => mark("Descartado pelo dono.");
  const walletName = (id: string) => db.wallets.find((w) => w.id === id)?.name ?? "—";
  const shell = { state, onDiscard: discard, editing, setEditing, auto, runKey, onUndo: created.current.length ? undo : undefined };

  const walletOptions = (exclude?: string) =>
    wallets
      .filter((w) => w.wallet.id !== exclude)
      .map((w) => ({ value: w.wallet.id, label: w.wallet.name, hint: formatMT(w.balance), icon: <WalletMark wallet={w.wallet} size={36} /> }));
  const walletSelect = (k: "walletId" | "toWalletId", opts: { none?: string; exclude?: string; variant?: "box" | "pill" } = {}) => (
    <Picker
      variant={opts.variant ?? "box"}
      title={k === "toWalletId" ? "Para que carteira" : "Que carteira"}
      value={f[k]}
      onChange={(v) => set(k, v)}
      disabled={!!state}
      options={[...(opts.none !== undefined ? [{ value: "", label: opts.none }] : []), ...walletOptions(opts.exclude)]}
    />
  );
  /** field picker that also lets the person write a new one */
  const categorySelect = (kind: "despesa" | "receita", variant: "box" | "pill" = "box") => (
    <>
      <Picker
        variant={variant}
        title={kind === "receita" ? "De onde veio?" : "Em quê?"}
        value={f.categoryId === NEW ? "" : f.categoryId}
        placeholder={f.categoryId === NEW ? f.newCategory || "Nova categoria" : "Sem categoria"}
        onChange={(v) => set("categoryId", v)}
        disabled={!!state}
        options={[
          { value: "", label: "Sem categoria" },
          ...db.categories.filter((c) => c.kind === kind).map((c) => ({ value: c.id, label: c.name, icon: <CatIcon category={c} />, hint: c.budget ? `Limite ${formatMT(c.budget, { compact: true })} por mês` : undefined })),
        ]}
        create={{ label: "Nova categoria", onPick: () => (set("categoryId", NEW), setEditing(true)) }}
      />
      {f.categoryId === NEW && editing && <input className={box} {...txt("newCategory")} placeholder="Nome da nova categoria" autoFocus maxLength={40} />}
    </>
  );
  /** creates the field the person wrote, if any, and returns its id */
  const resolveCategory = async (kind: "despesa" | "receita") => {
    if (f.categoryId !== NEW) return f.categoryId || undefined;
    const nm = f.newCategory.trim();
    if (!nm) return undefined;
    const existing = db.categories.find((c) => c.kind === kind && c.name.toLowerCase() === nm.toLowerCase());
    return existing?.id ?? (await mutate("category.upsert", { name: nm, kind, icon: iconOf(undefined, nm, kind) }));
  };
  const catLabel = () => (f.categoryId === NEW ? f.newCategory.trim() : db.categories.find((c) => c.id === f.categoryId)?.name);

  if (name === "propose_transaction") {
    const kind = f.kind;
    const icon = kind === "receita" ? <ArrowDownLeft /> : kind === "transferencia" ? <ArrowLeftRight /> : <ArrowUpRight />;
    const noWallets = wallets.length === 0;
    const catKind = kind === "receita" ? "receita" : "despesa";
    return (
      <Shell
        {...shell}
        tone={kind === "receita" ? "leaf" : kind === "transferencia" ? "sky" : "coral"}
        icon={icon}
        title={kind === "receita" ? "Registar receita?" : kind === "transferencia" ? "Transferir entre carteiras?" : "Registar despesa?"}
        disabled={noWallets || !cents || f.date > today() || (kind === "transferencia" && (!f.toWalletId || f.toWalletId === f.walletId))}
        edit={
          <div className="grid grid-cols-2 gap-2">
            <F label="Tipo" wide>
              <div className="flex gap-1.5">
                {(["despesa", "receita", "transferencia"] as const).map((k) => (
                  <button key={k} type="button" onClick={() => set("kind", k)} className={`flex-1 rounded-full py-1.5 text-sm font-semibold transition ${kind === k ? "bg-forest text-white" : "bg-white text-ink"}`}>
                    {k === "despesa" ? "Despesa" : k === "receita" ? "Receita" : "Transferência"}
                  </button>
                ))}
              </div>
            </F>
            <F label="Valor (MT)">
              <input className={box} {...txt("amount")} inputMode="decimal" />
            </F>
            <F label="Data">
              <DateField variant="box" max={today()} value={f.date} onChange={(v) => set("date", v)} />
            </F>
            <F label={kind === "receita" ? "Entra em" : "Sai de"}>{walletSelect("walletId")}</F>
            {kind === "transferencia" ? <F label="Para">{walletSelect("toWalletId", { exclude: f.walletId })}</F> : <F label="Em quê?">{categorySelect(catKind)}</F>}
            <F label="Taxa (MT)">
              <input className={box} {...txt("fee")} inputMode="decimal" placeholder="Sem taxa" />
            </F>
            <F label="Descrição" wide>
              <input className={box} {...txt("note")} placeholder="Para onde foi / de onde veio" maxLength={200} />
            </F>
            <F label="Pessoa" wide>
              <Picker
                variant="box"
                title="Pessoa"
                value={f.personId}
                onChange={(v) => set("personId", v)}
                options={[{ value: "", label: "Ninguém" }, ...db.people.map((p) => ({ value: p.id, label: p.name, hint: p.relation }))]}
              />
            </F>
          </div>
        }
        onConfirm={() =>
          run(async () => {
            const categoryId = kind === "transferencia" ? undefined : await resolveCategory(catKind);
            await mutate(
              "txn.upsert",
              {
                kind,
                amount: cents,
                date: f.date,
                walletId: f.walletId,
                toWalletId: kind === "transferencia" ? f.toWalletId : undefined,
                categoryId,
                personId: f.personId || undefined,
                note: f.note || undefined,
                fee: parseMT(f.fee || "0") || undefined,
              },
              kind === "receita" ? "Receita registada" : kind === "transferencia" ? "Transferência feita" : "Despesa registada",
            );
          }, `${kind} de ${formatMT(cents)} na carteira ${walletName(f.walletId)}.`)
        }
      >
        <p className={`text-xl font-bold tabular-nums ${kind === "receita" ? "text-leaf-dark" : kind === "despesa" ? "text-coral-dark" : ""}`}>
          {kind === "receita" ? "+" : kind === "despesa" ? "−" : ""}
          {formatMT(cents)}
        </p>
        <p className="text-sm text-muted">{[f.note, f.personId ? db.people.find((p) => p.id === f.personId)?.name : "", formatDate(f.date)].filter(Boolean).join(" · ")}</p>
        {(!state || state.startsWith("Confirmado")) && (
          <>
            <BalanceShift wallets={wallets} id={f.walletId} delta={kind === "receita" ? cents : -cents} applied={!!state} onFlip={kind === "despesa" && !state ? () => set("kind", "receita") : undefined} />
            {kind === "transferencia" && <BalanceShift wallets={wallets} id={f.toWalletId} delta={cents} applied={!!state} />}
          </>
        )}
        {state ? null : noWallets ? (
          <p className="mt-2 text-sm font-semibold text-coral-dark">Primeiro crie as carteiras (no Início).</p>
        ) : (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-sm">
            <span className="text-muted">{kind === "receita" ? "Entra em" : "Sai de"}</span>
            {walletSelect("walletId", { variant: "pill" })}
            {kind === "transferencia" ? (
              <>
                <span className="text-muted">para</span>
                {walletSelect("toWalletId", { variant: "pill", exclude: f.walletId })}
              </>
            ) : f.categoryId === NEW ? (
              <span className="rounded-full bg-white px-2.5 py-1 font-semibold">{catLabel() || "Nova categoria"}</span>
            ) : (
              categorySelect(catKind, "pill")
            )}
          </div>
        )}
      </Shell>
    );
  }

  if (name === "propose_categories") {
    return <CategoriesCard input={i} state={state} mark={mark} auto={auto} runKey={runKey} />;
  }

  if (name === "propose_wallet") {
    const prov = providerById(str(i.provider)) ?? PROVIDERS.find((p) => p.id === str(i.kind));
    const kindW = (prov?.kind ?? (str(i.kind) in WALLET_KINDS ? str(i.kind) : "outro")) as WalletKind;
    const nm = f.name.slice(0, 40) || prov?.name || WALLET_KINDS[kindW];
    const balance = (f.amount.trim().startsWith("-") ? -1 : 1) * (parseMT(f.amount.replace("-", "")) ?? 0);
    return (
      <Shell
        {...shell}
        tone="lime"
        icon={<WalletIcon />}
        title="Criar carteira?"
        edit={
          <div className="grid grid-cols-2 gap-2">
            <F label="Nome">
              <input className={box} {...txt("name")} placeholder={prov?.name ?? "Nome"} maxLength={40} />
            </F>
            <F label="Saldo de hoje (MT)">
              <input className={box} {...txt("amount")} inputMode="decimal" />
            </F>
          </div>
        }
        onConfirm={() =>
          run(
            () => mutate("wallet.upsert", { name: nm, kind: kindW, provider: prov?.id, color: prov?.color, initialBalance: balance }, "Carteira criada"),
            `carteira ${nm} criada com ${formatMT(balance)}.`,
          )
        }
      >
        <div className="flex items-center gap-3">
          <ProviderMark p={prov ?? PROVIDERS.find((p) => p.id === "outro")!} size={40} rounded="xl" />
          <div className="min-w-0">
            <p className="font-bold">{nm}</p>
            <p className="text-sm text-muted">
              {WALLET_KINDS[kindW]} · saldo de hoje <b className="text-ink">{formatMT(balance)}</b>
            </p>
          </div>
        </div>
      </Shell>
    );
  }

  if (name === "propose_fixed_bill") {
    const nm = f.name.slice(0, 60);
    return (
      <Shell
        {...shell}
        tone="coral"
        icon={<CalendarClock />}
        title="Criar despesa fixa?"
        disabled={!nm || !cents || !day}
        edit={
          <div className="grid grid-cols-2 gap-2">
            <F label="O que é" wide>
              <input className={box} {...txt("name")} maxLength={60} />
            </F>
            <F label="Valor por mês (MT)">
              <input className={box} {...txt("amount")} inputMode="decimal" />
            </F>
            <F label="Dia do mês">
              <input className={box} {...txt("day")} inputMode="numeric" maxLength={2} />
            </F>
            <F label="Em quê?">{categorySelect("despesa")}</F>
            <F label="Paga com">{walletSelect("walletId", { none: "Na altura" })}</F>
          </div>
        }
        onConfirm={() =>
          run(async () => {
            const categoryId = await resolveCategory("despesa");
            await mutate("bill.upsert", { name: nm, amount: cents, day: day ?? 1, categoryId, walletId: f.walletId || undefined, active: true }, "Despesa fixa criada");
          }, `despesa fixa ${nm} de ${formatMT(cents)} no dia ${day}.`)
        }
      >
        <p className="font-bold">
          {nm} · <span className="tabular-nums">{formatMT(cents)}</span>
        </p>
        <p className="text-sm text-muted">
          Todos os meses, dia {day ?? "?"}
          {catLabel() ? ` · ${catLabel()}` : ""}
          {f.walletId ? ` · paga com ${walletName(f.walletId)}` : ""}
        </p>
      </Shell>
    );
  }

  if (name === "propose_income") {
    const k = f.incomeKind;
    const nm = f.name.slice(0, 60) || INCOME_KINDS[k];
    return (
      <Shell
        {...shell}
        tone="leaf"
        icon={<Briefcase />}
        title={`Registar ${INCOME_KINDS[k].toLowerCase()}?`}
        disabled={!!f.day && !day}
        edit={
          <div className="grid grid-cols-2 gap-2">
            <F label="Tipo">
              <Picker variant="box" title="Tipo de rendimento" value={k} onChange={(v) => set("incomeKind", v as IncomeKind)} options={Object.entries(INCOME_KINDS).map(([v, l]) => ({ value: v, label: l }))} />
            </F>
            <F label="Nome">
              <input className={box} {...txt("name")} placeholder={INCOME_KINDS[k]} maxLength={60} />
            </F>
            <F label="Valor (MT)">
              <input className={box} {...txt("amount")} inputMode="decimal" placeholder="Variável" />
            </F>
            <F label="Dia do mês">
              <input className={box} {...txt("day")} inputMode="numeric" maxLength={2} placeholder="Sem dia certo" />
            </F>
            <F label="Entra na carteira" wide>
              {walletSelect("walletId", { none: "Na altura" })}
            </F>
            <F label="Justificação" wide>
              <input className={box} {...txt("notes")} placeholder="De onde vem e para quê" maxLength={500} />
            </F>
          </div>
        }
        onConfirm={() =>
          run(
            () => mutate("income.upsert", { name: nm, kind: k, amount: cents, day, walletId: f.walletId || undefined, notes: f.notes || undefined, active: true }, "Rendimento guardado"),
            `${INCOME_KINDS[k]} ${nm} guardado.`,
          )
        }
      >
        <p className="font-bold">
          {nm} · <span className="tabular-nums">{cents ? formatMT(cents) : "valor variável"}</span>
        </p>
        <p className="text-sm text-muted">
          {day ? `Entra no dia ${day}` : "Sem dia certo"}
          {f.walletId ? ` · em ${walletName(f.walletId)}` : ""}
        </p>
      </Shell>
    );
  }

  if (name === "propose_person") {
    const nm = f.name.trim();
    return (
      <Shell
        {...shell}
        tone="lime"
        icon={<UserPlus />}
        title="Adicionar pessoa?"
        disabled={!nm || !phoneOk}
        edit={
          <div className="grid grid-cols-2 gap-2">
            <F label="Nome" wide>
              <input className={box} {...txt("name")} maxLength={80} />
            </F>
            <F label="WhatsApp / telefone">
              <input className={box} {...txt("phone")} inputMode="tel" placeholder="84 123 4567" />
            </F>
            <F label="Relação">
              <input className={box} {...txt("relation")} placeholder="Família, patrão…" maxLength={40} list="oc-relations" />
              <datalist id="oc-relations">
                {["Família", "Amigo", "Patrão", "Cliente", "Fornecedor", "Senhorio", "Empregado"].map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
            </F>
          </div>
        }
        onConfirm={() =>
          run(
            () => mutate("person.upsert", { name: nm, phone: ph.length >= 9 ? ph : undefined, relation: f.relation.trim() || undefined }, "Pessoa adicionada"),
            `pessoa ${nm} adicionada.`,
          )
        }
      >
        <p className="font-bold">{nm}</p>
        <p className="text-sm text-muted">{[f.relation, ph ? `+${ph}` : ""].filter(Boolean).join(" · ") || "Sem telefone"}</p>
      </Shell>
    );
  }

  if (name === "propose_reminder") {
    const title = f.title.trim();
    return (
      <Shell
        {...shell}
        tone="sky"
        icon={<Bell />}
        title="Criar lembrete?"
        disabled={!title || !phoneOk || f.date < today()}
        edit={
          <div className="grid grid-cols-2 gap-2">
            <F label="Título" wide>
              <input className={box} {...txt("title")} maxLength={120} />
            </F>
            <F label="Data">
              <DateField variant="box" min={today()} value={f.date} onChange={(v) => set("date", v)} />
            </F>
            <F label="Hora">
              <TimeField variant="box" value={f.time} onChange={(v) => set("time", v)} />
            </F>
            <F label="Repetir">
              <Picker variant="box" title="Repetir" value={f.repeat} onChange={(v) => set("repeat", v as ReminderRepeat)} options={Object.entries(REPEATS).map(([v, l]) => ({ value: v, label: l }))} />
            </F>
            <F label="WhatsApp de quem recebe">
              <input className={box} {...txt("phone")} inputMode="tel" placeholder="O meu" />
            </F>
            <F label="O que envia" wide>
              <div className="flex gap-1.5">
                {[
                  [false, "Uma mensagem"],
                  [true, "Resumo do dia"],
                ].map(([v, l]) => (
                  <button key={String(v)} type="button" onClick={() => set("report", v as boolean)} className={`flex-1 rounded-full py-1.5 text-sm font-semibold transition ${f.report === v ? "bg-forest text-white" : "bg-white text-ink"}`}>
                    {l as string}
                  </button>
                ))}
              </div>
            </F>
            {!f.report && (
              <F label="Mensagem" wide>
                <textarea className={`${box} min-h-20`} {...txt("message")} maxLength={2000} placeholder="Opcional: texto que vai no WhatsApp" />
              </F>
            )}
          </div>
        }
        onConfirm={() =>
          run(
            () =>
              mutate(
                "reminder.upsert",
                f.report
                  ? { title, date: f.date, time: f.time || "06:00", repeat: f.repeat, message: "", phone: ph.length >= 9 ? ph : db.settings.ownerPhone || undefined, kind: "resumo" as const }
                  : { title, date: f.date, time: f.time || undefined, repeat: f.repeat, message: f.message.trim(), phone: ph.length >= 9 ? ph : undefined },
                "Lembrete criado",
              ),
            `lembrete "${title}" para ${formatDate(f.date)}.`,
          )
        }
      >
        <p className="font-bold">{title}</p>
        <p className="text-sm text-muted">
          {formatDate(f.date)}
          {f.time ? ` às ${f.time}` : ""} · {REPEATS[f.repeat]}
          {ph ? ` · WhatsApp +${ph}` : ""}
        </p>
        {f.report ? (
          <p className="mt-1.5 rounded-xl bg-white p-2 text-sm">Resumo do dia com os números da hora. Recebes um aviso no telemóvel, mesmo com a app fechada, e envias para o WhatsApp com um toque.</p>
        ) : (
          f.message && <p className="mt-1.5 line-clamp-3 rounded-xl bg-white p-2 text-sm">{f.message}</p>
        )}
      </Shell>
    );
  }
  return null;
}

/** "M-Pesa: 4 250 MT → 3 250 MT", so it is clear whether the money goes in or out. */
function BalanceShift({ wallets, id, delta, onFlip, applied }: { wallets: ReturnType<typeof walletViews>; id: string; delta: number; onFlip?: () => void; applied?: boolean }) {
  const w = wallets.find((x) => x.wallet.id === id);
  if (!w || !delta) return null;
  // once done, the balance already includes it: show where it came from
  const before = applied ? w.balance - delta : w.balance;
  const after = before + delta;
  return (
    <p className="mt-2 flex flex-wrap items-center gap-1.5 text-sm">
      <span className="font-semibold">{w.wallet.name}:</span>
      <span className="text-muted tabular-nums">{formatMT(before)}</span>
      <ArrowRight className="size-3.5 text-muted" />
      <motion.b key={after} initial={{ scale: 1.15, opacity: 0.5 }} animate={{ scale: 1, opacity: 1 }} className={`tabular-nums ${after < 0 ? "text-coral-dark" : delta > 0 ? "text-leaf-dark" : "text-ink"}`}>
        {formatMT(after)}
      </motion.b>
      {after < 0 && onFlip && (
        <span className="flex w-full flex-wrap items-center gap-2 text-xs font-semibold text-coral-dark">
          A carteira fica negativa. Querias pôr dinheiro?
          <button type="button" onClick={onFlip} className="rounded-full bg-white px-2.5 py-1 text-forest">
            Sim, é uma entrada
          </button>
        </span>
      )}
    </p>
  );
}

/** Several fields at once: each can be renamed, given a monthly limit, removed, and more can be added. */
function CategoriesCard({ input: i, state, mark, auto, runKey }: { input: Input; state?: string; mark: (outcome: string) => void; auto?: boolean; runKey?: string }) {
  const { db, mutate } = useData();
  const created = useRef<string[]>([]);
  const [editing, setEditing] = useState(false);
  const [changed, setChanged] = useState(false);
  const [items, setItems] = useState(() =>
    (Array.isArray(i.items) ? (i.items as Input[]) : [])
      .map((x, n) => ({
        key: n,
        name: str(x.name).slice(0, 40),
        kind: x.kind === "receita" ? ("receita" as const) : ("despesa" as const),
        budget: mtText(toCents(x.monthly_limit_mt)),
        icon: str(x.icon) || undefined,
      }))
      .filter((x) => x.name)
      .slice(0, 20),
  );
  const upd = (key: number, patch: Partial<(typeof items)[number]>) => {
    setChanged(true);
    setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  };
  const valid = items.filter((x) => x.name.trim());
  const withIcon = (c: (typeof items)[number]) => ({ ...c, icon: iconOf(c.icon, c.name, c.kind) });

  return (
    <Shell
      tone="lime"
      icon={<Tags />}
      title={valid.length === 1 ? "Criar categoria?" : `Criar ${valid.length} categorias?`}
      state={state}
      editing={editing}
      setEditing={setEditing}
      disabled={!valid.length}
      onDiscard={() => mark("Descartado pelo dono.")}
      confirmLabel={valid.length > 1 ? "Criar todos" : "Criar"}
      auto={auto}
      runKey={runKey}
      onUndo={
        created.current.length
          ? async () => {
              for (const id of created.current) await mutate("category.delete", { id }).catch(() => {});
              created.current = [];
              mark("Desfeito pelo dono: as categorias criadas foram apagadas.");
            }
          : undefined
      }
      edit={
        <div className="grid gap-2">
          <AnimatePresence initial={false}>
            {items.map((c) => (
              <motion.div key={c.key} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="flex items-center gap-1.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white text-forest">
                  <CatIcon category={withIcon(c)} className="size-4" />
                </span>
                <input className={`${box} min-w-0 flex-1`} value={c.name} onChange={(e) => upd(c.key, { name: e.target.value.slice(0, 40), icon: undefined })} aria-label="Nome da categoria" />
                <input className={`${box} w-24`} value={c.budget} onChange={(e) => upd(c.key, { budget: e.target.value })} inputMode="decimal" placeholder="Limite" aria-label="Limite por mês" />
                <button
                  type="button"
                  className="grid size-9 shrink-0 place-items-center rounded-full bg-white text-coral-dark"
                  aria-label={`Tirar ${c.name}`}
                  onClick={() => {
                    setChanged(true);
                    setItems((xs) => xs.filter((x) => x.key !== c.key));
                  }}
                >
                  <Trash2 className="size-4" />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
          <button
            type="button"
            onClick={() => {
              setChanged(true);
              setItems((xs) => [...xs, { key: Date.now(), name: "", kind: xs[0]?.kind ?? "despesa", budget: "", icon: undefined }]);
            }}
            className="flex items-center justify-center gap-1.5 rounded-full border-2 border-dashed border-forest/25 py-2 text-sm font-semibold text-forest"
          >
            <Plus className="size-4" /> Mais uma categoria
          </button>
        </div>
      }
      onConfirm={async () => {
        try {
          for (const c of valid.map(withIcon)) {
            const existing = db.categories.find((x) => x.kind === c.kind && x.name.toLowerCase() === c.name.trim().toLowerCase());
            const id = await mutate("category.upsert", { id: existing?.id, name: c.name.trim(), kind: c.kind, budget: parseMT(c.budget) || existing?.budget, icon: c.icon });
            if (!existing && id) created.current.push(id);
          }
          const ok = `${valid.length} campo(s) criados/atualizados: ${valid.map((c) => c.name.trim()).join(", ")}.`;
          mark(`Confirmado: ${ok}${changed ? " (ajustado pelo dono)" : ""}`);
          return ok;
        } catch (e) {
          mark(`Erro ao guardar: ${(e as Error).message}`);
          return "";
        }
      }}
    >
      <ul className="flex flex-wrap gap-1.5">
        {valid.map((c) => {
          const exists = db.categories.some((x) => x.kind === c.kind && x.name.toLowerCase() === c.name.trim().toLowerCase());
          const b = parseMT(c.budget);
          return (
            <li key={c.key} className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-sm font-semibold">
              <CatIcon category={withIcon(c)} className="size-4 text-forest" /> {c.name}
              {b ? <span className="font-normal text-muted"> · limite {formatMT(b, { compact: true })}</span> : null}
              {exists ? <span className="font-normal text-muted"> · já existe</span> : null}
            </li>
          );
        })}
      </ul>
    </Shell>
  );
}
