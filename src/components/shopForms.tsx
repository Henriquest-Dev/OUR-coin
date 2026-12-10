/*
 * Negócio forms: sale (a small till: products, quantities, customer, fiado), customer, fiado
 * payment, cash in/out, product, stock in, follow-up task and closing the day.
 */
import { useMemo, useState, type FormEvent } from "react";
import { motion } from "motion/react";
import type { Product, Sale, ShopCustomer, ShopMove, ShopPay, ShopTask } from "../../shared/types.ts";
import { SHOP_PAY } from "../../shared/types.ts";
import { customerView, itemsTotal, receiptText, shopOf, tillExpected } from "../../shared/shop.ts";
import { formatMT, formatPhone, parseMT, today } from "../../shared/format.ts";
import { useData } from "../lib/store.tsx";
import { openWhatsApp } from "../lib/share.ts";
import { Avatar, Button, Field, Sheet } from "./ui.tsx";
import { Picker } from "./Picker.tsx";
import { DateField } from "./DateField.tsx";
import { ask } from "./Confirm.tsx";
import { Minus, Plus, Search, Trash2, X } from "./fa.tsx";

const toInput = (c?: number) => (c ? (c / 100).toString().replace(".", ",") : "");

function useSubmit() {
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch {
      /* the store already showed the error */
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

function Money({ id, value, onChange, autoFocus, placeholder = "0" }: { id: string; value: string; onChange: (v: string) => void; autoFocus?: boolean; placeholder?: string }) {
  return (
    <div className="relative">
      <input id={id} className="field pr-12 text-lg font-semibold" inputMode="decimal" autoComplete="off" placeholder={placeholder} value={value} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)} />
      <span className="absolute top-1/2 right-4 -translate-y-1/2 font-bold text-muted">MT</span>
    </div>
  );
}

export function PayChips({ value, onChange }: { value: ShopPay; onChange: (v: ShopPay) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Como pagou">
      {(Object.keys(SHOP_PAY) as ShopPay[]).map((k) => (
        <button key={k} type="button" role="radio" aria-checked={value === k} onClick={() => onChange(k)} className={`rounded-full px-3.5 py-2 text-sm font-semibold transition ${value === k ? "bg-forest text-white" : "bg-[#f0eee8] text-ink"}`}>
          {SHOP_PAY[k]}
        </button>
      ))}
    </div>
  );
}

function useCustomerOptions() {
  const { db } = useData();
  return shopOf(db)
    .customers.filter((c) => !c.archived)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((c) => {
      const owes = customerView(shopOf(db), c).owes;
      return { value: c.id, label: c.name, hint: owes ? `deve ${formatMT(owes)}` : c.phone ? formatPhone(c.phone) : undefined, icon: <Avatar name={c.name} size={36} /> };
    });
}

/* ───────── sale ───────── */

interface Line {
  key: string;
  productId?: string;
  name: string;
  qty: number;
  price: number;
}

