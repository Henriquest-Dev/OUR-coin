/*
 * Personal finance forms (movement, wallet, expense field, fixed bill, income, person) and
 * small shared pieces (wallet picker, movement row).
 */
import { motion } from "motion/react";
import { DateField } from "./DateField.tsx";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Check, Plus, Search, Trash2 } from "./fa.tsx";
import type { Category, Cents, CategoryKind, FixedBill, Income, IncomeKind, Person, Txn, TxnKind, Wallet } from "../../shared/types.ts";
import { INCOME_KINDS, WALLET_KINDS } from "../../shared/types.ts";
import { addDays, formatDate, formatMT, parseMT, today } from "../../shared/format.ts";
import { balanceOf, compensatingAdjust, feeOf, runningBalance, txnDelta, walletViews } from "../../shared/money.ts";
import { useData } from "../lib/store.tsx";
import { Button, Field, Segmented, Sheet } from "./ui.tsx";
import { Picker } from "./Picker.tsx";
import { CatIcon, IconById, ProviderMark, WalletMark } from "./icons.tsx";
import { IconPicker } from "./IconPicker.tsx";
import { iconOf } from "../../shared/icons.ts";
import { PROVIDERS, provider as providerById, searchProviders, walletProvider, type Provider } from "../../shared/providers.ts";
import { ask } from "./Confirm.tsx";

/* ───────── bits ───────── */

const toInput = (c: number) => (c ? (c / 100).toString().replace(".", ",") : "");

export function MoneyInput({ id, value, onChange, autoFocus, allowNegative }: { id: string; value: string; onChange: (v: string) => void; autoFocus?: boolean; allowNegative?: boolean }) {
  return (
    <div className="relative">
      <input
        id={id}
        className="field pr-12 text-lg font-semibold"
        inputMode={allowNegative ? "text" : "decimal"}
        autoComplete="off"
        placeholder="0"
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
      />
      <span className="absolute top-1/2 right-4 -translate-y-1/2 font-bold text-muted">MT</span>
    </div>
  );
}

/** "-1 500,50" → -150050; empty → 0; invalid → null */
export function parseSigned(v: string): number | null {
  const t = v.trim();
  if (!t) return 0;
  const neg = t.startsWith("-");
  const c = parseMT(neg ? t.slice(1) : t);
  return c === null ? null : neg ? -c : c;
}

export const WALLET_COLORS = ["#1a8050", "#d2453f", "#12382b", "#c98a12", "#2d3a73", "#8c3b2a", "#4a6b12", "#0f766e"];

export function WalletDot({ wallet, size = 36 }: { wallet?: Wallet; size?: number }) {
  return <WalletMark wallet={wallet} size={size} />;
}

function useSubmit() {
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch {
      /* toast already shown */
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

function WalletSelect({ id, value, onChange, exclude, label = "Escolher…" }: { id: string; value: string; onChange: (v: string) => void; exclude?: string; label?: string }) {
  const { db, pf } = useData();
  const views = walletViews(db, pf.today.slice(0, 7));
  return (
    <Picker
      id={id}
      title="Carteira"
      value={value}
      onChange={onChange}
      placeholder={label}
      options={[
        ...(label !== "Escolher…" ? [{ value: "", label }] : []),
        ...views
          .filter((v) => (!v.wallet.archived || v.wallet.id === value) && v.wallet.id !== exclude)
          .map((v) => ({ value: v.wallet.id, label: v.wallet.name, hint: formatMT(v.balance), icon: <WalletMark wallet={v.wallet} size={36} /> })),
      ]}
    />
  );
}

/** Who the money went to / came from: pick someone, or write a new name right here (saved in Pessoas). */
function PersonSelect({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const { db, mutate } = useData();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const add = async () => {
    const n = name.trim();
    if (!n || busy) return;
    // the same name twice is the same person
    const same = db.people.find((p) => p.name.trim().toLowerCase() === n.toLowerCase());
    if (same) {
      onChange(same.id);
    } else {
      setBusy(true);
      const pid = await mutate("person.upsert", { name: n }, `${n} adicionado(a) ✓`).catch(() => undefined);
      setBusy(false);
      if (pid) onChange(pid);
      else return;
    }
    setName("");
    setAdding(false);
  };
  if (adding)
    return (
      <div className="flex gap-1.5">
        <input
          id={id}
          className="field min-w-0 flex-1"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void add();
            }
            if (e.key === "Escape") setAdding(false);
          }}
          placeholder="Nome da pessoa"
          maxLength={80}
          autoFocus
          autoComplete="off"
          aria-label="Nome da pessoa"
        />
        <button type="button" onClick={() => void add()} disabled={!name.trim() || busy} aria-label="Juntar pessoa" className="grid w-12 shrink-0 place-items-center rounded-2xl bg-forest text-white disabled:opacity-40">
          <Check className="size-4" strokeWidth={3} />
        </button>
      </div>
    );
  return (
    <Picker
      id={id}
      title="Pessoa"
      value={value}
      onChange={onChange}
      placeholder="Ninguém"
      options={[{ value: "", label: "Ninguém" }, ...[...db.people].sort((a, b) => a.name.localeCompare(b.name)).map((p) => ({ value: p.id, label: p.name, hint: p.relation }))]}
      create={{ label: "+ Escrever o nome de alguém", onPick: () => setAdding(true) }}
    />
  );
}

