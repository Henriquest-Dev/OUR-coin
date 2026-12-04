import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, Check, History, MessageCircle, Mic, Phone, Plus, Send, Sun, Trash2, X } from "lucide-react";
import { AssistantIcon } from "../components/brand.tsx";
import { EXPENSE_CATEGORIES, PAYMENT_METHODS, type ExpenseCategory, type PaymentMethod } from "../../shared/types.ts";
import { formatDate, formatMT, today, waLink } from "../../shared/format.ts";
import { useData } from "../lib/store.tsx";
import { api, runAi, type ChatMeta } from "../lib/api.ts";
import { VoiceMode } from "../components/VoiceMode.tsx";
import { Button, IconBadge, LinkButton, Money, Sheet, StateIcon } from "../components/ui.tsx";
import { MAX_WORDS, wordCount } from "../../server/guard.ts";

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

const STORE_KEY = "ourcoin.chat.v1"; // conversation kept in the browser by older versions
const CURRENT_KEY = "ourcoin.chat.current";
const newId = () => crypto.randomUUID();
const titleOf = (msgs: Msg[]) => {
  const first = msgs.find((m) => m.role === "user");
  const t = !first ? "" : typeof first.content === "string" ? first.content : ((first.content.find((b) => b.type === "text") as { text?: string } | undefined)?.text ?? "");
  const one = t.replace(/\s+/g, " ").trim();
  return one.length > 48 ? `${one.slice(0, 46)}…` : one || "Conversa";
};
const ls = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string | null) => {
    try {
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {
      /* blocked */
    }
  },
};
const SUGGESTIONS = ["Quem está atrasado e quanto deve?", "Quanto lucrei este mês?", "Escreve lembretes para os clientes atrasados", "Quem devo cobrar primeiro hoje?", "Quanto entra esta semana?", "Recebi 500 MT da Ana em M-Pesa"];

function loadLegacy(): { msgs: Msg[]; tools: ToolState } | null {
  try {
    const v = JSON.parse(localStorage.getItem(STORE_KEY) ?? "") as { msgs: Msg[]; tools: ToolState };
    return v.msgs?.length ? v : null;
  } catch {
    return null;
  }
}

