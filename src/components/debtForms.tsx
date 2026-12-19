/*
 * "Estou a dever": someone lent me money (it comes into a wallet) and "Paguei" (it leaves a
 * wallet). Both sheets show the sums as you type, so the person sees exactly what is left.
 */
import { useState, type FormEvent } from "react";
import { Check, HandCoins } from "./fa.tsx";
import { balanceOf } from "../../shared/money.ts";
import { debtView } from "../../shared/debts.ts";
import { formatMT, normalizePhone, parseMT, today } from "../../shared/format.ts";
import { useData } from "../lib/store.tsx";
import { Button, Field, Segmented, Sheet } from "./ui.tsx";
import { DateField } from "./DateField.tsx";
import { Picker } from "./Picker.tsx";
import { WalletMark } from "./icons.tsx";
import { FeeField, MoneyInput } from "./money.tsx";

const centsToInput = (c: number) => (c ? (c / 100).toString().replace(".", ",") : "");

function useWalletOptions(none: string) {
  const { db } = useData();
  const wallets = db.wallets.filter((w) => !w.archived);
  return {
    wallets,
    options: [
      ...wallets.map((w) => ({ value: w.id, label: w.name, hint: formatMT(balanceOf(db, w.id)), icon: <WalletMark wallet={w} size={28} /> })),
      { value: "", label: none, hint: "Só registar, sem mexer nas carteiras" },
    ],
  };
}

/** a line of the live calculator */
function Sum({ label, cents, strong, tone }: { label: string; cents: number; strong?: boolean; tone?: "leaf" | "coral" }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className={`text-sm ${strong ? "font-bold" : "font-semibold text-muted"}`}>{label}</span>
      <span className={`tabular-nums ${strong ? "text-lg font-bold" : "font-semibold"} ${tone === "leaf" ? "text-leaf-dark" : tone === "coral" ? "text-coral-dark" : ""}`}>{formatMT(cents)}</span>
    </div>
  );
}

/** wallet picker that can also make a new wallet on the spot ("Mala", "Empresa", "Cofre"…) */
function WalletPick({ id, title, value, onChange, options }: { id: string; title: string; value: string; onChange: (v: string) => void; options: ReturnType<typeof useWalletOptions>["options"] }) {
  const { mutate } = useData();
  const [adding, setAdding] = useState(false);
  const [nm, setNm] = useState("");
  const [busy, setBusy] = useState(false);
  const add = async () => {
    const n = nm.trim();
    if (!n) return;
    setBusy(true);
    try {
      const kind = /empresa|neg[oó]cio|loja|firma/i.test(n) ? "empresa" : /poupan|cofre|mealheiro|reserva/i.test(n) ? "poupanca" : /banco|bci|bim|millennium|absa|standard|moza|fnb/i.test(n) ? "banco" : "outro";
      const wid = await mutate("wallet.upsert", { name: n.slice(0, 40), kind, initialBalance: 0 }, `Carteira ${n} criada ✓`);
      if (wid) onChange(wid);
      setAdding(false);
      setNm("");
    } catch {
      /* toast shown */
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Picker id={id} title={title} value={value} onChange={onChange} options={options} create={{ label: "+ Nova carteira (ex.: Mala, Empresa)", onPick: () => setAdding(true) }} />
      {adding && (
        <div className="mt-2 flex gap-2">
          <input className="field" value={nm} onChange={(e) => setNm(e.target.value)} placeholder="Nome: Mala, Empresa, Cofre…" autoFocus maxLength={40} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), void add())} />
          <button type="button" aria-label="Criar carteira" disabled={busy || !nm.trim()} onClick={() => void add()} className="grid size-12 shrink-0 place-items-center rounded-full bg-forest text-lime disabled:opacity-40">
            <Check className="size-4" strokeWidth={3} />
          </button>
        </div>
      )}
    </>
  );
}

type InterestMode = "nada" | "pct" | "mt";
const pctText = (n: number) => (Math.round(n * 10) / 10).toString().replace(".", ",");

