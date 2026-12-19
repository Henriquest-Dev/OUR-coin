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

/* ───────── personal finance ───────── */

export type WalletKind = "dinheiro" | "mpesa" | "emola" | "mkesh" | "banco" | "empresa" | "poupanca" | "outro";

/** Where money is kept: cash in hand, M-Pesa, bank, business… The total is spread across wallets. */
export interface Wallet {
  id: string;
  name: string;
  kind: WalletKind;
  /** balance when the wallet was added; movements are added on top */
  initialBalance: Cents;
  color?: string;
  /** provider id from shared/providers.ts (M-Pesa, BCI…), shows its logo */
  provider?: string;
  archived?: boolean;
  createdAt: string;
}

export type CategoryKind = "despesa" | "receita";

/** Expense (or income) field written by the user, optionally with a monthly limit. */
export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  /** monthly limit for expense categories */
  budget?: Cents;
  icon?: string;
  createdAt: string;
}

/** Someone the user receives money from or gives money to. */
export interface Person {
  id: string;
  name: string;
  phone?: string;
  /** e.g. "Família", "Patrão", "Fornecedor" */
  relation?: string;
  notes?: string;
  createdAt: string;
}

/** A fixed monthly expense (rent, electricity, school fees…). */
export interface FixedBill {
  id: string;
  name: string;
  amount: Cents;
  /** day of the month it is due (1–31; short months use their last day) */
  day: number;
  categoryId?: string;
  walletId?: string;
  personId?: string;
  active: boolean;
  notes?: string;
  createdAt: string;
}

export type IncomeKind = "salario" | "comissao" | "renda" | "negocio" | "outro";

/** Money that comes in regularly: salary, commissions, rent received… */
export interface Income {
  id: string;
  name: string;
  kind: IncomeKind;
  /** expected amount (commissions vary: the real amount is typed when it arrives) */
  amount: Cents;
  day?: number;
  walletId?: string;
  personId?: string;
  /** why this money comes in / what it is for, in the person's own words */
  notes?: string;
  active: boolean;
  createdAt: string;
}

export type TxnKind = "despesa" | "receita" | "transferencia";

/** One movement in the personal wallets. */
export interface Txn {
  id: string;
  date: ISODate;
  kind: TxnKind;
  amount: Cents;
  walletId: string;
  /** transfers only */
  toWalletId?: string;
  categoryId?: string;
  personId?: string;
  billId?: string;
  incomeId?: string;
  /** money lent from this wallet (Empréstimos) */
  loanId?: string;
  /** a loan payment that came into this wallet */
  paymentId?: string;
  /** money someone lent me (Estou a dever): it came into this wallet, or I paid part of it back */
  debtId?: string;
  /** which payment of that debt, when this movement is me paying it back */
  debtPaymentId?: string;
  note?: string;
  /**
   * fee charged by the wallet (M-Pesa, e-Mola, bank) for this movement. It leaves the wallet the
   * money came from (or arrived in) together with the amount, and counts as spending ("Taxas").
   */
  fee?: Cents;
  /** a balance correction the owner typed on the wallet ("Acerto de saldo"); not income or spending */
  adjust?: boolean;
  createdAt: string;
}

export const WALLET_KINDS: Record<WalletKind, string> = {
  dinheiro: "Dinheiro em mão",
  mpesa: "M-Pesa",
  emola: "e-Mola",
  mkesh: "mKesh",
  banco: "Banco",
  empresa: "Empresa",
  poupanca: "Poupança",
  outro: "Outra",
};

export const INCOME_KINDS: Record<IncomeKind, string> = {
  salario: "Salário",
  comissao: "Comissões",
  renda: "Renda recebida",
  negocio: "Negócio",
  outro: "Outro",
};

export const DEFAULT_WALLETS: { name: string; kind: WalletKind; color: string; provider: string }[] = [
  { name: "Dinheiro em mão", kind: "dinheiro", color: "#1a8050", provider: "dinheiro" },
  { name: "M-Pesa", kind: "mpesa", color: "#e60000", provider: "mpesa" },
  { name: "Banco", kind: "banco", color: "#12382b", provider: "banco" },
];

export const DEFAULT_CATEGORIES: { name: string; kind: CategoryKind; icon: string }[] = [
  { name: "Alimentação", kind: "despesa", icon: "cart" },
  { name: "Casa e renda", kind: "despesa", icon: "home" },
  { name: "Energia e água", kind: "despesa", icon: "bolt" },
  { name: "Transporte", kind: "despesa", icon: "bus" },
  { name: "Crédito e internet", kind: "despesa", icon: "phone" },
  { name: "Saúde", kind: "despesa", icon: "health" },
  { name: "Educação", kind: "despesa", icon: "school" },
  { name: "Família", kind: "despesa", icon: "family" },
  { name: "Lazer", kind: "despesa", icon: "party" },
  { name: "Outras despesas", kind: "despesa", icon: "box" },
  { name: "Salário", kind: "receita", icon: "briefcase" },
  { name: "Comissões", kind: "receita", icon: "handshake" },
  { name: "Negócio", kind: "receita", icon: "store" },
  { name: "Outras receitas", kind: "receita", icon: "coins" },
];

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
  /** "Também empresto dinheiro": shows the lending panel (it also shows once there are loans or clients) */
  lending?: boolean;
  /** the panel next to Finanças: lending, the shop, or none ("" ); absent = decided by `lending` and data */
  panel2?: "emprestimos" | "negocio" | "";
  /** "Primeiros passos" card closed by the owner */
  stepsHidden?: boolean;
  /** evening nudge "Gastaste alguma coisa hoje?", HH:MM; absent = off */
  dailyNudge?: string;
  /** Sunday summary in simple words */
  weeklySummary?: boolean;
}

