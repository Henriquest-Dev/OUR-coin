import { createContext, useContext, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { DateField } from "./DateField.tsx";
import { Picker } from "./Picker.tsx";
import { MessageCircle, Check } from "./fa.tsx";
import type { Category, CategoryKind, Client, Collector, Expense, ExpenseCategory, FixedBill, Income, IncomeKind, PaymentMethod, Person, Txn, Wallet } from "../../shared/types.ts";
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from "../../shared/types.ts";
import { isOpen } from "../../shared/finance.ts";
import { formatMT, parseMT, today, waLink } from "../../shared/format.ts";
import { receiptMessage } from "../../shared/messages.ts";
import { walletForMethod } from "../../shared/money.ts";
import { WalletMark } from "./icons.tsx";
import { useData } from "../lib/store.tsx";
import { Button, Field, LinkButton, Segmented, Sheet, StateIcon } from "./ui.tsx";
import { DocButton, ReminderSheet, WhatsAppSheet, type ReminderPreset } from "./whatsapp.tsx";
import { receiptDoc } from "../lib/docs.ts";
import { CloseDaySheet, ProductSheet, SaleSheet, ShopCustomerSheet, ShopMoveSheet, ShopPaySheet, ShopTaskSheet, StockSheet } from "./shopForms.tsx";
import type { Product, ShopCustomer, ShopMove, ShopTask } from "../../shared/types.ts";
import { DebtPaySheet, DebtSheet } from "./debtForms.tsx";
import { HistorySheet, type HistorySubject } from "./historySheet.tsx";
import { BillSheet, CategorySheet, IncomeSheet, PersonSheet, SettleSheet, TxnSheet, WalletSheet, type TxnPreset } from "./money.tsx";

/* ───────── shared bits ───────── */

function MoneyInput({ id, value, onChange, autoFocus }: { id: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <div className="relative">
      <input id={id} className="field pr-12 text-lg" inputMode="decimal" autoComplete="off" placeholder="0" value={value} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)} />
      <span className="absolute top-1/2 right-4 -translate-y-1/2 font-bold text-muted">MT</span>
    </div>
  );
}

const centsToInput = (c: number) => (c / 100).toString().replace(".", ",");

