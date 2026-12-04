/*
 * Wallet providers people in Mozambique use: mobile money, banks, cash. A wallet stores the
 * provider id; the app shows its logo (or a mark in the brand's colour) and suggests the kind.
 */
import type { WalletKind } from "./types.ts";

export interface Provider {
  id: string;
  name: string;
  kind: WalletKind;
  /** brand colour (background of the mark) */
  color: string;
  /** text on the mark when there is no logo file */
  mark?: string;
  /** colour of the mark text */
  ink?: string;
  /** /brands/*.png */
  logo?: string;
  group: "Dinheiro móvel" | "Bancos" | "Outras";
  aliases?: string[];
}

export const PROVIDERS: Provider[] = [
  { id: "dinheiro", name: "Dinheiro em mão", kind: "dinheiro", color: "#1a8050", group: "Outras", aliases: ["cash", "numerario", "carteira", "bolso"] },
  { id: "mpesa", name: "M-Pesa", kind: "mpesa", color: "#e60000", logo: "/brands/mpesa.png", group: "Dinheiro móvel", aliases: ["vodacom", "meu mpesa", "mpesa"] },
  { id: "emola", name: "e-Mola", kind: "emola", color: "#f7941d", logo: "/brands/emola.png", group: "Dinheiro móvel", aliases: ["movitel", "emola", "imola"] },
  { id: "mkesh", name: "mKesh", kind: "mkesh", color: "#ffd200", ink: "#1b3f8f", mark: "mK", group: "Dinheiro móvel", aliases: ["tmcel", "mcel", "mkesh"] },
  { id: "bci", name: "BCI", kind: "banco", color: "#f47920", mark: "BCI", group: "Bancos", aliases: ["banco comercial e de investimentos", "bci"] },
  { id: "bim", name: "Millennium bim", kind: "banco", color: "#d1005d", mark: "bim", group: "Bancos", aliases: ["millennium", "bim", "millenium"] },
  { id: "standard", name: "Standard Bank", kind: "banco", color: "#0033a1", mark: "SB", group: "Bancos", aliases: ["standard"] },
  { id: "absa", name: "Absa", kind: "banco", color: "#dc0032", mark: "absa", group: "Bancos", aliases: ["barclays"] },
  { id: "moza", name: "Moza Banco", kind: "banco", color: "#00205b", ink: "#f2b705", mark: "moza", group: "Bancos", aliases: ["moza"] },
  { id: "fnb", name: "FNB", kind: "banco", color: "#00a3ad", mark: "FNB", group: "Bancos", aliases: ["first national bank"] },
  { id: "nedbank", name: "Nedbank", kind: "banco", color: "#006341", mark: "Ned", group: "Bancos", aliases: ["ned"] },
  { id: "access", name: "Access Bank", kind: "banco", color: "#f26722", mark: "AB", group: "Bancos", aliases: ["access"] },
  { id: "ecobank", name: "Ecobank", kind: "banco", color: "#005b82", ink: "#9bd13b", mark: "eco", group: "Bancos", aliases: ["eco"] },
  { id: "firstcapital", name: "First Capital Bank", kind: "banco", color: "#0a2f6b", mark: "FCB", group: "Bancos", aliases: ["first capital"] },
  { id: "unica", name: "Banco Único", kind: "banco", color: "#6d2077", mark: "BU", group: "Bancos", aliases: ["unico", "nedbank unico"] },
  { id: "letshego", name: "Letshego", kind: "banco", color: "#0072bc", mark: "L", group: "Bancos", aliases: ["letshego"] },
  { id: "socremo", name: "Socremo", kind: "banco", color: "#e2001a", mark: "S", group: "Bancos", aliases: ["socremo"] },
  { id: "bancabc", name: "BancABC", kind: "banco", color: "#e30613", mark: "ABC", group: "Bancos", aliases: ["abc"] },
  { id: "banco", name: "Outro banco", kind: "banco", color: "#12382b", group: "Bancos", aliases: ["conta", "banco"] },
  { id: "empresa", name: "Empresa", kind: "empresa", color: "#2d3a73", group: "Outras", aliases: ["negocio", "loja", "firma"] },
  { id: "poupanca", name: "Poupança", kind: "poupanca", color: "#c98a12", group: "Outras", aliases: ["xitique", "guardado", "reserva"] },
  { id: "outro", name: "Outra carteira", kind: "outro", color: "#4a5a52", group: "Outras" },
];

export const PROVIDER_IDS = PROVIDERS.map((p) => p.id);
const byId = new Map(PROVIDERS.map((p) => [p.id, p]));
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, "");

export function provider(id: string | undefined): Provider | undefined {
  return id ? byId.get(id) : undefined;
}

/** The provider of a wallet: the one saved, or one guessed from its kind and name. */
export function walletProvider(w: { provider?: string; kind: WalletKind; name: string }): Provider {
  return provider(w.provider) ?? searchProviders(w.name)[0] ?? PROVIDERS.find((p) => p.kind === w.kind && !p.mark && p.id === w.kind) ?? byId.get(w.kind === "banco" ? "banco" : "outro")!;
}

export function searchProviders(q: string): Provider[] {
  const n = norm(q).trim();
  if (!n) return PROVIDERS;
  return PROVIDERS.filter((p) => [p.name, p.id, ...(p.aliases ?? [])].some((s) => norm(s).includes(n) || (n.length >= 3 && n.includes(norm(s)) && norm(s).length >= 3)));
}
