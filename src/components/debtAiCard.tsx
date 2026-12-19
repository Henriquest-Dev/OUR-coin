/*
 * What the assistant does for "Estou a dever": someone lent me money (propose_debt) or I paid a
 * debt back (propose_debt_payment). Carried out at once when fresh, with "Desfazer".
 */
import { useEffect, useRef, useState } from "react";
import { Check, Handshake, Undo2, X } from "./fa.tsx";
import { debtView } from "../../shared/debts.ts";
import { formatDate, formatMT, today } from "../../shared/format.ts";
import { useData } from "../lib/store.tsx";
import { Button } from "./ui.tsx";

type Input = Record<string, unknown>;
export const DEBT_TOOLS = ["propose_debt", "propose_debt_payment"];
const RAN = new Set<string>();

const toCents = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
};
const day = (v: unknown, max?: string) => {
  const d = typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "";
  return d && max && d > max ? max : d;
};
const squash = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
/** an id, or failing that the closest name */
const match = <T extends { id: string; name: string }>(v: unknown, list: T[]): T | undefined => {
  if (typeof v !== "string" || !v) return undefined;
  const byId = list.find((x) => x.id === v);
  if (byId) return byId;
  const q = squash(v);
  return q ? (list.find((x) => squash(x.name) === q) ?? list.find((x) => squash(x.name).includes(q) || q.includes(squash(x.name)))) : undefined;
};

export function DebtToolCard({ name, input: i, state, mark, auto, runKey }: { name: string; input: Input; state?: string; mark: (outcome: string) => void; auto?: boolean; runKey: string }) {
  const { db, pf, mutate } = useData();
  const made = useRef<{ op: "debt.delete" | "debt.unpay"; debtId: string; paymentId?: string } | null>(null);
  const [, redraw] = useState(0);
  const wallets = db.wallets.filter((w) => !w.archived);
  const wallet = match(i.wallet_id, wallets);
  const cents = toCents(i.amount_mt);
  const date = day(i.date, today()) || today();

  // propose_debt
  const who = String(i.name ?? "").trim().slice(0, 100);
  const back = Math.max(toCents(i.to_return_mt), cents);
  // propose_debt_payment
  const debt = name === "propose_debt_payment" ? (match(i.debt_id, db.debts ?? []) ?? match(i.name, db.debts ?? [])) : undefined;
  const dv = debt ? debtView(debt, pf.today) : undefined;
  const pay = dv ? Math.min(cents || dv.left, dv.left) : 0;

  const ok = name === "propose_debt" ? !!who && cents > 0 : !!dv && pay > 0;
  const run = async () => {
    try {
      if (name === "propose_debt") {
        const id = await mutate("debt.create", { name: who, amount: cents, toReturn: back > cents ? back : undefined, date, dueDate: day(i.due_date) >= date ? day(i.due_date) : "", notes: String(i.note ?? "").slice(0, 500), walletId: wallet?.id ?? "", fee: wallet && toCents(i.fee_mt) < cents ? toCents(i.fee_mt) || undefined : undefined }, "Registado ✓");
        if (id) made.current = { op: "debt.delete", debtId: id };
        mark(`Confirmado: ${who} emprestou ${formatMT(cents)}${wallet ? `, entrou em ${wallet.name}` : ""}; a devolver ${formatMT(back)}.`);
      } else if (dv) {
        const id = await mutate("debt.pay", { debtId: dv.debt.id, amount: pay, date, note: String(i.note ?? "").slice(0, 200), walletId: wallet?.id ?? "", fee: wallet ? toCents(i.fee_mt) || undefined : undefined }, "Pagamento registado ✓");
        if (id) made.current = { op: "debt.unpay", debtId: dv.debt.id, paymentId: id };
        mark(`Confirmado: paguei ${formatMT(pay)} a ${dv.debt.name}${wallet ? `, saiu de ${wallet.name}` : ""}; falta ${formatMT(dv.left - pay)}.`);
      }
      redraw((n) => n + 1);
    } catch (e) {
      mark(`Erro ao guardar: ${(e as Error).message}`);
    }
  };
  useEffect(() => {
    if (!auto || state || !ok || RAN.has(runKey)) return;
    RAN.add(runKey);
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey]);

  const undo = async () => {
    const m = made.current;
    if (!m) return;
    await (m.op === "debt.delete" ? mutate("debt.delete", { id: m.debtId }, "Desfeito") : mutate("debt.unpay", { debtId: m.debtId, paymentId: m.paymentId! }, "Desfeito")).catch(() => {});
    made.current = null;
    mark("Desfeito pelo dono: o que tinhas feito foi apagado. Não voltes a fazer sem a pessoa pedir.");
  };

  return (
    <div className="mt-3 rounded-[20px] bg-sun-soft p-3">
      <p className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-sun-dark uppercase">
        <Handshake className="size-4" /> {name === "propose_debt" ? "Emprestaram-me" : "Paguei uma dívida"}
      </p>
      {name === "propose_debt" ? (
        ok ? (
          <p className="mt-1 font-bold">
            {who} · {formatMT(cents)}
            {back > cents ? ` · devolvo ${formatMT(back)}` : ""} · {wallet ? `entra em ${wallet.name}` : "fora das carteiras"} · {formatDate(date)}
          </p>
        ) : (
          <p className="mt-1 font-bold text-coral-dark">Falta o nome ou o valor.</p>
        )
      ) : ok && dv ? (
        <p className="mt-1 font-bold">
          {formatMT(pay)} a {dv.debt.name} · {wallet ? `sai de ${wallet.name}` : "fora das carteiras"} · fica a faltar {formatMT(dv.left - pay)}
        </p>
      ) : (
        <p className="mt-1 font-bold text-coral-dark">Não encontrei esta dívida, ou já está paga.</p>
      )}
      {state ? (
        <div className="mt-2 flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-muted">{state.startsWith("Confirmado") ? "✓ Feito" : state.startsWith("Descartado") ? "Descartado" : state.startsWith("Desfeito") ? "Desfeito" : state}</p>
          {made.current && state.startsWith("Confirmado") && (
            <Button small tone="white" onClick={() => void undo()}>
              <Undo2 className="size-4" /> Desfazer
            </Button>
          )}
        </div>
      ) : (
        ok && (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button small onClick={() => void run()}>
              <Check className="size-4" strokeWidth={3} /> Confirmar
            </Button>
            <Button small tone="white" onClick={() => mark("Descartado pelo dono.")}>
              <X className="size-4" strokeWidth={3} /> Descartar
            </Button>
          </div>
        )
      )}
    </div>
  );
}
