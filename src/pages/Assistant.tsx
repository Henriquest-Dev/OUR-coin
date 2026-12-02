import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { motion } from "motion/react";
import { Check, MessageCircle, RotateCcw, Send, Sparkles, X } from "lucide-react";
import { EXPENSE_CATEGORIES, PAYMENT_METHODS, type ExpenseCategory, type PaymentMethod } from "../../shared/types.ts";
import { formatDate, formatMT, today, waLink } from "../../shared/format.ts";
import { useData } from "../lib/store.tsx";
import { runAi } from "../lib/api.ts";
import { Button, LinkButton, Money } from "../components/ui.tsx";
import { Mascot } from "../components/Mascot.tsx";

/* Minimal local copies of the Messages API shapes the UI needs. */
type Block =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> }
  | { type: "tool_result"; tool_use_id: string; content: string }
  | { type: string; [k: string]: unknown };
interface Msg {
  role: "user" | "assistant";
  content: string | Block[];
}
type ToolState = Record<string, string>; // tool_use id → outcome shown to the model on the next turn

const STORE_KEY = "caderno.chat.v1";
const SUGGESTIONS = ["Quem está atrasado e quanto deve?", "Quanto lucrei este mês?", "Escreve lembretes para os clientes atrasados", "Quem devo cobrar primeiro hoje?", "Quanto entra esta semana?", "Recebi 500 MT da Ana em M-Pesa"];

function load(): { msgs: Msg[]; tools: ToolState } {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) ?? "") as { msgs: Msg[]; tools: ToolState };
  } catch {
    return { msgs: [], tools: {} };
  }
}

/** Tiny formatter for the assistant's text: **bold**, *bold*, bullets and line breaks. */
function Rich({ text }: { text: string }) {
  return (
    <div className="space-y-1.5">
      {text.split(/\n{2,}/).map((para, i) => (
        <p key={i} className="whitespace-pre-wrap">
          {para.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g).map((part, j) =>
            /^\*\*.+\*\*$/.test(part) ? <strong key={j}>{part.slice(2, -2)}</strong> : /^\*.+\*$/.test(part) ? <strong key={j}>{part.slice(1, -1)}</strong> : part,
          )}
        </p>
      ))}
    </div>
  );
}

function Bubble({ who, children }: { who: "user" | "ai"; children: ReactNode }) {
  return who === "user" ? (
    <div className="flex justify-end">
      <div className="max-w-[85%] rounded-3xl rounded-br-lg border-b-4 border-sky-dark bg-sky px-4 py-3 font-bold text-white">{children}</div>
    </div>
  ) : (
    <div className="flex items-end gap-2">
      <Mascot size={40} className="shrink-0" />
      <div className="max-w-[88%] min-w-0 rounded-3xl rounded-bl-lg border-2 border-b-4 border-line bg-white px-4 py-3 font-semibold">{children}</div>
    </div>
  );
}

