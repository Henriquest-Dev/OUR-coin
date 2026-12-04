import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Bell, Check, FileDown, MessageCircle, Pencil, Repeat, Send, Trash2, Undo2 } from "lucide-react";
import type { Reminder, ReminderRepeat } from "../../shared/types.ts";
import { REPEATS } from "../../shared/types.ts";
import { isOpen } from "../../shared/finance.ts";
import { addDays, formatDate, formatPhone, normalizePhone, relativeDay, today } from "../../shared/format.ts";
import { reminderMessage } from "../../shared/messages.ts";
import { reminderPhone, reminderRecipient, reminderState, reminderText } from "../../shared/reminders.ts";
import { useData } from "../lib/store.tsx";
import { preloadDocs, type DocFile } from "../lib/docs.ts";
import { openWhatsApp, shareDoc } from "../lib/share.ts";
import { Avatar, Button, Field, Segmented, Sheet } from "./ui.tsx";

/* ───────── PDF → WhatsApp ───────── */

/** Builds a PDF and hands it to WhatsApp (share sheet on phones, download + chat elsewhere). */
export function DocButton({
  make,
  text,
  phone,
  children,
  tone = "white",
  small,
  block,
  className = "",
}: {
  make: () => Promise<DocFile>;
  text: string;
  phone?: string;
  children: ReactNode;
  tone?: "white" | "leaf" | "sky";
  small?: boolean;
  block?: boolean;
  className?: string;
}) {
  const { toast } = useData();
  const [busy, setBusy] = useState(false);
  useEffect(() => void preloadDocs(), []);
  const go = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await shareDoc(await make(), { text, phone });
      if (r === "descarregado") toast("PDF descarregado. Anexe-o na conversa do WhatsApp que abriu.");
    } catch {
      toast("Não foi possível criar o documento.", "erro");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button tone={tone} small={small} block={block} className={className} onClick={go} disabled={busy}>
      {busy ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <FileDown className="size-[1.1rem]" strokeWidth={2.4} />}
      {children}
    </Button>
  );
}

/* ───────── message to any number ───────── */

const TEMPLATES: { label: string; text: (name: string, biz: string) => string }[] = [
  { label: "Saudação", text: (n) => `Olá${n ? " " + n : ""}, tudo bem? 👋` },
  { label: "Confirmar pagamento", text: (n) => `Olá${n ? " " + n : ""}! Recebi o seu pagamento, muito obrigado. 🙏` },
  { label: "Combinar data", text: (n) => `Olá${n ? " " + n : ""}, podemos combinar a data do próximo pagamento? Diga-me o dia que lhe dá jeito.` },
  { label: "Pedir comprovativo", text: (n) => `Olá${n ? " " + n : ""}! Pode enviar o comprovativo da transferência por aqui, por favor?` },
];

