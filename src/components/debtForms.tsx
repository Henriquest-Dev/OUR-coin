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
import { Button, Field, Sheet } from "./ui.tsx";
import { DateField } from "./DateField.tsx";
import { Picker } from "./Picker.tsx";
import { WalletMark } from "./icons.tsx";
import { MoneyInput } from "./money.tsx";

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

/** "Alguém me emprestou": who, how much came in, how much I give back, into which wallet. */
export function DebtSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { db, mutate } = useData();
  const { wallets, options } = useWalletOptions("Não pôr em nenhuma carteira");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [back, setBack] = useState("");
  const [walletId, setWalletId] = useState(() => wallets.find((w) => w.kind === "dinheiro")?.id ?? wallets[0]?.id ?? "");
  const [date, setDate] = useState(today());
  const [due, setDue] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const cents = parseMT(amount) ?? 0;
  const backCents = back.trim() ? (parseMT(back) ?? 0) : cents;
  const interest = backCents - cents;
  const badBack = cents > 0 && backCents < cents;
  // people I already know, and people who lent me before, to fill the name with one tap
  const known = [...new Map([...db.people.map((p) => [p.name.toLowerCase(), { name: p.name, phone: p.phone ?? "" }] as const), ...(db.debts ?? []).map((d) => [d.name.toLowerCase(), { name: d.name, phone: d.phone ?? "" }] as const)]).values()]
    .filter((k) => !name.trim() || k.name.toLowerCase().includes(name.trim().toLowerCase()))
    .filter((k) => k.name.toLowerCase() !== name.trim().toLowerCase())
    .slice(0, 6);
  const wallet = wallets.find((w) => w.id === walletId);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !cents || badBack) return;
    setBusy(true);
    try {
      const person = db.people.find((p) => p.name.trim().toLowerCase() === name.trim().toLowerCase());
      await mutate(
        "debt.create",
        { name: name.trim(), personId: person?.id, phone: phone ? normalizePhone(phone) : "", amount: cents, toReturn: backCents !== cents ? backCents : undefined, date, dueDate: due, notes, walletId },
        wallet ? `Entrou ${formatMT(cents)} em ${wallet.name} ✓` : "Dívida registada ✓",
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
        <div className="grid grid-cols-2 gap-3">
          <Field label="Quanto recebi">{(id) => <MoneyInput id={id} value={amount} onChange={setAmount} />}</Field>
          <Field label="Vou devolver" error={badBack ? "Menos do que recebeste" : undefined} hint={!back.trim() ? "Igual, sem juros" : undefined}>
            {(id) => <MoneyInput id={id} value={back} onChange={setBack} />}
          </Field>
        </div>
        {cents > 0 && !badBack && (
          <div className="grid gap-1 rounded-[20px] bg-[#f4f3ee] p-3">
            <Sum label={wallet ? `Entra em ${wallet.name}` : "Recebi"} cents={cents} tone="leaf" />
            <Sum label={interest > 0 ? `Juros (${((interest / cents) * 100).toFixed(1).replace(".", ",").replace(",0", "")}%)` : "Juros"} cents={interest} />
            <Sum label="Total a devolver" cents={backCents} strong tone="coral" />
            {wallet && <Sum label={`${wallet.name} fica com`} cents={balanceOf(db, wallet.id) + cents} />}
          </div>
        )}
        <Field label="Entrou em que carteira?">{(id) => <Picker id={id} title="Entrou em que carteira?" value={walletId} onChange={setWalletId} options={options} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Quando">{(id) => <DateField id={id} value={date} max={today()} onChange={setDate} required />}</Field>
          <Field label="Prometi pagar até">{(id) => <DateField id={id} value={due} min={date} onChange={setDue} title="Prometi pagar até" />}</Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Telefone">{(id) => <input id={id} className="field" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="Opcional" />}</Field>
          <Field label="Nota">{(id) => <input id={id} className="field" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Para quê?" maxLength={500} />}</Field>
        </div>
        <Button type="submit" block disabled={busy || !name.trim() || !cents || badBack}>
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
  const [busy, setBusy] = useState(false);
  const wallet = wallets.find((w) => w.id === walletId);
  const tooMuch = !!v && cents > v.left;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!v || !cents || tooMuch) return;
    setBusy(true);
    try {
      await mutate("debt.pay", { debtId: v.debt.id, amount: cents, date, note, walletId }, cents === v.left ? `Dívida a ${v.debt.name} paga ✓` : `Pagaste ${formatMT(cents)} a ${v.debt.name} ✓`);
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
              {wallet && <Sum label={`${wallet.name} fica com`} cents={balanceOf(db, wallet.id) - Math.min(cents, v.left)} />}
            </div>
            <Field label="Saiu de que carteira?">{(id) => <Picker id={id} title="Saiu de que carteira?" value={walletId} onChange={setWalletId} options={options} />}</Field>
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
