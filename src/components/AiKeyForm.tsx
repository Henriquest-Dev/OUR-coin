import { useState, type FormEvent } from "react";
import { Check, ExternalLink, Eye, EyeOff, KeyRound } from "lucide-react";
import { api, ApiError } from "../lib/api.ts";
import { useData } from "../lib/store.tsx";
import { Button } from "./ui.tsx";

/**
 * Lets the owner paste their OpenRouter key inside the app (no Netlify settings needed).
 * The key is checked with OpenRouter, encrypted by the server and never sent back to the browser.
 */
export function AiKeyForm({ compact = false }: { compact?: boolean }) {
  const { aiKey, refresh, toast } = useData();
  const [key, setKey] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [editing, setEditing] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await api.saveOpenRouterKey(key.trim());
      setKey("");
      setEditing(false);
      await refresh();
      toast("Assistente ligado ✓");
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.message : "Não foi possível guardar a chave.");
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!window.confirm("Remover a chave do OpenRouter desta conta? O assistente fica desligado.")) return;
    setBusy(true);
    try {
      await api.saveOpenRouterKey(null);
      await refresh();
      toast("Chave removida");
    } finally {
      setBusy(false);
    }
  };

  if (aiKey.source === "servidor") {
    return <p className="flex items-center gap-2 text-sm font-semibold text-leaf-dark"><Check className="size-4" /> Ligado pela configuração do site.</p>;
  }

  if (aiKey.source === "conta" && !editing) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex flex-1 items-center gap-2 font-semibold text-leaf-dark">
          <Check className="size-4" /> Ligado com a tua chave <code className="rounded bg-bg px-1.5 whitespace-nowrap text-ink">{aiKey.hint}</code>
        </span>
        <Button tone="white" small onClick={() => setEditing(true)} disabled={busy}>
          Trocar chave
        </Button>
        <Button tone="ghost" small onClick={remove} disabled={busy} className="!text-coral-dark">
          Remover
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={save} className={`grid gap-3 text-left ${compact ? "" : ""}`}>
      <ol className="space-y-1.5 text-sm text-muted">
        <li>
          1. Abre{" "}
          <a href="https://openrouter.ai/keys" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-leaf-dark underline">
            openrouter.ai/keys <ExternalLink className="size-3.5" />
          </a>{" "}
          e entra com a tua conta Google.
        </li>
        <li>2. Carrega em <b>Create API Key</b>, dá-lhe um nome (ex.: OurCoin) e copia a chave.</li>
        <li>3. Cola-a aqui em baixo. Os modelos usados são gratuitos.</li>
      </ol>
      <div className="relative">
        <KeyRound className="pointer-events-none absolute top-1/2 left-4 size-[1.05rem] -translate-y-1/2 text-muted" />
        <input
          type={show ? "text" : "password"}
          className="field pr-12 pl-11 font-mono text-sm"
          placeholder="sk-or-v1-…"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          aria-label="Chave do OpenRouter"
        />
        <button type="button" onClick={() => setShow((x) => !x)} className="absolute top-1/2 right-3 grid size-9 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-black/5" aria-label={show ? "Esconder chave" : "Mostrar chave"}>
          {show ? <EyeOff className="size-[1.05rem]" /> : <Eye className="size-[1.05rem]" />}
        </button>
      </div>
      {err && <p className="rounded-2xl bg-coral-soft px-4 py-3 text-sm font-semibold text-coral-dark">{err}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy || key.trim().length < 20}>
          {busy ? "A verificar…" : "Ligar assistente"}
        </Button>
        {editing && (
          <Button tone="white" onClick={() => setEditing(false)} disabled={busy}>
            Cancelar
          </Button>
        )}
      </div>
      <p className="text-xs text-muted">A chave é verificada, guardada cifrada no servidor e nunca é mostrada outra vez.</p>
    </form>
  );
}
