import { Fragment, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { quickParse } from "../../shared/quickParse.ts";
import { useQuick } from "../components/forms.tsx";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, ArrowUp, BarChart3, Banknote, Bus, CalendarClock, Check, Copy, HandCoins, History, MessageCircle, Mic, Phone, Plus, RotateCcw, Send, Square, Sun, Tags, Trash2, X } from "../components/fa.tsx";
import { AiAvatar, AiFace } from "../components/AiFace.tsx";
import { EXPENSE_CATEGORIES, PAYMENT_METHODS, type ExpenseCategory, type PaymentMethod } from "../../shared/types.ts";
import { formatDate, formatMT, today, waLink } from "../../shared/format.ts";
import { useData } from "../lib/store.tsx";
import { needsThinking } from "../../shared/speed.ts";
import { api, pendingAi, runAi, waitAi, type ChatMeta, type PendingAi } from "../lib/api.ts";
import { VoiceMode } from "../components/VoiceMode.tsx";
import { Button, LinkButton, Money, Sheet } from "../components/ui.tsx";
import { MAX_WORDS, wordCount } from "../../server/guard.ts";
import { PERSONAL_TOOLS, PersonalToolCard } from "../components/aiCards.tsx";
import { DEBT_TOOLS, DebtToolCard } from "../components/debtAiCard.tsx";
import { useDictation } from "../lib/dictation.ts";
import { ask } from "../components/Confirm.tsx";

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
/** shortcuts on the empty chat: a tap sends the example */
const SHORTCUTS = [
  { icon: Bus, title: "Registar gasto", ask: "Gastei 150 MT de chapa hoje", tint: "bg-sun-soft text-sun-dark" },
  { icon: BarChart3, title: "Gastos do mês", ask: "Quanto gastei este mês e em quê?", tint: "bg-leaf-soft text-leaf-dark" },
  { icon: CalendarClock, title: "Contas por pagar", ask: "Que contas fixas faltam pagar?", tint: "bg-coral-soft text-coral-dark" },
  { icon: HandCoins, title: "Quem me deve", ask: "Quem está atrasado nos empréstimos?", tint: "bg-lime-soft text-forest" },
  { icon: Tags, title: "Criar categorias", ask: "Cria campos de despesa para a minha casa", tint: "bg-[#ece8fb] text-[#4b3aa8]" },
  { icon: Banknote, title: "Definir salário", ask: "O meu salário é 25 000 MT e entra no dia 25", tint: "bg-[#e3eef9] text-[#1d5c96]" },
];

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
    if (!(await ask({ title: "Apagar esta conversa?", danger: true, ok: "Apagar" }))) return;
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

/** Inline formatting: **bold**, *bold*, `code`. */
function inline(text: string, key = 0): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g).map((part, j) =>
    /^\*\*.+\*\*$/.test(part) ? (
      <strong key={`${key}-${j}`}>{part.slice(2, -2)}</strong>
    ) : /^\*.+\*$/.test(part) ? (
      <strong key={`${key}-${j}`}>{part.slice(1, -1)}</strong>
    ) : /^`.+`$/.test(part) ? (
      <code key={`${key}-${j}`} className="rounded bg-[#f0eee8] px-1 text-[0.9em]">
        {part.slice(1, -1)}
      </code>
    ) : (
      part
    ),
  );
}