function useSubmit() {
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch {
      /* toast already shown by mutate */
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

/* ───────── Payment ───────── */

export function PaymentSheet({ open, onClose, loanId: fixedLoan, presetAmount }: { open: boolean; onClose: () => void; loanId?: string; presetAmount?: number }) {
  const { db, pf, mutate } = useData();
  const openLoans = pf.loans.filter(isOpen);
  const [loanId, setLoanId] = useState(fixedLoan ?? "");
  const lid = fixedLoan ?? loanId;
  const view = lid ? pf.loanById.get(lid) : undefined;
  const suggested = presetAmount ?? (view ? (view.overdue > 0 ? view.overdue : (view.nextDue?.amount ?? view.balance)) : 0);
  const [amount, setAmount] = useState<string | null>(null); // null → use the suggested amount
  const [method, setMethod] = useState<PaymentMethod>("dinheiro");
  const [date, setDate] = useState(today());
  const [note, setNote] = useState("");
  const [wallet, setWallet] = useState<string | null>(null); // null → follow the payment method
  const [done, setDone] = useState<string | null>(null);
  const { busy, run } = useSubmit();
  const wallets = db.wallets.filter((w) => !w.archived);
  const toWallet = wallet ?? walletForMethod(db, method) ?? "";

  const shown = amount ?? (suggested ? centsToInput(suggested) : "");
  const cents = parseMT(shown);
  const close = () => {
    setDone(null);
    setAmount(null);
    setNote("");
    setLoanId("");
    setWallet(null);
    onClose();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!lid || !cents) return;
    void run(async () => {
      const id = await mutate("payment.create", { loanId: lid, amount: cents, method, date, note, walletId: toWallet }, "Pagamento registado ✓");
      setDone(id ?? null);
    });
  };

  // success screen with receipt — the Duolingo "lesson complete" moment
  if (done) {
    const p = db.payments.find((x) => x.id === done);
    const v = p ? pf.loanById.get(p.loanId) : undefined;
    const c = v ? pf.clientById.get(v.loan.clientId) : undefined;
    return (
      <Sheet open={open} onClose={close} title="Pagamento registado">
        <div className="flex flex-col items-center gap-2 py-2 text-center">
          <StateIcon kind="ok"><Check strokeWidth={3} /></StateIcon>
          <p className="mt-2 text-3xl font-bold tracking-tight">{p ? formatMT(p.amount) : ""}</p>
          {v && <p className="font-bold text-muted">{v.balance > 0 ? `Falta ${formatMT(v.balance)} neste empréstimo` : "Empréstimo totalmente pago!"}</p>}
        </div>
        <div className="mt-5 grid gap-3">
          {p && v && c && (
            <LinkButton href={waLink(c.client.phone, receiptMessage(db, c, v, p))} tone="leaf" block>
              <MessageCircle className="size-5" strokeWidth={3} /> Enviar recibo no WhatsApp
            </LinkButton>
          )}
          {p && v && c && (
            <DocButton block make={() => receiptDoc(db, c, v, p)} phone={c.client.phone} text={`Olá ${c.client.name.split(/\s+/)[0]}, segue o recibo do seu pagamento de ${formatMT(p.amount)}. Obrigado!`}>
              Recibo em PDF
            </DocButton>
          )}
          <Button tone="white" block onClick={close}>
            Continuar
          </Button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet open={open} onClose={close} title="Registar pagamento">
      <form onSubmit={submit} className="grid gap-4">
        {!fixedLoan && (
          <Field label="Empréstimo">
            {(id) => (
              <Picker
                id={id}
                title="Empréstimo"
                value={loanId}
                placeholder="Escolher cliente…"
                onChange={(v) => {
                  setLoanId(v);
                  setAmount(null);
                }}
                options={openLoans
                  .sort((a, b) => b.daysLate - a.daysLate)
                  .map((l) => ({ value: l.loan.id, label: pf.clientById.get(l.loan.clientId)?.client.name ?? "Cliente", hint: `Falta ${formatMT(l.balance)}${l.daysLate ? ` · ${l.daysLate}d atraso` : ""}` }))}
              />
            )}
          </Field>
        )}
        <Field label="Valor recebido" hint={view ? `Saldo em aberto: ${formatMT(view.balance)}` : undefined} error={cents && view && cents > view.balance ? "Maior do que o saldo em aberto" : undefined}>
          {(id) => <MoneyInput id={id} value={shown} onChange={setAmount} autoFocus={!!fixedLoan} />}
        </Field>
        <Field label="Como pagou">
          {() => <Segmented label="Método" value={method} onChange={setMethod} options={(Object.keys(PAYMENT_METHODS) as PaymentMethod[]).map((m) => ({ value: m, label: PAYMENT_METHODS[m] }))} />}
        </Field>
        {wallets.length > 0 && (
          <Field label="Entrou em que carteira?">
            {(id) => (
              <Picker
                id={id}
                title="Entrou em que carteira?"
                value={toWallet}
                onChange={setWallet}
                options={[
                  ...wallets.map((w) => ({ value: w.id, label: w.name, icon: <WalletMark wallet={w} size={28} /> })),
                  { value: "", label: "Não pôr em nenhuma carteira", hint: "Só registar o pagamento" },
                ]}
              />
            )}
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Data">{(id) => <DateField id={id} value={date} max={today()} onChange={(v) => setDate(v)} required />}</Field>
          <Field label="Nota">{(id) => <input id={id} className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Opcional" />}</Field>
        </div>
        <Button type="submit" block disabled={busy || !lid || !cents || (view ? cents > view.balance : false)}>
          <Check className="size-5" strokeWidth={3.5} /> {busy ? "A guardar…" : "Confirmar pagamento"}
        </Button>
      </form>
    </Sheet>
  );
}

/* ───────── Client ───────── */

export function ClientSheet({ open, onClose, client, onSaved }: { open: boolean; onClose: () => void; client?: Client; onSaved?: (id: string) => void }) {
  const { db, mutate } = useData();
  const [f, setF] = useState(() => ({
    name: client?.name ?? "",
    phone: client?.phone ?? "",
    nickname: client?.nickname ?? "",
    idDocument: client?.idDocument ?? "",
    address: client?.address ?? "",
    workplace: client?.workplace ?? "",
    guarantorName: client?.guarantorName ?? "",
    guarantorPhone: client?.guarantorPhone ?? "",
    collectorId: client?.collectorId ?? "",
    notes: client?.notes ?? "",
  }));
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const { busy, run } = useSubmit();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const id = await mutate("client.upsert", { ...f, id: client?.id }, client ? "Cliente atualizado ✓" : "Cliente adicionado ✓");
      onClose();
      if (id) onSaved?.(id);
    });
  };
  return (
    <Sheet open={open} onClose={onClose} title={client ? "Editar cliente" : "Novo cliente"} wide>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome completo">{(id) => <input id={id} className="field" value={f.name} onChange={set("name")} required autoComplete="off" />}</Field>
        <Field label="WhatsApp / telefone" hint="Ex.: 84 123 4567">
          {(id) => <input id={id} className="field" value={f.phone} onChange={set("phone")} inputMode="tel" required autoComplete="off" />}
        </Field>
        <Field label="Alcunha">{(id) => <input id={id} className="field" value={f.nickname} onChange={set("nickname")} placeholder="Opcional" />}</Field>
        <Field label="Nº do BI">{(id) => <input id={id} className="field" value={f.idDocument} onChange={set("idDocument")} placeholder="Opcional" />}</Field>
        <Field label="Bairro / morada">{(id) => <input id={id} className="field" value={f.address} onChange={set("address")} placeholder="Opcional" />}</Field>
        <Field label="Onde trabalha">{(id) => <input id={id} className="field" value={f.workplace} onChange={set("workplace")} placeholder="Opcional" />}</Field>
        <Field label="Fiador — nome">{(id) => <input id={id} className="field" value={f.guarantorName} onChange={set("guarantorName")} placeholder="Opcional" />}</Field>
        <Field label="Fiador — telefone">{(id) => <input id={id} className="field" value={f.guarantorPhone} onChange={set("guarantorPhone")} inputMode="tel" placeholder="Opcional" />}</Field>
        {db.collectors.some((c) => c.active || c.id === f.collectorId) && <Field label="Cobrador responsável">
          {(id) => (
            <Picker
              id={id}
              title="Cobrador responsável"
              value={f.collectorId}
              onChange={(v) => setF((x) => ({ ...x, collectorId: v }))}
              options={[{ value: "", label: "Eu mesmo" }, ...db.collectors.filter((c) => c.active || c.id === f.collectorId).map((c) => ({ value: c.id, label: c.name }))]}
            />
          )}
        </Field>}
        <Field label="Notas">{(id) => <input id={id} className="field" value={f.notes} onChange={set("notes")} placeholder="Opcional" />}</Field>
        <div className="sm:col-span-2">
          <Button type="submit" block disabled={busy}>
            {busy ? "A guardar…" : client ? "Guardar alterações" : "Adicionar cliente"}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

/* ───────── Expense ───────── */

export function ExpenseSheet({ open, onClose, expense }: { open: boolean; onClose: () => void; expense?: Expense }) {
  const { mutate } = useData();
  const [amount, setAmount] = useState(expense ? centsToInput(expense.amount) : "");
  const [category, setCategory] = useState<ExpenseCategory>(expense?.category ?? "transporte");
  const [description, setDescription] = useState(expense?.description ?? "");
  const [date, setDate] = useState(expense?.date ?? today());
  const { busy, run } = useSubmit();
  const cents = parseMT(amount);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!cents) return;
    void run(async () => {
      await mutate("expense.upsert", { id: expense?.id, amount: cents, category, description: description || EXPENSE_CATEGORIES[category], date }, "Despesa guardada ✓");
      setAmount("");
      setDescription("");
      onClose();
    });
  };
  return (
    <Sheet open={open} onClose={onClose} title={expense ? "Editar despesa" : "Nova despesa"}>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Valor">{(id) => <MoneyInput id={id} value={amount} onChange={setAmount} autoFocus />}</Field>
        <Field label="Categoria">
          {() => <Segmented label="Categoria" value={category} onChange={setCategory} options={(Object.keys(EXPENSE_CATEGORIES) as ExpenseCategory[]).map((c) => ({ value: c, label: EXPENSE_CATEGORIES[c] }))} />}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Descrição">{(id) => <input id={id} className="field" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex.: chapa para a Matola" />}</Field>
          <Field label="Data">{(id) => <DateField id={id} value={date} onChange={(v) => setDate(v)} required />}</Field>
        </div>
        <Button type="submit" tone="sky" block disabled={busy || !cents}>
          {busy ? "A guardar…" : "Guardar despesa"}
        </Button>
      </form>
    </Sheet>
  );
}

/* ───────── Cash in/out ───────── */

export function CashSheet({ open, onClose, type: initial = "aporte" }: { open: boolean; onClose: () => void; type?: "aporte" | "retirada" }) {
  const { mutate } = useData();
  const [type, setType] = useState<"aporte" | "retirada">(initial);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(today());
  const { busy, run } = useSubmit();
  const cents = parseMT(amount);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!cents) return;
    void run(async () => {
      await mutate("cash.create", { type, amount: cents, note, date }, type === "aporte" ? "Dinheiro adicionado ao caixa ✓" : "Retirada registada ✓");
      setAmount("");
      setNote("");
      onClose();
    });
  };
  return (
    <Sheet open={open} onClose={onClose} title="Movimento de caixa">
      <form onSubmit={submit} className="grid gap-4">
        <Segmented
          label="Tipo"
          value={type}
          onChange={setType}
          options={[
            { value: "aporte", label: "Pôr dinheiro no caixa" },
            { value: "retirada", label: "Tirar do caixa" },
          ]}
        />
        <Field label="Valor">{(id) => <MoneyInput id={id} value={amount} onChange={setAmount} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Nota">{(id) => <input id={id} className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: capital inicial" />}</Field>
          <Field label="Data">{(id) => <DateField id={id} value={date} onChange={(v) => setDate(v)} required />}</Field>
        </div>
        <Button type="submit" tone={type === "aporte" ? "leaf" : "sun"} block disabled={busy || !cents}>
          {busy ? "A guardar…" : "Guardar"}
        </Button>
      </form>
    </Sheet>
  );
}

