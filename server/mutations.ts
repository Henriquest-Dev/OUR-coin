import { z } from "zod";
import type { Db } from "../shared/types.ts";
import { buildPortfolio, evaluateLoan } from "../shared/finance.ts";
import { addDays, addMonths, normalizePhone, today } from "../shared/format.ts";
import { HttpError } from "./storage.ts";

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
  }),
  "payment.delete": z.object({ id }),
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
  "db.import": z.object({ db: z.record(z.unknown()) }),
} as const;

export type MutationOp = keyof typeof schemas;
export type MutationInput<O extends MutationOp> = z.input<(typeof schemas)[O]>;
export const MUTATION_OPS = Object.keys(schemas) as MutationOp[];

const now = () => new Date().toISOString();
const newId = () => crypto.randomUUID();

function find<T extends { id: string }>(list: T[], id: string, what: string): T {
  const x = list.find((i) => i.id === id);
  if (!x) throw new HttpError(404, `${what} não encontrado`);
  return x;
}

/** Validates and applies one mutation to the db in place. Returns the id it created/touched. */
export function applyMutation(db: Db, op: string, raw: unknown): string | undefined {
  if (!(op in schemas)) throw new HttpError(400, `Operação desconhecida: ${op}`);
  const parsed = schemas[op as MutationOp].safeParse(raw);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    throw new HttpError(400, `${i.path.join(".") || "dados"}: ${i.message}`);
  }
  const d = parsed.data as unknown;

  switch (op as MutationOp) {
    case "settings.update": {
      db.settings = { ...db.settings, ...(d as Partial<Db["settings"]>) };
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
      const v = d as unknown as z.output<(typeof schemas)["loan.create"]>;
      find(db.clients, v.clientId, "Cliente");
      const loan = { ...v, id: newId(), charges: [], createdAt: now() };
      db.loans.push(loan);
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
      const p = { ...v, collectorId: v.collectorId ?? client?.collectorId, id: newId(), createdAt: now() };
      db.payments.push(p);
      return p.id;
    }
    case "payment.delete": {
      const { id } = d as { id: string };
      find(db.payments, id, "Pagamento");
      db.payments = db.payments.filter((p) => p.id !== id);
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
    case "db.import": {
      const incoming = (d as unknown as { db: Partial<Db> }).db;
      const lists = ["clients", "loans", "payments", "expenses", "cash", "collectors"] as const;
      for (const k of lists) if (!Array.isArray(incoming[k])) throw new HttpError(400, `Cópia de segurança inválida: falta “${k}”.`);
      Object.assign(db, { ...incoming, reminders: Array.isArray(incoming.reminders) ? incoming.reminders : [], version: 1 });
      buildPortfolio(db); // throws on malformed records
      return;
    }
  }
}