/** Small markdown reader for the assistant's replies: headings, lists, numbered lists, paragraphs. */
function Rich({ text }: { text: string }) {
  const lines = text.replace(/\r/g, "").split("\n");
  const out: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let para: string[] = [];
  const flushPara = () => {
    if (para.length) out.push(<p key={out.length}>{para.flatMap((l, i) => (i ? [<br key={`b${i}`} />, ...inline(l, i)] : inline(l, i)))}</p>);
    para = [];
  };
  const flushList = () => {
    if (!list) return;
    const Tag = list.ordered ? "ol" : "ul";
    out.push(
      <Tag key={out.length} className={`space-y-1 pl-5 ${list.ordered ? "list-decimal" : "list-disc"} marker:text-muted`}>
        {list.items.map((it, i) => (
          <li key={i} className="pl-0.5">
            {inline(it, i)}
          </li>
        ))}
      </Tag>,
    );
    list = null;
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    const ul = /^\s*[-*•]\s+(.*)$/.exec(line);
    const ol = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (!line.trim()) {
      flushPara();
      flushList();
    } else if (h) {
      flushPara();
      flushList();
      out.push(
        <p key={out.length} className={`font-bold ${h[1].length <= 2 ? "text-[1.05rem]" : ""} pt-1`}>
          {inline(h[2].replace(/\*\*/g, ""))}
        </p>,
      );
    } else if (ul || ol) {
      flushPara();
      const ordered = !!ol;
      if (list && list.ordered !== ordered) flushList();
      list ??= { ordered, items: [] };
      list.items.push((ul ?? ol)![1]);
    } else if (/^-{3,}$/.test(line.trim())) {
      flushPara();
      flushList();
      out.push(<hr key={out.length} className="border-line" />);
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara();
  flushList();
  return <div className="space-y-2.5 leading-relaxed break-words">{out}</div>;
}

function UserBubble({ children }: { children: ReactNode }) {
  return (
    <motion.div className="flex justify-end" initial={{ opacity: 0, y: 12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 420, damping: 30 }} style={{ originX: 1, originY: 1 }}>
      <div className="max-w-[85%] rounded-[24px] rounded-br-lg bg-forest px-4 py-2.5 font-medium whitespace-pre-wrap text-white">{children}</div>
    </motion.div>
  );
}

/** The assistant's message: a white chat bubble next to its face; cards it made sit under the bubble. */
function AiRow({ children, cards, actions, still }: { children?: ReactNode; cards?: ReactNode; actions?: ReactNode; still?: boolean }) {
  return (
    <motion.div className="flex items-end gap-2" initial={{ opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 380, damping: 30 }} style={{ originX: 0, originY: 1 }}>
      <span className={`mb-0.5 shrink-0 transition-opacity ${still ? "opacity-50" : ""}`}>
        <AiAvatar size={28} still={still} />
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        {children && (
          <div className="w-fit max-w-full rounded-[22px] rounded-bl-md bg-white px-4 py-3 text-[1rem] leading-relaxed shadow-[0_1px_2px_rgb(15_26_21/0.06)]">
            {children}
            {actions && <div className="-mr-2 -mb-1.5 flex justify-end gap-0.5 pt-1">{actions}</div>}
          </div>
        )}
        {cards}
      </div>
    </motion.div>
  );
}

function MiniAction({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="grid size-8 place-items-center rounded-full text-muted/80 transition hover:bg-bg hover:text-ink [&>svg]:size-3.5">
      {children}
    </button>
  );
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <MiniAction
      label="Copiar resposta"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          window.setTimeout(() => setDone(false), 1500);
        });
      }}
    >
      {done ? <Check className="text-leaf" /> : <Copy />}
    </MiniAction>
  );
}

const STEPS = ["A pensar…", "A ver as tuas carteiras…", "A fazer as contas…", "Quase pronto…"];

/** What the assistant is doing right now, with time passed and a stop button. */
function Working({ live, started, onStop }: { live: string | null; started: number; onStop: () => void }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);
  const secs = Math.max(0, Math.floor((now - started) / 1000));
  const step = live ? "A escrever…" : STEPS[Math.min(STEPS.length - 1, Math.floor(secs / 3))];
  return (
    <div className="flex items-end gap-2" aria-live="polite">
      <span className="mb-0.5 shrink-0">
        <AiAvatar size={28} mood={live ? "talking" : "thinking"} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="w-fit max-w-full rounded-[22px] rounded-bl-md bg-white px-4 py-3 shadow-[0_1px_2px_rgb(15_26_21/0.06)]">
        {live ? (
          <div className="text-[1.02rem] leading-relaxed">
            <Rich text={live} />
            <motion.span className="ml-0.5 inline-block size-2.5 translate-y-[-1px] rounded-full bg-leaf" animate={{ scale: [1, 0.6, 1], opacity: [1, 0.5, 1] }} transition={{ repeat: Infinity, duration: 0.9 }} aria-hidden />
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.p
              key={step}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="shimmer w-fit text-[0.95rem] font-semibold"
            >
              {step}
            </motion.p>
          </AnimatePresence>
        )}
        </div>
        <div className="mt-1 flex items-center gap-2 text-xs text-muted">
          <button type="button" onClick={onStop} className="flex items-center gap-1.5 rounded-full px-2 py-1 font-semibold hover:bg-white hover:text-ink">
            <Square className="size-3 fill-current" /> Parar
          </button>
          {secs >= 3 && <span className="tabular-nums">{secs}s</span>}
        </div>
      </div>
    </div>
  );
}