/* ───────── Late fee / extra charge ───────── */

export function ChargeSheet({ open, onClose, loanId, suggested }: { open: boolean; onClose: () => void; loanId: string; suggested: number }) {
  const { mutate } = useData();
  const [amount, setAmount] = useState(suggested ? centsToInput(suggested) : "");
  const [note, setNote] = useState("Multa por atraso");
  const { busy, run } = useSubmit();
  const cents = parseMT(amount);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!cents) return;
    void run(async () => {
      await mutate("loan.charge", { loanId, amount: cents, note, date: today() }, "Valor adicionado ao empréstimo");
      onClose();
    });
  };
  return (
    <Sheet open={open} onClose={onClose} title="Adicionar multa ou custo">
      <form onSubmit={submit} className="grid gap-4">
        <p className="rounded-2xl bg-sun-soft p-3 text-sm font-bold text-ink">Fica visível no extrato do cliente. Combine sempre as multas com o cliente antes de as aplicar.</p>
        <Field label="Valor">{(id) => <MoneyInput id={id} value={amount} onChange={setAmount} />}</Field>
        <Field label="Motivo">{(id) => <input id={id} className="field" value={note} onChange={(e) => setNote(e.target.value)} required />}</Field>
        <Button type="submit" tone="sun" block disabled={busy || !cents}>
          Adicionar
        </Button>
      </form>
    </Sheet>
  );
}

