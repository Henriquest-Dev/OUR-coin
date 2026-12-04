import { useState } from "react";
import { Download, Share, SquarePlus, X } from "lucide-react";
import { useInstall } from "../lib/pwa.ts";
import { BrandMark } from "./brand.tsx";
import { Button } from "./ui.tsx";

const DISMISS = "ourcoin.install-dismissed";

/** "Install the app" card: one tap where the browser allows it, steps on iPhone, nothing once installed. */
export function InstallCard({ compact, dismissible }: { compact?: boolean; dismissible?: boolean }) {
  const { state, install } = useInstall();
  const [hidden, setHidden] = useState(() => {
    try {
      return dismissible && localStorage.getItem(DISMISS) === "1";
    } catch {
      return false;
    }
  });
  const [steps, setSteps] = useState(false);
  if (state === "instalado" || hidden || (compact && state === "manual")) return null;
  const close = () => {
    try {
      localStorage.setItem(DISMISS, "1");
    } catch {
      /* private mode */
    }
    setHidden(true);
  };
  return (
    <section className="card relative flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
      <div className="flex min-w-[min(100%,16rem)] flex-1 items-center gap-4 pr-6">
        <BrandMark size={44} />
        <div className="min-w-0">
          <p className="font-semibold">Instalar o OurCoin no telemóvel</p>
          <p className="text-sm text-muted">Abre como uma app, no ecrã principal, e funciona mesmo com a rede fraca.</p>
        </div>
      </div>
      {state === "pronto" && (
        <Button small onClick={() => void install()}>
          <Download className="size-4" /> Instalar
        </Button>
      )}
      {state !== "pronto" && (
        <Button small tone="white" onClick={() => setSteps((x) => !x)} aria-expanded={steps}>
          Como instalar
        </Button>
      )}
      {dismissible && (
        <button type="button" aria-label="Fechar" onClick={close} className="absolute top-2 right-2 grid size-8 place-items-center rounded-full text-muted hover:bg-bg">
          <X className="size-4" />
        </button>
      )}
      {steps && (
        <ol className="grid w-full gap-2 rounded-2xl bg-bg p-3 text-sm">
          {state === "ios" ? (
            <>
              <li className="flex items-center gap-2">
                <span className="font-bold">1.</span> No Safari, toque em <Share className="inline size-4" /> <b>Partilhar</b>
              </li>
              <li className="flex items-center gap-2">
                <span className="font-bold">2.</span> Escolha <SquarePlus className="inline size-4" /> <b>Adicionar ao ecrã principal</b>
              </li>
              <li className="flex items-center gap-2">
                <span className="font-bold">3.</span> Toque em <b>Adicionar</b>
              </li>
            </>
          ) : (
            <>
              <li>
                <span className="font-bold">1.</span> Abra o menu do navegador (⋮ no canto)
              </li>
              <li>
                <span className="font-bold">2.</span> Escolha <b>Instalar aplicação</b> ou <b>Adicionar ao ecrã principal</b>
              </li>
            </>
          )}
        </ol>
      )}
    </section>
  );
}