/** Live bars for the dictation strip. */
/** Rolling waveform: the newest sound on the right, older bars sliding left. */
function Wave({ level, live }: { level: number; live: boolean }) {
  const N = 36;
  const [hist, setHist] = useState<number[]>(() => Array(N).fill(0.08));
  const lv = useRef(level);
  lv.current = level;
  useEffect(() => {
    const id = window.setInterval(() => {
      const v = live ? 0.15 + Math.random() * 0.75 : Math.min(1, 0.08 + lv.current * 1.6);
      setHist((h) => [...h.slice(1), v]);
    }, 90);
    return () => window.clearInterval(id);
  }, [live]);
  return (
    <span className="flex h-7 min-w-0 flex-1 items-center justify-end gap-[3px] overflow-hidden" aria-hidden>
      {hist.map((v, i) => (
        <span key={i} className="w-[3px] shrink-0 rounded-full bg-ink/70 transition-[height] duration-100" style={{ height: `${Math.max(3, v * 28)}px`, opacity: 0.35 + (i / N) * 0.65 }} />
      ))}
    </span>
  );
}

const fmtSecs = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const coarse = () => typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;

/** Carries out an action from a fresh reply once (the person asked for it in the chat). */
const AUTO_RAN = new Set<string>();
function AutoRun({ id, run }: { id: string; run: () => Promise<unknown> }) {
  useEffect(() => {
    if (AUTO_RAN.has(id)) return;
    AUTO_RAN.add(id);
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return <p className="col-span-2 text-sm font-semibold text-muted">A registar…</p>;
}

export function Assistant() {
  const { db, pf, aiEnabled, voice, mutate, offline } = useData();
  const quick = useQuick();
  /** the assistant cannot answer: a simple record still goes in, through the form filled in */
  const byForm = (text: string) => {
    const q = quickParse(db, text);
    if (!q) return false;
    quick.open("txn", { txnPreset: { ...q, heard: text } });
    return true;
  };
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const [chatId, setChatId] = useState(() => ls.get(CURRENT_KEY) ?? newId());
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [tools, setTools] = useState<ToolState>({});
  const seen = useRef(new Set<string>());
  const remember = (list: Msg[]) => {
    for (const m of list) if (Array.isArray(m.content)) for (const b of m.content) if (b.type === "tool_use") seen.current.add(String((b as { id?: unknown }).id));
  };
  const [loading, setLoading] = useState(true);
  const [history, setHistory] = useState(false);
  const [input, setInput] = useState("");
  const words = wordCount(input);
  const tooLong = words > MAX_WORDS;
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(0);
  const [error, setError] = useState<{ text: string; retry?: string } | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const abort = useRef<AbortController | null>(null);
  /** text of the reply while it is being written (streaming) */
  const [live, setLive] = useState<string | null>(null);
  /** follow the conversation down unless the user scrolled up to read */
  const stick = useRef(true);

  const sendAfter = useRef(false);
  const inputRef = useRef("");
  inputRef.current = input;
  const askRef = useRef<(t: string) => Promise<void>>(async () => {});
  const dict = useDictation({
    serverStt: voice.stt,
    onText: (t) => {
      // "Enviar já": the words go straight to the assistant; "Parar": they land in the box to edit
      if (sendAfter.current) {
        sendAfter.current = false;
        const full = inputRef.current.trim() ? `${inputRef.current.trim()} ${t}` : t;
        void askRef.current(full);
        return;
      }
      setInput((cur) => (cur.trim() ? `${cur.trim()} ${t}` : t));
      window.setTimeout(() => box.current?.focus(), 30);
    },
    onError: (m) => setError({ text: m }),
  });
  const dictating = dict.state !== "idle";

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      stick.current = window.innerHeight + window.scrollY >= doc.scrollHeight - 140;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // the box grows with the text, up to ~6 lines
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [input, dictating]);

  // an empty chat stays at the top (greeting and shortcuts)
  const filled = useRef(false);
  filled.current = msgs.length > 0 || busy;
  const toBottom = (smooth = true) => {
    if (filled.current) end.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "end" });
  };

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
        remember(legacy.msgs);
        setMsgs(legacy.msgs);
        setTools(legacy.tools ?? {});
      } else {
        // opened from a phone alert: that conversation
        const fromAlert = params.get("chat");
        if (fromAlert) setParams({}, { replace: true });
        const id = fromAlert ?? ls.get(CURRENT_KEY);
        if (id) {
          const r = await api.chat(id).catch(() => null);
          if (!alive) return;
          if (fromAlert) setChatId(id);
          if (r) {
            remember(r.chat.messages as Msg[]);
            setMsgs(r.chat.messages as Msg[]);
            setTools(r.chat.tools ?? {});
          }
          // a reply was still being written when the person left: show it growing again
          const p = pendingAi.get();
          if (p && p.chatId === id) {
            if (r && r.chat.messages.length > p.messages.length) pendingAi.set(null);
            else resume(p);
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
      // leaving the page does not stop the assistant: the reply is saved in the chat and the phone is told
      const p = pendingAi.get();
      if (p) void api.aiFlag(p.jobId, "away").catch(() => {});
      abort.current?.abort("leave");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // app in the background while a reply is coming → alert the phone when it is ready
  useEffect(() => {
    const onVis = () => {
      const p = pendingAi.get();
      if (p) void api.aiFlag(p.jobId, "away", document.visibilityState === "hidden").catch(() => {});
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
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
      remember(r.chat.messages as Msg[]);
      setMsgs(r.chat.messages as Msg[]);
      setTools(r.chat.tools ?? {});
      window.setTimeout(() => toBottom(false), 50);
    } catch (e) {
      setError({ text: (e as Error).message });
    } finally {
      setLoading(false);
    }
  };

  // while the reply is being written, keep the newest line in view
  useEffect(() => {
    if (live !== null && stick.current) toBottom(false);
  }, [live]);

  /** Builds the next user turn: answers any pending tool calls first (the API requires it), then the text. */
  const nextTurn = (base: Msg[], text: string): Msg[] => {
    const last = base.at(-1);
    const pending = last?.role === "assistant" && Array.isArray(last.content) ? (last.content.filter((b) => b.type === "tool_use") as { id: string }[]) : [];
    const results: Block[] = pending.map((t) => ({ type: "tool_result", tool_use_id: t.id, content: tools[t.id] ?? "O cartão foi mostrado ao dono, que ainda não agiu." }));
    return [...base, { role: "user", content: results.length ? [...results, { type: "text", text }] : text }];
  };

  const ask = async (text: string, base: Msg[] = msgs) => {
    if (busy || loading) return;
    if (wordCount(text) > MAX_WORDS) {
      setError({ text: `A mensagem é demasiado longa. Escreve no máximo ${MAX_WORDS} palavras.` });
      return;
    }
    if (dictating) dict.cancel();
    setError(null);
    if (offline || !navigator.onLine) {
      if (byForm(text)) {
        setInput("");
        return;
      }
      setError({ text: "Sem rede, o assistente não consegue responder. Para registar, escreve assim: gastei 60 de chapa do M-Pesa." });
      return;
    }
    const next = nextTurn(base, text);
    setMsgs(next);
    setInput("");
    setBusy(true);
    setStarted(Date.now());
    stick.current = true;
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      setLive("");
      // the reply is written in the background (no time limit) and shown as it grows
      // simple messages: straight connection, the answer starts in about a second;
      // analysis and plans: background job that keeps going even if the person leaves
      let streamed = "";
      const r = !needsThinking(text)
        ? ((await api.aiStream(
            next,
            (t) => {
              if (ctrl.signal.aborted) return;
              streamed += t;
              setLive(streamed);
            },
            false,
            chatId,
          )) as { content: Block[] })
        : await runAi<{ content: Block[] }>(
            { kind: "chat", messages: next, chatId },
            (t) => !ctrl.signal.aborted && setLive(t),
            ctrl.signal,
            (jobId) => pendingAi.set({ chatId, jobId, messages: next, question: text, started: Date.now() }),
          );
      if (ctrl.signal.aborted) throw new Error("Cancelado");
      pendingAi.set(null);
      setMsgs((m) => [...m, { role: "assistant", content: r.content as Block[] }]);
    } catch (e) {
      if (ctrl.signal.reason === "leave") return; // still running on the server
      const stopped = ctrl.signal.aborted;
      const p = pendingAi.get();
      if (p && stopped) void api.aiFlag(p.jobId, "cancel").catch(() => {});
      pendingAi.set(null);
      setMsgs(base); // roll back so the user can retry the same question
      if (stopped) {
        setInput(text);
      } else {
        setError({ text: (e as Error).message, retry: text });
      }
    } finally {
      abort.current = null;
      setLive(null);
      setBusy(false);
    }
  };

  const stop = () => abort.current?.abort("stop");

  /** Picks up a reply that was still being written (after leaving the chat or reloading). */
  function resume(p: PendingAi) {
    const ctrl = new AbortController();
    abort.current = ctrl;
    remember(p.messages as Msg[]);
    setMsgs(p.messages as Msg[]);
    setBusy(true);
    setStarted(p.started);
    setLive("");
    void api.aiFlag(p.jobId, "away", false).catch(() => {});
    waitAi<{ content: Block[] }>(p.jobId, (t) => !ctrl.signal.aborted && setLive(t), ctrl.signal, p.started)
      .then((r) => {
        pendingAi.set(null);
        setMsgs([...(p.messages as Msg[]), { role: "assistant", content: r.content }]);
      })
      .catch((e) => {
        if (ctrl.signal.reason === "leave") return;
        if (ctrl.signal.aborted) void api.aiFlag(p.jobId, "cancel").catch(() => {});
        pendingAi.set(null);
        setMsgs((p.messages as Msg[]).slice(0, -1));
        if (!ctrl.signal.aborted) setError({ text: (e as Error).message, retry: p.question });
        else setInput(p.question);
      })
      .finally(() => {
        if (abort.current === ctrl) abort.current = null;
        setLive(null);
        setBusy(false);
      });
  }

  /** Asks the last question again (drops the last answer). */
  const retryLast = () => {
    const lastUser = [...msgs].map((m, i) => [m, i] as const).reverse().find(([m]) => m.role === "user" && userText(m));
    if (!lastUser) return;
    void ask(userText(lastUser[0])!, msgs.slice(0, lastUser[1]));
  };

  /** Voice turn: fast synchronous reply (no background job), shared with the chat history. */
  askRef.current = (t) => ask(t);

  const askVoice = async (text: string, onText?: (t: string) => void): Promise<{ text: string; hasTools: boolean } | null> => {
    const next = nextTurn(msgs, text);
    setMsgs(next);
    try {
      // streamed, so the call starts speaking the first sentence while the rest is still being written
      const r = await api.aiStream(next, (t) => onText?.(t), true);
      const content = r.content as Block[];
      setMsgs((m) => [...m, { role: "assistant", content }]);
      const spoken = content
        .filter((b) => b.type === "text")
        .map((b) => (b as { text: string }).text)
        .join(" ");
      return { text: spoken || "Feito.", hasTools: content.some((b) => b.type === "tool_use") };
    } catch (e) {
      setMsgs(next.slice(0, -1));
      setError({ text: (e as Error).message });
      return { text: (e as Error).message, hasTools: false };
    }
  };

  // "?resumo=1" from the home screen → run the AI daily briefing once
  useEffect(() => {
    if (params.get("resumo") && aiEnabled) {
      setParams({}, { replace: true });
      void ask("Faz o resumo do dia de hoje para mim.");
    } else if (params.get("q") && aiEnabled) {
      // written on the home screen
      const q = params.get("q")!.slice(0, 2000);
      setParams({}, { replace: true });
      void ask(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = () => {
    if (input.trim() && !tooLong && !busy) void ask(input.trim());
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    send();
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends on a computer; on the phone Enter makes a new line and the button sends
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && !coarse()) {
      e.preventDefault();
      send();
    }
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
  /** actions that come in a new reply are carried out at once; ones loaded from history are not */
  const isFresh = (id: string) => !seen.current.has(id);

  // a plain render function (not a component), so cards keep their state between renders
  function toolCard(block: Extract<Block, { type: "tool_use" }>) {
    const state = tools[block.id];
    const i = block.input;
    if (DEBT_TOOLS.includes(block.name)) return <DebtToolCard name={block.name} input={i} state={state} mark={(o) => mark(block.id, o)} auto={isFresh(block.id)} runKey={block.id} />;
    if (PERSONAL_TOOLS.includes(block.name)) return <PersonalToolCard name={block.name} input={i} state={state} mark={(o) => mark(block.id, o)} auto={isFresh(block.id)} runKey={block.id} />;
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
          <p className="text-xs font-bold tracking-wide text-forest uppercase">Registar pagamento do empréstimo?</p>
          {loan && client ? (
            <p className="mt-1 font-bold">
              <Money cents={cents} className="font-bold" /> de {client.client.name} · {PAYMENT_METHODS[method]} · {formatDate(date)}
              {i.note ? ` · ${String(i.note)}` : ""}
            </p>
          ) : (
            <p className="mt-1 font-bold text-coral-dark">Não encontrei este empréstimo.</p>
          )}
          {state ? (
            <p className="mt-2 text-sm font-semibold text-muted">{state.startsWith("Confirmado") ? "✓ Feito: registado" : state.startsWith("Descartado") ? "Descartado" : state}</p>
          ) : (
            loan && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                {isFresh(block.id) && (
                  <AutoRun
                    id={block.id}
                    run={() =>
                      mutate("payment.create", { loanId: loan.loan.id, amount: cents, method, date, note: String(i.note ?? "") }, "Pagamento registado ✓")
                        .then(() => mark(block.id, `Confirmado: pagamento de ${formatMT(cents)} registado.`))
                        .catch((e) => mark(block.id, `Erro ao registar: ${(e as Error).message}`))
                    }
                  />
                )}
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
          <p className="text-xs font-bold tracking-wide text-coral-dark uppercase">Despesa do negócio de empréstimos?</p>
          <p className="mt-1 font-bold">
            <Money cents={cents} className="font-bold" /> · {EXPENSE_CATEGORIES[cat]} · {String(i.description)} · {formatDate(date)}
          </p>
          {state ? (
            <p className="mt-2 text-sm font-semibold text-muted">{state.startsWith("Confirmado") ? "✓ Registada" : "Descartada"}</p>
          ) : (
            <div className="mt-2 grid grid-cols-2 gap-2">
              {isFresh(block.id) && (
                <AutoRun
                  id={block.id}
                  run={() =>
                    mutate("expense.upsert", { amount: cents, category: cat, description: String(i.description) || EXPENSE_CATEGORIES[cat], date }, "Despesa registada ✓")
                      .then(() => mark(block.id, "Confirmado: despesa registada."))
                      .catch((e) => mark(block.id, `Erro ao registar: ${(e as Error).message}`))
                  }
                />
              )}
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
        <AiAvatar size={64} still />
        <h1 className="text-2xl font-bold">Assistente indisponível de momento</h1>
        <p className="text-muted">Estamos a ligar o assistente. Volta daqui a pouco — o resto da app funciona normalmente.</p>
      </div>
    );
  }

  const lastAiIdx = msgs.reduce((acc, m, i) => (m.role === "assistant" ? i : acc), -1);

  return (
    <div className="mx-auto flex max-w-3xl flex-col">
      {/* stays at the top while scrolling, so the call button is always one tap away */}
      <div className="sticky top-0 z-20 -mx-4 mb-4 flex items-center justify-between gap-2 bg-bg/95 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-3 backdrop-blur-md lg:-mx-8 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <AiAvatar size={44} mood={busy ? "thinking" : "idle"} />
          <div className="min-w-0">
            <h1 className="text-xl leading-tight font-bold">Assistente</h1>
            <p className="truncate text-sm text-muted">{busy ? "A trabalhar…" : msgs.length ? titleOf(msgs) : "O teu dinheiro, ao teu lado"}</p>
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

      <div className="flex-1 space-y-5 pb-4">
        {loading && <p className="py-10 text-center text-sm text-muted">A abrir a conversa…</p>}
        {!loading && msgs.length === 0 && (
          <div className="space-y-4">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 26 }}
              className="relative overflow-hidden rounded-[26px] bg-forest p-5 text-white"
            >
              <span className="pointer-events-none absolute -top-10 -right-8 size-40 rounded-full bg-lime/10" aria-hidden />
              <div className="relative flex items-center gap-4">
                <AiFace mood="happy" className="size-16 shrink-0" title="Assistente" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-lime">Olá{db.settings.ownerName ? `, ${db.settings.ownerName.split(" ")[0]}` : ""}</p>
                  <p className="text-xl leading-tight font-bold">O que vamos tratar hoje?</p>
                </div>
              </div>
              <p className="relative mt-3 text-sm text-white/70">Diz o que gastaste ou recebeste e eu registo logo. Se mudares de ideias, um toque desfaz.</p>
              <div className="relative mt-4 flex gap-2">
                <motion.button whileTap={{ scale: 0.95 }} type="button" onClick={() => ask("Faz o resumo do dia de hoje para mim.")} className="flex h-11 items-center justify-center gap-2 rounded-full bg-lime px-5 text-sm font-bold text-forest">
                  <Sun className="size-4" /> Resumo do dia
                </motion.button>
              </div>
            </motion.div>
            <p className="px-1 text-sm font-bold text-muted">Atalhos</p>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {SHORTCUTS.map((c, i) => (
                <motion.button
                  key={c.title}
                  type="button"
                  onClick={() => ask(c.ask)}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.08 + i * 0.04, type: "spring", stiffness: 320, damping: 28 }}
                  whileTap={{ scale: 0.96 }}
                  className="flex flex-col items-start gap-2.5 rounded-[20px] bg-white p-3.5 text-left"
                >
                  <span className={`grid size-10 place-items-center rounded-full ${c.tint}`}>
                    <c.icon className="size-[1.05rem]" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[0.95rem] leading-tight font-bold">{c.title}</span>
                    <span className="mt-0.5 line-clamp-2 block text-xs text-muted">"{c.ask}"</span>
                  </span>
                </motion.button>
              ))}
            </div>
          </div>
        )}

        {msgs.map((m, idx) => {
          if (m.role === "user") {
            const text = userText(m);
            return text ? <UserBubble key={idx}>{text}</UserBubble> : null;
          }
          const blocks = Array.isArray(m.content) ? m.content : [{ type: "text", text: m.content }];
          const texts = blocks.filter((b) => b.type === "text") as { text: string }[];
          const uses = blocks.filter((b) => b.type === "tool_use") as Extract<Block, { type: "tool_use" }>[];
          if (!texts.length && !uses.length) return null;
          const all = texts.map((t) => t.text).join("\n\n");
          return (
            <motion.div key={idx} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
              <AiRow
                still={idx !== lastAiIdx}
                actions={
                  all.trim() ? (
                    <>
                      <CopyButton text={all} />
                      {idx === lastAiIdx && !busy && (
                        <MiniAction label="Gerar outra resposta" onClick={retryLast}>
                          <RotateCcw />
                        </MiniAction>
                      )}
                    </>
                  ) : undefined
                }
                cards={uses.length ? uses.map((u) => <Fragment key={u.id}>{toolCard(u)}</Fragment>) : undefined}
              >
                {all.trim() ? texts.map((t, j) => <Rich key={j} text={t.text} />) : undefined}
              </AiRow>
            </motion.div>
          );
        })}

        {busy && <Working live={live} started={started} onStop={stop} />}
        {error && (
          <div className="flex flex-wrap items-center gap-3 rounded-[20px] bg-coral-soft p-3 text-coral-dark">
            <AlertCircle className="size-5 shrink-0" />
            <span className="min-w-0 flex-1 basis-52 font-semibold">{error.text}</span>
            {error.retry && quickParse(db, error.retry) && (
              <Button
                small
                onClick={() => {
                  if (byForm(error.retry!)) setError(null);
                }}
              >
                Registar sem o assistente
              </Button>
            )}
            {error.retry && (
              <Button small tone="white" onClick={() => void ask(error.retry!)}>
                <RotateCcw className="size-4" /> Tentar outra vez
              </Button>
            )}
            <button type="button" aria-label="Fechar" onClick={() => setError(null)} className="grid size-8 place-items-center rounded-full hover:bg-white/60">
              <X className="size-4" />
            </button>
          </div>
        )}
        <div ref={end} />
      </div>

      <form onSubmit={submit} className="sticky bottom-28 z-10 rounded-[30px] after:pointer-events-none after:absolute after:inset-x-[-1rem] after:top-[calc(100%+1px)] after:h-28 after:bg-bg lg:after:hidden bg-white p-1.5 shadow-[0_10px_30px_-12px_rgb(15_26_21/0.3)] ring-1 ring-black/5 transition-shadow focus-within:shadow-[0_14px_40px_-12px_rgb(26_128_80/0.45)] focus-within:ring-leaf/30 lg:bottom-4">
        {dictating ? (
          <div aria-live="polite">
            <AnimatePresence initial={false}>
              {dict.interim && (
                <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="line-clamp-3 px-3.5 pt-2 pb-1 text-[0.95rem] text-ink/80">
                  {dict.interim}
                </motion.p>
              )}
            </AnimatePresence>
            <div className="flex items-center gap-1.5">
              <motion.button whileTap={{ scale: 0.88 }} type="button" onClick={dict.cancel} aria-label="Cancelar" title="Cancelar" className="grid size-11 shrink-0 place-items-center rounded-full text-muted transition hover:bg-[#f0eee8]">
                <X className="size-5" />
              </motion.button>
              <div className="flex h-11 min-w-0 flex-1 items-center gap-3 overflow-hidden rounded-full bg-[#f4f3ef] px-4">
                {dict.state === "listening" ? (
                  <>
                    <Wave level={dict.level} live={dict.live} />
                    <span className="shrink-0 text-sm font-semibold text-muted tabular-nums">{fmtSecs(dict.seconds)}</span>
                  </>
                ) : (
                  <span className="shimmer text-sm font-semibold">{dict.state === "transcribing" ? "A transcrever…" : "A ligar o microfone…"}</span>
                )}
              </div>
              <motion.button
                whileTap={{ scale: 0.88 }}
                type="button"
                onClick={() => {
                  sendAfter.current = false;
                  dict.stop();
                }}
                disabled={dict.state !== "listening"}
                aria-label="Parar e editar"
                title="Parar e editar o texto"
                className="grid size-11 shrink-0 place-items-center rounded-full bg-[#f0eee8] text-ink disabled:opacity-40"
              >
                <Check className="size-5" strokeWidth={3} />
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.88 }}
                type="button"
                onClick={() => {
                  sendAfter.current = true;
                  dict.stop();
                }}
                disabled={dict.state !== "listening"}
                aria-label="Enviar já"
                title="Enviar já"
                className="grid size-11 shrink-0 place-items-center rounded-full bg-forest text-lime disabled:opacity-40"
              >
                <ArrowUp className="size-5" strokeWidth={2.6} />
              </motion.button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-end gap-1">
              <textarea
                ref={box}
                rows={1}
                className="block max-h-[168px] min-w-0 flex-1 resize-none self-center bg-transparent py-2.5 pl-3 font-medium outline-none placeholder:text-muted/80"
                placeholder={busy ? "A responder…" : "Escreve ou fala…"}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  stick.current = true;
                }}
                onKeyDown={onKey}
                onFocus={() => {
                  stick.current = true;
                  // wait for the phone keyboard to open, then keep the latest messages visible
                  window.setTimeout(() => toBottom(), 300);
                }}
                disabled={loading}
                maxLength={1800}
                aria-label="Mensagem para o assistente"
              />
              {dict.supported && !input.trim() && !busy && (
                <motion.button initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} type="button" onClick={dict.start} aria-label="Ditar mensagem" title="Ditar" className="grid size-11 shrink-0 place-items-center rounded-full text-forest transition hover:bg-[#f0eee8]">
                  <Mic className="size-5" />
                </motion.button>
              )}
              <AnimatePresence mode="popLayout" initial={false}>
                {busy ? (
                  <motion.button key="stop" initial={{ scale: 0.5, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0.5 }} type="button" onClick={stop} aria-label="Parar resposta" className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-white">
                    <Square className="size-4 fill-current" />
                  </motion.button>
                ) : (
                  <motion.button
                    key="send"
                    initial={{ scale: 0.5 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0.5 }}
                    whileTap={{ scale: 0.88 }}
                    type="submit"
                    disabled={!input.trim() || tooLong || loading}
                    aria-label="Enviar"
                    className="grid size-11 shrink-0 place-items-center rounded-full bg-forest text-lime transition-colors disabled:bg-[#ecebe5] disabled:text-muted"
                  >
                    <ArrowUp className="size-5" strokeWidth={2.6} />
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
            {words > MAX_WORDS * 0.8 && (
              <p className={`px-4 pb-1 text-xs font-semibold ${tooLong ? "text-coral-dark" : "text-muted"}`}>
                {words}/{MAX_WORDS} palavras{tooLong ? " — encurte" : ""}
              </p>
            )}
          </>
        )}
      </form>
      <HistorySheet open={history} onClose={() => setHistory(false)} current={chatId} onPick={(id) => void openChat(id)} onNew={reset} />
      <AnimatePresence>
        {voiceOpen && <VoiceMode onClose={() => setVoiceOpen(false)} ask={askVoice} serverStt={voice.stt} onShowChat={() => setVoiceOpen(false)} />}
      </AnimatePresence>
    </div>
  );
}

function userText(m: Msg): string | undefined {
  return typeof m.content === "string" ? m.content : (m.content.find((b) => b.type === "text") as { text?: string } | undefined)?.text;
}