/** Expense/income fields as tappable chips, with a quick "new field". */
function CategoryChips({ kind, value, onChange }: { kind: CategoryKind; value: string; onChange: (v: string) => void }) {
  const { db, mutate } = useData();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const cats = db.categories.filter((c) => c.kind === kind);
  const add = async () => {
    if (!name.trim()) return;
    const id = await mutate("category.upsert", { name: name.trim(), kind }).catch(() => undefined);
    if (id) onChange(id);
    setName("");
    setAdding(false);
  };
  return (
    <div className="flex flex-wrap gap-2">
      {cats.map((c) => (
        <button
          key={c.id}
          type="button"
          onClick={() => onChange(value === c.id ? "" : c.id)}
          aria-pressed={value === c.id}
          className={`flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold transition ${value === c.id ? "bg-forest text-white" : "bg-[#f0eee8] text-ink hover:bg-lime-soft"}`}
        >
          <CatIcon category={c} className="size-4" /> {c.name}
        </button>
      ))}
      {adding ? (
        <span className="flex items-center gap-1 rounded-full bg-[#f0eee8] p-1">
          <input
            className="w-36 rounded-full bg-white px-3 py-1.5 text-sm outline-none"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome da categoria"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void add();
              }
            }}
          />
          <button type="button" onClick={() => void add()} className="grid size-8 place-items-center rounded-full bg-forest text-white" aria-label="Criar categoria">
            <Check className="size-4" />
          </button>
        </span>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="rounded-full border-2 border-dashed border-line-strong px-3 py-1.5 text-sm font-semibold text-muted hover:text-ink">
          + Outra
        </button>
      )}
    </div>
  );
}

/* ───────── movement ───────── */

export interface TxnPreset {
  kind?: TxnKind;
  walletId?: string;
  toWalletId?: string;
  categoryId?: string;
  personId?: string;
  amount?: number;
  note?: string;
  date?: string;
  fee?: number;
  /** the sentence this was read from ("gastei 60 de internet"): shown so the person checks it */
  heard?: string;
}

/**
 * The wallet's fee (M-Pesa, e-Mola, bank). Hidden behind "Houve taxa?" until needed. It comes off
 * the same wallet as the money, so the balance in the app matches the balance on the phone.
 */
