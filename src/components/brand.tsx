import { AiFace } from "./AiFace.tsx";
import type { SVGProps } from "react";

/**
 * OurCoin mark: two overlapping coins.
 */
export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <span className="inline-grid shrink-0 place-items-center rounded-[30%] bg-forest" style={{ width: size, height: size }} aria-hidden>
      <CoinGlyph width={size * 0.62} height={size * 0.62} />
    </span>
  );
}

export function CoinGlyph(props: SVGProps<SVGSVGElement>) {
  // two coins: an outlined one behind, a solid one in front with its rim — "our coins"
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <circle cx="8.6" cy="9.2" r="6.4" stroke="var(--color-lime)" strokeWidth="2.2" />
      <circle cx="14.6" cy="14.4" r="7.1" fill="var(--color-lime)" />
      <circle cx="14.6" cy="14.4" r="4.3" stroke="var(--color-forest)" strokeWidth="1.8" />
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-bold tracking-tight ${className}`}>
      Our<span className="text-leaf">Coin</span>
    </span>
  );
}

/** Assistant icon: the living face, drawn with currentColor so it fits the navigation. */
export function AssistantIcon({ className = "" }: { className?: string; strokeWidth?: number }) {
  return <AiFace variant="line" className={className} />;
}