export function SaleSheet({ open, onClose, customerId: preCustomer }: { open: boolean; onClose: () => void; customerId?: string }) {
  const { db, mutate, toast } = useData();
  const shop = shopOf(db);
  const products = shop.products.filter((p) => !p.archived);
  const customers = useCustomerOptions();
  const [q, setQ] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [free, setFree] = useState({ name: "", amount: "" });
  const [customerId, setCustomer] = useState(preCustomer ?? "");
  const [discount, setDiscount] = useState("");
  const [method, setMethod] = useState<ShopPay>("dinheiro");
  const [mode, setMode] = useState<"pago" | "fiado" | "parte">("pago");
  const [part, setPart] = useState("");
  const [newCustomer, setNewCustomer] = useState(false);
  const { busy, run } = useSubmit();

  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (n ? products.filter((p) => p.name.toLowerCase().includes(n) || p.category?.toLowerCase().includes(n)) : products).slice(0, 40);
  }, [q, products]);
  const add = (p: Product) =>
    setLines((ls) => {
      const i = ls.findIndex((l) => l.productId === p.id);
      if (i >= 0) return ls.map((l, j) => (j === i ? { ...l, qty: l.qty + 1 } : l));
      return [...ls, { key: p.id, productId: p.id, name: p.name, qty: 1, price: p.price }];
    });
  const setQty = (key: string, qty: number) => setLines((ls) => (qty <= 0 ? ls.filter((l) => l.key !== key) : ls.map((l) => (l.key === key ? { ...l, qty } : l))));
  const addFree = () => {
    const c = parseMT(free.amount);
    if (!c) return;
    setLines((ls) => [...ls, { key: `f${Date.now()}`, name: free.name.trim() || "Venda", qty: 1, price: c }]);
    setFree({ name: "", amount: "" });
  };
  const gross = itemsTotal(lines);
  const disc = discount.trim() ? (parseMT(discount) ?? 0) : 0;
  const total = Math.max(0, gross - disc);
  const paid = mode === "pago" ? total : mode === "fiado" ? 0 : Math.min(total, parseMT(part) ?? 0);
  const owe = total - paid;
  const cust = shop.customers.find((c) => c.id === customerId);
  const limit = cust?.creditLimit;
  const owesNow = cust ? customerView(shop, cust).owes : 0;
  const overLimit = limit !== undefined && owe > 0 && owesNow + owe > limit;
  const stockShort = lines.filter((l) => {
    const p = products.find((x) => x.id === l.productId);
    return p?.stock !== undefined && p.stock < l.qty;
  });
  const can = lines.length > 0 && disc <= gross && (!owe || !!customerId);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!can) return;
    void run(async () => {
      const id = await mutate(
        "shop.sale",
        { customerId: customerId || undefined, items: lines.map((l) => ({ productId: l.productId, name: l.name, qty: l.qty, price: l.price })), discount: disc, paid, method },
        owe ? `Venda registada · ${cust?.name} fica a dever ${formatMT(owe)} ✓` : `Venda de ${formatMT(total)} registada ✓`,
      );
      onClose();
      const sale = shopOf(db).sales.find((s) => s.id === id) ?? ({ id: id ?? "", date: today(), customerId: customerId || undefined, items: lines, discount: disc, total, paid, method, createdAt: "" } as Sale);
      if (cust?.phone) toast("Enviar o recibo?", "ok", { action: { label: "WhatsApp", run: () => openWhatsApp(cust.phone, receiptText(db, sale)) } });
    });
  };

  return (
    <Sheet open={open} onClose={onClose} title="Nova venda" wide>
      <form onSubmit={submit} className="grid gap-4">
        {products.length > 0 && (
          <div className="grid gap-2">
            <div className="relative">
              <Search className="absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" />
              <input className="field !pl-11" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Procurar produto" aria-label="Procurar produto" />
            </div>
            <div className="grid max-h-52 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
              {shown.map((p) => {
                const inCart = lines.find((l) => l.productId === p.id)?.qty ?? 0;
                return (
                  <motion.button key={p.id} type="button" whileTap={{ scale: 0.96 }} onClick={() => add(p)} className={`relative rounded-2xl p-3 text-left transition ${inCart ? "bg-forest text-white" : "bg-[#f4f3ee]"}`}>
                    <span className="block truncate text-sm font-semibold">{p.name}</span>
                    <span className={`block text-sm tabular-nums ${inCart ? "text-lime" : "text-muted"}`}>{formatMT(p.price)}</span>
                    {p.stock !== undefined && <span className={`block text-[11px] ${inCart ? "text-white/70" : p.stock <= (p.lowAt ?? 0) ? "text-coral-dark" : "text-muted"}`}>{p.stock} em stock</span>}
                    {inCart > 0 && <span className="absolute top-2 right-2 grid size-6 place-items-center rounded-full bg-lime text-xs font-bold text-forest">{inCart}</span>}
                  </motion.button>
                );
              })}
            </div>
          </div>
        )}
        <div className="flex gap-2">
          <input className="field min-w-0 flex-1" value={free.name} onChange={(e) => setFree((f) => ({ ...f, name: e.target.value }))} placeholder={products.length ? "Outra coisa (opcional)" : "O que vendeu (opcional)"} aria-label="O que vendeu" />
          <input className="field w-28 shrink-0" inputMode="decimal" value={free.amount} onChange={(e) => setFree((f) => ({ ...f, amount: e.target.value }))} placeholder="Valor" aria-label="Valor" onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addFree())} />
          <button type="button" onClick={addFree} disabled={!parseMT(free.amount)} className="grid size-12 shrink-0 place-items-center rounded-2xl bg-forest text-white disabled:opacity-40" aria-label="Juntar">
            <Plus className="size-4" />
          </button>
        </div>

        {lines.length > 0 && (
          <ul className="divide-y divide-line rounded-2xl border border-line">
            {lines.map((l) => (
              <li key={l.key} className="flex items-center gap-2 px-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{l.name}</span>
                  <span className="block text-xs text-muted tabular-nums">{formatMT(l.price)} cada</span>
                </span>
                <button type="button" aria-label="Menos" onClick={() => setQty(l.key, l.qty - 1)} className="grid size-8 place-items-center rounded-full bg-[#f0eee8]">
                  {l.qty === 1 ? <Trash2 className="size-3.5" /> : <Minus className="size-3.5" />}
                </button>
                <span className="w-7 text-center font-bold tabular-nums">{l.qty}</span>
                <button type="button" aria-label="Mais" onClick={() => setQty(l.key, l.qty + 1)} className="grid size-8 place-items-center rounded-full bg-[#f0eee8]">
                  <Plus className="size-3.5" />
                </button>
                <span className="w-24 text-right font-bold tabular-nums">{formatMT(Math.round(l.price * l.qty))}</span>
              </li>
            ))}
          </ul>
        )}
        {stockShort.length > 0 && <p className="text-sm font-semibold text-[#8a6300]">Atenção: {stockShort.map((l) => l.name).join(", ")} com pouco stock. A venda fica registada na mesma.</p>}

        <Field label="Cliente (opcional, obrigatório para fiado)">
          {(id) =>
            newCustomer ? (
              <QuickCustomer
                onDone={(cid) => {
                  if (cid) setCustomer(cid);
                  setNewCustomer(false);
                }}
              />
            ) : (
              <Picker id={id} value={customerId} onChange={setCustomer} title="Cliente" placeholder="Sem cliente" options={[{ value: "", label: "Sem cliente" }, ...customers]} create={{ label: "Novo cliente", onPick: () => setNewCustomer(true) }} />
            )
          }
        </Field>

        <div className="grid grid-cols-3 gap-1 rounded-full bg-[#ebe9e2] p-1 text-sm font-semibold" role="radiogroup" aria-label="Pagamento">
          {(
            [
              ["pago", "Pagou tudo"],
              ["parte", "Pagou parte"],
              ["fiado", "Fiado"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={mode === k} onClick={() => setMode(k)} className={`rounded-full py-2 transition ${mode === k ? "bg-forest text-white" : "text-muted"}`}>
              {l}
            </button>
          ))}
        </div>
        {mode === "parte" && <Field label="Quanto pagou agora">{(id) => <Money id={id} value={part} onChange={setPart} />}</Field>}
        {mode !== "fiado" && <Field label="Como pagou">{() => <PayChips value={method} onChange={setMethod} />}</Field>}
        <Field label="Desconto (opcional)" error={disc > gross ? "O desconto é maior do que a venda" : undefined}>
          {(id) => <Money id={id} value={discount} onChange={setDiscount} />}
        </Field>

        <div className="rounded-2xl bg-[#f4f3ee] p-4">
          <div className="flex items-baseline justify-between">
            <span className="font-semibold text-muted">Total</span>
            <span className="text-2xl font-bold tabular-nums">{formatMT(total)}</span>
          </div>
          {owe > 0 && (
            <p className={`mt-1 text-sm font-semibold ${customerId ? "text-[#8a6300]" : "text-coral-dark"}`}>
              {customerId ? `${cust?.name} fica a dever ${formatMT(owe)}${owesNow ? ` (total: ${formatMT(owesNow + owe)})` : ""}` : "Escolha o cliente para vender fiado"}
            </p>
          )}
          {overLimit && <p className="mt-1 text-sm font-semibold text-coral-dark">Passa o limite de fiado deste cliente ({formatMT(limit!)}).</p>}
        </div>
        <Button type="submit" block disabled={!can || busy}>
          {busy ? "A guardar…" : lines.length ? `Registar venda de ${formatMT(total)}` : "Junte um produto ou um valor"}
        </Button>
      </form>
    </Sheet>
  );
}