/** "Alguém me emprestou": who, how much came in, where it went, the interest, the fee. */
export function DebtSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { db, mutate } = useData();
  const { wallets, options } = useWalletOptions("Não pôr em nenhuma carteira");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState<InterestMode>("nada");
  const [rate, setRate] = useState("");
  const [extra, setExtra] = useState("");
  const [fee, setFee] = useState("");
  const [walletId, setWalletId] = useState(() => wallets.find((w) => w.kind === "dinheiro")?.id ?? wallets[0]?.id ?? "");
  const [date, setDate] = useState(today());
  const [due, setDue] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const cents = parseMT(amount) ?? 0;
  const pct = Number(rate.replace(",", "."));
  const interest =
    mode === "pct" ? (Number.isFinite(pct) && pct > 0 ? Math.round((cents * pct) / 100) : 0) : mode === "mt" ? Math.max(0, parseMT(extra) ?? 0) : 0;
  const backCents = cents + interest;
  const feeCents = fee.trim() ? (parseMT(fee) ?? 0) : 0;
  const badFee = !!cents && feeCents >= cents;
  // people I already know, and people who lent me before, to fill the name with one tap
  const known = [...new Map([...db.people.map((p) => [p.name.toLowerCase(), { name: p.name, phone: p.phone ?? "" }] as const), ...(db.debts ?? []).map((d) => [d.name.toLowerCase(), { name: d.name, phone: d.phone ?? "" }] as const)]).values()]
    .filter((k) => !name.trim() || k.name.toLowerCase().includes(name.trim().toLowerCase()))
    .filter((k) => k.name.toLowerCase() !== name.trim().toLowerCase())
    .slice(0, 6);
  const wallet = db.wallets.find((w) => w.id === walletId);
  const kept = cents - (wallet ? feeCents : 0);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !cents || badFee) return;
    setBusy(true);
    try {
      const person = db.people.find((p) => p.name.trim().toLowerCase() === name.trim().toLowerCase());
      await mutate(
        "debt.create",
        {
          name: name.trim(),
          personId: person?.id,
          phone: phone ? normalizePhone(phone) : "",
          amount: cents,
          toReturn: interest > 0 ? backCents : undefined,
          date,
          dueDate: due,
          notes,
          walletId,
          fee: wallet && feeCents > 0 ? feeCents : undefined,
        },
        wallet ? `Entrou ${formatMT(kept)} em ${wallet.name} ✓` : "Dívida registada ✓",
      );
      onClose();
    } catch {
      /* toast shown */
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Alguém me emprestou">
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Quem te emprestou?">
          {(id) => (
            <>
              <input id={id} className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome da pessoa" autoComplete="off" required maxLength={100} />
              {known.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {known.map((k) => (
                    <button
                      key={k.name}
                      type="button"
                      onClick={() => {
                        setName(k.name);
                        if (k.phone) setPhone(k.phone);
                      }}
                      className="rounded-full bg-[#f0eee8] px-3 py-1.5 text-sm font-semibold hover:bg-lime-soft"
                    >
                      {k.name}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </Field>
        <Field label="Quanto te emprestou">{(id) => <MoneyInput id={id} value={amount} onChange={setAmount} />}</Field>
        <Field label="Para onde foi o dinheiro?" hint="A carteira onde o dinheiro fica: M-Pesa, Mala, Empresa…">
          {(id) => <WalletPick id={id} title="Para onde foi o dinheiro?" value={walletId} onChange={setWalletId} options={options} />}
        </Field>
        <div className="grid gap-2">
          <p className="label">Juros a devolver</p>
          <Segmented
            label="Juros"
            value={mode}
            onChange={setMode}
            options={[
              { value: "nada", label: "Sem juros" },
              { value: "pct", label: "Em %" },
              { value: "mt", label: "Em MT" },
            ]}
          />
          {mode === "pct" && (
            <div className="relative">
              <input className="field pr-12 text-lg" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="Ex.: 10" aria-label="Juros em percentagem" autoFocus />
              <span className="absolute top-1/2 right-4 -translate-y-1/2 font-bold text-muted">%</span>
            </div>
          )}
          {mode === "mt" && <MoneyInput id="debt-extra" value={extra} onChange={setExtra} autoFocus />}
        </div>
        {wallet && <FeeField value={fee} onChange={setFee} amount={cents || null} kind="receita" walletName={wallet.name} />}
        {cents > 0 && (
          <div className="grid gap-1 rounded-[20px] bg-[#f4f3ee] p-3">
            <Sum label="Emprestaram-me" cents={cents} />
            {wallet && feeCents > 0 && !badFee && <Sum label="Taxa para receber" cents={-feeCents} />}
            {wallet && <Sum label={`Fica em ${wallet.name}`} cents={kept} tone="leaf" />}
            <Sum label={interest > 0 ? `Juros (${pctText((interest / cents) * 100)}%)` : "Juros"} cents={interest} />
            <Sum label="Total a devolver" cents={backCents} strong tone="coral" />
            {wallet && <Sum label={`${wallet.name} fica com`} cents={balanceOf(db, wallet.id) + kept} />}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Quando">{(id) => <DateField id={id} value={date} max={today()} onChange={setDate} required />}</Field>
          <Field label="Prometi pagar até">{(id) => <DateField id={id} value={due} min={date} onChange={setDue} title="Prometi pagar até" />}</Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Telefone">{(id) => <input id={id} className="field" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="Opcional" />}</Field>
          <Field label="Nota">{(id) => <input id={id} className="field" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Para quê?" maxLength={500} />}</Field>
        </div>
        <Button type="submit" block disabled={busy || !name.trim() || !cents || badFee}>
          <Check className="size-5" strokeWidth={3.5} /> {busy ? "A guardar…" : "Guardar"}
        </Button>
      </form>
    </Sheet>
  );
}

/** "Paguei": the amount left comes filled in, so paying everything is one tap. */
export function DebtPaySheet({ open, onClose, debtId: fixed }: { open: boolean; onClose: () => void; debtId?: string }) {
  const { db, pf, mutate } = useData();
  const { wallets, options } = useWalletOptions("Não tirar de nenhuma carteira");
  const open_ = (db.debts ?? []).map((d) => debtView(d, pf.today)).filter((v) => !v.done);
  const [debtId, setDebtId] = useState(fixed ?? (open_.length === 1 ? open_[0].debt.id : ""));
  const v = open_.find((x) => x.debt.id === debtId);
  const [amount, setAmount] = useState<string | null>(null);
  const shown = amount ?? (v ? centsToInput(v.left) : "");
  const cents = parseMT(shown) ?? 0;
  const richest = [...wallets].sort((a, b) => balanceOf(db, b.id) - balanceOf(db, a.id))[0];
  /** the wallet the borrowed money went into, when it can cover what is left; else the fullest one */
  const pickFor = (id: string) => {
    const x = open_.find((o) => o.debt.id === id);
    const came = x && wallets.find((w) => w.id === db.txns.find((t) => t.debtId === id && !t.debtPaymentId)?.walletId);
    return (came && x && balanceOf(db, came.id) >= x.left ? came.id : richest?.id) ?? "";
  };
  const [walletId, setWalletId] = useState(() => pickFor(debtId));
  const [date, setDate] = useState(today());
  const [note, setNote] = useState("");
  const [fee, setFee] = useState("");
  const [busy, setBusy] = useState(false);
  const wallet = db.wallets.find((w) => w.id === walletId);
  const tooMuch = !!v && cents > v.left;
  const feeCents = wallet && fee.trim() ? (parseMT(fee) ?? 0) : 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!v || !cents || tooMuch) return;
    setBusy(true);
    try {
      await mutate("debt.pay", { debtId: v.debt.id, amount: cents, date, note, walletId, fee: feeCents || undefined }, cents === v.left ? `Dívida a ${v.debt.name} paga ✓` : `Pagaste ${formatMT(cents)} a ${v.debt.name} ✓`);
      onClose();
    } catch {
      /* toast shown */
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title={v ? `Paguei a ${v.debt.name}` : "Paguei uma dívida"}>
      <form onSubmit={submit} className="grid gap-4">
        {!fixed && (
          <Field label="A quem pagaste?">
            {(id) => (
              <Picker
                id={id}
                title="A quem pagaste?"
                value={debtId}
                placeholder="Escolher…"
                onChange={(x) => {
                  setDebtId(x);
                  setAmount(null);
                  setWalletId(pickFor(x));
                }}
                options={open_.map((x) => ({ value: x.debt.id, label: x.debt.name, hint: `Falta ${formatMT(x.left)}${x.late ? ` · ${x.daysLate}d atrasado` : ""}` }))}
              />
            )}
          </Field>
        )}
        {v && (
          <>
            <Field label="Quanto pagaste" error={tooMuch ? `Só falta ${formatMT(v.left)}` : undefined}>
              {(id) => <MoneyInput id={id} value={shown} onChange={setAmount} autoFocus={!!fixed} />}
            </Field>
            {cents !== v.left && (
              <button type="button" onClick={() => setAmount(null)} className="-mt-2 justify-self-start rounded-full bg-lime-soft px-3 py-1.5 text-sm font-semibold text-forest">
                Pagar tudo · {formatMT(v.left)}
              </button>
            )}
            <div className="grid gap-1 rounded-[20px] bg-[#f4f3ee] p-3">
              <Sum label="Devia" cents={v.left} />
              <Sum label="Pago agora" cents={Math.min(cents, v.left)} tone="leaf" />
              <Sum label={cents >= v.left ? "Fica tudo pago" : "Ainda fico a dever"} cents={Math.max(0, v.left - cents)} strong tone={cents >= v.left ? "leaf" : "coral"} />
              {feeCents > 0 && <Sum label="Taxa para enviar" cents={feeCents} />}
              {wallet && <Sum label={`Sai de ${wallet.name}`} cents={Math.min(cents, v.left) + feeCents} />}
              {wallet && <Sum label={`${wallet.name} fica com`} cents={balanceOf(db, wallet.id) - Math.min(cents, v.left) - feeCents} />}
            </div>
            <Field label="Saiu de que carteira?">{(id) => <WalletPick id={id} title="Saiu de que carteira?" value={walletId} onChange={setWalletId} options={options} />}</Field>
            {wallet && <FeeField value={fee} onChange={setFee} amount={Math.min(cents, v.left) || null} kind="despesa" walletName={wallet.name} />}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Data">{(id) => <DateField id={id} value={date} max={today()} onChange={setDate} required />}</Field>
              <Field label="Nota">{(id) => <input id={id} className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Opcional" maxLength={200} />}</Field>
            </div>
          </>
        )}
        {!open_.length && <p className="text-center font-semibold text-muted">Não estás a dever a ninguém. 🎉</p>}
        <Button type="submit" block disabled={busy || !v || !cents || tooMuch}>
          <HandCoins className="size-5" /> {busy ? "A guardar…" : v && cents === v.left ? `Paguei tudo · ${formatMT(cents)}` : "Paguei"}
        </Button>
      </form>
    </Sheet>
  );
}