/* ───────── Collector ───────── */

export function CollectorSheet({ open, onClose, collector }: { open: boolean; onClose: () => void; collector?: Collector }) {
  const { mutate } = useData();
  const [name, setName] = useState(collector?.name ?? "");
  const [phone, setPhone] = useState(collector?.phone ?? "");
  const [commission, setCommission] = useState(String(collector?.commissionPercent ?? 5));
  const [active, setActive] = useState(collector?.active ?? true);
  const { busy, run } = useSubmit();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await mutate("collector.upsert", { id: collector?.id, name, phone, commissionPercent: Number(commission.replace(",", ".")) || 0, active }, "Equipa atualizada ✓");
      onClose();
    });
  };
  return (
    <Sheet open={open} onClose={onClose} title={collector ? "Editar cobrador" : "Novo cobrador"}>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Nome">{(id) => <input id={id} className="field" value={name} onChange={(e) => setName(e.target.value)} required />}</Field>
        <Field label="WhatsApp">{(id) => <input id={id} className="field" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" required />}</Field>
        <Field label="Comissão sobre o que cobra (%)">{(id) => <input id={id} className="field" value={commission} onChange={(e) => setCommission(e.target.value)} inputMode="decimal" />}</Field>
        <label className="flex items-center gap-3 font-bold">
          <input type="checkbox" className="size-5 accent-[var(--color-leaf)]" checked={active} onChange={(e) => setActive(e.target.checked)} /> Ativo
        </label>
        <Button type="submit" block disabled={busy}>
          Guardar
        </Button>
      </form>
    </Sheet>
  );
}

/* ───────── global quick actions (FAB, keyboard, AI cards) ───────── */

type QuickKind =
  | "payment" | "client" | "expense" | "cash" | "reminder" | "whatsapp" | "txn" | "wallet" | "category" | "bill" | "income" | "person" | "settle"
  | "sale" | "shopCustomer" | "shopPay" | "shopMove" | "product" | "stock" | "shopTask" | "closeDay"
  | "debt" | "debtPay" | "history";