export function WhatsAppSheet({ open, onClose, phone: presetPhone = "", text: presetText = "", clientId: presetClient = "" }: { open: boolean; onClose: () => void; phone?: string; text?: string; clientId?: string }) {
  const { db } = useData();
  const [clientId, setClientId] = useState(presetClient);
  const [phone, setPhone] = useState(presetPhone || db.clients.find((c) => c.id === presetClient)?.phone || "");
  const [text, setText] = useState(presetText);
  const client = db.clients.find((c) => c.id === clientId);
  const digits = normalizePhone(phone);
  const valid = digits.length >= 9;
  const first = client?.name.split(/\s+/)[0] ?? "";
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    openWhatsApp(digits, text);
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title="Mensagem no WhatsApp">
      <form onSubmit={send} className="grid gap-4">
        {db.clients.length > 0 && (
          <Field label="Cliente">
            {(id) => (
              <select
                id={id}
                className="field"
                value={clientId}
                onChange={(e) => {
                  setClientId(e.target.value);
                  const c = db.clients.find((x) => x.id === e.target.value);
                  if (c) setPhone(c.phone);
                }}
              >
                <option value="">Outro número…</option>
                {[...db.clients].sort((a, b) => a.name.localeCompare(b.name)).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}
        <Field label="Número de WhatsApp" hint={valid ? formatPhone(digits) : "Ex.: 84 123 4567 (o +258 é posto sozinho)"}>
          {(id) => <input id={id} className="field" value={phone} onChange={(e) => { setPhone(e.target.value); setClientId(""); }} inputMode="tel" autoComplete="tel" required />}
        </Field>
        <div className="-mb-1 flex flex-wrap gap-2">
          {TEMPLATES.map((t) => (
            <button key={t.label} type="button" className="rounded-full bg-[#f0eee8] px-3 py-1.5 text-xs font-semibold text-forest hover:bg-lime/60" onClick={() => setText(t.text(first, db.settings.businessName))}>
              {t.label}
            </button>
          ))}
        </div>
        <Field label="Mensagem">{(id) => <textarea id={id} className="field min-h-32" value={text} onChange={(e) => setText(e.target.value)} placeholder="Escreva a mensagem…" />}</Field>
        <Button type="submit" block disabled={!valid}>
          <Send className="size-5" strokeWidth={2.6} /> Abrir no WhatsApp
        </Button>
        <p className="text-center text-xs text-muted">O WhatsApp abre com a mensagem já escrita — só falta carregar em enviar.</p>
      </form>
    </Sheet>
  );
}

/* ───────── reminders ───────── */

export interface ReminderPreset {
  title?: string;
  message?: string;
  clientId?: string;
  loanId?: string;
  date?: string;
  time?: string;
  kind?: Reminder["kind"];
  to?: "cliente" | "numero" | "eu";
}

export function ReminderSheet({ open, onClose, reminder, preset = {} }: { open: boolean; onClose: () => void; reminder?: Reminder; preset?: ReminderPreset }) {
  const { db, pf, mutate } = useData();
  const r = reminder;
  const [to, setTo] = useState<"cliente" | "numero" | "eu">(() => preset.to ?? (r ? (r.clientId ? "cliente" : r.phone && r.phone !== db.settings.ownerPhone ? "numero" : "eu") : preset.clientId ? "cliente" : "cliente"));
  const [f, setF] = useState(() => ({
    title: r?.title ?? preset.title ?? "",
    message: r?.message ?? preset.message ?? "",
    clientId: r?.clientId ?? preset.clientId ?? "",
    loanId: r?.loanId ?? preset.loanId ?? "",
    phone: r?.phone ?? "",
    date: r?.date ?? preset.date ?? today(),
    time: r?.time ?? preset.time ?? "08:00",
    repeat: (r?.repeat ?? "nunca") as ReminderRepeat,
    kind: r?.kind ?? preset.kind,
  }));
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const loans = pf.loans.filter((l) => isOpen(l) && l.loan.clientId === f.clientId);
  const client = db.clients.find((c) => c.id === f.clientId);
  const [busy, setBusy] = useState(false);
  const auto = f.kind === "cobranca" && !!f.loanId;
  const preview = auto ? (() => {
    const l = pf.loanById.get(f.loanId);
    const c = l && pf.clientById.get(l.loan.clientId);
    return l && c ? reminderMessage(db, c, l) : "";
  })() : "";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await mutate(
        "reminder.upsert",
        {
          id: r?.id,
          title: f.title.trim() || (client ? `Falar com ${client.name.split(/\s+/)[0]}` : "Lembrete"),
          message: auto ? "" : f.message,
          clientId: to === "cliente" ? f.clientId : "",
          loanId: to === "cliente" ? f.loanId : "",
          phone: to === "numero" ? f.phone : to === "eu" ? db.settings.ownerPhone : "",
          date: f.date,
          time: f.time,
          repeat: f.repeat,
          kind: to === "cliente" && f.loanId ? f.kind : f.kind === "resumo" ? "resumo" : "",
        },
        r ? "Lembrete atualizado ✓" : "Lembrete criado ✓",
      );
      onClose();
    } catch {
      /* toast shown */
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title={r ? "Editar lembrete" : "Novo lembrete"} wide>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Para quem">
            {() => (
              <Segmented
                label="Para quem"
                value={to}
                onChange={setTo}
                options={[
                  { value: "cliente", label: "Cliente" },
                  { value: "numero", label: "Outro número" },
                  { value: "eu", label: "Para mim" },
                ]}
              />
            )}
          </Field>
        </div>
        {to === "cliente" && (
          <>
            <Field label="Cliente">
              {(id) => (
                <select id={id} className="field" value={f.clientId} onChange={(e) => setF((x) => ({ ...x, clientId: e.target.value, loanId: "", kind: undefined }))} required>
                  <option value="">Escolher…</option>
                  {[...db.clients].sort((a, b) => a.name.localeCompare(b.name)).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Empréstimo" hint={loans.length ? undefined : "Sem empréstimos em aberto"}>
              {(id) => (
                <select id={id} className="field" value={f.loanId} disabled={!loans.length} onChange={(e) => setF((x) => ({ ...x, loanId: e.target.value, kind: e.target.value ? "cobranca" : undefined }))}>
                  <option value="">Nenhum</option>
                  {loans.map((l) => (
                    <option key={l.loan.id} value={l.loan.id}>
                      Desde {formatDate(l.loan.startDate)} — falta {(l.balance / 100).toLocaleString("pt-PT")} MT
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </>
        )}
        {to === "numero" && (
          <div className="sm:col-span-2">
            <Field label="Número de WhatsApp" hint="Ex.: 84 123 4567">
              {(id) => <input id={id} className="field" value={f.phone} onChange={(e) => set("phone", e.target.value)} inputMode="tel" required />}
            </Field>
          </div>
        )}
        {to === "eu" && !db.settings.ownerPhone && (
          <p className="rounded-2xl bg-sun-soft p-3 text-sm font-semibold text-sun-dark sm:col-span-2">Ponha o seu número de WhatsApp em Definições para receber os seus lembretes.</p>
        )}
        <div className="sm:col-span-2">
          <Field label="Título">{(id) => <input id={id} className="field" value={f.title} onChange={(e) => set("title", e.target.value)} placeholder={client ? `Falar com ${client.name.split(/\s+/)[0]}` : "Ex.: Pagar a renda"} />}</Field>
        </div>
        <div className="sm:col-span-2">
          {auto ? (
            <div className="rounded-2xl bg-bg p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">Mensagem de cobrança</p>
                <button type="button" className="text-xs font-semibold text-muted underline" onClick={() => setF((x) => ({ ...x, kind: undefined, message: preview }))}>
                  Escrever a minha
                </button>
              </div>
              <p className="text-sm whitespace-pre-line text-muted">{preview}</p>
              <p className="mt-2 text-xs font-semibold text-leaf-dark">Os valores e datas são atualizados no dia do envio.</p>
            </div>
          ) : f.kind === "resumo" ? (
            <p className="rounded-2xl bg-bg p-3 text-sm text-muted">Vai o resumo do dia (recebido, cobranças, atrasos), calculado na hora do envio.</p>
          ) : (
            <Field label="Mensagem para o WhatsApp">{(id) => <textarea id={id} className="field min-h-28" value={f.message} onChange={(e) => set("message", e.target.value)} placeholder="Opcional — sem mensagem, é só um lembrete para si." />}</Field>
          )}
        </div>
        <Field label="Dia">{(id) => <input id={id} type="date" className="field" value={f.date} onChange={(e) => set("date", e.target.value)} required />}</Field>
        <Field label="Hora">{(id) => <input id={id} type="time" className="field" value={f.time} onChange={(e) => set("time", e.target.value)} />}</Field>
        <div className="sm:col-span-2">
          <Field label="Repetir">
            {() => <Segmented label="Repetir" value={f.repeat} onChange={(v) => set("repeat", v)} options={(Object.keys(REPEATS) as ReminderRepeat[]).map((k) => ({ value: k, label: REPEATS[k] }))} />}
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Button type="submit" block disabled={busy || (to === "cliente" && !f.clientId)}>
            <Bell className="size-5" strokeWidth={2.6} /> {busy ? "A guardar…" : r ? "Guardar" : "Criar lembrete"}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

const STATE_CHIP = {
  atrasado: "bg-coral-soft text-coral-dark",
  agora: "bg-lime text-forest",
  hoje: "bg-sky-soft text-forest",
  proximo: "bg-[#f0eee8] text-muted",
  feito: "bg-leaf-soft text-leaf-dark",
} as const;

export function whenLabel(r: Reminder, t = today()): string {
  const s = reminderState(r, t);
  if (s === "feito") return `Feito ${r.lastSentAt ? "· enviado" : ""}`.trim();
  const day = r.date === t ? "Hoje" : r.date === addDays(t, 1) ? "Amanhã" : s === "atrasado" ? `Desde ${formatDate(r.date)}` : relativeDay(r.date, t);
  return `${day[0].toUpperCase()}${day.slice(1)}${r.time ? ` às ${r.time}` : ""}`;
}

/** One reminder with its send button. Sending opens WhatsApp and marks it done (or moves a repeating one on). */
export function ReminderRow({ r, onEdit }: { r: Reminder; onEdit?: () => void }) {
  const { db, pf, k, m, mutate } = useData();
  const s = reminderState(r, pf.today);
  const phone = reminderPhone(db, r);
  const text = reminderText(db, pf, k, m, r);
  const hasMessage = !!(r.message || r.kind);
  const who = reminderRecipient(db, r);
  const done = (sent: boolean) => void mutate("reminder.done", { id: r.id, sent }, sent ? "Enviado ✓" : r.repeat === "nunca" ? "Feito ✓" : "Passou para a próxima data ✓").catch(() => {});
  return (
    <li className="flex items-center gap-3 p-3.5">
      {r.clientId ? <Avatar name={who} size={42} /> : <span className="grid size-[42px] shrink-0 place-items-center rounded-full bg-forest text-lime"><Bell className="size-5" /></span>}
      <div className="min-w-0 flex-1">
        <p className={`truncate font-semibold ${s === "feito" ? "text-muted line-through" : ""}`}>{r.title}</p>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          <span className={`chip !py-0.5 ${STATE_CHIP[s]}`}>{whenLabel(r, pf.today)}</span>
          <span className="truncate">{who}</span>
          {r.repeat !== "nunca" && (
            <span className="inline-flex items-center gap-1">
              <Repeat className="size-3" /> {REPEATS[r.repeat].toLowerCase()}
            </span>
          )}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {s === "feito" ? (
          <button type="button" aria-label="Reabrir" onClick={() => void mutate("reminder.reopen", { id: r.id }).catch(() => {})} className="grid size-10 place-items-center rounded-full bg-[#f0eee8] text-muted hover:text-ink">
            <Undo2 className="size-[1.1rem]" />
          </button>
        ) : (
          <>
            {hasMessage && phone ? (
              <a
                href={`https://wa.me/${normalizePhone(phone)}?text=${encodeURIComponent(text)}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => done(true)}
                className="grid size-10 place-items-center rounded-full bg-forest text-lime"
                aria-label={`Enviar a ${who} no WhatsApp`}
              >
                <MessageCircle className="size-[1.15rem]" strokeWidth={2.4} />
              </a>
            ) : (
              <button type="button" onClick={() => done(false)} aria-label="Marcar como feito" className="grid size-10 place-items-center rounded-full bg-forest text-lime">
                <Check className="size-[1.15rem]" strokeWidth={2.8} />
              </button>
            )}
            {onEdit && (
              <button type="button" aria-label="Editar" onClick={onEdit} className="grid size-10 place-items-center rounded-full bg-[#f0eee8] text-muted hover:text-ink">
                <Pencil className="size-4" />
              </button>
            )}
          </>
        )}
        {s === "feito" && (
          <button
            type="button"
            aria-label="Apagar"
            onClick={() => window.confirm("Apagar este lembrete?") && void mutate("reminder.delete", { id: r.id }, "Apagado").catch(() => {})}
            className="grid size-10 place-items-center rounded-full bg-[#f0eee8] text-muted hover:text-coral-dark"
          >
            <Trash2 className="size-4" />
          </button>
        )}
      </div>
    </li>
  );
}
