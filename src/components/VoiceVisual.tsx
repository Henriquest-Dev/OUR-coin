import { useEffect, useRef, type MutableRefObject } from "react";

export type VisualPhase = "idle" | "listening" | "thinking" | "speaking";

/**
 * Call screen visual: soft blurred aurora blobs that breathe, plus layered sine waves whose
 * amplitude follows the live voice level (mic while listening, assistant audio while speaking).
 * Driven by requestAnimationFrame + refs, so React doesn't re-render 60 times a second.
 */
export function VoiceVisual({ levelRef, phase }: { levelRef: MutableRefObject<number>; phase: VisualPhase }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const blobs = useRef<(HTMLSpanElement | null)[]>([]);
  const core = useRef<HTMLSpanElement>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let smooth = 0;
    let t0 = performance.now();
    const cv = canvas.current!;
    const ctx = cv.getContext("2d")!;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = cv.clientWidth * dpr;
      cv.height = cv.clientHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const WAVES = [
      { color: "rgba(196,240,106,0.95)", width: 3, speed: 1.6, freq: 1.6, amp: 1 },
      { color: "rgba(120,220,170,0.55)", width: 2.5, speed: -1.1, freq: 2.3, amp: 0.75 },
      { color: "rgba(255,255,255,0.35)", width: 2, speed: 0.8, freq: 3.1, amp: 0.55 },
      { color: "rgba(80,190,140,0.45)", width: 4, speed: -0.6, freq: 1.1, amp: 0.6 },
    ];

    const frame = (now: number) => {
      const t = (now - t0) / 1000;
      const p = phaseRef.current;
      // target level per phase: live level while listening/speaking, a slow breath otherwise
      const live = Math.max(0, Math.min(1, levelRef.current));
      const target =
        p === "speaking" || p === "listening" ? 0.12 + live * 0.88 : p === "thinking" ? 0.18 + 0.1 * Math.sin(t * 3) : 0.06 + 0.04 * Math.sin(t * 1.2);
      smooth += (target - smooth) * (target > smooth ? 0.35 : 0.08);
      // listening level decays between recognition events
      if (p === "listening") levelRef.current *= 0.94;

      // aurora blobs
      blobs.current.forEach((b, i) => {
        if (!b) return;
        const a = t * (0.25 + i * 0.07) + i * 2.1;
        const r = 40 + i * 12;
        const s = 1 + smooth * (0.35 + i * 0.08);
        b.style.transform = `translate(${Math.cos(a) * r}px, ${Math.sin(a * 1.3) * r}px) scale(${s})`;
        b.style.opacity = String(0.45 + smooth * 0.45);
      });
      if (core.current) core.current.style.transform = `scale(${1 + smooth * 0.18})`;

      // waves
      const w = cv.clientWidth;
      const h = cv.clientHeight;
      ctx.clearRect(0, 0, w, h);
      const mid = h / 2;
      const maxAmp = h * 0.32;
      for (const wave of WAVES) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 4) {
          const u = x / w;
          const envelope = Math.sin(Math.PI * u) ** 2; // taper at the edges
          const y = mid + Math.sin(u * Math.PI * 2 * wave.freq + t * wave.speed * 3) * maxAmp * smooth * wave.amp * envelope;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = wave.color;
        ctx.lineWidth = wave.width;
        ctx.lineCap = "round";
        ctx.shadowColor = "rgba(196,240,106,0.6)";
        ctx.shadowBlur = 12;
        ctx.stroke();
      }

      if (!reduce) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      t0 = 0;
    };
  }, [levelRef]);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {/* aurora */}
      <div className="absolute top-1/2 left-1/2 size-[34rem] -translate-x-1/2 -translate-y-[58%]">
        {[
          "bg-[radial-gradient(circle,rgba(196,240,106,0.75),transparent_65%)] left-[18%] top-[20%] size-64",
          "bg-[radial-gradient(circle,rgba(46,180,120,0.8),transparent_65%)] left-[42%] top-[30%] size-72",
          "bg-[radial-gradient(circle,rgba(20,140,160,0.6),transparent_65%)] left-[25%] top-[42%] size-72",
          "bg-[radial-gradient(circle,rgba(255,255,255,0.25),transparent_60%)] left-[35%] top-[25%] size-56",
        ].map((cls, i) => (
          <span key={i} ref={(el) => void (blobs.current[i] = el)} className={`absolute rounded-full blur-3xl will-change-transform ${cls}`} />
        ))}
        <span ref={core} className="absolute top-1/2 left-1/2 size-40 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(196,240,106,0.55),transparent_70%)] blur-2xl will-change-transform" />
      </div>
      {/* waves */}
      <canvas ref={canvas} className="absolute inset-x-0 top-[34%] h-48 w-full" />
    </div>
  );
}
