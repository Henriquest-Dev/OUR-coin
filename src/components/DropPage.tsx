import { useLayoutEffect, useRef, type ReactNode } from "react";
import { animate, useReducedMotion } from "motion/react";

/*
 * Page change as a drop: the new page spreads out like a drop of ink from where the person tapped,
 * with a soft wobble at the edge. Falls back to a plain fade when motion is reduced.
 */

let lastTap: { x: number; y: number; t: number } | null = null;
if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", (e) => (lastTap = { x: e.clientX, y: e.clientY, t: Date.now() }), { capture: true, passive: true });
}

/** A soft lime drop that lands where the person tapped and spreads out. */
function splash(x: number, y: number) {
  if (y < 0 || y > window.innerHeight) return;
  const d = document.createElement("span");
  d.setAttribute("aria-hidden", "true");
  d.style.cssText = `position:fixed;left:${x - 22}px;top:${y - 22}px;width:44px;height:44px;border-radius:50% 50% 50% 50% / 58% 58% 42% 42%;background:var(--color-lime);pointer-events:none;z-index:60;mix-blend-mode:multiply`;
  document.body.appendChild(d);
  void animate(d, { scale: [0.3, 1.1, 5], opacity: [0.55, 0.4, 0], borderRadius: ["50% 50% 50% 50% / 58% 58% 42% 42%", "46% 54% 52% 48%", "50%"] }, { duration: 0.6, ease: "easeOut" }).then(() => d.remove());
}

export function DropPage({ id, children }: { id: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce) {
      void animate(el, { opacity: [0, 1] }, { duration: 0.2 });
      return;
    }
    const r = el.getBoundingClientRect();
    // the page is scrolled back to the top right after this, so measure from the top of the page
    const top = r.top + window.scrollY;
    const tap = lastTap && Date.now() - lastTap.t < 1500 ? lastTap : { x: r.left + r.width / 2, y: top + 40 };
    const x = tap.x - r.left;
    const y = Math.max(0, tap.y - top);
    const h = Math.max(r.height, window.innerHeight);
    const R = Math.hypot(Math.max(x, r.width - x), Math.max(y, h - y)) + 60;
    const at = `at ${x}px ${y}px`;
    el.style.clipPath = `circle(0px ${at})`;
    const a = animate(
      el,
      { clipPath: [`circle(0px ${at})`, `circle(${R * 0.55}px ${at})`, `circle(${R}px ${at})`], opacity: [0.4, 1, 1] },
      { duration: 0.62, ease: [0.65, 0, 0.35, 1], times: [0, 0.55, 1] },
    );
    // clear the clip when done (the last frame would otherwise keep clipping long pages)
    const clear = window.setTimeout(() => {
      a.stop();
      el.style.clipPath = "";
    }, 680);
    splash(tap.x, tap.y - window.scrollY);
    return () => {
      window.clearTimeout(clear);
      a.stop();
      el.style.clipPath = "";
    };
  }, [id, reduce]);
  return (
    <div ref={ref} className="page-in">
      {children}
    </div>
  );
}