export function Assistant() {
  const { db, pf, aiEnabled, mutate } = useData();
  const [params, setParams] = useSearchParams();
  const initial = useRef(load());
  const [msgs, setMsgs] = useState<Msg[]>(initial.current.msgs ?? []);
  const [tools, setTools] = useState<ToolState>(initial.current.tools ?? {});
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ msgs, tools }));
    } catch {
      /* storage full or blocked: conversation simply isn't kept */
    }
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs, tools, busy]);

  const ask = async (text: string) => {
    if (busy) return;
    setError(null);
    // answer any pending tool calls from the last assistant turn first (required by the API)
    const last = msgs.at(-1);
    const pending = last?.role === "assistant" && Array.isArray(last.content) ? (last.content.filter((b) => b.type === "tool_use") as { id: string }[]) : [];
    const results: Block[] = pending.map((t) => ({ type: "tool_result", tool_use_id: t.id, content: tools[t.id] ?? "O cartão foi mostrado ao dono, que ainda não agiu." }));
    const userMsg: Msg = { role: "user", content: results.length ? [...results, { type: "text", text }] : text };
    const next = [...msgs, userMsg];
    setMsgs(next);
    setInput("");
    setBusy(true);
    try {
      // the full assistant content (incl. thinking blocks) is kept verbatim: history stays append-only
      const r = await runAi<{ content: Block[] }>({ kind: "chat", messages: next });
      setMsgs((m) => [...m, { role: "assistant", content: r.content }]);
    } catch (e) {
      setError((e as Error).message);
      setMsgs(msgs); // roll back so the user can retry the same question
      setInput(text);
    } finally {
      setBusy(false);
    }
  };

  // "?resumo=1" from the home screen → run the AI daily briefing once
  useEffect(() => {
    if (params.get("resumo") && aiEnabled) {
      setParams({}, { replace: true });
      void ask("Faz o resumo do dia de hoje para mim.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (input.trim()) void ask(input.trim());
  };
  const reset = () => {
    if (msgs.length && !window.confirm("Começar uma conversa nova?")) return;
    setMsgs([]);
    setTools({});
    setError(null);
  };
  const mark = (id: string, outcome: string) => setTools((t) => ({ ...t, [id]: outcome }));

  function ToolCard({ block }: { block: Extract<Block, { type: "tool_use" }> }) {
    const state = tools[block.id];
    const i = block.input;
    if (block.name === "draft_whatsapp") {
      return (
        <div className="mt-3 rounded-2xl border-2 border-leaf/40 bg-leaf-soft p-3">
          <p className="mb-1 flex items-center gap-1.5 text-xs font-extrabold text-leaf-dark uppercase">
            <MessageCircle className="size-4" /> WhatsApp para {String(i.recipient_name)}
          </p>
          <p className="max-h-52 overflow-y-auto rounded-xl bg-white p-3 text-sm font-semibold whitespace-pre-wrap">{String(i.message)}</p>
          <div className="mt-2" onClickCapture={() => mark(block.id, "O dono abriu a mensagem no WhatsApp.")}>
            <LinkButton href={waLink(String(i.phone), String(i.message))} small block>
              <Send className="size-4" strokeWidth={3} /> {state ? "Abrir outra vez" : "Abrir no WhatsApp"}
            </LinkButton>
          </div>
        </div>
      );
    }
    if (block.name === "propose_payment") {
      const loan = pf.loanById.get(String(i.loan_id));
      const client = loan ? pf.clientById.get(loan.loan.clientId) : undefined;
      const cents = Math.round(Number(i.amount_mt) * 100);
      const method = (Object.keys(PAYMENT_METHODS).includes(String(i.method)) ? i.method : "dinheiro") as PaymentMethod;
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(i.date)) && String(i.date) <= today() ? String(i.date) : today();
      return (
        <div className="mt-3 rounded-2xl border-2 border-sky/40 bg-sky-soft p-3">
          <p className="text-xs font-extrabold text-sky-dark uppercase">Registar pagamento?</p>
          {loan && client ? (
            <p className="mt-1 font-bold">
              <Money cents={cents} className="font-black" /> de {client.client.name} · {PAYMENT_METHODS[method]} · {formatDate(date)}
              {i.note ? ` · ${String(i.note)}` : ""}
            </p>
          ) : (
            <p className="mt-1 font-bold text-coral-dark">Não encontrei este empréstimo.</p>
          )}
          {state ? (
            <p className="mt-2 text-sm font-extrabold text-muted">{state.startsWith("Confirmado") ? "✓ Registado" : state.startsWith("Descartado") ? "Descartado" : state}</p>
          ) : (
            loan && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Button
                  small
                  onClick={() =>
                    mutate("payment.create", { loanId: loan.loan.id, amount: cents, method, date, note: String(i.note ?? "") }, "Pagamento registado ✓")
                      .then(() => mark(block.id, `Confirmado: pagamento de ${formatMT(cents)} registado.`))
                      .catch((e) => mark(block.id, `Erro ao registar: ${(e as Error).message}`))
                  }
                >
                  <Check className="size-4" strokeWidth={3} /> Confirmar
                </Button>
                <Button small tone="white" onClick={() => mark(block.id, "Descartado pelo dono.")}>
                  <X className="size-4" strokeWidth={3} /> Descartar
                </Button>
              </div>
            )
          )}
        </div>
      );
    }
    if (block.name === "propose_expense") {
      const cents = Math.round(Number(i.amount_mt) * 100);
      const cat = (String(i.category) in EXPENSE_CATEGORIES ? i.category : "outros") as ExpenseCategory;
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(i.date)) ? String(i.date) : today();
      return (
        <div className="mt-3 rounded-2xl border-2 border-coral/40 bg-coral-soft p-3">
          <p className="text-xs font-extrabold text-coral-dark uppercase">Registar despesa?</p>
          <p className="mt-1 font-bold">
            <Money cents={cents} className="font-black" /> · {EXPENSE_CATEGORIES[cat]} · {String(i.description)} · {formatDate(date)}
          </p>
          {state ? (
            <p className="mt-2 text-sm font-extrabold text-muted">{state.startsWith("Confirmado") ? "✓ Registada" : "Descartada"}</p>
          ) : (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Button
                small
                tone="coral"
                onClick={() =>
                  mutate("expense.upsert", { amount: cents, category: cat, description: String(i.description) || EXPENSE_CATEGORIES[cat], date }, "Despesa registada ✓")
                    .then(() => mark(block.id, "Confirmado: despesa registada."))
                    .catch((e) => mark(block.id, `Erro ao registar: ${(e as Error).message}`))
                }
              >
                <Check className="size-4" strokeWidth={3} /> Confirmar
              </Button>
              <Button small tone="white" onClick={() => mark(block.id, "Descartado pelo dono.")}>
                <X className="size-4" strokeWidth={3} /> Descartar
              </Button>
            </div>
          )}
        </div>
      );
    }
    return null;
  }

  if (!aiEnabled) {
    return (
      <div className="card mx-auto flex max-w-lg flex-col items-center gap-3 p-8 text-center">
        <Mascot mood="dormir" size={120} />
        <h1 className="text-2xl font-black">O assistente está a dormir</h1>
        <p className="font-bold text-muted">
          Para o ligar, adiciona a variável <code className="rounded bg-bg px-1">ANTHROPIC_API_KEY</code> no Netlify (Site configuration → Environment variables) e faz um novo deploy.
        </p>
        <p className="text-sm font-bold text-muted">Enquanto isso, o resumo do dia sem IA continua disponível no Início.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-12 place-items-center rounded-2xl border-b-4 border-grape-dark bg-grape text-white">
            <Sparkles strokeWidth={2.5} />
          </span>
          <div>
            <h1 className="text-2xl leading-tight font-black">Assistente</h1>
            <p className="text-sm font-bold text-muted">Pergunta qualquer coisa sobre o teu negócio</p>
          </div>
        </div>
        {msgs.length > 0 && (
          <Button tone="white" small onClick={reset}>
            <RotateCcw className="size-4" /> Nova
          </Button>
        )}
      </div>

      <div className="flex-1 space-y-4 pb-4">
        {msgs.length === 0 && (
          <div className="card flex flex-col items-center gap-4 p-6 text-center">
            <Mascot mood="feliz" size={110} />
            <p className="text-lg font-black">Olá{db.settings.ownerName ? `, ${db.settings.ownerName.split(" ")[0]}` : ""}! Em que posso ajudar?</p>
            <Button tone="grape" onClick={() => ask("Faz o resumo do dia de hoje para mim.")} disabled={busy}>
              <Sparkles className="size-4" strokeWidth={3} /> Resumo do dia
            </Button>
            <div className="flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" onClick={() => ask(s)} className="rounded-2xl border-2 border-b-4 border-line bg-white px-3 py-2 text-sm font-bold hover:border-grape/40 hover:bg-grape-soft">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {msgs.map((m, idx) => {
          if (m.role === "user") {
            const text = typeof m.content === "string" ? m.content : (m.content.find((b) => b.type === "text") as { text?: string } | undefined)?.text;
            return text ? (
              <Bubble key={idx} who="user">
                {text}
              </Bubble>
            ) : null;
          }
          const blocks = Array.isArray(m.content) ? m.content : [{ type: "text", text: m.content }];
          const texts = blocks.filter((b) => b.type === "text") as { text: string }[];
          const uses = blocks.filter((b) => b.type === "tool_use") as Extract<Block, { type: "tool_use" }>[];
          if (!texts.length && !uses.length) return null;
          return (
            <motion.div key={idx} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <Bubble who="ai">
                {texts.map((t, j) => (
                  <Rich key={j} text={t.text} />
                ))}
                {uses.map((u) => (
                  <ToolCard key={u.id} block={u} />
                ))}
              </Bubble>
            </motion.div>
          );
        })}

        {busy && (
          <div className="flex items-end gap-2" aria-live="polite">
            <Mascot mood="pensativo" size={40} />
            <div className="flex gap-1.5 rounded-3xl rounded-bl-lg border-2 border-b-4 border-line bg-white px-5 py-4">
              {[0, 1, 2].map((i) => (
                <motion.span key={i} className="size-2.5 rounded-full bg-grape" animate={{ y: [0, -6, 0] }} transition={{ repeat: Infinity, duration: 0.8, delay: i * 0.15 }} />
              ))}
              <span className="sr-only">A pensar…</span>
            </div>
          </div>
        )}
        {error && (
          <div className="flex items-center gap-3 rounded-2xl bg-coral-soft p-3 font-bold text-coral-dark">
            <Mascot mood="preocupado" size={44} /> {error}
          </div>
        )}
        <div ref={end} />
      </div>

      <form onSubmit={submit} className="sticky bottom-24 flex gap-2 rounded-3xl border-2 border-b-4 border-line bg-white p-2 lg:bottom-4">
        <input className="min-w-0 flex-1 rounded-2xl px-3 font-bold outline-none" placeholder="Escreve uma pergunta…" value={input} onChange={(e) => setInput(e.target.value)} disabled={busy} aria-label="Mensagem para o assistente" />
        <Button type="submit" tone="grape" small disabled={busy || !input.trim()} aria-label="Enviar">
          <Send className="size-5" strokeWidth={3} />
        </Button>
      </form>
    </div>
  );
}
