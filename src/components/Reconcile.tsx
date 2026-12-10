/*
 * "O saldo não bate?": the person types what the phone/bank shows; the app finds the usual
 * reason (recorded twice, wrong wallet, wrong amount) and fixes it in one tap. Only when nothing
 * explains it, the difference becomes a visible "Acerto de saldo".
 */
import { useState } from "react";
import { explainGap, balanceOf, type GapHint } from "../../shared/money.ts";
import { formatDate, formatMT } from "../../shared/format.ts";
import type { Wallet } from "../../shared/types.ts";
import { useData } from "../lib/store.tsx";
import { Button, Field, Sheet } from "./ui.tsx";
import { MoneyInput, parseSigned } from "./money.tsx";
import { useQuick } from "./forms.tsx";
import { CheckCircle2 } from "./fa.tsx";

export function ReconcileSheet({ open, onClose, wallet }: { open: boolean; onClose: () => void; wallet: Wallet }) {
  const { db, pf, mutate } = useData();
  const quick = useQuick();
  const [text, setText] = useState("");
  const actual = text.trim() ? parseSigned(text) : null;
  const app = balanceOf(db, wallet.id);
  const res = actual === null ? null : explainGap(db, wallet.id, actual, pf.today);
  const label = (h: GapHint) => {
    const cat = db.categories.find((c) => c.id === h.txn.categoryId)?.name ?? (h.txn.kind === "receita" ? "Receita" : "Despesa");
    const other = db.wallets.find((w) => w.id === h.txn.walletId)?.name;
    const what = `${h.txn.note || cat} · ${h.txn.kind === "despesa" ? "−" : "+"}${formatMT(h.txn.amount)} · ${formatDate(h.txn.date)}`;
    if (h.kind === "double") return { what, why: "Está registado duas vezes no mesmo dia.", act: "Apagar o repetido" };
    if (h.kind === "here") return { what, why: "Se este não aconteceu (ou foi de outra carteira), o saldo fica certo.", act: "Ver e corrigir" };
    return { what: `${what} · no ${other}`, why: `Foi registado no ${other}. Se foi no ${wallet.name}, o saldo fica certo.`, act: `Passar para o ${wallet.name}` };
  };
  const fix = (h: GapHint) => {
    if (h.kind === "double") void mutate("txn.delete", { id: h.twin.id }, "Repetido apagado ✓").then(onClose, () => {});
    else if (h.kind === "here") {
      onClose();
      quick.open("txn", { txn: h.txn });
    } else
      void mutate("txn.upsert", { id: h.txn.id, kind: h.txn.kind, date: h.txn.date, amount: h.txn.amount, walletId: wallet.id, categoryId: h.txn.categoryId ?? "", personId: h.txn.personId ?? "", note: h.txn.note ?? "", toWalletId: "" }, `Passado para o ${wallet.name} ✓`).then(onClose, () => {});
  };
  return (
    <Sheet open={open} onClose={onClose} title="O saldo não bate?">
      <div className="grid gap-4">
        <p className="text-muted">
          A app diz que o <b className="text-ink">{wallet.name}</b> tem <b className="text-ink">{formatMT(app)}</b>. Quanto mostra {wallet.kind === "banco" ? "o teu banco" : wallet.kind === "dinheiro" ? "a tua carteira" : `o teu ${wallet.name}`} agora?
        </p>
        <Field label="O que vês agora" error={text.trim() && actual === null ? "Valor inválido" : undefined}>
          {(id) => <MoneyInput id={id} value={text} onChange={setText} autoFocus allowNegative />}
        </Field>
        {res && res.gap === 0 && (
          <p className="flex items-center gap-2 rounded-2xl bg-leaf-soft p-4 font-semibold text-leaf-dark">
            <CheckCircle2 className="size-5" /> Está certo. As contas batem.
          </p>
        )}
        {res && res.gap !== 0 && (
          <>
            <p className="rounded-2xl bg-[#fff4d6] p-4 text-[#6b4e00]">
              {res.gap > 0 ? "Tens" : "Falta"} <b>{formatMT(Math.abs(res.gap))}</b> {res.gap > 0 ? "a mais do que a app sabe" : "em relação ao que a app diz"}.{" "}
              {res.hints.length ? "Pode ser um destes:" : res.gap > 0 ? "Esqueceste alguma receita?" : "Esqueceste algum gasto?"}
            </p>
            {res.hints.map((h) => {
              const l = label(h);
              return (
                <div key={h.kind + h.txn.id} className="rounded-2xl border border-line p-4">
                  <p className="font-semibold">{l.what}</p>
                  <p className="mb-3 text-sm text-muted">{l.why}</p>
                  <Button small onClick={() => fix(h)}>
                    {l.act}
                  </Button>
                </div>
              );
            })}
            <div className="grid gap-2">
              {res.gap < 0 && (
                <Button
                  tone="white"
                  block
                  onClick={() => {
                    onClose();
                    quick.open("txn", { txnPreset: { kind: "despesa", amount: -res.gap, walletId: wallet.id } });
                  }}
                >
                  Registar um gasto que esqueci
                </Button>
              )}
              {res.gap > 0 && (
                <Button
                  tone="white"
                  block
                  onClick={() => {
                    onClose();
                    quick.open("txn", { txnPreset: { kind: "receita", amount: res.gap, walletId: wallet.id } });
                  }}
                >
                  Registar uma receita que esqueci
                </Button>
              )}
              <Button tone="ghost" block onClick={() => void mutate("wallet.setBalance", { id: wallet.id, balance: actual! }, "Saldo acertado ✓").then(onClose, () => {})}>
                Não sei: acertar o saldo para {formatMT(actual!)}
              </Button>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