interface QuickOpts {
  history?: HistorySubject;
  /** sheet to reopen when this one closes (e.g. back to an item's history after editing a movement) */
  back?: { kind: QuickKind } & Omit<QuickOpts, "back">;
  loanId?: string;
  debtId?: string;
  amount?: number;
  reminder?: ReminderPreset;
  phone?: string;
  text?: string;
  clientId?: string;
  txn?: Txn;
  txnPreset?: TxnPreset;
  wallet?: Wallet;
  category?: Category;
  categoryKind?: CategoryKind;
  bill?: FixedBill;
  income?: Income;
  incomeKind?: IncomeKind;
  person?: Person;
  /* Negócio */
  customerId?: string;
  shopCustomer?: ShopCustomer;
  product?: Product;
  productId?: string;
  move?: ShopMove;
  moveKind?: "entrada" | "saida";
  task?: ShopTask;
  day?: string;
}
interface QuickCtx {
  open: (k: QuickKind, opts?: QuickOpts) => void;
}
const Quick = createContext<QuickCtx | null>(null);
export const useQuick = () => useContext(Quick)!;

export function QuickActionsProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<({ kind: QuickKind; n: number } & QuickOpts) | null>(null);
  const value = useMemo<QuickCtx>(() => ({ open: (kind, opts) => setState({ kind, ...opts, n: Date.now() }) }), []);
  const close = () => setState((s) => (s?.back ? { ...s.back, n: Date.now() } : null));
  const openRaw = (kind: string, opts: Record<string, unknown>) => setState({ kind: kind as QuickKind, ...(opts as QuickOpts), n: Date.now() });
  return (
    <Quick.Provider value={value}>
      {children}
      {state?.kind === "payment" && <PaymentSheet key={state.n} open onClose={close} loanId={state.loanId} presetAmount={state.amount} />}
      {state?.kind === "client" && <ClientSheet key={state.n} open onClose={close} />}
      {state?.kind === "history" && state.history && <HistorySheet key={state.n} subject={state.history} onClose={close} open={openRaw} />}
      {state?.kind === "debt" && <DebtSheet key={state.n} open onClose={close} />}
      {state?.kind === "debtPay" && <DebtPaySheet key={state.n} open onClose={close} debtId={state.debtId} />}
      {state?.kind === "expense" && <ExpenseSheet key={state.n} open onClose={close} />}
      {state?.kind === "cash" && <CashSheet key={state.n} open onClose={close} />}
      {state?.kind === "reminder" && <ReminderSheet key={state.n} open onClose={close} preset={state.reminder} />}
      {state?.kind === "txn" && <TxnSheet key={state.n} open onClose={close} txn={state.txn} preset={state.txnPreset} />}
      {state?.kind === "wallet" && <WalletSheet key={state.n} open onClose={close} wallet={state.wallet} />}
      {state?.kind === "category" && <CategorySheet key={state.n} open onClose={close} category={state.category} kind={state.categoryKind} />}
      {state?.kind === "bill" && <BillSheet key={state.n} open onClose={close} bill={state.bill} />}
      {state?.kind === "income" && <IncomeSheet key={state.n} open onClose={close} income={state.income} kind={state.incomeKind} />}
      {state?.kind === "person" && <PersonSheet key={state.n} open onClose={close} person={state.person} />}
      {state?.kind === "settle" && <SettleSheet key={state.n} open onClose={close} bill={state.bill} income={state.income} />}
      {state?.kind === "sale" && <SaleSheet key={state.n} open onClose={close} customerId={state.customerId} />}
      {state?.kind === "shopCustomer" && <ShopCustomerSheet key={state.n} open onClose={close} customer={state.shopCustomer} />}
      {state?.kind === "shopPay" && <ShopPaySheet key={state.n} open onClose={close} customerId={state.customerId} />}
      {state?.kind === "shopMove" && <ShopMoveSheet key={state.n} open onClose={close} kind={state.moveKind} move={state.move} />}
      {state?.kind === "product" && <ProductSheet key={state.n} open onClose={close} product={state.product} />}
      {state?.kind === "stock" && <StockSheet key={state.n} open onClose={close} productId={state.productId} />}
      {state?.kind === "shopTask" && <ShopTaskSheet key={state.n} open onClose={close} customerId={state.customerId} task={state.task} />}
      {state?.kind === "closeDay" && <CloseDaySheet key={state.n} open onClose={close} day={state.day ?? today()} />}
      {state?.kind === "whatsapp" && <WhatsAppSheet key={state.n} open onClose={close} phone={state.phone} text={state.text} clientId={state.clientId} />}
    </Quick.Provider>
  );
}