/* ───────── Negócio: shop / small business (CRM, sales, fiado, stock, cash) ───────── */

export type ShopPay = "dinheiro" | "mpesa" | "emola" | "mkesh" | "banco" | "cartao";
export const SHOP_PAY: Record<ShopPay, string> = { dinheiro: "Dinheiro", mpesa: "M-Pesa", emola: "e-Mola", mkesh: "mKesh", banco: "Banco / POS", cartao: "Cartão" };

export interface ShopCustomer {
  id: string;
  name: string;
  phone?: string;
  /** "VIP", "Revendedor", "Vizinho"… */
  tags?: string[];
  notes?: string;
  /** MM-DD, for a birthday message */
  birthday?: string;
  /** most this customer may owe on fiado; absent = no limit */
  creditLimit?: Cents;
  /** removed but kept for the history of sales and payments */
  archived?: boolean;
  createdAt: string;
}

export interface Product {
  id: string;
  name: string;
  price: Cents;
  /** what it costs the shop, for profit */
  cost?: Cents;
  /** units in the shop; absent = stock not counted */
  stock?: number;
  /** warn when stock is at or below this */
  lowAt?: number;
  unit?: string;
  category?: string;
  archived?: boolean;
  createdAt: string;
}

export interface SaleItem {
  productId?: string;
  name: string;
  qty: number;
  /** unit price charged */
  price: Cents;
  /** unit cost at the time (profit stays right if the cost changes later) */
  cost?: Cents;
}

export interface Sale {
  id: string;
  date: ISODate;
  customerId?: string;
  items: SaleItem[];
  discount: Cents;
  /** items − discount */
  total: Cents;
  /** paid at the counter; total − paid stays on the customer's fiado */
  paid: Cents;
  method: ShopPay;
  note?: string;
  createdAt: string;
}

/** a customer paying off fiado */
export interface ShopPayment {
  id: string;
  date: ISODate;
  customerId: string;
  amount: Cents;
  method: ShopPay;
  note?: string;
  createdAt: string;
}

/** money into or out of the shop that is not a sale: rent, stock bought, owner took some… */
export interface ShopMove {
  id: string;
  date: ISODate;
  kind: "entrada" | "saida";
  amount: Cents;
  method: ShopPay;
  reason: string;
  /** stock bought: product and units added */
  productId?: string;
  qty?: number;
  note?: string;
  createdAt: string;
}

/** follow-up: "Ligar à Dona Ana sobre a encomenda" */
export interface ShopTask {
  id: string;
  title: string;
  due: ISODate;
  customerId?: string;
  doneAt?: string;
  createdAt: string;
}

export interface Shop {
  name: string;
  customers: ShopCustomer[];
  products: Product[];
  sales: Sale[];
  payments: ShopPayment[];
  moves: ShopMove[];
  tasks: ShopTask[];
  /** money counted in the till when the day was closed: date → cents */
  closings: { date: ISODate; counted: Cents; expected: Cents; at: string }[];
}

export const emptyShop = (): Shop => ({ name: "", customers: [], products: [], sales: [], payments: [], moves: [], tasks: [], closings: [] });

/** Money someone lent ME ("Estou a dever"): what I received, what I must give back, what I paid. */
export interface Debt {
  id: string;
  /** who lent it */
  name: string;
  personId?: string;
  phone?: string;
  /** what I received */
  amount: Cents;
  /** what I agreed to give back in total (with interest); absent = the same as amount */
  toReturn?: Cents;
  date: ISODate;
  /** when I promised to pay it back */
  dueDate?: ISODate;
  notes?: string;
  payments: DebtPayment[];
  createdAt: string;
}
export interface DebtPayment {
  id: string;
  date: ISODate;
  amount: Cents;
  note?: string;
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
  wallets: Wallet[];
  categories: Category[];
  people: Person[];
  bills: FixedBill[];
  incomes: Income[];
  txns: Txn[];
  /** Negócio panel (shop CRM); older data may not have it */
  shop: Shop;
  /** money people lent me; older data may not have it */
  debts: Debt[];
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
    wallets: [],
    categories: [],
    people: [],
    bills: [],
    incomes: [],
    txns: [],
    shop: emptyShop(),
    debts: [],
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
