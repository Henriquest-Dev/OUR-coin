/* Icons for expense fields and logos/marks for wallets (no emoji anywhere). */
import {
  Baby, Banknote, Beer, BookOpen, Briefcase, Building2, Bus, Car, Church, Coffee, Coins, CreditCard, Droplets, Dumbbell, Fuel, Gamepad2,
  Gift, GraduationCap, Hand, Handshake, Heart, HeartPulse, House, Landmark, Laptop, Music, Package, PartyPopper, PawPrint, PiggyBank,
  Pill, Plane, Receipt, Scissors, Shield, Shirt, ShoppingCart, Smartphone, Sparkles, Sprout, Store, TrendingUp, Truck, Tv, Users,
  UtensilsCrossed, Wallet as WalletLucide, Wifi, Wrench, Zap, type LucideIcon,
} from "lucide-react";
import type { Category, Wallet } from "../../shared/types.ts";
import { ICON_KEYS, iconKey, type IconKey } from "../../shared/icons.ts";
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

/** Icon of an expense field (also reads older emoji values). */
export function CatIcon({ category, className = "size-5" }: { category?: Pick<Category, "icon" | "name" | "kind"> | null; className?: string }) {
  const Icon = category ? ICONS[iconKey(category.icon, category.name, category.kind)] : Package;
  return <Icon className={className} strokeWidth={2.1} aria-hidden />;
}

const KIND_ICON: Record<string, LucideIcon> = { dinheiro: Hand, empresa: Building2, poupanca: PiggyBank, banco: Landmark, outro: WalletLucide };

/** Logo (or a mark in the brand colours) of a wallet or provider. */
export function ProviderMark({ p, size = 36, rounded = "full" }: { p: Provider; size?: number; rounded?: "full" | "xl" }) {
  const r = rounded === "full" ? "rounded-full" : "rounded-[28%]";
  if (p.logo) return <img src={p.logo} alt="" width={size} height={size} className={`shrink-0 object-cover ${r}`} style={{ width: size, height: size }} draggable={false} />;
  if (p.mark) {
    const len = p.mark.length;
    return (
      <span className={`grid shrink-0 place-items-center font-extrabold tracking-tight ${r}`} style={{ width: size, height: size, background: p.color, color: p.ink ?? "#fff", fontSize: size * (len <= 2 ? 0.38 : len === 3 ? 0.3 : 0.26) }} aria-hidden>
        {p.mark}
      </span>
    );
  }
  const Icon = KIND_ICON[p.kind] ?? KIND_ICON[p.id] ?? WalletLucide;
  return (
    <span className={`grid shrink-0 place-items-center text-white ${r}`} style={{ width: size, height: size, background: p.color }} aria-hidden>
      {p.id === "dinheiro" ? <Banknote style={{ width: size * 0.5, height: size * 0.5 }} strokeWidth={2.2} /> : <Icon style={{ width: size * 0.48, height: size * 0.48 }} strokeWidth={2.2} />}
    </span>
  );
}

export function WalletMark({ wallet, size = 36 }: { wallet?: Wallet; size?: number }) {
  if (!wallet) return <ProviderMark p={walletProvider({ kind: "outro", name: "" })} size={size} />;
  const p = walletProvider(wallet);
  // a wallet without a logo keeps the colour the person chose
  return <ProviderMark p={p.logo || p.mark ? p : { ...p, color: wallet.color ?? p.color }} size={size} />;
}
