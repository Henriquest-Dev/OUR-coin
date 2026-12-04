/**
 * Domain model shared by the web app and the server.
 * Money is always stored as integer centavos (1 MT = 100) to avoid float drift.
 * Dates are ISO calendar dates ("2026-12-02") in the business's local day.
 */

export type ISODate = string;
export type Cents = number;

export type PaymentMethod = "dinheiro" | "mpesa" | "emola" | "mkesh" | "banco" | "outro";
export type Frequency = "diaria" | "semanal" | "quinzenal" | "mensal";
/** "periodo": rate % charged per period × number of installments (simple interest). "total": one rate % on the whole loan. */
export type InterestMode = "periodo" | "total";

export interface Collector {
  id: string;
  name: string;
  phone: string;
  /** commission on what they collect, in percent */
  commissionPercent: number;
  active: boolean;
  createdAt: string;
}

export interface Client {
  id: string;
  name: string;
  phone: string;
  nickname?: string;
  idDocument?: string; // BI / passaporte
  address?: string;
  workplace?: string;
  guarantorName?: string;
  guarantorPhone?: string;
  collectorId?: string;
  notes?: string;
  tags?: string[];
  createdAt: string;
}

export interface LoanCharge {
  id: string;
  date: ISODate;
  amount: Cents;
  note: string;
}

export interface Loan {
  id: string;
  clientId: string;
  principal: Cents;
  interestMode: InterestMode;
  /** percent, e.g. 20 = 20 % */
  rate: number;
  frequency: Frequency;
  installments: number;
  startDate: ISODate;
  firstDueDate: ISODate;
  collateral?: string;
  notes?: string;
  /** extra charges added by the lender (late fees, renegotiation) — always explicit, never automatic */
  charges: LoanCharge[];
  /** manual end states; everything else is derived from payments */
  closedAs?: "perdido" | "cancelado";
  closedAt?: ISODate;
  createdAt: string;
}

export interface Payment {
  id: string;
  loanId: string;
  date: ISODate;
  amount: Cents;
  method: PaymentMethod;
  collectorId?: string;
  note?: string;
  createdAt: string;
}

export type ExpenseCategory = "transporte" | "comunicacao" | "salarios" | "comissoes" | "escritorio" | "impostos" | "outros";

export interface Expense {
  id: string;
  date: ISODate;
  amount: Cents;
  category: ExpenseCategory;
  description: string;
  createdAt: string;
}

/** Money put into or taken out of the business cash (not loans, not expenses). */
export interface CashEntry {
  id: string;
  date: ISODate;
  type: "aporte" | "retirada";
  amount: Cents;
  note?: string;
  createdAt: string;
}

export type ReminderRepeat = "nunca" | "diario" | "semanal" | "mensal";

/** Something to send on WhatsApp (or just to remember) on a given day. */
export interface Reminder {
  id: string;
  title: string;
  /** text sent on WhatsApp; empty for a reminder that is only for the owner */
  message: string;
  /** who receives it (digits with country code); falls back to the client's phone, then the owner's */
  phone?: string;
  clientId?: string;
  loanId?: string;
  date: ISODate;
  /** "HH:MM", local time */
  time?: string;
  repeat: ReminderRepeat;
  /** "cobranca": the collection message is written at send time from the loan; "resumo": the owner's daily report */
  kind?: "cobranca" | "resumo";
  lastSentAt?: string;
  doneAt?: string;
  createdAt: string;
}

export const REPEATS: Record<ReminderRepeat, string> = { nunca: "Uma vez", diario: "Todos os dias", semanal: "Todas as semanas", mensal: "Todos os meses" };

export interface Settings {
  businessName: string;
  ownerName: string;
  /** owner's WhatsApp, digits only with country code, e.g. 258841234567 */
  ownerPhone: string;
  defaultRate: number;
  defaultInterestMode: InterestMode;
  defaultFrequency: Frequency;
  defaultInstallments: number;
  /** suggested late fee (percent of the overdue installment) shown on late loans; never applied automatically */
  suggestedLateFeePercent: number;
  /** annual rate above which the app shows a legal caution */
  rateWarningAnnualPercent: number;
}

export interface Db {
  version: 1;
  settings: Settings;
  clients: Client[];
  loans: Loan[];
  payments: Payment[];
  expenses: Expense[];
  cash: CashEntry[];
  collectors: Collector[];
  reminders: Reminder[];
  updatedAt: string;
}

export const DEFAULT_SETTINGS: Settings = {
  businessName: "OurCoin",
  ownerName: "",
  ownerPhone: "",
  defaultRate: 20,
  defaultInterestMode: "total",
  defaultFrequency: "mensal",
  defaultInstallments: 1,
  suggestedLateFeePercent: 5,
  rateWarningAnnualPercent: 60,
};

export function emptyDb(): Db {
  return {
    version: 1,
    settings: { ...DEFAULT_SETTINGS },
    clients: [],
    loans: [],
    payments: [],
    expenses: [],
    cash: [],
    collectors: [],
    reminders: [],
    updatedAt: new Date().toISOString(),
  };
}

export const PAYMENT_METHODS: Record<PaymentMethod, string> = {
  dinheiro: "Dinheiro",
  mpesa: "M-Pesa",
  emola: "e-Mola",
  mkesh: "mKesh",
  banco: "Banco",
  outro: "Outro",
};

export const FREQUENCIES: Record<Frequency, { label: string; perYear: number }> = {
  diaria: { label: "Diária", perYear: 365 },
  semanal: { label: "Semanal", perYear: 52 },
  quinzenal: { label: "Quinzenal", perYear: 26 },
  mensal: { label: "Mensal", perYear: 12 },
};

export const EXPENSE_CATEGORIES: Record<ExpenseCategory, string> = {
  transporte: "Transporte",
  comunicacao: "Crédito e internet",
  salarios: "Salários",
  comissoes: "Comissões",
  escritorio: "Escritório",
  impostos: "Impostos e taxas",
  outros: "Outros",
};
