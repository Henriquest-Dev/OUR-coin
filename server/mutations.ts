import { z } from "zod";
import { iconOf } from "../shared/icons.ts";
import type { Db } from "../shared/types.ts";
import { buildPortfolio, evaluateLoan } from "../shared/finance.ts";
import { addDays, addMonths, formatMT, normalizePhone, today } from "../shared/format.ts";
import { HttpError } from "./storage.ts";
import { DEFAULT_CATEGORIES, DEFAULT_WALLETS, emptyShop } from "../shared/types.ts";
import { balanceOf, compensatingAdjust, walletForMethod } from "../shared/money.ts";
import { provider } from "../shared/providers.ts";
import { customerView, itemsTotal, shopOf, tillExpected } from "../shared/shop.ts";
import type { Product, SaleItem, Sale, ShopCustomer, ShopMove, ShopPay } from "../shared/types.ts";

/** the category lending goes in (Empréstimos / Empréstimos recebidos), made the first time it is needed */
/** a money category found by name (or made the first time it is needed) */
function namedCategory(db: Db, kind: "despesa" | "receita", name: string, icon: string): string {
  const found = db.categories.find((c) => c.kind === kind && c.name.trim().toLowerCase() === name.toLowerCase());
  if (found) return found.id;
  const c = { id: newId(), name, kind, icon, createdAt: now() };
  db.categories.push(c);
  return c.id;
}

function lendingCategory(db: Db, kind: "despesa" | "receita"): string {
  const want = kind === "despesa" ? "Empréstimos" : "Empréstimos recebidos";
  const found = db.categories.find((c) => c.kind === kind && c.name.trim().toLowerCase() === want.toLowerCase()) ?? (kind === "despesa" ? db.categories.find((c) => c.kind === kind && /^empr[eé]stimos?$/i.test(c.name.trim())) : undefined);
  if (found) return found.id;
  const c = { id: newId(), name: want, kind, icon: kind === "despesa" ? "fa:hand-holding-dollar" : "fa:money-bill-transfer", createdAt: now() };
  db.categories.push(c);
  return c.id;
}

function checkRefs(db: Db, v: { categoryId?: string; walletId?: string; personId?: string }) {
  if (v.categoryId && !db.categories.some((c) => c.id === v.categoryId)) throw new HttpError(404, "Campo de despesa não encontrado");
  if (v.walletId && !db.wallets.some((w) => w.id === v.walletId)) throw new HttpError(404, "Carteira não encontrada");
  if (v.personId && !db.people.some((p) => p.id === v.personId)) throw new HttpError(404, "Pessoa não encontrada");
}

const id = z.string().min(1).max(64);
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "data inválida")
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v), "data inválida");
const cents = z.number().int().positive().max(1e13);
const text = (max = 500) => z.string().trim().max(max);
const opt = (max = 500) => text(max).optional().transform((v) => (v ? v : undefined));
const phone = z
  .string()
  .transform(normalizePhone)
  .refine((v) => v.length >= 9 && v.length <= 15, "telefone inválido");

const optId = id.optional().or(z.literal("").transform(() => undefined));
const shopPay = z.enum(["dinheiro", "mpesa", "emola", "mkesh", "banco", "cartao"]);
const method = z.enum(["dinheiro", "mpesa", "emola", "mkesh", "banco", "outro"]);
const frequency = z.enum(["diaria", "semanal", "quinzenal", "mensal"]);
const interestMode = z.enum(["periodo", "total"]);
const category = z.enum(["transporte", "comunicacao", "salarios", "comissoes", "escritorio", "impostos", "outros"]);