/** name + phone right inside the sale */
function QuickCustomer({ onDone }: { onDone: (id?: string) => void }) {
  const { mutate } = useData();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  return (
    <div className="grid gap-2 rounded-2xl border border-line p-3">
      <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome do cliente" aria-label="Nome do cliente" autoFocus />
      <input className="field" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Telefone (para WhatsApp)" inputMode="tel" aria-label="Telefone" />
      <div className="flex gap-2">
        <Button small disabled={!name.trim()} onClick={() => void mutate("shop.customer.upsert", { name: name.trim(), phone }, "Cliente criado ✓").then(onDone, () => {})}>
          Criar cliente
        </Button>
        <Button small tone="ghost" onClick={() => onDone()}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

/* ───────── customer ───────── */

export function ShopCustomerSheet({ open, onClose, customer }: { open: boolean; onClose: () => void; customer?: ShopCustomer }) {
  const { mutate } = useData();
  const [f, setF] = useState({
    name: customer?.name ?? "",
    phone: customer?.phone ? formatPhone(customer.phone) : "",
    tags: (customer?.tags ?? []).join(", "),
    notes: customer?.notes ?? "",
    birthday: customer?.birthday ?? "",
    limit: toInput(customer?.creditLimit),
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const { busy, run } = useSubmit();
  const bday = f.birthday.trim();
  const bdayOk = !bday || /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(bday);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!bdayOk) return;
    void run(async () => {
      await mutate(
        "shop.customer.upsert",
        {
          id: customer?.id,
          name: f.name.trim(),
          phone: f.phone,
          tags: f.tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
            .slice(0, 6),
          notes: f.notes,
          birthday: bday,
          creditLimit: parseMT(f.limit) ?? 0,
        },
        customer ? "Cliente atualizado ✓" : "Cliente criado ✓",
      );
      onClose();
    });
  };
  const remove = () =>
    customer &&
    void ask({ title: `Apagar ${customer.name}?`, text: "Se já comprou, fica guardado no histórico das vendas.", danger: true, ok: "Apagar" }).then(
      (ok) =>
        void (ok &&
        run(async () => {
          await mutate("shop.customer.delete", { id: customer.id }, "Cliente apagado");
          onClose();
        })),
    );
  return (
    <Sheet open={open} onClose={onClose} title={customer ? "Editar cliente" : "Novo cliente"}>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Nome">{(id) => <input id={id} className="field" value={f.name} onChange={set("name")} required autoFocus={!customer} />}</Field>
        <Field label="Telefone" hint="Para enviar recibos e lembretes no WhatsApp">
          {(id) => <input id={id} className="field" value={f.phone} onChange={set("phone")} inputMode="tel" placeholder="84 123 4567" />}
        </Field>
        <Field label="Etiquetas" hint="Separadas por vírgula. Ex.: VIP, Revendedor, Vizinho">
          {(id) => <input id={id} className="field" value={f.tags} onChange={set("tags")} />}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Aniversário (MM-DD)" error={bdayOk ? undefined : "Ex.: 03-25"}>
            {(id) => <input id={id} className="field" value={f.birthday} onChange={set("birthday")} placeholder="03-25" maxLength={5} />}
          </Field>
          <Field label="Limite de fiado">{(id) => <Money id={id} value={f.limit} onChange={(v) => setF((x) => ({ ...x, limit: v }))} placeholder="Sem limite" />}</Field>
        </div>
        <Field label="Notas">{(id) => <textarea id={id} className="field min-h-20" value={f.notes} onChange={set("notes")} placeholder="Ex.: prefere entregas à tarde; compra para a barraca" />}</Field>
        <Button type="submit" block disabled={busy || !f.name.trim()}>
          {busy ? "A guardar…" : customer ? "Guardar" : "Criar cliente"}
        </Button>
        {customer && (
          <Button tone="ghost" block onClick={remove} className="!text-coral-dark">
            <Trash2 className="size-4" /> Apagar cliente
          </Button>
        )}
      </form>
    </Sheet>
  );
}

/* ───────── fiado payment ───────── */

export function ShopPaySheet({ open, onClose, customerId: pre }: { open: boolean; onClose: () => void; customerId?: string }) {
  const { db, mutate } = useData();
  const shop = shopOf(db);
  const debtors = shop.customers.filter((c) => customerView(shop, c).owes > 0);
  const [customerId, setCustomer] = useState(pre ?? (debtors.length === 1 ? debtors[0].id : ""));
  const c = shop.customers.find((x) => x.id === customerId);
  const owes = c ? customerView(shop, c).owes : 0;
  const [amount, setAmount] = useState(toInput(owes));
  const [method, setMethod] = useState<ShopPay>("dinheiro");
  const cents = parseMT(amount) ?? 0;
  const { busy, run } = useSubmit();
  return (
    <Sheet open={open} onClose={onClose} title="Recebi um pagamento de fiado">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await mutate("shop.payment", { customerId, amount: cents, method }, cents === owes ? `${c?.name} pagou tudo ✓` : `Recebido ${formatMT(cents)} de ${c?.name} ✓`);
            onClose();
          });
        }}
        className="grid gap-4"
      >
        <Field label="Cliente">
          {(id) => (
            <Picker
              id={id}
              value={customerId}
              onChange={(v) => {
                setCustomer(v);
                const x = shop.customers.find((y) => y.id === v);
                setAmount(toInput(x ? customerView(shop, x).owes : 0));
              }}
              title="Quem pagou"
              options={debtors.map((d) => ({ value: d.id, label: d.name, hint: `deve ${formatMT(customerView(shop, d).owes)}`, icon: <Avatar name={d.name} size={36} /> }))}
            />
          )}
        </Field>
        {!debtors.length && <p className="text-muted">Ninguém deve nada. 🎉</p>}
        {c && (
          <>
            <Field label={`Quanto pagou (deve ${formatMT(owes)})`} error={cents > owes ? `Só deve ${formatMT(owes)}` : undefined}>
              {(id) => <Money id={id} value={amount} onChange={setAmount} autoFocus />}
            </Field>
            <Field label="Como pagou">{() => <PayChips value={method} onChange={setMethod} />}</Field>
          </>
        )}
        <Button type="submit" block disabled={busy || !c || !cents || cents > owes}>
          {busy ? "A guardar…" : cents && c ? `Registar ${formatMT(cents)}` : "Registar"}
        </Button>
      </form>
    </Sheet>
  );
}

