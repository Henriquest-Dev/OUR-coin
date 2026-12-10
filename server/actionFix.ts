/*
 * Checks on what the assistant decided before it reaches the app, so a weak or hurried answer
 * does not put money in the wrong place:
 *  - a wallet, field or person given by name (even misheard: "M-I-emola") becomes the right id;
 *  - "1000 no e-Mola" never lands in another wallet: if the person named e-Mola and there is none,
 *    the action becomes "create the e-Mola wallet with 1000".
 */
import type { Db } from "../shared/types.ts";
import { PROVIDERS } from "../shared/providers.ts";
import { balanceOf, pickWallet } from "../shared/money.ts";

type Block = { type: string; [k: string]: unknown };
type ToolUse = { type: "tool_use"; id: string; name: string; input: Record<string, unknown> };

/** letters and digits only, no accents: "M-I-emola" → "miemola" */
export const squash = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/** id, or the closest name */
export function matchId(v: unknown, list: { id: string; name: string }[]): string | undefined {
  if (typeof v !== "string" || !v) return undefined;
  if (list.some((x) => x.id === v)) return v;
  const q = squash(v);
  if (!q) return undefined;
  return (list.find((x) => squash(x.name) === q) ?? list.find((x) => {
    const n = squash(x.name);
    return n.length >= 3 && (q.includes(n) || n.includes(q));
  }))?.id;
}

/** ways people (and speech recognition) write each provider */
const SPOKEN: Record<string, RegExp> = {
  emola: /emola|imola|emmola/,
  mpesa: /mpesa|mpessa|empesa|mpeza|empessa/,
  mkesh: /mkesh|emkesh|mkech/,
  bci: /(^|[^a-z])b\s?c\s?i([^a-z]|$)/,
  bim: /(^|[^a-z])bim([^a-z]|$)|millen+ium/,
  standard: /standard/,
  absa: /(^|[^a-z])absa([^a-z]|$)/,
  moza: /(^|[^a-z])moza([^a-z]|$)/,
  nedbank: /nedbank/,
  ecobank: /ecobank/,
  letshego: /letshego/,
  socremo: /socremo/,
};

/** the provider the person named in this message, if any (only one, to stay safe) */
export function namedProvider(text: string): string | undefined {
  const raw = text.toLowerCase();
  const sq = squash(text);
  const hits = Object.entries(SPOKEN)
    .filter(([id, re]) => (id === "emola" || id === "mpesa" || id === "mkesh" ? re.test(sq) : re.test(raw)))
    .map(([id]) => id);
  return hits.length === 1 ? hits[0] : undefined;
}

export function fixActions<B extends Block>(db: Db, userText: string, content: B[]): B[] {
  const wallets = db.wallets.filter((w) => !w.archived);
  const named = namedProvider(userText);
  return content.map((blk) => {
    if (blk.type !== "tool_use") return blk;
    const b = blk as unknown as ToolUse;
    const i = { ...b.input };
    if ("category_id" in i) i.category_id = matchId(i.category_id, db.categories) ?? i.category_id;
    if ("person_id" in i) i.person_id = matchId(i.person_id, db.people) ?? i.person_id;
    if (b.name === "propose_wallet") {
      // "põe 2000 no banco" when a Banco wallet already exists: money in, not a second wallet
      const n = squash(String(i.name ?? ""));
      const same = wallets.find((w) => (n && squash(w.name) === n) || (i.provider && w.provider === i.provider && !["banco", "outro", "empresa", "poupanca"].includes(String(i.provider))));
      if (same && !/\b(cria|criar|crie|nova|novo|abre|abrir|abra)\b/i.test(userText)) {
        const amount = Number(i.balance_mt) || 0;
        return { ...b, name: "propose_transaction", input: { kind: amount < 0 ? "despesa" : "receita", amount_mt: Math.abs(amount), wallet_id: same.id } } as unknown as B;
      }
    }
    if (b.name !== "propose_transaction") return { ...b, input: i } as unknown as B;

    i.wallet_id = matchId(i.wallet_id, wallets) ?? i.wallet_id;
    if ("to_wallet_id" in i) i.to_wallet_id = matchId(i.to_wallet_id, wallets) ?? i.to_wallet_id;
    if (named && i.kind !== "transferencia") {
      const p = PROVIDERS.find((x) => x.id === named);
      const has = (w: (typeof wallets)[number]) => {
        const n = squash(w.name);
        const pn = squash(p?.name ?? named);
        return w.provider === named || w.kind === named || n.includes(pn) || (n.length >= 3 && pn.includes(n));
      };
      const chosen = wallets.find((w) => w.id === i.wallet_id);
      if (!chosen || !has(chosen)) {
        const right = wallets.find(has);
        if (right) i.wallet_id = right.id;
        else if (p && i.kind === "receita") {
          // the wallet does not exist yet: create it with this money
          return { ...b, name: "propose_wallet", input: { name: p.name, provider: p.id, kind: p.kind, balance_mt: Number(i.amount_mt) || 0 } } as unknown as B;
        }
      }
    }
    // money going out with no wallet named: take it from a wallet that has it, never from an empty one
    const namesWallet = wallets.some((w) => squash(w.name).length >= 3 && squash(userText).includes(squash(w.name)));
    if (!named && !namesWallet && (i.kind === "despesa" || i.kind === "transferencia")) {
      const cents = Math.round((Number(i.amount_mt) || 0) * 100);
      const chosen = wallets.find((w) => w.id === i.wallet_id);
      if (cents > 0 && (!chosen || balanceOf(db, chosen.id) < cents)) {
        const better = pickWallet(db, cents);
        if (better && better !== i.to_wallet_id) i.wallet_id = better;
      }
    }
    return { ...b, input: i } as unknown as B;
  });
}

/** the reply says something was done ("Feito", "registei"…) */
export const claimsDone = (text: string) => /\b(feito|registei|registrei|registad[oa]s?|criei|criad[oa]s?|adicionei|pus|coloquei|transferi|anotei|guardei|lancei|tirei|descontei|apontei)\b/i.test(text);