const schemas = {
  "settings.update": z.object({
    businessName: text(80).min(1).optional(),
    ownerName: text(80).optional(),
    ownerPhone: z.union([z.literal(""), phone]).optional(),
    defaultRate: z.number().min(0).max(1000).optional(),
    defaultInterestMode: interestMode.optional(),
    defaultFrequency: frequency.optional(),
    defaultInstallments: z.number().int().min(1).max(365).optional(),
    suggestedLateFeePercent: z.number().min(0).max(100).optional(),
    rateWarningAnnualPercent: z.number().min(0).max(100000).optional(),
    lending: z.boolean().optional(),
    stepsHidden: z.boolean().optional(),
    dailyNudge: z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)]).optional(),
    weeklySummary: z.boolean().optional(),
    panel2: z.enum(["emprestimos", "negocio", ""]).optional(),
  }),
  "collector.upsert": z.object({
    id: id.optional(),
    name: text(80).min(1),
    phone,
    commissionPercent: z.number().min(0).max(100),
    active: z.boolean(),
  }),
  "collector.delete": z.object({ id }),
  "client.upsert": z.object({
    id: id.optional(),
    name: text(100).min(1, "nome obrigatório"),
    phone,
    nickname: opt(60),
    idDocument: opt(40),
    address: opt(200),
    workplace: opt(120),
    guarantorName: opt(100),
    guarantorPhone: z.union([z.literal(""), phone]).optional().transform((v) => v || undefined),
    collectorId: id.optional().or(z.literal("").transform(() => undefined)),
    notes: opt(2000),
    tags: z.array(text(30)).max(10).optional(),
  }),
  "client.delete": z.object({ id }),
  "loan.create": z
    .object({
      clientId: id,
      principal: cents,
      interestMode,
      rate: z.number().min(0).max(1000),
      frequency,
      installments: z.number().int().min(1).max(365),
      startDate: date,
      firstDueDate: date,
      collateral: opt(300),
      notes: opt(2000),
      /** the wallet the money left from ("" = do not touch the wallets) */
      walletId: optId,
      /** fee to send it (M-Pesa, bank): leaves the same wallet on top of the loan; the client does not owe it */
      fee: z.number().int().min(0).max(1e13).optional(),
    })
    .refine((l) => l.firstDueDate >= l.startDate, { message: "a primeira prestação não pode ser antes do empréstimo" }),
  "loan.update": z.object({ id, collateral: opt(300), notes: opt(2000) }),
  "loan.charge": z.object({ loanId: id, date, amount: cents, note: text(200).min(1) }),
  "loan.removeCharge": z.object({ loanId: id, chargeId: id }),
  "loan.close": z.object({ id, as: z.enum(["perdido", "cancelado"]).nullable(), date: date.optional() }),
  "loan.delete": z.object({ id }),
  "payment.create": z.object({
    loanId: id,
    date,
    amount: cents,
    method,
    collectorId: id.optional(),
    note: opt(300),
    /** the wallet the money came into; "" = none; absent = the wallet that matches the method, if there is exactly one */
    walletId: z.string().max(40).optional(),
  }),
  "payment.delete": z.object({ id }),
  /** someone lent me money: it comes into a wallet ("" = do not touch the wallets) */
  "debt.create": z
    .object({
      name: text(100).min(1, "nome obrigatório"),
      personId: optId,
      phone: z.union([z.literal(""), phone]).optional().transform((v) => v || undefined),
      amount: cents,
      toReturn: cents.optional(),
      date,
      dueDate: date.optional().or(z.literal("").transform(() => undefined)),
      notes: opt(500),
      walletId: optId,
      /** fee charged to receive it (M-Pesa, bank): what stays in the wallet is amount − fee */
      fee: z.number().int().min(0).max(1e13).optional(),
    })
    .refine((d) => !d.fee || d.fee < d.amount, { message: "a taxa não pode ser maior do que o valor", path: ["fee"] })
    .refine((d) => d.toReturn === undefined || d.toReturn >= d.amount, { message: "o valor a devolver não pode ser menor do que o que recebeste", path: ["toReturn"] }),
  "debt.update": z.object({
    id,
    name: text(100).min(1).optional(),
    phone: z.union([z.literal(""), phone]).optional(),
    toReturn: cents.optional(),
    dueDate: date.optional().or(z.literal("")),
    notes: text(500).optional(),
  }),
  /** I paid back (part of) a debt: it leaves a wallet ("" = do not touch the wallets) */
  /** fee: what the wallet charged to send it; it leaves the same wallet, on top of the amount */
  "debt.pay": z.object({ debtId: id, amount: cents, date, note: opt(200), walletId: optId, fee: z.number().int().min(0).max(1e13).optional() }),
  "debt.unpay": z.object({ debtId: id, paymentId: id }),
  "debt.delete": z.object({ id }),
  "expense.upsert": z.object({ id: id.optional(), date, amount: cents, category, description: text(200).min(1) }),
  "expense.delete": z.object({ id }),
  "cash.create": z.object({ date, type: z.enum(["aporte", "retirada"]), amount: cents, note: opt(200) }),
  "cash.delete": z.object({ id }),
  "reminder.upsert": z.object({
    id: id.optional(),
    title: text(120).min(1, "título obrigatório"),
    message: text(2000).default(""),
    phone: z.union([z.literal(""), phone]).optional().transform((v) => v || undefined),
    clientId: id.optional().or(z.literal("").transform(() => undefined)),
    loanId: id.optional().or(z.literal("").transform(() => undefined)),
    date,
    time: z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal("").transform(() => undefined)),
    repeat: z.enum(["nunca", "diario", "semanal", "mensal"]).default("nunca"),
    kind: z.enum(["cobranca", "resumo"]).optional().or(z.literal("").transform(() => undefined)),
  }),
  /** marks it sent/done: one-off reminders are closed, repeating ones move to the next date */
  "reminder.done": z.object({ id, sent: z.boolean().default(true) }),
  "reminder.reopen": z.object({ id }),
  "reminder.delete": z.object({ id }),
  /* personal finance */
  /** first start: the usual expense fields, plus the wallets the person said they use (none given = the usual three) */
  "setup.personal": z
    .object({ wallets: z.array(z.object({ provider: z.string().max(24), balance: z.number().int().min(-1e13).max(1e13).default(0) })).max(20).optional() })
    .default({}),
  "wallet.upsert": z.object({
    id: id.optional(),
    name: text(40).min(1, "nome obrigatório"),
    kind: z.enum(["dinheiro", "mpesa", "emola", "mkesh", "banco", "empresa", "poupanca", "outro"]),
    initialBalance: z.number().int().min(-1e13).max(1e13).default(0),
    color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
    provider: z.string().max(24).optional(),
    archived: z.boolean().optional(),
  }),
  "wallet.delete": z.object({ id }),
  /** "this wallet has X today": recorded as a visible correction, never hidden in the opening balance */
  "wallet.setBalance": z.object({ id, balance: z.number().int().min(-1e13).max(1e13), date: date.optional() }),
  "category.upsert": z.object({
    id: id.optional(),
    name: text(40).min(1, "nome obrigatório"),
    kind: z.enum(["despesa", "receita"]).default("despesa"),
    budget: z.number().int().min(0).max(1e13).optional().transform((v) => v || undefined),
    icon: z.string().max(48).optional(),
  }),
  "category.delete": z.object({ id }),
  "person.upsert": z.object({
    id: id.optional(),
    name: text(80).min(1, "nome obrigatório"),
    phone: z.union([z.literal(""), phone]).optional().transform((v) => v || undefined),
    relation: opt(40),
    notes: opt(500),
  }),
  "person.delete": z.object({ id }),
  "bill.upsert": z.object({
    id: id.optional(),
    name: text(60).min(1, "nome obrigatório"),
    amount: cents,
    day: z.number().int().min(1).max(31),
    categoryId: optId,
    walletId: optId,
    personId: optId,
    active: z.boolean().default(true),
    notes: opt(300),
  }),
  "bill.delete": z.object({ id }),
  "bill.pay": z.object({
    id,
    date: date.optional(),
    amount: cents.optional(),
    walletId: id.optional(),
    note: opt(300),
    fee: z.number().int().min(0).max(1e13).optional().transform((v) => v || undefined),
  }),
  "income.upsert": z.object({
    id: id.optional(),
    name: text(60).min(1, "nome obrigatório"),
    kind: z.enum(["salario", "comissao", "renda", "negocio", "outro"]),
    amount: z.number().int().min(0).max(1e13),
    day: z.number().int().min(1).max(31).optional(),
    walletId: optId,
    personId: optId,
    notes: opt(500),
    active: z.boolean().default(true),
  }),
  "income.delete": z.object({ id }),
  "income.receive": z.object({
    id,
    date: date.optional(),
    amount: cents.optional(),
    walletId: id.optional(),
    note: opt(300),
    fee: z.number().int().min(0).max(1e13).optional().transform((v) => v || undefined),
  }),
  "txn.upsert": z
    .object({
      id: id.optional(),
      kind: z.enum(["despesa", "receita", "transferencia"]),
      date,
      amount: cents,
      walletId: id,
      toWalletId: optId,
      categoryId: optId,
      personId: optId,
      note: opt(300),
      fee: z.number().int().min(0).max(1e13).optional().transform((v) => v || undefined),
    })
    .refine((t) => t.kind !== "transferencia" || (t.toWalletId && t.toWalletId !== t.walletId), { message: "escolha a carteira de destino" }),
  "txn.delete": z.object({ id }),
  "db.import": z.object({ db: z.record(z.string(), z.unknown()) }),

  /* ── Negócio (shop) ── */
  "shop.settings": z.object({ name: text(80) }),
  "shop.customer.upsert": z.object({
    id: id.optional(),
    name: text(80).min(1, "nome obrigatório"),
    phone: z.union([z.literal(""), phone]).optional().transform((v) => v || undefined),
    tags: z.array(text(24).min(1)).max(6).optional(),
    notes: opt(1000),
    birthday: z.union([z.literal(""), z.string().regex(/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, "aniversário inválido")]).optional().transform((v) => v || undefined),
    creditLimit: z.number().int().min(0).max(1e13).optional().transform((v) => v || undefined),
  }),
  "shop.customer.delete": z.object({ id }),
  "shop.product.upsert": z.object({
    id: id.optional(),
    name: text(80).min(1, "nome obrigatório"),
    price: z.number().int().min(0).max(1e13),
    cost: z.number().int().min(0).max(1e13).optional(),
    stock: z.number().min(-1e7).max(1e7).optional(),
    lowAt: z.number().min(0).max(1e7).optional(),
    unit: opt(16),
    category: opt(40),
  }),
  "shop.product.delete": z.object({ id }),
  /** stock in (bought, with what it cost) or out (lost, spoiled): qty negative */
  "shop.stock": z.object({ productId: id, qty: z.number().min(-1e6).max(1e6).refine((v) => v !== 0, "quantidade obrigatória"), cost: z.number().int().min(0).max(1e13).optional(), method: shopPay.default("dinheiro"), date: date.optional(), note: opt(200) }),
  "shop.sale": z.object({
    customerId: optId,
    items: z
      .array(z.object({ productId: optId, name: text(80).min(1), qty: z.number().positive().max(1e6), price: z.number().int().min(0).max(1e13) }))
      .min(1, "junte pelo menos um produto")
      .max(100),
    discount: z.number().int().min(0).max(1e13).default(0),
    paid: z.number().int().min(0).max(1e13),
    method: shopPay.default("dinheiro"),
    date: date.optional(),
    note: opt(300),
  }),
  "shop.sale.delete": z.object({ id }),
  "shop.payment": z.object({ customerId: id, amount: cents, method: shopPay.default("dinheiro"), date: date.optional(), note: opt(200) }),
  "shop.payment.delete": z.object({ id }),
  "shop.move.upsert": z.object({ id: id.optional(), kind: z.enum(["entrada", "saida"]), amount: cents, method: shopPay.default("dinheiro"), reason: text(60).min(1, "diga o motivo"), date: date.optional(), note: opt(200) }),
  "shop.move.delete": z.object({ id }),
  "shop.task.upsert": z.object({ id: id.optional(), title: text(160).min(1, "escreva a tarefa"), due: date, customerId: optId }),
  "shop.task.done": z.object({ id, done: z.boolean() }),
  "shop.task.delete": z.object({ id }),
  /** end of the day: what was counted in the till */
  "shop.close": z.object({ date: date.optional(), counted: z.number().int().min(0).max(1e13) }),
} as const;

