/*
 * Wallet providers people in Mozambique use: mobile money, banks, cash. A wallet stores the
 * provider id; the app shows the provider's official app icon, or a plain icon for cash, company…
 */
import type { WalletKind } from "./types.ts";

export interface Provider {
  id: string;
  name: string;
  kind: WalletKind;
  /** brand colour (background of the plain icon when there is no logo) */
  color: string;
  /** official app icon, /brands/*.png (from the provider's own app listing) */
  logo?: string;
  group: "Dinheiro móvel" | "Bancos" | "Outras";
  aliases?: string[];
}

export const PROVIDERS: Provider[] = [
  { id: "dinheiro", name: "Dinheiro em mão", kind: "dinheiro", color: "#1a8050", group: "Outras", aliases: ["cash", "numerario", "carteira", "bolso"] },
  { id: "mpesa", name: "M-Pesa", kind: "mpesa", color: "#e60000", logo: "/brands/mpesa.png", group: "Dinheiro móvel", aliases: ["vodacom", "meu mpesa", "mpesa"] },
  { id: "emola", name: "e-Mola", kind: "emola", color: "#f7941d", logo: "/brands/emola.png", group: "Dinheiro móvel", aliases: ["movitel", "emola", "imola"] },
  { id: "mkesh", name: "mKesh", kind: "mkesh", color: "#ffd200", logo: "/brands/mkesh.png", group: "Dinheiro móvel", aliases: ["tmcel", "mcel", "mkesh"] },
  { id: "bci", name: "BCI", kind: "banco", color: "#f47920", logo: "/brands/bci.png", group: "Bancos", aliases: ["banco comercial e de investimentos", "bci"] },
  { id: "bim", name: "Millennium bim", kind: "banco", color: "#d1005d", logo: "/brands/bim.png", group: "Bancos", aliases: ["millennium", "bim", "millenium"] },
  { id: "standard", name: "Standard Bank", kind: "banco", color: "#0033a1", logo: "/brands/standard.png", group: "Bancos", aliases: ["standard"] },
  { id: "absa", name: "Absa", kind: "banco", color: "#dc0032", logo: "/brands/absa.png", group: "Bancos", aliases: ["barclays"] },
  { id: "moza", name: "Moza Banco", kind: "banco", color: "#00205b", logo: "/brands/moza.png", group: "Bancos", aliases: ["moza"] },
  { id: "fnb", name: "FNB", kind: "banco", color: "#00a3ad", logo: "/brands/fnb.png", group: "Bancos", aliases: ["first national bank"] },
  { id: "nedbank", name: "Nedbank", kind: "banco", color: "#006341", logo: "/brands/nedbank.png", group: "Bancos", aliases: ["ned", "banco unico", "unico"] },
  { id: "access", name: "Access Bank", kind: "banco", color: "#f26722", logo: "/brands/access.png", group: "Bancos", aliases: ["access", "bancabc", "abc"] },
  { id: "ecobank", name: "Ecobank", kind: "banco", color: "#005b82", logo: "/brands/ecobank.png", group: "Bancos", aliases: ["eco"] },
  { id: "firstcapital", name: "First Capital Bank", kind: "banco", color: "#0a2f6b", logo: "/brands/firstcapital.png", group: "Bancos", aliases: ["first capital"] },
  { id: "letshego", name: "Letshego", kind: "banco", color: "#0072bc", logo: "/brands/letshego.png", group: "Bancos", aliases: ["letshego"] },
  { id: "socremo", name: "Socremo", kind: "banco", color: "#e2001a", logo: "/brands/socremo.png", group: "Bancos", aliases: ["socremo"] },
  { id: "banco", name: "Outro banco", kind: "banco", color: "#12382b", group: "Bancos", aliases: ["conta", "banco"] },
  { id: "empresa", name: "Empresa", kind: "empresa", color: "#2d3a73", group: "Outras", aliases: ["negocio", "loja", "firma"] },
  { id: "poupanca", name: "Poupança", kind: "poupanca", color: "#c98a12", group: "Outras", aliases: ["xitique", "guardado", "reserva"] },
  { id: "outro", name: "Outra carteira", kind: "outro", color: "#4a5a52", group: "Outras" },
];

export const PROVIDER_IDS = PROVIDERS.map((p) => p.id);
const byId = new Map(PROVIDERS.map((p) => [p.id, p]));
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, "");

/** ids from earlier versions (banks that merged) */
const OLD: Record<string, string> = { unica: "nedbank", bancabc: "access" };

export function provider(id: string | undefined): Provider | undefined {
  return id ? byId.get(OLD[id] ?? id) : undefined;
}

/** The provider of a wallet: the one saved, or one guessed from its kind and name. */
export function walletProvider(w: { provider?: string; kind: WalletKind; name: string }): Provider {
  return provider(w.provider) ?? searchProviders(w.name)[0] ?? PROVIDERS.find((p) => p.id === w.kind) ?? byId.get(w.kind === "banco" ? "banco" : "outro")!;
}

export function searchProviders(q: string): Provider[] {
  const n = norm(q).trim();
  if (!n) return PROVIDERS;
  return PROVIDERS.filter((p) => [p.name, p.id, ...(p.aliases ?? [])].some((s) => norm(s).includes(n) || (n.length >= 3 && n.includes(norm(s)) && norm(s).length >= 3)));
}
