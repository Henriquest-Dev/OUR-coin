/*
 * Reads a short sentence the way people write it ("gastei 60 de internet do e-Mola",
 * "recebi 15 mil de salário no BCI", "passei 500 do banco para o mpesa") into a movement,
 * here on the phone: instant, without network and without the assistant. Anything it cannot
 * read for sure (no amount, a question) is left to the assistant.
 */
import type { Cents, Db, TxnKind } from "./types.ts";
import { iconKey, type IconKey } from "./icons.ts";
import { provider } from "./providers.ts";
import { balanceOf } from "./money.ts";

export interface Quick {
  kind: TxnKind;
  amount: Cents;
  walletId?: string;
  toWalletId?: string;
  categoryId?: string;
  /** the words left once amount, wallet and verbs are taken out ("pão e leite") */
  note?: string;
  /** "com taxa de 10", "taxa 15", "cobraram 10 de taxa" */
  fee?: Cents;
}

/** a fee said in the sentence, and the sentence without it (so its number is not read as the amount) */
function takeFee(text: string): { fee?: Cents; rest: string } {
  const re = /(?:com\s+)?(?:uma\s+)?taxa\s*(?:de\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:mt|meticais)?|(?:cobraram|tiraram|descontaram)\s*(\d+(?:[.,]\d{1,2})?)\s*(?:mt|meticais)?\s*(?:de\s+)?taxa/i;
  const m = re.exec(text);
  if (!m) return { rest: text };
  const n = Number((m[1] ?? m[2]).replace(",", "."));
  return { fee: n > 0 ? Math.round(n * 100) : undefined, rest: (text.slice(0, m.index) + " " + text.slice(m.index + m[0].length)).trim() };
}

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9,. \-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** "1 500", "1.500", "1500,50", "2 mil", "2k", "60mt" → cents (first amount in the text) */
export function readAmount(text: string): { cents: Cents; at: number; len: number } | null {
  const t = norm(text);
  const re = /(\d{1,3}(?:[ .]\d{3})+|\d+)(?:,(\d{1,2}))?\s*(mil\b|k\b)?/g;
  for (const m of t.matchAll(re)) {
    // skip times and dates ("às 8", "dia 5") — a number right after them is not money
    const before = t.slice(0, m.index).trimEnd();
    if (/(?:\bas|\bdia|\bh)$/.test(before)) continue;
    let units = Number(m[1].replace(/[ .]/g, ""));
    const dec = m[2] ? Number(m[2].padEnd(2, "0")) : 0;
    if (m[3]) units *= 1000;
    const cents = units * 100 + (m[3] ? 0 : dec);
    if (cents > 0) return { cents, at: m.index!, len: m[0].length };
  }
  return null;
}

const SPEND = /\b(gastei|gasto|paguei|pago|comprei|compra|tirei|saiu|saiu-me|levantei|dei|mandei|enviei|ofereci|emprestei)\b/;
const EARN = /\b(recebi|recebo|ganhei|entrou|entraram|depositaram|depositei|meti|pus|coloquei|adicionei|vendi|pagaram|pagou-me|devolveram|salario)\b/;
const MOVE = /\b(passei|transferi|movi|mudei)\b/;
const ASK = /\?|\b(quanto|quantos|qual|quais|como|porque|mostra|resumo|relatorio|lembra|cria|apaga|muda)\b/;

/** groups so "pão" finds Alimentação and "megas" finds Crédito e internet */
const SAME: Partial<Record<IconKey, IconKey>> = { utensils: "cart", coffee: "cart", water: "bolt", wifi: "phone", tv: "phone", fuel: "bus", car: "bus", pill: "health", book: "school", baby: "family" };
const WORDS: [RegExp, IconKey][] = [
  [/\b(pao|leite|arroz|farinha|oleo|peixe|frango|carne|tomate|cebola|batata|acucar|ovos|bolachas|xima|matapa|mercearia|bazar)\b/, "cart"],
  [/\b(megas|dados|saldo do telefone|tako|vodacom|movitel|tmcel)\b/, "phone"],
  [/\b(txopela|taxi|boleia|yango|uber|machimbombo|autocarro)\b/, "bus"],
  [/\b(remedio|comprimidos|consulta|clinica)\b/, "health"],
  [/\b(cerveja|bar|discoteca|cinema)\b/, "party"],
];

function guessCategory(db: Db, kind: "despesa" | "receita", t: string): string | undefined {
  const cats = db.categories.filter((c) => c.kind === kind);
  // the category's own name in the text ("chapa", "renda", "escola")
  for (const c of cats) {
    const words = norm(c.name).split(" ").filter((w) => w.length >= 4 && !["outras", "outros", "despesas", "receitas"].includes(w));
    if (words.some((w) => new RegExp(`\\b${w.slice(0, Math.max(4, w.length - 2))}`).test(t))) return c.id;
  }
  let key: IconKey = iconKey(undefined, t, kind);
  for (const [re, k] of WORDS) if (key === "box" && re.test(t)) key = k;
  if (key === "box" || key === "coins") return undefined;
  const want = SAME[key] ?? key;
  return cats.find((c) => iconKey(c.icon, c.name, c.kind) === key)?.id ?? cats.find((c) => (SAME[iconKey(c.icon, c.name, c.kind)] ?? iconKey(c.icon, c.name, c.kind)) === want)?.id;
}