/* ───────── cash in / out ───────── */

const OUT_REASONS = ["Renda", "Luz e água", "Transporte", "Salários", "Crédito", "Levantei para mim", "Impostos", "Outro"];
const IN_REASONS = ["Pus dinheiro na caixa", "Empréstimo", "Troco inicial", "Outro"];

export function ShopMoveSheet({ open, onClose, kind: preKind = "saida", move }: { open: boolean; onClose: () => void; kind?: "entrada" | "saida"; move?: ShopMove }) {
  const { mutate } = useData();
  const [kind, setKind] = useState<"entrada" | "saida">(move?.kind ?? preKind);
  const [amount, setAmount] = useState(toInput(move?.amount));
  const [reason, setReason] = useState(move?.reason ?? "");
  const [method, setMethod] = useState<ShopPay>(move?.method ?? "dinheiro");
  const [date, setDate] = useState(move?.date ?? today());
  const cents = parseMT(amount) ?? 0;
  const { busy, run } = useSubmit();
  const reasons = kind === "saida" ? OUT_REASONS : IN_REASONS;
  return (
    <Sheet open={open} onClose={onClose} title={move ? "Editar movimento" : kind === "saida" ? "Saiu dinheiro da caixa" : "Entrou dinheiro na caixa"}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await mutate("shop.move.upsert", { id: move?.id, kind, amount: cents, method, reason: reason.trim(), date }, kind === "saida" ? "Saída registada ✓" : "Entrada registada ✓");
            onClose();
          });
        }}
        className="grid gap-4"
      >
        {!move && (
          <div className="grid grid-cols-2 gap-1 rounded-full bg-[#ebe9e2] p-1 text-sm font-semibold">
            {(
              [
                ["saida", "Saiu"],
                ["entrada", "Entrou"],
              ] as const
            ).map(([k, l]) => (
              <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={`rounded-full py-2 ${kind === k ? "bg-forest text-white" : "text-muted"}`}>
                {l}
              </button>
            ))}
          </div>
        )}
        <Field label="Valor">{(id) => <Money id={id} value={amount} onChange={setAmount} autoFocus />}</Field>
        <Field label="Porquê">
          {(id) => (
            <>
              <div className="mb-2 flex flex-wrap gap-2">
                {reasons.map((r) => (
                  <button key={r} type="button" onClick={() => setReason(r)} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${reason === r ? "bg-forest text-white" : "bg-[#f0eee8]"}`}>
                    {r}
                  </button>
                ))}
              </div>
              <input id={id} className="field" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ou escreva" maxLength={60} />
            </>
          )}
        </Field>
        <Field label={kind === "saida" ? "Saiu de onde" : "Entrou onde"}>{() => <PayChips value={method} onChange={setMethod} />}</Field>
        <Field label="Data">{(id) => <DateField id={id} value={date} onChange={setDate} required />}</Field>
        <Button type="submit" block disabled={busy || !cents || !reason.trim()}>
          {busy ? "A guardar…" : "Guardar"}
        </Button>
        {move && (
          <Button
            tone="ghost"
            block
            className="!text-coral-dark"
            onClick={() =>
              void ask({ title: "Apagar este movimento?", danger: true, ok: "Apagar" }).then(
                (ok) =>
                  void (ok &&
                  run(async () => {
                    await mutate("shop.move.delete", { id: move.id }, "Movimento apagado");
                    onClose();
                  })),
              )
            }
          >
            <Trash2 className="size-4" /> Apagar
          </Button>
        )}
      </form>
    </Sheet>
  );
}

/* ───────── product ───────── */

export function ProductSheet({ open, onClose, product }: { open: boolean; onClose: () => void; product?: Product }) {
  const { mutate } = useData();
  const [f, setF] = useState({
    name: product?.name ?? "",
    price: toInput(product?.price),
    cost: toInput(product?.cost),
    stock: product?.stock !== undefined ? String(product.stock) : "",
    lowAt: product?.lowAt !== undefined ? String(product.lowAt) : "",
    category: product?.category ?? "",
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const num = (v: string) => (v.trim() === "" ? undefined : Number(v.replace(",", ".")));
  const price = parseMT(f.price);
  const cost = f.cost.trim() ? parseMT(f.cost) : undefined;
  const margin = price && cost ? Math.round(((price - cost) / price) * 100) : undefined;
  const { busy, run } = useSubmit();
  return (
    <Sheet open={open} onClose={onClose} title={product ? "Editar produto" : "Novo produto"}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await mutate(
              "shop.product.upsert",
              { id: product?.id, name: f.name.trim(), price: price ?? 0, cost: cost ?? undefined, stock: num(f.stock), lowAt: num(f.lowAt), category: f.category },
              product ? "Produto atualizado ✓" : "Produto criado ✓",
            );
            onClose();
          });
        }}
        className="grid gap-4"
      >
        <Field label="Nome">{(id) => <input id={id} className="field" value={f.name} onChange={set("name")} placeholder="Ex.: Arroz 1kg, Corte de cabelo, Coca-Cola 500ml" required autoFocus={!product} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Preço de venda">{(id) => <Money id={id} value={f.price} onChange={(v) => setF((x) => ({ ...x, price: v }))} />}</Field>
          <Field label="Quanto me custa" hint={margin !== undefined ? `Ganha ${margin}% em cada um` : "Opcional, para ver o lucro"}>
            {(id) => <Money id={id} value={f.cost} onChange={(v) => setF((x) => ({ ...x, cost: v }))} />}
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Quantos tenho" hint="Vazio = não contar stock">
            {(id) => <input id={id} className="field" inputMode="decimal" value={f.stock} onChange={set("stock")} placeholder="—" />}
          </Field>
          <Field label="Avisar quando ficar com">{(id) => <input id={id} className="field" inputMode="decimal" value={f.lowAt} onChange={set("lowAt")} placeholder="Ex.: 3" />}</Field>
        </div>
        <Field label="Categoria (opcional)">{(id) => <input id={id} className="field" value={f.category} onChange={set("category")} placeholder="Ex.: Mercearia, Bebidas, Serviços" />}</Field>
        <Button type="submit" block disabled={busy || !f.name.trim() || price === null}>
          {busy ? "A guardar…" : product ? "Guardar" : "Criar produto"}
        </Button>
        {product && (
          <Button
            tone="ghost"
            block
            className="!text-coral-dark"
            onClick={() =>
              void ask({ title: `Apagar ${product.name}?`, text: "As vendas antigas continuam no histórico.", danger: true, ok: "Apagar" }).then(
                (ok) =>
                  void (ok &&
                  run(async () => {
                    await mutate("shop.product.delete", { id: product.id }, "Produto apagado");
                    onClose();
                  })),
              )
            }
          >
            <Trash2 className="size-4" /> Apagar produto
          </Button>
        )}
      </form>
    </Sheet>
  );
}

/* ───────── stock in / loss ───────── */

export function StockSheet({ open, onClose, productId: pre }: { open: boolean; onClose: () => void; productId?: string }) {
  const { db, mutate } = useData();
  const products = shopOf(db).products.filter((p) => !p.archived);
  const [productId, setProduct] = useState(pre ?? "");
  const [mode, setMode] = useState<"compra" | "perda">("compra");
  const [qty, setQty] = useState("");
  const [cost, setCost] = useState("");
  const [method, setMethod] = useState<ShopPay>("dinheiro");
  const p = products.find((x) => x.id === productId);
  const n = Number(qty.replace(",", ".")) || 0;
  const c = cost.trim() ? (parseMT(cost) ?? 0) : 0;
  const { busy, run } = useSubmit();
  return (
    <Sheet open={open} onClose={onClose} title="Mercadoria">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await mutate("shop.stock", { productId, qty: mode === "compra" ? n : -n, cost: mode === "compra" ? c : undefined, method }, mode === "compra" ? `Entraram ${n} × ${p?.name} ✓` : `Saíram ${n} × ${p?.name} ✓`);
            onClose();
          });
        }}
        className="grid gap-4"
      >
        <div className="grid grid-cols-2 gap-1 rounded-full bg-[#ebe9e2] p-1 text-sm font-semibold">
          {(
            [
              ["compra", "Comprei / chegou"],
              ["perda", "Estragou / perdi"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)} className={`rounded-full py-2 ${mode === k ? "bg-forest text-white" : "text-muted"}`}>
              {l}
            </button>
          ))}
        </div>
        <Field label="Produto">
          {(id) => <Picker id={id} value={productId} onChange={setProduct} title="Produto" options={products.map((x) => ({ value: x.id, label: x.name, hint: x.stock !== undefined ? `${x.stock} em stock` : "stock não contado" }))} />}
        </Field>
        <Field label="Quantidade" hint={p ? `Agora: ${p.stock ?? 0}. Depois: ${(p.stock ?? 0) + (mode === "compra" ? n : -n)}` : undefined}>
          {(id) => <input id={id} className="field text-lg font-semibold" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="0" />}
        </Field>
        {mode === "compra" && (
          <>
            <Field label="Quanto paguei por tudo (opcional)" hint={c && n ? `${formatMT(Math.round(c / n))} cada · sai da caixa` : "Se pagou, sai da caixa e atualiza o custo"}>
              {(id) => <Money id={id} value={cost} onChange={setCost} />}
            </Field>
            {c > 0 && <Field label="Pagou com">{() => <PayChips value={method} onChange={setMethod} />}</Field>}
          </>
        )}
        <Button type="submit" block disabled={busy || !p || !n || n < 0}>
          {busy ? "A guardar…" : "Guardar"}
        </Button>
      </form>
    </Sheet>
  );
}

/* ───────── task ───────── */

export function ShopTaskSheet({ open, onClose, customerId: pre, task }: { open: boolean; onClose: () => void; customerId?: string; task?: ShopTask }) {
  const { mutate } = useData();
  const customers = useCustomerOptions();
  const [title, setTitle] = useState(task?.title ?? "");
  const [due, setDue] = useState(task?.due ?? today());
  const [customerId, setCustomer] = useState(task?.customerId ?? pre ?? "");
  const { busy, run } = useSubmit();
  return (
    <Sheet open={open} onClose={onClose} title={task ? "Editar tarefa" : "Nova tarefa"}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await mutate("shop.task.upsert", { id: task?.id, title: title.trim(), due, customerId }, "Tarefa guardada ✓");
            onClose();
          });
        }}
        className="grid gap-4"
      >
        <Field label="O que fazer">{(id) => <input id={id} className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Ligar à Ana sobre a encomenda" required autoFocus />}</Field>
        <Field label="Quando">{(id) => <DateField id={id} value={due} onChange={setDue} required />}</Field>
        <Field label="Cliente (opcional)">{(id) => <Picker id={id} value={customerId} onChange={setCustomer} title="Cliente" placeholder="Nenhum" options={[{ value: "", label: "Nenhum" }, ...customers]} />}</Field>
        <Button type="submit" block disabled={busy || !title.trim()}>
          {busy ? "A guardar…" : "Guardar"}
        </Button>
        {task && (
          <Button tone="ghost" block className="!text-coral-dark" onClick={() => void run(async () => (await mutate("shop.task.delete", { id: task.id }, "Tarefa apagada"), onClose()))}>
            <X className="size-4" /> Apagar tarefa
          </Button>
        )}
      </form>
    </Sheet>
  );
}

/* ───────── closing the day ───────── */

export function CloseDaySheet({ open, onClose, day }: { open: boolean; onClose: () => void; day: string }) {
  const { db, mutate } = useData();
  const expected = tillExpected(db, day);
  const [counted, setCounted] = useState("");
  const c = parseMT(counted);
  const diff = c === null || !counted.trim() ? null : c - expected;
  const { busy, run } = useSubmit();
  return (
    <Sheet open={open} onClose={onClose} title="Fechar o dia">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (c === null) return;
          void run(async () => {
            await mutate("shop.close", { date: day, counted: c }, diff === 0 ? "Dia fechado. Caixa certa ✓" : "Dia fechado ✓");
            onClose();
          });
        }}
        className="grid gap-4"
      >
        <p className="text-muted">
          Em dinheiro vivo, a caixa devia ter <b className="text-ink">{formatMT(expected)}</b>. Conte as notas e moedas e escreva quanto há.
        </p>
        <Field label="Contei">{(id) => <Money id={id} value={counted} onChange={setCounted} autoFocus />}</Field>
        {diff !== null && (
          <p className={`rounded-2xl p-4 font-semibold ${diff === 0 ? "bg-leaf-soft text-leaf-dark" : "bg-[#fff4d6] text-[#6b4e00]"}`}>
            {diff === 0 ? "Certo! Bate ao centavo." : diff > 0 ? `Há ${formatMT(diff)} a mais. Alguma venda ficou por registar?` : `Faltam ${formatMT(-diff)}. Alguma saída ficou por registar?`}
          </p>
        )}
        <Button type="submit" block disabled={busy || c === null}>
          {busy ? "A guardar…" : "Fechar o dia"}
        </Button>
      </form>
    </Sheet>
  );
}