export function FeeField({ value, onChange, amount, kind, walletName }: { value: string; onChange: (v: string) => void; amount: Cents | null; kind: TxnKind; walletName?: string }) {
  const [open, setOpen] = useState(!!value.trim());
  const fee = value.trim() ? parseMT(value) : 0;
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="justify-self-start rounded-full border-2 border-dashed border-line-strong px-4 py-2 text-sm font-semibold text-muted hover:border-forest hover:text-ink">
        + Houve taxa? (M-Pesa, e-Mola, banco)
      </button>
    );
  const from = walletName ? `de ${walletName}` : "da carteira";
  const into = walletName ? `em ${walletName}` : "na carteira";
  const hint =
    fee === null
      ? undefined
      : !amount
        ? "A taxa sai da mesma carteira que o dinheiro."
        : kind === "receita"
          ? `Fica ${into}: ${formatMT(amount - (fee ?? 0))} (${formatMT(amount)} − taxa ${formatMT(fee ?? 0)})`
          : `Sai ${from}: ${formatMT(amount + (fee ?? 0))} no total (${formatMT(amount)} + taxa ${formatMT(fee ?? 0)})`;
  return (
    <Field label="Taxa da transação" hint={hint} error={fee === null ? "Valor inválido" : fee && amount && kind === "receita" && fee >= amount ? "A taxa não pode ser maior do que o valor" : undefined}>
      {(id) => (
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <MoneyInput id={id} value={value} onChange={onChange} />
          </div>
          <button
            type="button"
            aria-label="Sem taxa"
            onClick={() => {
              onChange("");
              setOpen(false);
            }}
            className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#f0eee8] text-muted"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      )}
    </Field>
  );
}

export function TxnSheet({ open, onClose, txn, preset = {} }: { open: boolean; onClose: () => void; txn?: Txn; preset?: TxnPreset }) {
  const { db, mutate } = useData();
  const [kind, setKind] = useState<TxnKind>(txn?.kind ?? preset.kind ?? "despesa");
  const [amount, setAmount] = useState(toInput(txn?.amount ?? preset.amount ?? 0));
  // a new movement asks where the money came from / went to (no wallet chosen behind the person's back)
  const [walletId, setWalletId] = useState(txn?.walletId ?? preset.walletId ?? "");
  const [toWalletId, setTo] = useState(txn?.toWalletId ?? preset.toWalletId ?? "");
  const [categoryId, setCat] = useState(txn?.categoryId ?? preset.categoryId ?? "");
  const [personId, setPerson] = useState(txn?.personId ?? preset.personId ?? "");
  const [date, setDate] = useState(txn?.date ?? preset.date ?? today());
  const [note, setNote] = useState(txn?.note ?? preset.note ?? "");
  const [fee, setFee] = useState(txn?.fee ? toInput(txn.fee) : preset.fee ? toInput(preset.fee) : "");
  const { busy, run } = useSubmit();
  const cents = parseMT(amount);
  const feeCents = fee.trim() ? parseMT(fee) : 0;
  const cat = db.categories.find((c) => c.id === categoryId);
  // paying more than the wallet holds is almost always the wrong wallet
  const short = (() => {
    if (kind === "receita" || !cents || !walletId) return null;
    const v = walletViews(db, "").find((x) => x.wallet.id === walletId);
    // the balance before this movement (when editing, this movement's own effect is put back)
    const before = v ? v.balance - (txn ? txnDelta(txn, walletId) : 0) : 0;
    return v && before < cents + (feeCents ?? 0) ? { name: v.wallet.name, balance: before } : null;
  })();
  const switchKind = (k: TxnKind) => {
    setKind(k);
    if (cat && cat.kind !== k) setCat("");
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!cents || !walletId || feeCents === null) return;
    void run(async () => {
      await mutate(
        "txn.upsert",
        { id: txn?.id, kind, amount: cents, walletId, toWalletId: kind === "transferencia" ? toWalletId : "", categoryId: kind === "transferencia" ? "" : categoryId, personId, date, note, fee: feeCents },
        txn ? "Movimento atualizado ✓" : kind === "despesa" ? "Despesa registada ✓" : kind === "receita" ? "Receita registada ✓" : "Transferência feita ✓",
      );
      onClose();
    });
  };
  const pair = txn ? compensatingAdjust(db, txn) : undefined;
  const remove = () =>
    txn &&
    void ask({
      title: "Apagar este movimento?",
      text: pair
        ? `Também apago o acerto de saldo de ${formatMT(pair.amount)} que o compensava, para o dinheiro não voltar duas vezes. A carteira fica com ${formatMT(balanceOf(db, txn.walletId) - txnDelta(txn, txn.walletId) - txnDelta(pair, txn.walletId))}.`
        : `A carteira ${db.wallets.find((w) => w.id === txn.walletId)?.name ?? ""} fica com ${formatMT(balanceOf(db, txn.walletId) - txnDelta(txn, txn.walletId))}.`,
      danger: true,
      ok: "Apagar",
    }).then((ok) => void (ok &&
    run(async () => {
      await mutate("txn.delete", { id: txn.id }, "Movimento apagado");
      onClose();
    })));
  if (!db.wallets.length) {
    return (
      <Sheet open={open} onClose={onClose} title="Primeiro, as carteiras">
        <p className="mb-4 text-muted">Para registar movimentos precisa de pelo menos uma carteira (dinheiro em mão, M-Pesa, banco…).</p>
        <Button block onClick={() => void mutate("setup.personal", {}, "Carteiras criadas ✓").catch(() => {})}>
          Criar as 3 carteiras habituais
        </Button>
      </Sheet>
    );
  }
  return (
    <Sheet open={open} onClose={onClose} title={txn ? "Editar movimento" : kind === "despesa" ? "Gastei dinheiro" : kind === "receita" ? "Recebi dinheiro" : "Passar entre carteiras"}>
      <form onSubmit={submit} className="grid gap-4">
        {preset.heard && !txn && (
          <p className="rounded-2xl bg-leaf-soft px-4 py-3 text-sm text-leaf-dark">
            <b>Percebi assim:</b> “{preset.heard}”. Confirma{walletId ? "" : " de onde saiu o dinheiro"} e toca em Guardar.
          </p>
        )}
        <div className="tabs" role="radiogroup" aria-label="Tipo">
          {(
            [
              ["despesa", "Gastei"],
              ["receita", "Recebi"],
              ["transferencia", "Passei"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} className="tab" onClick={() => switchKind(k)}>
              {l}
            </button>
          ))}
        </div>
        <Field label="Valor">{(id) => <MoneyInput id={id} value={amount} onChange={setAmount} autoFocus={!txn} />}</Field>
        <div className={`grid gap-3 ${kind === "transferencia" ? "grid-cols-2" : ""}`}>
          <Field
            label={kind === "receita" ? "Entrou em que carteira?" : kind === "transferencia" ? "De" : "De onde saiu o dinheiro?"}
            error={short ? `${short.name} só tem ${formatMT(short.balance)}. Escolhe a carteira de onde o dinheiro saiu.` : undefined}
          >
            {(id) => <WalletSelect id={id} value={walletId} onChange={setWalletId} />}
          </Field>
          {kind === "transferencia" && <Field label="Para">{(id) => <WalletSelect id={id} value={toWalletId} onChange={setTo} exclude={walletId} />}</Field>}
        </div>
        <FeeField value={fee} onChange={setFee} amount={cents} kind={kind} walletName={db.wallets.find((w) => w.id === walletId)?.name} />
        {kind !== "transferencia" && <Field label={kind === "despesa" ? "Em quê?" : "De onde veio?"}>{() => <CategoryChips kind={kind} value={categoryId} onChange={setCat} />}</Field>}
        <Field label={kind === "despesa" ? "Descrição — para onde foi o dinheiro?" : kind === "receita" ? "Justificação — de onde veio e porquê?" : "Nota (opcional)"} hint={kind === "transferencia" ? undefined : "Opcional, mas ajuda a lembrar daqui a uns meses"}>
          {(id) => (
            <textarea
              id={id}
              className="field min-h-[4.5rem] resize-y"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={300}
              placeholder={kind === "despesa" ? "Ex.: chapa para o trabalho; pão e leite; renda de dezembro ao Sr. Jó" : kind === "receita" ? "Ex.: comissão da venda do carro; pagamento do biscato de pintura" : "Ex.: para pagar a renda"}
            />
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Data">{(id) => <DateField id={id} value={date} onChange={(v) => setDate(v)} required />}</Field>
          {kind !== "transferencia" ? (
            <Field label={kind === "despesa" ? "Para quem" : "De quem"}>{(id) => <PersonSelect id={id} value={personId} onChange={setPerson} />}</Field>
          ) : (
            <span />
          )}
        </div>
        <Button type="submit" block disabled={busy || !cents || !walletId || feeCents === null || (kind === "receita" && !!feeCents && feeCents >= cents) || (kind === "transferencia" && !toWalletId)}>
          <Check className="size-5" strokeWidth={3} /> {busy ? "A guardar…" : "Guardar"}
        </Button>
        {txn && (
          <Button tone="ghost" block onClick={remove} className="!text-coral-dark">
            <Trash2 className="size-4" /> Apagar movimento
          </Button>
        )}
      </form>
    </Sheet>
  );
}

/* ───────── wallet ───────── */

/** Search box + logos to pick where the money is (M-Pesa, e-Mola, BCI, em mão…). */
function ProviderPicker({ onPick, taken }: { onPick: (p: Provider) => void; taken: Set<string> }) {
  const [q, setQ] = useState("");
  const list = searchProviders(q);
  const groups = (["Dinheiro móvel", "Bancos", "Outras"] as const).map((g) => [g, list.filter((p) => p.group === g)] as const).filter(([, l]) => l.length);
  return (
    <div className="grid gap-3">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
        <input className="field !pl-12" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Procurar: M-Pesa, e-Mola, BCI, Millennium…" aria-label="Procurar carteira" autoFocus />
      </div>
      {groups.map(([g, items]) => (
        <section key={g}>
          <p className="mb-2 text-xs font-bold tracking-wider text-muted uppercase">{g}</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {items.map((p) => (
              <button key={p.id} type="button" onClick={() => onPick(p)} className="relative flex flex-col items-center gap-1.5 rounded-[20px] bg-[#f6f5f1] px-1 py-3 text-center transition hover:bg-lime-soft active:scale-95">
                <ProviderMark p={p} size={44} rounded="xl" />
                <span className="line-clamp-2 text-[0.78rem] leading-tight font-semibold">{p.name}</span>
                {taken.has(p.id) && <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-leaf" title="Já tem esta carteira" />}
              </button>
            ))}
          </div>
        </section>
      ))}
      <button
        type="button"
        onClick={() => onPick({ ...providerById("outro")!, name: q.trim() || "" })}
        className="flex items-center gap-3 rounded-[20px] border-2 border-dashed border-line-strong p-3 text-left font-semibold"
      >
        <span className="grid size-11 place-items-center rounded-[28%] bg-[#f0eee8]">
          <Plus className="size-5" />
        </span>
        <span>
          {q.trim() ? `Criar “${q.trim()}”` : "Outra — escrever o nome"}
          <span className="block text-sm font-normal text-muted">Também pode pedir ao assistente: “cria uma carteira BCI com 5 000 MT”.</span>
        </span>
      </button>
    </div>
  );
}

export function WalletSheet({ open, onClose, wallet }: { open: boolean; onClose: () => void; wallet?: Wallet }) {
  const { db, pf, mutate } = useData();
  const current = wallet ? (walletViews(db, pf.today.slice(0, 7)).find((v) => v.wallet.id === wallet.id)?.balance ?? 0) : 0;
  const [prov, setProv] = useState<Provider | null>(wallet ? walletProvider(wallet) : null);
  const [picking, setPicking] = useState(!wallet);
  const [name, setName] = useState(wallet?.name ?? "");
  const [balance, setBalance] = useState(wallet ? (current / 100).toString().replace(".", ",") : "");
  const [color, setColor] = useState(wallet?.color ?? WALLET_COLORS[db.wallets.length % WALLET_COLORS.length]);
  const { busy, run } = useSubmit();
  const desired = parseSigned(balance);
  const taken = new Set(db.wallets.filter((w) => !w.archived).map((w) => walletProvider(w).id));
  const branded = !!prov?.logo;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (desired === null || !prov) return;
    void run(async () => {
      // a new wallet starts with what it has; on an existing one a different balance becomes a
      // visible "Acerto de saldo" in the history (never hidden in the opening balance)
      const fix = wallet && desired !== current;
      await mutate(
        "wallet.upsert",
        { id: wallet?.id, name: name.trim() || prov.name || WALLET_KINDS[prov.kind], kind: prov.kind, provider: prov.id, initialBalance: wallet ? wallet.initialBalance : desired, color: branded ? prov.color : color, archived: wallet?.archived },
        wallet ? (fix ? undefined : "Carteira atualizada ✓") : "Carteira criada ✓",
      );
      if (fix) await mutate("wallet.setBalance", { id: wallet.id, balance: desired }, "Saldo acertado ✓");
      onClose();
    });
  };
  const remove = () =>
    wallet &&
    void ask({ title: `Remover a carteira ${wallet.name}?`, text: "Se tiver movimentos, fica arquivada com o histórico.", danger: true, ok: "Remover" }).then((ok) => void (ok &&
    run(async () => {
      await mutate("wallet.delete", { id: wallet.id }, "Carteira removida");
      onClose();
    })));
  return (
    <Sheet open={open} onClose={onClose} title={picking ? "Onde está o dinheiro?" : wallet ? "Editar carteira" : "Nova carteira"}>
      {picking || !prov ? (
        <ProviderPicker
          taken={taken}
          onPick={(p) => {
            setProv(p);
            if (!name.trim() || name === prov?.name || PROVIDERS.some((x) => x.name === name)) setName(p.id === "outro" ? p.name : p.name);
            setPicking(false);
          }}
        />
      ) : (
        <form onSubmit={submit} className="grid gap-4">
          <div className="flex items-center gap-3 rounded-[20px] bg-[#f6f5f1] p-3">
            <ProviderMark p={branded ? prov : { ...prov, color }} size={48} rounded="xl" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">{name.trim() || prov.name || "Nova carteira"}</p>
              <p className="text-sm text-muted">{WALLET_KINDS[prov.kind]}</p>
            </div>
            <Button small tone="white" onClick={() => setPicking(true)}>
              Trocar
            </Button>
          </div>
          <Field label="Nome">{(id) => <input id={id} className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: BCI salário, Loja, Mealheiro" required />}</Field>
          <Field
            label="Quanto tem nesta carteira hoje"
            hint={
              wallet && desired !== null && desired !== current
                ? `Fica no histórico como acerto de ${desired > current ? "+" : "−"}${formatMT(Math.abs(desired - current))}. Se o saldo está errado por causa de um registo, corrige ou apaga esse registo.`
                : "Pode ser negativo (ex.: conta a descoberto)"
            }
            error={desired === null ? "Valor inválido" : undefined}
          >
            {(id) => <MoneyInput id={id} value={balance} onChange={setBalance} allowNegative autoFocus={!wallet} />}
          </Field>
          {!branded && (
            <Field label="Cor">
              {() => (
                <div className="flex flex-wrap gap-2">
                  {WALLET_COLORS.map((c) => (
                    <button key={c} type="button" aria-label={`Cor ${c}`} aria-pressed={color === c} onClick={() => setColor(c)} className={`size-9 rounded-full ring-offset-2 ${color === c ? "ring-2 ring-ink" : ""}`} style={{ background: c }} />
                  ))}
                </div>
              )}
            </Field>
          )}
          <Button type="submit" block disabled={busy || desired === null}>
            {busy ? "A guardar…" : wallet ? "Guardar" : "Criar carteira"}
          </Button>
          {wallet && (
            <Button tone="ghost" block onClick={remove} className="!text-coral-dark">
              <Trash2 className="size-4" /> Remover carteira
            </Button>
          )}
        </form>
      )}
    </Sheet>
  );
}

/* ───────── expense field ───────── */

export function CategorySheet({ open, onClose, category, kind: initialKind = "despesa" }: { open: boolean; onClose: () => void; category?: Category; kind?: CategoryKind }) {
  const { mutate } = useData();
  const [name, setName] = useState(category?.name ?? "");
  const [kind, setKind] = useState<CategoryKind>(category?.kind ?? initialKind);
  const [icon, setIcon] = useState<string>(category ? iconOf(category.icon, category.name, category.kind) : initialKind === "receita" ? "coins" : "box");
  // chosen by hand (or an existing field): the name no longer changes it
  const [touched, setTouched] = useState(!!category && !!category.icon && category.icon !== "box" && category.icon !== "coins");
  const [picking, setPicking] = useState(false);
  const [manual, setManual] = useState(false);
  const [budget, setBudget] = useState(toInput(category?.budget ?? 0));
  const { busy, run } = useSubmit();
  const b = budget.trim() ? parseMT(budget) : 0;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await mutate("category.upsert", { id: category?.id, name: name.trim(), kind, icon, budget: kind === "despesa" ? (b ?? 0) : 0 }, category ? "Categoria atualizada ✓" : "Categoria criada ✓");
      onClose();
    });
  };
  const remove = () =>
    category &&
    void ask({ title: `Apagar o campo ${category.name}?`, text: "Os movimentos ficam, mas sem campo.", danger: true, ok: "Apagar" }).then((ok) => void (ok &&
    run(async () => {
      await mutate("category.delete", { id: category.id }, "Categoria apagada");
      onClose();
    })));
  return (
    <Sheet open={open} onClose={onClose} title={category ? "Editar categoria" : kind === "despesa" ? "Nova categoria de gasto" : "Novo tipo de entrada"}>
      <form onSubmit={submit} className="grid gap-4">
        {!category && <Segmented label="Tipo" value={kind} onChange={setKind} options={[{ value: "despesa", label: "Despesa" }, { value: "receita", label: "Receita" }]} />}
        <Field label="Nome">{(id) => (
            <input
              id={id}
              className="field"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!touched) setIcon(iconOf(undefined, e.target.value, kind));
              }}
              placeholder="Ex.: Mercearia, Escola dos filhos, Igreja"
              required
            />
          )}</Field>
        <div className="grid gap-3">
          <div className="flex items-center gap-3">
            <motion.span key={icon} initial={{ scale: 0.6, rotate: -12, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 420, damping: 18 }} className="grid size-14 shrink-0 place-items-center rounded-full bg-forest text-lime">
              <IconById id={icon} className="size-6" />
            </motion.span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Ícone</p>
              <p className="text-sm text-muted">{manual ? "Escolhido por ti" : touched ? "O ícone desta categoria" : name.trim() ? "Escolhido pelo nome — muda sozinho enquanto escreves" : "Escreve o nome e o ícone aparece sozinho"}</p>
            </div>
            <Button small tone="white" onClick={() => setPicking((x) => !x)} aria-expanded={picking}>
              {picking ? "Fechar" : "Trocar"}
            </Button>
          </div>
          {picking && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} className="overflow-hidden">
              <IconPicker
                value={icon}
                name={name}
                onPick={(id) => {
                  setIcon(id);
                  setTouched(true);
                  setManual(true);
                }}
              />
              {touched && (
                <button
                  type="button"
                  className="mt-2 text-sm font-semibold text-muted underline"
                  onClick={() => {
                    setTouched(false);
                    setManual(false);
                    setIcon(iconOf(undefined, name, kind));
                  }}
                >
                  Voltar ao ícone automático
                </button>
              )}
            </motion.div>
          )}
        </div>
        {kind === "despesa" && (
          <Field label="Limite por mês" hint="Opcional — avisa quando estiver perto" error={b === null ? "Valor inválido" : undefined}>
            {(id) => <MoneyInput id={id} value={budget} onChange={setBudget} />}
          </Field>
        )}
        <Button type="submit" block disabled={busy || !name.trim() || b === null}>
          {busy ? "A guardar…" : "Guardar"}
        </Button>
        {category && (
          <Button tone="ghost" block onClick={remove} className="!text-coral-dark">
            <Trash2 className="size-4" /> Apagar categoria
          </Button>
        )}
      </form>
    </Sheet>
  );
}