export type MutationOp = keyof typeof schemas;
export type MutationInput<O extends MutationOp> = z.input<(typeof schemas)[O]>;
export const MUTATION_OPS = Object.keys(schemas) as MutationOp[];

const now = () => new Date().toISOString();
// ids for new records: normally fresh, but a phone that saved changes while offline sends the ids
// it already used, so later changes it queued (edit, delete…) still point at the same records
let givenIds: string[] = [];
let madeIds: string[] = [];
const newId = () => {
  const id = givenIds.shift() ?? crypto.randomUUID();
  madeIds.push(id);
  return id;
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** ids of the records the last applyMutation created, in order */
export const lastIds = () => [...madeIds];

function find<T extends { id: string }>(list: T[], id: string, what: string): T {
  const x = list.find((i) => i.id === id);
  if (!x) throw new HttpError(404, `${what} não encontrado`);
  return x;
}

/** Validates and applies one mutation to the db in place. Returns the id it created/touched. */
export function applyMutation(db: Db, op: string, raw: unknown, ids?: unknown): string | undefined {
  const known = Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string" && UUID.test(x)).slice(0, 20) : [];
  const taken = known.length ? JSON.stringify(db) : "";
  givenIds = known.filter((x) => !taken.includes(x));
  madeIds = [];
  try {
    return apply(db, op, raw);
  } finally {
    givenIds = [];
  }
}

function apply(db: Db, op: string, raw: unknown): string | undefined {
  if (!(op in schemas)) throw new HttpError(400, `Operação desconhecida: ${op}`);
  const parsed = schemas[op as MutationOp].safeParse(raw);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    throw new HttpError(400, `${i.path.join(".") || "dados"}: ${i.message}`);
  }
  const d = parsed.data as unknown;

  switch (op as MutationOp) {
    case "settings.update": {
      const v = { ...(d as Partial<Db["settings"]>) };
      if (v.dailyNudge === "") v.dailyNudge = undefined;
      db.settings = { ...db.settings, ...v };
      return;
    }
    case "collector.upsert": {
      const v = d as unknown as z.output<(typeof schemas)["collector.upsert"]>;
      if (v.id) Object.assign(find(db.collectors, v.id, "Cobrador"), v);
      else db.collectors.push({ ...v, id: newId(), createdAt: now() });
      return v.id ?? db.collectors.at(-1)!.id;
    }
    case "collector.delete": {
      const { id } = d as { id: string };
      find(db.collectors, id, "Cobrador");
      db.collectors = db.collectors.filter((c) => c.id !== id);
      for (const c of db.clients) if (c.collectorId === id) c.collectorId = undefined;
      return id;
    }
    case "client.upsert": {
      const v = d as unknown as z.output<(typeof schemas)["client.upsert"]>;
      if (v.collectorId) find(db.collectors, v.collectorId, "Cobrador");
      if (v.id) {
        const c = find(db.clients, v.id, "Cliente");
        Object.assign(c, { ...v, id: c.id, createdAt: c.createdAt });
        return c.id;
      }
      const c = { ...v, id: newId(), createdAt: now() };
      db.clients.push(c);
      return c.id;
    }
    case "client.delete": {
      const { id } = d as { id: string };
      find(db.clients, id, "Cliente");
      if (db.loans.some((l) => l.clientId === id)) throw new HttpError(400, "Este cliente tem empréstimos registados. Apague ou feche os empréstimos primeiro.");
      db.clients = db.clients.filter((c) => c.id !== id);
      db.reminders = db.reminders.filter((r) => r.clientId !== id);
      return id;
    }
    case "loan.create": {
      const { walletId, fee, ...v } = d as unknown as z.output<(typeof schemas)["loan.create"]>;
      const client = find(db.clients, v.clientId, "Cliente");
      if (walletId) find(db.wallets, walletId, "Carteira");
      const loan = { ...v, id: newId(), charges: [], createdAt: now() };
      db.loans.push(loan);
      // lending is money leaving the wallet (it comes back with the payments)
      if (walletId)
        db.txns.push({ id: newId(), kind: "despesa", date: v.startDate, amount: v.principal, walletId, categoryId: lendingCategory(db, "despesa"), loanId: loan.id, note: `Empréstimo a ${client.name}`, ...(fee ? { fee } : {}), createdAt: now() });
      return loan.id;
    }
    case "loan.update": {
      const v = d as unknown as { id: string; collateral?: string; notes?: string };
      const l = find(db.loans, v.id, "Empréstimo");
      l.collateral = v.collateral;
      l.notes = v.notes;
      return l.id;
    }
    case "loan.charge": {
      const v = d as unknown as { loanId: string; date: string; amount: number; note: string };
      const l = find(db.loans, v.loanId, "Empréstimo");
      if (l.closedAs) throw new HttpError(400, "Este empréstimo está fechado.");
      l.charges.push({ id: newId(), date: v.date, amount: v.amount, note: v.note });
      return l.id;
    }
    case "loan.removeCharge": {
      const v = d as unknown as { loanId: string; chargeId: string };
      const l = find(db.loans, v.loanId, "Empréstimo");
      l.charges = l.charges.filter((c) => c.id !== v.chargeId);
      return l.id;
    }
    case "loan.close": {
      const v = d as unknown as { id: string; as: "perdido" | "cancelado" | null; date?: string };
      const l = find(db.loans, v.id, "Empréstimo");
      if (v.as === "cancelado" && db.payments.some((p) => p.loanId === l.id)) throw new HttpError(400, "Só pode cancelar um empréstimo sem pagamentos. Use “dar como perdido”.");
      l.closedAs = v.as ?? undefined;
      l.closedAt = v.as ? (v.date ?? today()) : undefined;
      return l.id;
    }
    case "loan.delete": {
      const { id } = d as { id: string };
      find(db.loans, id, "Empréstimo");
      if (db.payments.some((p) => p.loanId === id)) throw new HttpError(400, "Este empréstimo já tem pagamentos. Apague os pagamentos primeiro, ou dê-o como perdido.");
      db.loans = db.loans.filter((l) => l.id !== id);
      db.reminders = db.reminders.filter((r) => r.loanId !== id);
      // the money taken from the wallet for it goes back
      db.txns = db.txns.filter((t) => t.loanId !== id);
      return id;
    }
    case "payment.create": {
      const v = d as unknown as z.output<(typeof schemas)["payment.create"]>;
      const l = find(db.loans, v.loanId, "Empréstimo");
      if (l.closedAs) throw new HttpError(400, "Este empréstimo está fechado.");
      const view = evaluateLoan(l, db.payments);
      if (v.amount > view.balance) throw new HttpError(400, `O valor é maior do que o saldo em aberto (${(view.balance / 100).toFixed(2)} MT).`);
      if (v.collectorId) find(db.collectors, v.collectorId, "Cobrador");
      const client = db.clients.find((c) => c.id === l.clientId);
      const { walletId: asked, ...rest } = v;
      const p = { ...rest, collectorId: v.collectorId ?? client?.collectorId, id: newId(), createdAt: now() };
      db.payments.push(p);
      const walletId = asked === undefined ? walletForMethod(db, v.method) : asked || undefined;
      if (walletId) {
        find(db.wallets, walletId, "Carteira");
        db.txns.push({ id: newId(), kind: "receita", date: v.date, amount: v.amount, walletId, categoryId: lendingCategory(db, "receita"), paymentId: p.id, note: `Pagamento de ${client?.name ?? "cliente"}`, createdAt: now() });
      }
      return p.id;
    }
    case "payment.delete": {
      const { id } = d as { id: string };
      find(db.payments, id, "Pagamento");
      db.payments = db.payments.filter((p) => p.id !== id);
      db.txns = db.txns.filter((t) => t.paymentId !== id);
      return id;
    }
    case "debt.create": {
      const { walletId, fee, ...v } = d as unknown as z.output<(typeof schemas)["debt.create"]>;
      if (v.personId) find(db.people, v.personId, "Pessoa");
      if (walletId) find(db.wallets, walletId, "Carteira");
      db.debts ??= [];
      const debt = { ...v, toReturn: v.toReturn && v.toReturn !== v.amount ? v.toReturn : undefined, payments: [], id: newId(), createdAt: now() };
      db.debts.push(debt);
      if (walletId)
        db.txns.push({ id: newId(), kind: "receita", date: v.date, amount: v.amount, walletId, categoryId: namedCategory(db, "receita", "Dinheiro emprestado", "fa:handshake"), personId: v.personId, debtId: debt.id, note: `Emprestado por ${v.name}`, ...(fee ? { fee } : {}), createdAt: now() });
      return debt.id;
    }
    case "debt.update": {
      const v = d as unknown as z.output<(typeof schemas)["debt.update"]>;
      const debt = find(db.debts ?? [], v.id, "Dívida");
      const paid = debt.payments.reduce((s, p) => s + p.amount, 0);
      if (v.toReturn !== undefined && (v.toReturn < debt.amount || v.toReturn < paid)) throw new HttpError(400, "O valor a devolver não pode ser menor do que o recebido nem do que já pagaste.");
      if (v.name) debt.name = v.name;
      if (v.phone !== undefined) debt.phone = v.phone ? normalizePhone(v.phone) : undefined;
      if (v.toReturn !== undefined) debt.toReturn = v.toReturn === debt.amount ? undefined : v.toReturn;
      if (v.dueDate !== undefined) debt.dueDate = v.dueDate || undefined;
      if (v.notes !== undefined) debt.notes = v.notes || undefined;
      return debt.id;
    }
    case "debt.pay": {
      const v = d as unknown as z.output<(typeof schemas)["debt.pay"]>;
      const debt = find(db.debts ?? [], v.debtId, "Dívida");
      const left = Math.max(debt.toReturn ?? debt.amount, debt.amount) - debt.payments.reduce((s, p) => s + p.amount, 0);
      if (left <= 0) throw new HttpError(400, "Esta dívida já está paga.");
      if (v.amount > left) throw new HttpError(400, `O valor é maior do que falta pagar (${formatMT(left)}).`);
      if (v.walletId) find(db.wallets, v.walletId, "Carteira");
      const p = { id: newId(), date: v.date, amount: v.amount, note: v.note };
      debt.payments.push(p);
      if (v.walletId)
        db.txns.push({ id: newId(), kind: "despesa", date: v.date, amount: v.amount, walletId: v.walletId, categoryId: namedCategory(db, "despesa", "Dívidas pagas", "fa:handshake"), personId: debt.personId, debtId: debt.id, debtPaymentId: p.id, note: v.note || `Paguei a ${debt.name}`, ...(v.fee ? { fee: v.fee } : {}), createdAt: now() });
      return p.id;
    }
    case "debt.unpay": {
      const v = d as { debtId: string; paymentId: string };
      const debt = find(db.debts ?? [], v.debtId, "Dívida");
      find(debt.payments, v.paymentId, "Pagamento");
      debt.payments = debt.payments.filter((p) => p.id !== v.paymentId);
      db.txns = db.txns.filter((t) => t.debtPaymentId !== v.paymentId);
      return v.paymentId;
    }
    case "debt.delete": {
      const { id } = d as { id: string };
      find(db.debts ?? [], id, "Dívida");
      db.debts = db.debts.filter((x) => x.id !== id);
      // the money that came in for it, and what was paid back from the wallets, are undone
      db.txns = db.txns.filter((t) => t.debtId !== id);
      return id;
    }
    case "expense.upsert": {
      const v = d as unknown as z.output<(typeof schemas)["expense.upsert"]>;
      if (v.id) {
        Object.assign(find(db.expenses, v.id, "Despesa"), v);
        return v.id;
      }
      const e = { ...v, id: newId(), createdAt: now() };
      db.expenses.push(e);
      return e.id;
    }
    case "expense.delete": {
      const { id } = d as { id: string };
      find(db.expenses, id, "Despesa");
      db.expenses = db.expenses.filter((e) => e.id !== id);
      return id;
    }
    case "cash.create": {
      const v = d as unknown as z.output<(typeof schemas)["cash.create"]>;
      const e = { ...v, id: newId(), createdAt: now() };
      db.cash.push(e);
      return e.id;
    }
    case "cash.delete": {
      const { id } = d as { id: string };
      find(db.cash, id, "Movimento");
      db.cash = db.cash.filter((c) => c.id !== id);
      return id;
    }
    case "reminder.upsert": {
      const v = d as unknown as z.output<(typeof schemas)["reminder.upsert"]>;
      if (v.clientId) find(db.clients, v.clientId, "Cliente");
      if (v.loanId) find(db.loans, v.loanId, "Empréstimo");
      if (v.id) {
        const r = find(db.reminders, v.id, "Lembrete");
        Object.assign(r, { phone: undefined, clientId: undefined, loanId: undefined, time: undefined, kind: undefined }, v, { id: r.id, createdAt: r.createdAt, doneAt: undefined });
        return r.id;
      }
      const r = { ...v, id: newId(), createdAt: now() };
      db.reminders.push(r);
      return r.id;
    }
    case "reminder.done": {
      const { id, sent } = d as { id: string; sent: boolean };
      const r = find(db.reminders, id, "Lembrete");
      if (sent) r.lastSentAt = now();
      if (r.repeat === "nunca") r.doneAt = now();
      else {
        // next date after today, so a late reminder doesn't fire again immediately
        const step = (x: string) => (r.repeat === "diario" ? addDays(x, 1) : r.repeat === "semanal" ? addDays(x, 7) : addMonths(x, 1));
        let next = step(r.date);
        while (next <= today()) next = step(next);
        r.date = next;
      }
      return id;
    }
    case "reminder.reopen": {
      const { id } = d as { id: string };
      find(db.reminders, id, "Lembrete").doneAt = undefined;
      return id;
    }
    case "reminder.delete": {
      const { id } = d as { id: string };
      find(db.reminders, id, "Lembrete");
      db.reminders = db.reminders.filter((r) => r.id !== id);
      return id;
    }
    case "setup.personal": {
      const v = d as { wallets?: { provider: string; balance: number }[] };
      if (v.wallets) {
        for (const w of v.wallets) {
          const p = provider(w.provider);
          if (!p) throw new HttpError(400, `Carteira desconhecida: ${w.provider}`);
          if (db.wallets.some((x) => !x.archived && x.provider === p.id)) continue; // already there
          db.wallets.push({ name: p.name, kind: p.kind, color: p.color, provider: p.id, id: newId(), initialBalance: w.balance, createdAt: now() });
        }
      } else if (!db.wallets.length) for (const w of DEFAULT_WALLETS) db.wallets.push({ ...w, id: newId(), initialBalance: 0, createdAt: now() });
      if (!db.categories.length) for (const c of DEFAULT_CATEGORIES) db.categories.push({ ...c, id: newId(), createdAt: now() });
      for (const c of db.categories) c.icon = iconOf(c.icon, c.name, c.kind);
      return;
    }
    case "wallet.upsert": {
      const v = d as unknown as z.output<(typeof schemas)["wallet.upsert"]>;
      if (v.id) {
        const w = find(db.wallets, v.id, "Carteira");
        Object.assign(w, v, { id: w.id, createdAt: w.createdAt });
        return w.id;
      }
      const w = { ...v, id: newId(), createdAt: now() };
      db.wallets.push(w);
      return w.id;
    }
    case "wallet.setBalance": {
      const v = d as { id: string; balance: number; date?: string };
      const w = find(db.wallets, v.id, "Carteira");
      const diff = v.balance - balanceOf(db, w.id);
      if (!diff) return w.id;
      const t = { id: newId(), kind: diff > 0 ? ("receita" as const) : ("despesa" as const), date: v.date ?? today(), amount: Math.abs(diff), walletId: w.id, note: "Acerto de saldo", adjust: true, createdAt: now() };
      db.txns.push(t);
      return t.id;
    }
    case "wallet.delete": {
      const { id } = d as { id: string };
      const w = find(db.wallets, id, "Carteira");
      if (db.txns.some((t) => t.walletId === id || t.toWalletId === id)) {
        w.archived = true; // keep the history; hide the wallet
        return id;
      }
      db.wallets = db.wallets.filter((x) => x.id !== id);
      for (const b of db.bills) if (b.walletId === id) b.walletId = undefined;
      for (const i of db.incomes) if (i.walletId === id) i.walletId = undefined;
      return id;
    }
    case "category.upsert": {
      const v = d as unknown as z.output<(typeof schemas)["category.upsert"]>;
      v.icon = iconOf(v.icon, v.name, v.kind);
      const same = db.categories.find((c) => c.id !== v.id && c.kind === v.kind && c.name.toLowerCase() === v.name.toLowerCase());
      if (same) {
        if (v.id) throw new HttpError(400, `Já existe o campo “${v.name}”.`);
        if (v.budget !== undefined) same.budget = v.budget;
        return same.id;
      }
      if (v.id) {
        const c = find(db.categories, v.id, "Campo");
        Object.assign(c, { budget: undefined }, v, { id: c.id, createdAt: c.createdAt });
        return c.id;
      }
      const c = { ...v, id: newId(), createdAt: now() };
      db.categories.push(c);
      return c.id;
    }
    case "category.delete": {
      const { id } = d as { id: string };
      find(db.categories, id, "Campo");
      db.categories = db.categories.filter((c) => c.id !== id);
      for (const t of db.txns) if (t.categoryId === id) t.categoryId = undefined;
      for (const b of db.bills) if (b.categoryId === id) b.categoryId = undefined;
      return id;
    }
    case "person.upsert": {
      const v = d as unknown as z.output<(typeof schemas)["person.upsert"]>;
      if (v.id) {
        const p = find(db.people, v.id, "Pessoa");
        Object.assign(p, { phone: undefined, relation: undefined, notes: undefined }, v, { id: p.id, createdAt: p.createdAt });
        return p.id;
      }
      const p = { ...v, id: newId(), createdAt: now() };
      db.people.push(p);
      return p.id;
    }
    case "person.delete": {
      const { id } = d as { id: string };
      find(db.people, id, "Pessoa");
      db.people = db.people.filter((p) => p.id !== id);
      for (const t of db.txns) if (t.personId === id) t.personId = undefined;
      for (const b of db.bills) if (b.personId === id) b.personId = undefined;
      for (const i of db.incomes) if (i.personId === id) i.personId = undefined;
      return id;
    }
    case "bill.upsert": {
      const v = d as unknown as z.output<(typeof schemas)["bill.upsert"]>;
      checkRefs(db, v);
      if (v.id) {
        const b = find(db.bills, v.id, "Despesa fixa");
        Object.assign(b, { categoryId: undefined, walletId: undefined, personId: undefined, notes: undefined }, v, { id: b.id, createdAt: b.createdAt });
        return b.id;
      }
      const b = { ...v, id: newId(), createdAt: now() };
      db.bills.push(b);
      return b.id;
    }
    case "bill.delete": {
      const { id } = d as { id: string };
      find(db.bills, id, "Despesa fixa");
      db.bills = db.bills.filter((b) => b.id !== id);
      for (const t of db.txns) if (t.billId === id) t.billId = undefined;
      return id;
    }
    case "bill.pay": {
      const v = d as { id: string; date?: string; amount?: number; walletId?: string; note?: string; fee?: number };
      const b = find(db.bills, v.id, "Despesa fixa");
      const walletId = v.walletId ?? b.walletId ?? db.wallets.find((w) => !w.archived)?.id;
      if (!walletId) throw new HttpError(400, "Crie primeiro uma carteira.");
      find(db.wallets, walletId, "Carteira");
      const t = { id: newId(), kind: "despesa" as const, date: v.date ?? today(), amount: v.amount ?? b.amount, walletId, categoryId: b.categoryId, personId: b.personId, billId: b.id, note: v.note?.trim() || b.name, fee: v.fee, createdAt: now() };
      db.txns.push(t);
      return t.id;
    }
    case "income.upsert": {
      const v = d as unknown as z.output<(typeof schemas)["income.upsert"]>;
      checkRefs(db, v);
      if (v.id) {
        const i = find(db.incomes, v.id, "Rendimento");
        Object.assign(i, { day: undefined, walletId: undefined, personId: undefined, notes: undefined }, v, { id: i.id, createdAt: i.createdAt });
        return i.id;
      }
      const i = { ...v, id: newId(), createdAt: now() };
      db.incomes.push(i);
      return i.id;
    }
    case "income.delete": {
      const { id } = d as { id: string };
      find(db.incomes, id, "Rendimento");
      db.incomes = db.incomes.filter((i) => i.id !== id);
      for (const t of db.txns) if (t.incomeId === id) t.incomeId = undefined;
      return id;
    }
    case "income.receive": {
      const v = d as { id: string; date?: string; amount?: number; walletId?: string; note?: string; fee?: number };
      const i = find(db.incomes, v.id, "Rendimento");
      const amount = v.amount ?? i.amount;
      if (!amount) throw new HttpError(400, "Indique o valor recebido.");
      const walletId = v.walletId ?? i.walletId ?? db.wallets.find((w) => !w.archived)?.id;
      if (!walletId) throw new HttpError(400, "Crie primeiro uma carteira.");
      find(db.wallets, walletId, "Carteira");
      const cat = db.categories.find((c) => c.kind === "receita" && c.name === (i.kind === "salario" ? "Salário" : i.kind === "comissao" ? "Comissões" : i.kind === "negocio" ? "Negócio" : ""));
      const t = { id: newId(), kind: "receita" as const, date: v.date ?? today(), amount, walletId, categoryId: cat?.id, personId: i.personId, incomeId: i.id, note: v.note?.trim() || i.name, fee: v.fee, createdAt: now() };
      db.txns.push(t);
      return t.id;
    }
    case "txn.upsert": {
      const v = d as unknown as z.output<(typeof schemas)["txn.upsert"]>;
      find(db.wallets, v.walletId, "Carteira");
      if (v.kind === "transferencia") find(db.wallets, v.toWalletId!, "Carteira");
      checkRefs(db, v);
      const clean = { ...v, toWalletId: v.kind === "transferencia" ? v.toWalletId : undefined, categoryId: v.kind === "transferencia" ? undefined : v.categoryId };
      if (v.id) {
        const t = find(db.txns, v.id, "Movimento");
        Object.assign(t, { categoryId: undefined, personId: undefined, note: undefined, toWalletId: undefined, fee: undefined }, clean, { id: t.id, createdAt: t.createdAt, billId: t.billId, incomeId: t.incomeId });
        return t.id;
      }
      const t = { ...clean, id: newId(), createdAt: now() };
      db.txns.push(t);
      return t.id;
    }
    case "txn.delete": {
      const { id } = d as { id: string };
      const t = find(db.txns, id, "Movimento");
      // a correction typed only to cancel this record goes with it, or the money would come back twice
      const pair = compensatingAdjust(db, t);
      db.txns = db.txns.filter((x) => x.id !== id && x.id !== pair?.id);
      // deleting the movement of a "Paguei" takes that payment off the debt too, so both agree
      if (t.debtPaymentId) for (const debt of db.debts ?? []) debt.payments = debt.payments.filter((p) => p.id !== t.debtPaymentId);
      return id;
    }
    case "shop.settings": {
      const sh = shopOf(db);
      db.shop = { ...sh, name: (d as { name: string }).name };
      return;
    }
    case "shop.customer.upsert": {
      const v = d as Omit<ShopCustomer, "createdAt"> & { id?: string };
      const sh = (db.shop = shopOf(db));
      const same = sh.customers.find((c) => c.id !== v.id && !c.archived && v.phone && c.phone === v.phone);
      if (same) throw new HttpError(400, `Já existe um cliente com este telefone: ${same.name}.`);
      if (v.id) {
        const c = find(sh.customers, v.id, "Cliente");
        Object.assign(c, { phone: undefined, tags: undefined, notes: undefined, birthday: undefined, creditLimit: undefined }, v, { id: c.id, createdAt: c.createdAt });
        return c.id;
      }
      const c = { ...v, id: newId(), createdAt: now() };
      sh.customers.push(c);
      return c.id;
    }
    case "shop.customer.delete": {
      const { id } = d as { id: string };
      const sh = (db.shop = shopOf(db));
      const c = find(sh.customers, id, "Cliente");
      const v = customerView(sh, c);
      if (v.owes) throw new HttpError(400, `${c.name} ainda deve ${formatMT(v.owes)}. Registe o pagamento antes de apagar.`);
      // with history: hidden, so past sales and payments still add up
      if (sh.sales.some((s) => s.customerId === id) || sh.payments.some((p) => p.customerId === id)) c.archived = true;
      else sh.customers = sh.customers.filter((x) => x.id !== id);
      sh.tasks = sh.tasks.filter((t) => t.customerId !== id || !!t.doneAt);
      return id;
    }
    case "shop.product.upsert": {
      const v = d as Omit<Product, "createdAt"> & { id?: string };
      const sh = (db.shop = shopOf(db));
      if (v.id) {
        const p = find(sh.products, v.id, "Produto");
        Object.assign(p, { cost: undefined, stock: undefined, lowAt: undefined, unit: undefined, category: undefined }, v, { id: p.id, createdAt: p.createdAt, archived: p.archived });
        return p.id;
      }
      const p = { ...v, id: newId(), createdAt: now() };
      sh.products.push(p);
      return p.id;
    }
    case "shop.product.delete": {
      const { id } = d as { id: string };
      const sh = (db.shop = shopOf(db));
      const p = find(sh.products, id, "Produto");
      if (sh.sales.some((s) => s.items.some((i) => i.productId === id)) || sh.moves.some((m) => m.productId === id)) p.archived = true;
      else sh.products = sh.products.filter((x) => x.id !== id);
      return id;
    }
    case "shop.stock": {
      const v = d as { productId: string; qty: number; cost?: number; method: ShopPay; date?: string; note?: string };
      const sh = (db.shop = shopOf(db));
      const p = find(sh.products, v.productId, "Produto");
      p.stock = (p.stock ?? 0) + v.qty;
      // bought with money: it leaves the till, and the unit cost is updated
      if (v.qty > 0 && v.cost) p.cost = Math.round(v.cost / v.qty);
      const m: ShopMove = {
        id: newId(),
        date: v.date ?? today(),
        kind: "saida",
        amount: v.qty > 0 ? (v.cost ?? 0) : 0,
        method: v.method,
        reason: v.qty > 0 ? `Compra: ${p.name}` : `Perda: ${p.name}`,
        productId: p.id,
        qty: v.qty,
        note: v.note,
        createdAt: now(),
      };
      sh.moves.push(m);
      return m.id;
    }
    case "shop.sale": {
      const v = d as { customerId?: string; items: { productId?: string; name: string; qty: number; price: number }[]; discount: number; paid: number; method: ShopPay; date?: string; note?: string };
      const sh = (db.shop = shopOf(db));
      if (v.customerId) {
        const c = find(sh.customers, v.customerId, "Cliente");
        if (c.archived) throw new HttpError(400, "Este cliente foi removido.");
      }
      const items: SaleItem[] = v.items.map((i) => {
        const p = i.productId ? find(sh.products, i.productId, "Produto") : undefined;
        return { productId: p?.id, name: i.name, qty: i.qty, price: i.price, cost: p?.cost };
      });
      const gross = itemsTotal(items);
      if (v.discount > gross) throw new HttpError(400, "O desconto é maior do que a venda.");
      const total = gross - v.discount;
      if (v.paid > total) throw new HttpError(400, `Pago a mais: a venda é de ${formatMT(total)}. Registe só o valor da venda.`);
      if (v.paid < total && !v.customerId) throw new HttpError(400, "Para vender fiado, escolha o cliente.");
      for (const i of items) {
        const p = i.productId ? sh.products.find((x) => x.id === i.productId) : undefined;
        if (p && p.stock !== undefined) p.stock -= i.qty;
      }
      const s: Sale = { id: newId(), date: v.date ?? today(), customerId: v.customerId, items, discount: v.discount, total, paid: v.paid, method: v.method, note: v.note, createdAt: now() };
      sh.sales.push(s);
      return s.id;
    }
    case "shop.sale.delete": {
      const { id } = d as { id: string };
      const sh = (db.shop = shopOf(db));
      const s = find(sh.sales, id, "Venda");
      // the goods go back on the shelf
      for (const i of s.items) {
        const p = i.productId ? sh.products.find((x) => x.id === i.productId) : undefined;
        if (p && p.stock !== undefined) p.stock += i.qty;
      }
      sh.sales = sh.sales.filter((x) => x.id !== id);
      return id;
    }
    case "shop.payment": {
      const v = d as { customerId: string; amount: number; method: ShopPay; date?: string; note?: string };
      const sh = (db.shop = shopOf(db));
      const c = find(sh.customers, v.customerId, "Cliente");
      const owes = customerView(sh, c).owes;
      if (!owes) throw new HttpError(400, `${c.name} não tem nada em aberto.`);
      if (v.amount > owes) throw new HttpError(400, `${c.name} só deve ${formatMT(owes)}.`);
      const p = { id: newId(), date: v.date ?? today(), customerId: c.id, amount: v.amount, method: v.method, note: v.note, createdAt: now() };
      sh.payments.push(p);
      return p.id;
    }
    case "shop.payment.delete": {
      const { id } = d as { id: string };
      const sh = (db.shop = shopOf(db));
      find(sh.payments, id, "Pagamento");
      sh.payments = sh.payments.filter((x) => x.id !== id);
      return id;
    }
    case "shop.move.upsert": {
      const v = d as { id?: string; kind: "entrada" | "saida"; amount: number; method: ShopPay; reason: string; date?: string; note?: string };
      const sh = (db.shop = shopOf(db));
      if (v.id) {
        const m = find(sh.moves, v.id, "Movimento");
        if (m.productId) throw new HttpError(400, "Este movimento é de mercadoria: apague-o e registe outra vez.");
        Object.assign(m, { note: undefined }, v, { id: m.id, date: v.date ?? m.date, createdAt: m.createdAt });
        return m.id;
      }
      const m: ShopMove = { ...v, id: newId(), date: v.date ?? today(), createdAt: now() };
      sh.moves.push(m);
      return m.id;
    }
    case "shop.move.delete": {
      const { id } = d as { id: string };
      const sh = (db.shop = shopOf(db));
      const m = find(sh.moves, id, "Movimento");
      // stock that came in (or was lost) with it goes back
      const p = m.productId ? sh.products.find((x) => x.id === m.productId) : undefined;
      if (p && m.qty) p.stock = (p.stock ?? 0) - m.qty;
      sh.moves = sh.moves.filter((x) => x.id !== id);
      return id;
    }
    case "shop.task.upsert": {
      const v = d as { id?: string; title: string; due: string; customerId?: string };
      const sh = (db.shop = shopOf(db));
      if (v.customerId) find(sh.customers, v.customerId, "Cliente");
      if (v.id) {
        const t = find(sh.tasks, v.id, "Tarefa");
        Object.assign(t, { customerId: undefined }, v, { id: t.id, createdAt: t.createdAt, doneAt: t.doneAt });
        return t.id;
      }
      const t = { ...v, id: newId(), createdAt: now() };
      sh.tasks.push(t);
      return t.id;
    }
    case "shop.task.done": {
      const v = d as { id: string; done: boolean };
      const sh = (db.shop = shopOf(db));
      const t = find(sh.tasks, v.id, "Tarefa");
      t.doneAt = v.done ? now() : undefined;
      return t.id;
    }
    case "shop.task.delete": {
      const { id } = d as { id: string };
      const sh = (db.shop = shopOf(db));
      find(sh.tasks, id, "Tarefa");
      sh.tasks = sh.tasks.filter((x) => x.id !== id);
      return id;
    }
    case "shop.close": {
      const v = d as { date?: string; counted: number };
      const sh = (db.shop = shopOf(db));
      const day = v.date ?? today();
      const c = { date: day, counted: v.counted, expected: tillExpected(db, day), at: now() };
      sh.closings = [...sh.closings.filter((x) => x.date !== day), c].sort((a, b) => a.date.localeCompare(b.date)).slice(-400);
      return;
    }
    case "db.import": {
      const incoming = (d as unknown as { db: Partial<Db> }).db;
      const lists = ["clients", "loans", "payments", "expenses", "cash", "collectors"] as const;
      for (const k of lists) if (!Array.isArray(incoming[k])) throw new HttpError(400, `Cópia de segurança inválida: falta “${k}”.`);
      const extra = ["reminders", "wallets", "categories", "people", "bills", "incomes", "txns", "debts"] as const;
      // only the known parts of a backup are taken (nothing else, e.g. "__proto__", gets into the data)
      const src = incoming as Record<string, unknown>;
      const into = db as unknown as Record<string, unknown>;
      for (const k of [...lists, ...extra]) if (Object.hasOwn(src, k)) into[k] = src[k];
      if (typeof src.settings === "object" && src.settings !== null && !Array.isArray(src.settings)) into.settings = src.settings;
      // the shop: only its known lists
      const shop = emptyShop();
      if (typeof src.shop === "object" && src.shop !== null && !Array.isArray(src.shop)) {
        const sh = src.shop as Record<string, unknown>;
        if (typeof sh.name === "string") shop.name = sh.name.slice(0, 80);
        for (const k of ["customers", "products", "sales", "payments", "moves", "tasks", "closings"] as const) if (Array.isArray(sh[k])) (shop as unknown as Record<string, unknown>)[k] = sh[k];
      }
      db.shop = shop;
      db.version = 1;
      for (const k of extra) if (!Array.isArray(incoming[k])) (db as unknown as Record<string, unknown[]>)[k] = [];
      buildPortfolio(db); // throws on malformed records
      return;
    }
  }
}
