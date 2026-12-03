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

/**
 * Assistant icon — a speech bubble holding a coin: "ask about your money".
 * Same API as lucide icons (size via className, currentColor stroke).
 */
export function AssistantIcon({ className = "", strokeWidth = 2 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M4 6.5A3.5 3.5 0 0 1 7.5 3h9A3.5 3.5 0 0 1 20 6.5v6a3.5 3.5 0 0 1-3.5 3.5H11l-4.2 3.6c-.5.4-1.3.1-1.3-.6V16A3.5 3.5 0 0 1 4 12.5z" />
      <circle cx="12" cy="9.5" r="3.1" />
      <path d="M12 8.4v2.2" />
    </svg>
  );
}