/* ───────── fixed bill ───────── */

export function BillSheet({ open, onClose, bill }: { open: boolean; onClose: () => void; bill?: FixedBill }) {
  const { mutate } = useData();
  const [f, setF] = useState({
    name: bill?.name ?? "",
    amount: toInput(bill?.amount ?? 0),
    day: String(bill?.day ?? 5),
    categoryId: bill?.categoryId ?? "",
    walletId: bill?.walletId ?? "",
    personId: bill?.personId ?? "",
    notes: bill?.notes ?? "",
    active: bill?.active ?? true,
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const { busy, run } = useSubmit();
  const cents = parseMT(f.amount);
  const day = Math.round(Number(f.day));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!cents || !(day >= 1 && day <= 31)) return;
    void run(async () => {
      await mutate("bill.upsert", { id: bill?.id, ...f, amount: cents, day }, bill ? "Despesa fixa atualizada ✓" : "Despesa fixa criada ✓");
      onClose();
    });
  };
  const remove = () =>
    bill &&
    void ask({ title: `Apagar a despesa fixa ${bill.name}?`, danger: true, ok: "Apagar" }).then((ok) => void (ok &&
    run(async () => {
      await mutate("bill.delete", { id: bill.id }, "Despesa fixa apagada");
      onClose();
    })));
  return (
    <Sheet open={open} onClose={onClose} title={bill ? "Editar despesa fixa" : "Nova despesa fixa"}>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="O que é">{(id) => <input id={id} className="field" value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Ex.: Renda, Luz, Água, Internet, Escola" required />}</Field>
        <div className="grid grid-cols-[1fr_7rem] gap-3">
          <Field label="Valor por mês">{(id) => <MoneyInput id={id} value={f.amount} onChange={(v) => set("amount", v)} />}</Field>
          <Field label="Dia">{(id) => <input id={id} className="field" inputMode="numeric" value={f.day} onChange={(e) => set("day", e.target.value.replace(/\D/g, "").slice(0, 2))} required />}</Field>
        </div>
        <Field label="Em quê?">{() => <CategoryChips kind="despesa" value={f.categoryId} onChange={(v) => set("categoryId", v)} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Paga com">{(id) => <WalletSelect id={id} value={f.walletId} onChange={(v) => set("walletId", v)} label="Na altura" />}</Field>
          <Field label="Paga a">{(id) => <PersonSelect id={id} value={f.personId} onChange={(v) => set("personId", v)} />}</Field>
        </div>
        <label className="flex items-center gap-3 font-semibold">
          <input type="checkbox" className="size-5 accent-[var(--color-leaf)]" checked={f.active} onChange={(e) => set("active", e.target.checked)} /> Ativa
        </label>
        <Button type="submit" block disabled={busy || !cents || !(day >= 1 && day <= 31)}>
          {busy ? "A guardar…" : "Guardar"}
        </Button>
        {bill && (
          <Button tone="ghost" block onClick={remove} className="!text-coral-dark">
            <Trash2 className="size-4" /> Apagar
          </Button>
        )}
      </form>
    </Sheet>
  );
}

/* ───────── income (salary, commissions…) ───────── */

export function IncomeSheet({ open, onClose, income, kind: initialKind = "salario" }: { open: boolean; onClose: () => void; income?: Income; kind?: IncomeKind }) {
  const { mutate } = useData();
  const [kind, setKind] = useState<IncomeKind>(income?.kind ?? initialKind);
  const [name, setName] = useState(income?.name ?? INCOME_KINDS[initialKind]);
  const [amount, setAmount] = useState(toInput(income?.amount ?? 0));
  const [day, setDay] = useState(income?.day ? String(income.day) : kind === "salario" ? "25" : "");
  const [walletId, setWalletId] = useState(income?.walletId ?? "");
  const [personId, setPerson] = useState(income?.personId ?? "");
  const [active, setActive] = useState(income?.active ?? true);
  const [notes, setNotes] = useState(income?.notes ?? "");
  const { busy, run } = useSubmit();
  const cents = amount.trim() ? parseMT(amount) : 0;
  const d = day ? Math.round(Number(day)) : undefined;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (cents === null) return;
    void run(async () => {
      await mutate("income.upsert", { id: income?.id, name: name.trim() || INCOME_KINDS[kind], kind, amount: cents, day: d, walletId, personId, notes, active }, income ? "Rendimento atualizado ✓" : "Rendimento criado ✓");
      onClose();
    });
  };
  const remove = () =>
    income &&
    void ask({ title: `Apagar ${income.name}?`, danger: true, ok: "Apagar" }).then((ok) => void (ok &&
    run(async () => {
      await mutate("income.delete", { id: income.id }, "Apagado");
      onClose();
    })));
  return (
    <Sheet open={open} onClose={onClose} title={income ? "Editar rendimento" : "Novo rendimento"}>
      <form onSubmit={submit} className="grid gap-4">
        <Segmented
          label="Tipo"
          value={kind}
          onChange={(k) => {
            if (!name.trim() || Object.values(INCOME_KINDS).includes(name)) setName(INCOME_KINDS[k]);
            setKind(k);
          }}
          options={(Object.keys(INCOME_KINDS) as IncomeKind[]).map((k) => ({ value: k, label: INCOME_KINDS[k] }))}
        />
        <Field label="Nome">{(id) => <input id={id} className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Salário da escola" required />}</Field>
        <div className="grid grid-cols-[1fr_7rem] gap-3">
          <Field label={kind === "comissao" ? "Valor médio (opcional)" : "Valor por mês"} error={cents === null ? "Valor inválido" : undefined}>
            {(id) => <MoneyInput id={id} value={amount} onChange={setAmount} />}
          </Field>
          <Field label="Dia">{(id) => <input id={id} className="field" inputMode="numeric" value={day} onChange={(e) => setDay(e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder="—" />}</Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Entra na carteira">{(id) => <WalletSelect id={id} value={walletId} onChange={setWalletId} label="Na altura" />}</Field>
          <Field label="Quem paga">{(id) => <PersonSelect id={id} value={personId} onChange={setPerson} />}</Field>
        </div>
        <Field label="Justificação — de onde vem e para quê" hint="Escrito por ti e guardado com o rendimento">
          {(id) => (
            <textarea
              id={id}
              className="field min-h-[4.5rem] resize-y"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={500}
              placeholder={kind === "comissao" ? "Ex.: comissões das vendas de terrenos; metade vai para a poupança" : kind === "renda" ? "Ex.: renda da casa da Matola, paga pelo inquilino João" : kind === "negocio" ? "Ex.: lucro da barraca; serve para repor o stock" : "Ex.: de onde vem este dinheiro e para que serve"}
            />
          )}
        </Field>
        <label className="flex items-center gap-3 font-semibold">
          <input type="checkbox" className="size-5 accent-[var(--color-leaf)]" checked={active} onChange={(e) => setActive(e.target.checked)} /> Ativo
        </label>
        <Button type="submit" block disabled={busy || cents === null || (d !== undefined && !(d >= 1 && d <= 31))}>
          {busy ? "A guardar…" : "Guardar"}
        </Button>
        {income && (
          <Button tone="ghost" block onClick={remove} className="!text-coral-dark">
            <Trash2 className="size-4" /> Apagar
          </Button>
        )}
      </form>
    </Sheet>
  );
}

/** Pay a fixed bill / receive an income: confirm the amount and wallet. */
export function SettleSheet({ open, onClose, bill, income }: { open: boolean; onClose: () => void; bill?: FixedBill; income?: Income }) {
  const { mutate } = useData();
  const item = bill ?? income!;
  const [amount, setAmount] = useState(toInput(item.amount));
  const [walletId, setWalletId] = useState(item.walletId ?? "");
  const [date, setDate] = useState(today());
  const [note, setNote] = useState("");
  const [fee, setFee] = useState("");
  const { db } = useData();
  const { busy, run } = useSubmit();
  const cents = parseMT(amount);
  const feeCents = fee.trim() ? parseMT(fee) : 0;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!cents || !walletId || feeCents === null) return;
    void run(async () => {
      if (bill) await mutate("bill.pay", { id: bill.id, amount: cents, walletId, date, note, fee: feeCents }, `${bill.name} paga ✓`);
      else await mutate("income.receive", { id: income!.id, amount: cents, walletId, date, note, fee: feeCents }, `${income!.name} recebido ✓`);
      onClose();
    });
  };
  return (
    <Sheet open={open} onClose={onClose} title={bill ? `Pagar ${bill.name}` : `Recebi ${income!.name}`}>
      <form onSubmit={submit} className="grid gap-4">
        <Field label={bill ? "Valor pago" : "Valor recebido"}>{(id) => <MoneyInput id={id} value={amount} onChange={setAmount} autoFocus={!item.amount} />}</Field>
        <Field label={bill ? "Pago com" : "Entrou em"}>{(id) => <WalletSelect id={id} value={walletId} onChange={setWalletId} />}</Field>
        <FeeField value={fee} onChange={setFee} amount={cents} kind={bill ? "despesa" : "receita"} walletName={db.wallets.find((w) => w.id === walletId)?.name} />
        <Field label="Data">{(id) => <DateField id={id} value={date} onChange={(v) => setDate(v)} required />}</Field>
        <Field label={bill ? "Descrição (opcional)" : "Justificação (opcional)"}>
          {(id) => <input id={id} className="field" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder={bill ? `Ex.: ${bill.name} de ${new Date().toLocaleString("pt-MZ", { month: "long" })}` : "Ex.: comissão das vendas da semana"} />}
        </Field>
        <Button type="submit" block disabled={busy || !cents || !walletId || feeCents === null}>
          <Check className="size-5" strokeWidth={3} /> {busy ? "A guardar…" : bill ? "Confirmar pagamento" : "Confirmar"}
        </Button>
      </form>
    </Sheet>
  );
}

/* ───────── person ───────── */

export function PersonSheet({ open, onClose, person, onSaved }: { open: boolean; onClose: () => void; person?: Person; onSaved?: (id: string) => void }) {
  const { mutate } = useData();
  const [f, setF] = useState({ name: person?.name ?? "", phone: person?.phone ?? "", relation: person?.relation ?? "", notes: person?.notes ?? "" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const { busy, run } = useSubmit();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const id = await mutate("person.upsert", { id: person?.id, ...f }, person ? "Pessoa atualizada ✓" : "Pessoa adicionada ✓");
      onClose();
      if (id) onSaved?.(id);
    });
  };
  return (
    <Sheet open={open} onClose={onClose} title={person ? "Editar pessoa" : "Nova pessoa"}>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Nome">{(id) => <input id={id} className="field" value={f.name} onChange={set("name")} required autoComplete="off" />}</Field>
        <Field label="WhatsApp / telefone" hint="Opcional. Ex.: 84 123 4567">{(id) => <input id={id} className="field" value={f.phone} onChange={set("phone")} inputMode="tel" />}</Field>
        <Field label="Relação">
          {(id) => (
            <>
              <input id={id} className="field" value={f.relation} onChange={set("relation")} placeholder="Ex.: Família, Patrão, Fornecedor" list={`${id}-l`} />
              <datalist id={`${id}-l`}>
                {["Família", "Amigo", "Patrão", "Cliente", "Fornecedor", "Senhorio", "Empregado"].map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
            </>
          )}
        </Field>
        <Field label="Notas">{(id) => <input id={id} className="field" value={f.notes} onChange={set("notes")} placeholder="Opcional" />}</Field>
        <Button type="submit" block disabled={busy || !f.name.trim()}>
          {busy ? "A guardar…" : "Guardar"}
        </Button>
      </form>
    </Sheet>
  );
}

/* ───────── movement row ───────── */

export function TxnRow({ t, onClick, showDate = true, after }: { t: Txn; onClick?: () => void; showDate?: boolean; after?: number }) {
  const { db } = useData();
  const cat = db.categories.find((c) => c.id === t.categoryId);
  const wallet = db.wallets.find((w) => w.id === t.walletId);
  const to = db.wallets.find((w) => w.id === t.toWalletId);
  const person = db.people.find((p) => p.id === t.personId);
  const title = t.kind === "transferencia" ? `${wallet?.name ?? "?"} → ${to?.name ?? "?"}` : t.adjust ? "Acerto de saldo" : t.note || cat?.name || (t.kind === "despesa" ? "Despesa" : "Receita");
  const sub = [t.kind !== "transferencia" ? wallet?.name : t.note, person?.name, t.kind !== "transferencia" && t.note && cat ? cat.name : undefined, showDate ? formatDate(t.date) : undefined].filter(Boolean).join(" · ");
  const icon: ReactNode = cat ? (
    <CatIcon category={cat} className={`size-5 ${t.kind === "receita" ? "text-leaf-dark" : "text-coral-dark"}`} />
  ) : t.kind === "despesa" ? (
    <ArrowUpRight className="size-5 text-coral-dark" />
  ) : t.kind === "receita" ? (
    <ArrowDownLeft className="size-5 text-leaf-dark" />
  ) : (
    <ArrowLeftRight className="size-5 text-forest" />
  );
  return (
    <li>
      <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-bg">
        <span className={`grid size-11 shrink-0 place-items-center rounded-full ${t.kind === "despesa" ? "bg-coral-soft" : t.kind === "receita" ? "bg-leaf-soft" : "bg-[#f0eee8]"}`}>{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{title}</span>
          <span className="block truncate text-xs text-muted">{sub}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className={`block font-bold tabular-nums ${t.kind === "despesa" ? "text-ink" : t.kind === "receita" ? "text-leaf-dark" : "text-muted"}`}>
            {t.kind === "despesa" ? "−" : t.kind === "receita" ? "+" : ""}
            {formatMT(t.amount)}
          </span>
          {feeOf(t) > 0 && <span className="block text-xs text-coral-dark tabular-nums">taxa {formatMT(feeOf(t))}</span>}
          {after !== undefined && <span className={`block text-xs tabular-nums ${after < 0 ? "text-coral-dark" : "text-muted"}`}>fica {formatMT(after)}</span>}
        </span>
      </button>
    </li>
  );
}

function DayTotal({ txns }: { txns: Txn[] }) {
  const own = txns.filter((t) => !t.adjust);
  const out = own.reduce((s, t) => s + (t.kind === "despesa" ? t.amount : 0) + feeOf(t), 0);
  const inn = own.reduce((s, t) => s + (t.kind === "receita" ? t.amount : 0), 0);
  return (
    <span className="normal-case tabular-nums">
      {out > 0 && <span>gastou {formatMT(out)}</span>}
      {out > 0 && inn > 0 && " · "}
      {inn > 0 && <span className="text-leaf-dark">entrou {formatMT(inn)}</span>}
    </span>
  );
}

/** Movements grouped by day, newest first. */
export function TxnList({ txns, onPick, empty, walletId, dayTotals }: { txns: Txn[]; onPick: (t: Txn) => void; empty?: ReactNode; walletId?: string; dayTotals?: boolean }) {
  const { db } = useData();
  // one wallet: show what was left after each movement, like a bank statement
  const after = useMemo(() => (walletId ? runningBalance(db, walletId) : undefined), [db, walletId]);
  const groups = useMemo(() => {
    const sorted = [...txns].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
    const out: [string, Txn[]][] = [];
    for (const t of sorted) {
      const last = out.at(-1);
      if (last && last[0] === t.date) last[1].push(t);
      else out.push([t.date, [t]]);
    }
    return out;
  }, [txns]);
  if (!txns.length) return <>{empty}</>;
  return (
    <div className="space-y-4">
      {groups.map(([d, ts]) => (
        <section key={d}>
          <p className="mb-1.5 flex items-baseline justify-between gap-2 px-1 text-xs font-semibold tracking-wide text-muted uppercase">
            <span>{d === today() ? "Hoje" : d === addDays(today(), -1) ? "Ontem" : formatDate(d, { weekday: "long", day: "numeric", month: "long" })}</span>
            {dayTotals && <DayTotal txns={ts} />}
          </p>
          <ul className="card divide-y divide-line overflow-hidden">
            {ts.map((t) => (
              <TxnRow key={t.id} t={t} onClick={() => onPick(t)} showDate={false} after={after?.get(t.id)} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
