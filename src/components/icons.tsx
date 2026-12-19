/* Icons for expense fields and official app icons for wallets (no emoji anywhere). */
import {
  Baby, Beer, BookOpen, Briefcase, Building2, Bus, Car, Church, Coffee, Coins, CreditCard, Droplets, Dumbbell, Fuel, Gamepad2,
  Gift, GraduationCap, Hand, Handshake, Heart, HeartPulse, House, Landmark, Laptop, Music, Package, PartyPopper, PawPrint, PiggyBank,
  Pill, Plane, Receipt, Scissors, Shield, Shirt, ShoppingCart, Smartphone, Sparkles, Sprout, Store, TrendingUp, Truck, Tv, Users,
  UtensilsCrossed, Wallet as WalletLucide, Wifi, Wrench, Zap, type LucideIcon,
} from "./fa.tsx";
import type { Category, Wallet } from "../../shared/types.ts";
import { ICON_KEYS, iconOf, type IconId, type IconKey } from "../../shared/icons.ts";
import { useIconPath } from "../lib/iconPaths.ts";
import { walletProvider, type Provider } from "../../shared/providers.ts";

export const ICONS: Record<IconKey, LucideIcon> = {
  cart: ShoppingCart, utensils: UtensilsCrossed, home: House, bolt: Zap, water: Droplets, bus: Bus, car: Car, fuel: Fuel, phone: Smartphone,
  wifi: Wifi, tv: Tv, health: HeartPulse, pill: Pill, book: BookOpen, school: GraduationCap, baby: Baby, family: Users, heart: Heart,
  church: Church, party: PartyPopper, gift: Gift, shirt: Shirt, scissors: Scissors, dumbbell: Dumbbell, plane: Plane, coffee: Coffee,
  beer: Beer, music: Music, game: Gamepad2, pet: PawPrint, tools: Wrench, truck: Truck, store: Store, briefcase: Briefcase,
  handshake: Handshake, coins: Coins, piggy: PiggyBank, card: CreditCard, bank: Landmark, receipt: Receipt, box: Package,
  sparkles: Sparkles, sprout: Sprout, shield: Shield, laptop: Laptop, trend: TrendingUp,
};
export { ICON_KEYS };

/** A bank icon ("fa:skateboard"), drawn the same way as the app's own icons. */
function BankGlyph({ id, className }: { id: string; className?: string }) {
  const p = useIconPath(id);
  const [w, h, d] = p ?? [512, 512, ""];
  const side = Math.max(w, h) / 0.84;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={`${(w - side) / 2} ${(h - side) / 2} ${side} ${side}`} width={24} height={24} fill="currentColor" className={className} aria-hidden focusable="false">
      {d && <path d={d} />}
    </svg>
  );
}

/** Any field icon by its stored value: a short key or a bank icon. */
export function IconById({ id, className = "size-5" }: { id: IconId | string; className?: string }) {
  if (id.includes(":")) return <BankGlyph id={id} className={className} />;
  const Icon = ICONS[id as IconKey] ?? Package;
  return <Icon className={className} strokeWidth={2.1} aria-hidden />;
}

/** Icon of an expense field: the one chosen, or picked from its name (also reads older emoji values). */
export function CatIcon({ category, className = "size-5" }: { category?: Pick<Category, "icon" | "name" | "kind"> | null; className?: string }) {
  if (!category) return <Package className={className} aria-hidden />;
  return <IconById id={iconOf(category.icon, category.name, category.kind)} className={className} />;
}

const KIND_ICON: Record<string, LucideIcon> = { dinheiro: Hand, empresa: Building2, poupanca: PiggyBank, banco: Landmark, outro: WalletLucide };

/** Official app icon of a wallet provider, or a plain icon (cash, company, savings…). */
export function ProviderMark({ p, size = 36, rounded = "full" }: { p: Provider; size?: number; rounded?: "full" | "xl" }) {
  const r = rounded === "full" ? "rounded-full" : "rounded-[28%]";
  if (p.logo) return <img src={p.logo} alt="" width={size} height={size} className={`shrink-0 object-cover ring-1 ring-black/5 ${r}`} style={{ width: size, height: size }} draggable={false} />;
  const Icon = KIND_ICON[p.kind] ?? KIND_ICON[p.id] ?? WalletLucide;
  return (
    <span className={`grid shrink-0 place-items-center text-white ${r}`} style={{ width: size, height: size, background: p.color }} aria-hidden>
      <Icon style={{ width: size * 0.56, height: size * 0.56 }} />
    </span>
  );
}

export function WalletMark({ wallet, size = 36 }: { wallet?: Wallet; size?: number }) {
  if (!wallet) return <ProviderMark p={walletProvider({ kind: "outro", name: "" })} size={size} />;
  const p = walletProvider(wallet);
  // a wallet without a logo keeps the colour the person chose
  return <ProviderMark p={p.logo ? p : { ...p, color: wallet.color ?? p.color }} size={size} />;
}