/** wallets named in the text, in the order they appear */
function walletsIn(db: Db, t: string): { id: string; at: number }[] {
  const found: { id: string; at: number }[] = [];
  for (const w of db.wallets.filter((x) => !x.archived)) {
    const p = provider(w.provider);
    const names = [w.name, p?.name, ...(p?.aliases ?? [])].filter(Boolean).map((n) => norm(n!)).filter((n) => n.length >= 3);
    // spoken/typed variants: "mpesa", "m pesa", "emola", "e mola", "imola"
    const variants = names.flatMap((n) => [n, n.replace(/[- ]/g, ""), n.replace(/-/g, " ")]);
    let at = -1;
    for (const v of new Set(variants)) {
      const m = new RegExp(`\\b${v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).exec(t);
      if (m && (at < 0 || m.index < at)) at = m.index;
    }
    if (at >= 0) found.push({ id: w.id, at });
  }
  return found.sort((a, b) => a.at - b.at);
}

/**
 * The wallet a spending surely came from when the person did not say: where this category was
 * last paid from (if it still has the money), or the only wallet that has enough. Never a guess
 * between several, never an empty one.
 */
function sureWallet(db: Db, amount: Cents, categoryId?: string): string | undefined {
  const live = db.wallets.filter((w) => !w.archived);
  const can = (id: string) => live.some((w) => w.id === id) && balanceOf(db, id) >= amount;
  if (categoryId) {
    const last = [...db.txns].filter((t) => t.kind === "despesa" && t.categoryId === categoryId && !t.adjust).sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt))[0];
    if (last && can(last.walletId)) return last.walletId;
  }
  const able = live.filter((w) => can(w.id));
  return able.length === 1 ? able[0].id : undefined;
}

export function quickParse(db: Db, input: string): Quick | null {
  const { fee, rest: text } = takeFee(input);
  const t = norm(text);
  if (!t || ASK.test(text.toLowerCase()) || /\b(quanto|qual|como)\b/.test(t)) return null;
  const amt = readAmount(text);
  if (!amt) return null;
  const wallets = walletsIn(db, t);

  let kind: TxnKind | null = null;
  if (MOVE.test(t) && wallets.length >= 2) kind = "transferencia";
  else if (/\bcarreg/.test(t)) {
    // "carreguei 110 no e-Mola" = money into the wallet; "carreguei 50 de crédito" = spending
    kind = wallets.length && !/\b(credito|megas|recarga|tako)\b/.test(t) ? "receita" : "despesa";
  } else if (EARN.test(t)) kind = "receita";
  else if (SPEND.test(t)) kind = "despesa";
  else if (MOVE.test(t)) kind = wallets.length >= 2 ? "transferencia" : null;
  // no verb: "60 chapa", "chapa 60" read as spending when a category is clear
  if (!kind && guessCategory(db, "despesa", t)) kind = "despesa";
  if (!kind) return null;

  const q: Quick = { kind, amount: amt.cents, ...(fee ? { fee } : {}) };
  if (kind === "transferencia") {
    q.walletId = wallets[0].id;
    q.toWalletId = wallets[1].id;
  } else {
    q.categoryId = guessCategory(db, kind, t);
    if (wallets.length) q.walletId = wallets[0].id;
    // nothing said: only a wallet we can be sure of, else the form asks "De onde saiu?"
    else if (kind === "despesa") q.walletId = sureWallet(db, amt.cents, q.categoryId);
  }
  // what is left is the note ("pão e leite"), without verbs, amount, wallets and filler words
  const rest = t
    .replace(SPEND, " ")
    .replace(EARN, " ")
    .replace(MOVE, " ")
    .replace(/\bcarreg\w*/, " ")
    .replace(/(\d{1,3}(?:[ .]\d{3})+|\d+)(?:,\d{1,2})?\s*(mil|k)?/g, " ")
    .replace(/\b(mt|mts|meticais|metical|mzn)\b/g, " ");
  let note = rest;
  for (const w of db.wallets) for (const v of [norm(w.name), norm(w.name).replace(/[- ]/g, "")]) note = note.replace(new RegExp(`\\b${v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g"), " ");
  note = note
    .replace(/\b(de|do|da|dos|das|no|na|em|com|para|pra|o|a|os|as|um|uma|hoje|agora|ontem|eu|me|meu|minha|que|e)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (note.length >= 3 && note.length <= 60) q.note = note;
  return q;
}
