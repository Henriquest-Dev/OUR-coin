/* Locks the app behind the PIN chosen on this phone (Definições → Bloquear com PIN). */
import { useEffect, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { pinLock } from "../lib/prefs.ts";
import { BrandMark, logout } from "./Layout.tsx";
import { Delete } from "./fa.tsx";

export function PinGate({ children }: { children: ReactNode }) {
  const [locked, setLocked] = useState(() => pinLock.on() && !pinLock.unlocked());
  useEffect(() => {
    // the clock runs while the app is in use; 5 minutes away and it asks again
    const seen = () => {
      if (document.visibilityState === "hidden") pinLock.touch();
      else if (pinLock.on() && !pinLock.unlocked()) setLocked(true);
    };
    const iv = window.setInterval(() => document.visibilityState === "visible" && pinLock.touch(), 30_000);
    document.addEventListener("visibilitychange", seen);
    return () => {
      document.removeEventListener("visibilitychange", seen);
      window.clearInterval(iv);
    };
  }, []);
  if (!locked) return <>{children}</>;
  return <PinPad onOk={() => setLocked(false)} />;
}

function PinPad({ onOk }: { onOk: () => void }) {
  const [pin, setPin] = useState("");
  const [wrong, setWrong] = useState(0);
  const press = (d: string) => {
    if (pin.length >= 4) return;
    const next = pin + d;
    setPin(next);
    if (next.length === 4)
      void pinLock.check(next).then((ok) => {
        if (ok) {
          pinLock.unlock();
          onOk();
        } else {
          setWrong((w) => w + 1);
          window.setTimeout(() => setPin(""), 350);
        }
      });
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") setPin((p) => p.slice(0, -1));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return (
    <div className="grid min-h-dvh place-items-center bg-forest p-6 text-white">
      <div className="flex w-full max-w-xs flex-col items-center">
        <BrandMark size={56} />
        <p className="mt-4 text-lg font-bold">Escreve o teu PIN</p>
        <motion.div key={wrong} animate={wrong ? { x: [0, -10, 10, -6, 6, 0] } : {}} transition={{ duration: 0.35 }} className="my-6 flex gap-4" aria-label={`${pin.length} de 4 números`}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`size-4 rounded-full ${i < pin.length ? "bg-lime" : "bg-white/25"}`} />
          ))}
        </motion.div>
        {wrong > 0 && <p className="-mt-3 mb-3 text-sm font-semibold text-coral">PIN errado. Tenta outra vez.</p>}
        <div className="grid w-full grid-cols-3 gap-3">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"].map((k) =>
            k === "" ? (
              <span key="blank" />
            ) : (
              <button
                key={k}
                type="button"
                aria-label={k === "del" ? "Apagar" : k}
                onClick={() => (k === "del" ? setPin((p) => p.slice(0, -1)) : press(k))}
                className="grid h-16 place-items-center rounded-full bg-white/10 text-2xl font-bold transition active:scale-95 active:bg-white/20"
              >
                {k === "del" ? <Delete className="size-6" /> : k}
              </button>
            ),
          )}
        </div>
        <button
          type="button"
          onClick={() =>
            void pinLock.set(null).then(() => {
              pinLock.unlock();
              logout();
            })
          }
          className="mt-6 text-sm font-semibold text-white/70 underline">
          Esqueci o PIN: entrar com email e palavra-passe
        </button>
      </div>
    </div>
  );
}