function dayGroup(iso: string): string {
  const d = new Date(iso);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const diff = (start.getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86_400_000;
  if (diff <= 0) return "Hoje";
  if (diff === 1) return "Ontem";
  if (diff < 7) return "Esta semana";
  if (diff < 31) return "Este mês";
  return "Mais antigas";
}

function HistorySheet({ open, onClose, current, onPick, onNew }: { open: boolean; onClose: () => void; current: string; onPick: (id: string) => void; onNew: () => void }) {
  const [list, setList] = useState<ChatMeta[] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!open) return;
    setErr("");
    api
      .chats()
      .then((r) => setList(r.chats))
      .catch((e) => setErr((e as Error).message));
  }, [open]);
  const remove = async (id: string) => {
    if (!window.confirm("Apagar esta conversa?")) return;
    setList((l) => l?.filter((c) => c.id !== id) ?? null);
    await api.deleteChat(id).catch(() => {});
    if (id === current) onNew();
  };
  const groups: [string, ChatMeta[]][] = [];
  for (const c of list ?? []) {
    const g = dayGroup(c.updatedAt);
    const last = groups.at(-1);
    if (last && last[0] === g) last[1].push(c);
    else groups.push([g, [c]]);
  }
  return (
    <Sheet open={open} onClose={onClose} title="Conversas">
      <Button block onClick={() => { onNew(); onClose(); }}>
        <Plus className="size-5" /> Nova conversa
      </Button>
      <div className="mt-4 space-y-4">
        {err && <p className="rounded-2xl bg-coral-soft p-3 text-sm font-semibold text-coral-dark">{err}</p>}
        {list === null && !err && <p className="py-6 text-center text-sm text-muted">A carregar…</p>}
        {list?.length === 0 && <p className="py-6 text-center text-sm text-muted">Ainda não há conversas guardadas.</p>}
        {groups.map(([g, items]) => (
          <div key={g}>
            <p className="mb-1.5 px-1 text-xs font-semibold tracking-wide text-muted uppercase">{g}</p>
            <ul className="overflow-hidden rounded-[20px] bg-bg">
              {items.map((c) => (
                <li key={c.id} className={`flex items-center gap-1 ${c.id === current ? "bg-lime-soft" : ""}`}>
                  <button type="button" className="min-w-0 flex-1 px-4 py-3 text-left" onClick={() => { onPick(c.id); onClose(); }}>
                    <span className="block truncate font-semibold">{c.title}</span>
                    <span className="block text-xs text-muted">
                      {new Date(c.updatedAt).toLocaleString("pt-PT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {Math.ceil(c.count / 2)} pergunta(s)
                    </span>
                  </button>
                  <button type="button" aria-label={`Apagar ${c.title}`} onClick={() => void remove(c.id)} className="mr-2 grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-white hover:text-coral-dark">
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Sheet>
  );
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
      <div className="max-w-[85%] rounded-[24px] rounded-br-md bg-forest px-4 py-3 font-medium text-white">{children}</div>
    </div>
  ) : (
    <div className="flex items-end gap-2">
      <IconBadge tone="dark" size={34}>
        <AssistantIcon />
      </IconBadge>
      <div className="card max-w-[88%] min-w-0 rounded-[24px] rounded-bl-md px-4 py-3">{children}</div>
    </div>
  );
}

export function Assistant() {
  const { db, pf, aiEnabled, voice, mutate } = useData();
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const [chatId, setChatId] = useState(() => ls.get(CURRENT_KEY) ?? newId());
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [tools, setTools] = useState<ToolState>({});
  const [loading, setLoading] = useState(true);
  const [history, setHistory] = useState(false);
  const [input, setInput] = useState("");
  const words = wordCount(input);
  const tooLong = words > MAX_WORDS;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  /** text of the reply while it is being written (streaming) */
  const [live, setLive] = useState<string | null>(null);
  /** follow the conversation down unless the user scrolled up to read */
  const stick = useRef(true);

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      stick.current = window.innerHeight + window.scrollY >= doc.scrollHeight - 140;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const toBottom = (smooth = true) => end.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "end" });

  // open the last conversation (or move the one kept in the browser by older versions to the account)
  useEffect(() => {
    let alive = true;
    (async () => {
      const legacy = loadLegacy();
      if (legacy) {
        const id = newId();
        await api.saveChat(id, { title: titleOf(legacy.msgs), messages: legacy.msgs, tools: legacy.tools ?? {} }).catch(() => {});
        ls.set(STORE_KEY, null);
        if (!alive) return;
        setChatId(id);
        setMsgs(legacy.msgs);
        setTools(legacy.tools ?? {});
      } else {
        const id = ls.get(CURRENT_KEY);
        if (id) {
          const r = await api.chat(id).catch(() => null);
          if (!alive) return;
          if (r) {
            setMsgs(r.chat.messages as Msg[]);
            setTools(r.chat.tools ?? {});
          }
        }
      }
      if (alive) {
        setLoading(false);
        window.setTimeout(() => toBottom(false), 50);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => ls.set(CURRENT_KEY, chatId), [chatId]);

  // save the conversation to the account (shortly after each change; not while a reply is being written)
  useEffect(() => {
    if (loading || busy || msgs.length === 0) return;
    const t = window.setTimeout(() => void api.saveChat(chatId, { title: titleOf(msgs), messages: msgs, tools }).catch(() => {}), 500);
    return () => window.clearTimeout(t);
  }, [msgs, tools, busy, loading, chatId]);

  useEffect(() => {
    if (stick.current) toBottom();
  }, [msgs, tools, busy]);

  const openChat = async (id: string) => {
    if (id === chatId || busy) return;
    setError(null);
    setLoading(true);
    try {
      const r = await api.chat(id);
      setChatId(id);
      setMsgs(r.chat.messages as Msg[]);
      setTools(r.chat.tools ?? {});
      window.setTimeout(() => toBottom(false), 50);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  // while the reply is being written, keep the newest line in view
  useEffect(() => {
    if (live !== null && stick.current) toBottom(false);
  }, [live]);

  /** Builds the next user turn: answers any pending tool calls first (the API requires it), then the text. */
  const nextTurn = (text: string): Msg[] => {
    const last = msgs.at(-1);
    const pending = last?.role === "assistant" && Array.isArray(last.content) ? (last.content.filter((b) => b.type === "tool_use") as { id: string }[]) : [];
    const results: Block[] = pending.map((t) => ({ type: "tool_result", tool_use_id: t.id, content: tools[t.id] ?? "O cartão foi mostrado ao dono, que ainda não agiu." }));
    return [...msgs, { role: "user", content: results.length ? [...results, { type: "text", text }] : text }];
  };

  const ask = async (text: string) => {
    if (busy || loading) return;
    if (wordCount(text) > MAX_WORDS) {
      setError(`A mensagem é demasiado longa. Escreve no máximo ${MAX_WORDS} palavras.`);
      return;
    }
    setError(null);
    const next = nextTurn(text);
    setMsgs(next);
    setInput("");
    setBusy(true);
    stick.current = true;
    try {
      setLive("");
      // the reply is written in the background (no time limit) and shown as it grows
      const r = await runAi<{ content: Block[] }>({ kind: "chat", messages: next }, (t) => setLive(t));
      setMsgs((m) => [...m, { role: "assistant", content: r.content as Block[] }]);
    } catch (e) {
      setError((e as Error).message);
      setMsgs(msgs); // roll back so the user can retry the same question
      setInput(text);
    } finally {
      setLive(null);
      setBusy(false);
    }
  };

  /** Voice turn: fast synchronous reply (no background job), shared with the chat history. */
  const askVoice = async (text: string): Promise<{ text: string; hasTools: boolean } | null> => {
    const next = nextTurn(text);
    setMsgs(next);
    try {
      const r = await api.voiceReply(next);
      const content = r.content as Block[];
      setMsgs((m) => [...m, { role: "assistant", content }]);
      const spoken = content
        .filter((b) => b.type === "text")
        .map((b) => (b as { text: string }).text)
        .join(" ");
      return { text: spoken || "Deixei uma proposta no ecrã.", hasTools: content.some((b) => b.type === "tool_use") };
    } catch (e) {
      setMsgs(next.slice(0, -1));
      setError((e as Error).message);
      return { text: (e as Error).message, hasTools: false };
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
    if (input.trim() && !tooLong) void ask(input.trim());
  };
  const reset = () => {
    if (busy) return;
    setChatId(newId());
    setMsgs([]);
    setTools({});
    setError(null);
    setInput("");
  };
  const mark = (id: string, outcome: string) => setTools((t) => ({ ...t, [id]: outcome }));

  function ToolCard({ block }: { block: Extract<Block, { type: "tool_use" }> }) {
    const state = tools[block.id];
    const i = block.input;
    if (block.name === "draft_whatsapp") {
      return (
        <div className="mt-3 rounded-[20px] bg-leaf-soft p-3">
          <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-leaf-dark">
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
        <div className="mt-3 rounded-[20px] bg-lime-soft p-3">
          <p className="text-xs font-semibold text-forest">Registar pagamento?</p>
          {loan && client ? (
            <p className="mt-1 font-bold">
              <Money cents={cents} className="font-bold" /> de {client.client.name} · {PAYMENT_METHODS[method]} · {formatDate(date)}
              {i.note ? ` · ${String(i.note)}` : ""}
            </p>
          ) : (
            <p className="mt-1 font-bold text-coral-dark">Não encontrei este empréstimo.</p>
          )}
          {state ? (
            <p className="mt-2 text-sm font-semibold text-muted">{state.startsWith("Confirmado") ? "✓ Registado" : state.startsWith("Descartado") ? "Descartado" : state}</p>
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
        <div className="mt-3 rounded-[20px] bg-coral-soft p-3">
          <p className="text-xs font-semibold text-coral-dark">Registar despesa?</p>
          <p className="mt-1 font-bold">
            <Money cents={cents} className="font-bold" /> · {EXPENSE_CATEGORIES[cat]} · {String(i.description)} · {formatDate(date)}
          </p>
          {state ? (
            <p className="mt-2 text-sm font-semibold text-muted">{state.startsWith("Confirmado") ? "✓ Registada" : "Descartada"}</p>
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
        <StateIcon kind="empty"><AssistantIcon /></StateIcon>
        <h1 className="text-2xl font-bold">Assistente indisponível de momento</h1>
        <p className="text-muted">Estamos a ligar o assistente. Volta daqui a pouco — o resto da app funciona normalmente.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col">
      {/* stays at the top while scrolling, so the call button is always one tap away */}
      <div className="sticky top-0 z-20 -mx-4 mb-4 flex items-center justify-between gap-2 bg-bg/95 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-3 backdrop-blur-md lg:-mx-8 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <IconBadge tone="dark" size={44}>
            <AssistantIcon />
          </IconBadge>
          <div className="min-w-0">
            <h1 className="text-xl leading-tight font-bold">Assistente</h1>
            <p className="truncate text-sm text-muted">{msgs.length ? titleOf(msgs) : "As tuas finanças, ao teu lado"}</p>
          </div>
        </div>
        <div className="flex shrink-0 gap-1.5">
          <button type="button" onClick={() => setHistory(true)} aria-label="Conversas anteriores" className="grid size-11 place-items-center rounded-full bg-white text-forest shadow-sm">
            <History className="size-5" />
          </button>
          {msgs.length > 0 && (
            <button type="button" onClick={reset} disabled={busy} aria-label="Nova conversa" className="grid size-11 place-items-center rounded-full bg-white text-forest shadow-sm disabled:opacity-50">
              <Plus className="size-5" />
            </button>
          )}
          {voice.tts && (
            <button type="button" onClick={() => setVoiceOpen(true)} aria-label="Chamada de voz com o assistente" className="flex h-11 items-center gap-2 rounded-full bg-forest px-4 font-semibold text-white">
              <Phone className="size-[1.1rem] text-lime" /> <span>Ligar</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 space-y-4 pb-4">
        {loading && <p className="py-10 text-center text-sm text-muted">A abrir a conversa…</p>}
        {!loading && msgs.length === 0 && voice.tts && (
          <button type="button" onClick={() => setVoiceOpen(true)} className="hero relative flex w-full items-center gap-4 overflow-hidden p-5 text-left transition active:scale-[0.99]">
            <span className="absolute -top-10 -right-6 size-40 rounded-full bg-lime/25 blur-3xl" aria-hidden />
            <span className="relative grid size-14 shrink-0 place-items-center rounded-full bg-lime text-forest">
              <span className="absolute inset-0 animate-ping rounded-full bg-lime/40 [animation-duration:2.4s]" />
              <Mic className="relative size-6" />
            </span>
            <span className="relative min-w-0 flex-1">
              <span className="block text-lg font-bold">Fala com o teu assistente</span>
              <span className="block text-sm text-white/70">Pergunta em voz alta e ouve a resposta, como numa chamada.</span>
            </span>
            <span className="relative flex items-end gap-1" aria-hidden>
              {[10, 18, 12, 22, 14].map((h, i) => (
                <span key={i} className="w-1 animate-pulse rounded-full bg-lime" style={{ height: h, animationDelay: `${i * 0.15}s` }} />
              ))}
            </span>
          </button>
        )}
        {!loading && msgs.length === 0 && (
          <div className="card flex flex-col items-center gap-4 p-6 text-center">
            <StateIcon kind="ai"><AssistantIcon /></StateIcon>
            <p className="text-lg font-bold">Olá{db.settings.ownerName ? `, ${db.settings.ownerName.split(" ")[0]}` : ""}! Em que posso ajudar?</p>
            <Button tone="grape" onClick={() => ask("Faz o resumo do dia de hoje para mim.")} disabled={busy}>
              <Sun className="size-4" /> Resumo do dia
            </Button>
            <div className="flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" onClick={() => ask(s)} className="rounded-full bg-[#f0eee8] px-3.5 py-2 text-sm font-semibold hover:bg-lime-soft">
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

        {busy && live && (
          <Bubble who="ai">
            <Rich text={live} />
            <span className="ml-0.5 inline-block h-4 w-[3px] translate-y-0.5 animate-pulse rounded-full bg-leaf" aria-hidden />
          </Bubble>
        )}
        {busy && !live && (
          <div className="flex items-end gap-2" aria-live="polite">
            <IconBadge tone="dark" size={34}>
              <AssistantIcon />
            </IconBadge>
            <div className="card flex gap-1.5 rounded-[24px] rounded-bl-md px-5 py-4">
              {[0, 1, 2].map((i) => (
                <motion.span key={i} className="size-2.5 rounded-full bg-forest" animate={{ y: [0, -6, 0] }} transition={{ repeat: Infinity, duration: 0.8, delay: i * 0.15 }} />
              ))}
              <span className="sr-only">A pensar…</span>
            </div>
          </div>
        )}
        {error && (
          <div className="flex items-center gap-3 rounded-2xl bg-coral-soft p-3 font-bold text-coral-dark">
            <AlertCircle className="size-5 shrink-0" /> {error}
          </div>
        )}
        <div ref={end} />
      </div>

      {words > MAX_WORDS * 0.8 && (
        <p className={`sticky bottom-[9.5rem] mb-1 self-end rounded-full px-3 py-1 text-xs font-semibold lg:bottom-20 ${tooLong ? "bg-coral-soft text-coral-dark" : "bg-white text-muted"}`}>
          {words}/{MAX_WORDS} palavras{tooLong ? " — encurta a mensagem" : ""}
        </p>
      )}
      <form onSubmit={submit} className="sticky bottom-28 flex gap-2 rounded-full bg-white p-2 shadow-[0_10px_30px_-12px_rgb(15_26_21/0.25)] lg:bottom-4">
        <input className="min-w-0 flex-1 rounded-full px-4 font-medium outline-none" placeholder="Escreve uma pergunta…" value={input} onChange={(e) => {
            setInput(e.target.value);
            stick.current = true;
          }}
          onFocus={() => {
            stick.current = true;
            // wait for the phone keyboard to open, then keep the latest messages visible
            window.setTimeout(() => toBottom(), 300);
          }}
          disabled={busy || loading}
          maxLength={1800}
          aria-label="Mensagem para o assistente"
        />
        {voice.tts && !input.trim() ? (
          <Button tone="sky" small onClick={() => setVoiceOpen(true)} aria-label="Conversa por voz">
            <Mic className="size-5" />
          </Button>
        ) : (
          <Button type="submit" tone="grape" small disabled={busy || !input.trim() || tooLong} aria-label="Enviar">
            <Send className="size-5" strokeWidth={3} />
          </Button>
        )}
      </form>
      <HistorySheet open={history} onClose={() => setHistory(false)} current={chatId} onPick={(id) => void openChat(id)} onNew={reset} />
      <AnimatePresence>
        {voiceOpen && <VoiceMode onClose={() => setVoiceOpen(false)} ask={askVoice} serverStt={voice.stt} onShowChat={() => setVoiceOpen(false)} />}
      </AnimatePresence>
    </div>
  );
}
