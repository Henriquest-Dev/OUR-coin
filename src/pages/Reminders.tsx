import { useMemo, useState } from "react";
import { Bell, BellRing, CalendarClock, ChevronDown, MessageCircle, Plus, Send, SkipForward, Sparkles } from "../components/fa.tsx";
import type { Reminder } from "../../shared/types.ts";
import { isOpen } from "../../shared/finance.ts";
import { addDays, normalizePhone, today } from "../../shared/format.ts";
import { dueReminders, reminderPhone, reminderRecipient, reminderState, reminderText } from "../../shared/reminders.ts";
import { useData } from "../lib/store.tsx";
import { notifyPermission, requestNotify } from "../lib/pwa.ts";
import { ReminderRow, ReminderSheet, type ReminderPreset } from "../components/whatsapp.tsx";
import { Button, Empty, SectionTitle, Sheet } from "../components/ui.tsx";

export function Reminders() {
  const { db, pf, mutate, toast } = useData();
  const [edit, setEdit] = useState<{ r?: Reminder; preset?: ReminderPreset; n: number } | null>(null);
  const [queue, setQueue] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [perm, setPerm] = useState(notifyPermission());
  const [busy, setBusy] = useState(false);

  const t = pf.today;
  const groups = useMemo(() => {
    const by = (a: Reminder, b: Reminder) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? ""));
    const all = [...db.reminders].sort(by);
    return {
      now: dueReminders(db, t),
      later: all.filter((r) => reminderState(r, t) === "hoje"),
      next: all.filter((r) => reminderState(r, t) === "proximo"),
      done: all.filter((r) => r.doneAt).sort((a, b) => (b.doneAt ?? "").localeCompare(a.doneAt ?? "")),
    };
  }, [db, t]);

  // loans due in the next 7 days without an open collection reminder
  const suggest = pf.loans.filter(
    (l) => isOpen(l) && l.nextDue && l.nextDue.date <= addDays(t, 7) && !db.reminders.some((r) => !r.doneAt && r.loanId === l.loan.id),
  );
  const hasDaily = db.reminders.some((r) => r.kind === "resumo" && !r.doneAt);

  const createCollections = async () => {
    setBusy(true);
    try {
      for (const l of suggest) {
        const c = pf.clientById.get(l.loan.clientId)!;
        await mutate("reminder.upsert", {
          title: `Cobrar ${c.client.name.split(/\s+/)[0]}`,
          message: "",
          clientId: c.client.id,
          loanId: l.loan.id,
          date: l.daysLate > 0 ? t : l.nextDue!.date,
          time: "08:00",
          repeat: "nunca",
          kind: "cobranca",
        });
      }
      toast(`${suggest.length} lembrete(s) de cobrança criados ✓`);
    } catch {
      /* toast shown */
    } finally {
      setBusy(false);
    }
  };

  const createDaily = () =>
    void mutate(
      "reminder.upsert",
      { title: "Resumo do dia", message: "", phone: db.settings.ownerPhone, date: t, time: "19:00", repeat: "diario", kind: "resumo" },
      "Resumo diário ligado ✓ — todos os dias às 19:00",
    ).catch(() => {});

  const list = (rs: Reminder[]) => (
    <ul className="card divide-y divide-line overflow-hidden">
      {rs.map((r) => (
        <ReminderRow key={r.id} r={r} onEdit={() => setEdit({ r, n: Date.now() })} />
      ))}
    </ul>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Lembretes</h1>
          <p className="text-sm text-muted">Cobranças, contas a pagar e mensagens para enviar no dia certo.</p>
        </div>
        <Button onClick={() => setEdit({ n: Date.now() })}>
          <Plus className="size-5" strokeWidth={2.6} /> Novo lembrete
        </Button>
      </div>

      {groups.now.length > 0 && (
        <section className="hero grid gap-4 p-5 sm:flex sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-lime text-forest">
              <BellRing className="size-6" />
            </span>
            <div className="min-w-0">
              <p className="text-lg font-bold">{groups.now.length === 1 ? "1 lembrete para agora" : `${groups.now.length} lembretes para agora`}</p>
              <p className="text-sm text-white/70">Envie um a um sem sair desta página.</p>
            </div>
          </div>
          <Button tone="sky" onClick={() => setQueue(true)}>
            <Send className="size-5" /> Enviar agora
          </Button>
        </section>
      )}

      {perm === "default" && (
        <section className="card flex flex-wrap items-center gap-4 p-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#f0eee8] text-forest">
            <Bell className="size-5" />
          </span>
          <p className="min-w-0 flex-1 text-sm">
            <span className="block font-semibold">Avisar-me no telemóvel</span>
            <span className="text-muted">Recebe um aviso quando chega a hora de um lembrete.</span>
          </p>
          <Button tone="white" small onClick={async () => setPerm(await requestNotify())}>
            Ativar avisos
          </Button>
        </section>
      )}

      {(suggest.length > 0 || !hasDaily) && (
        <section className="grid gap-3 sm:grid-cols-2">
          {suggest.length > 0 && (
            <div className="card flex items-start gap-3 p-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-lime-soft text-forest">
                <Sparkles className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">Cobranças desta semana</p>
                <p className="mb-3 text-sm text-muted">{suggest.length} prestação(ões) vencem nos próximos 7 dias ou estão em atraso.</p>
                <Button small onClick={createCollections} disabled={busy}>
                  {busy ? "A criar…" : `Criar ${suggest.length} lembrete(s)`}
                </Button>
              </div>
            </div>
          )}
          {!hasDaily && (
            <div className="card flex items-start gap-3 p-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#f0eee8] text-forest">
                <CalendarClock className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">Resumo do dia no meu WhatsApp</p>
                <p className="mb-3 text-sm text-muted">Todos os dias às 19:00: o que recebeu, o que falta cobrar e os atrasos.</p>
                <Button small tone="white" onClick={createDaily} disabled={!db.settings.ownerPhone}>
                  {db.settings.ownerPhone ? "Ligar resumo diário" : "Ponha o seu WhatsApp em Definições"}
                </Button>
              </div>
            </div>
          )}
        </section>
      )}

      {db.reminders.length === 0 ? (
        <Empty title="Sem lembretes" text="Crie lembretes para cobranças, contas a pagar ou mensagens para enviar mais tarde.">
          <Button onClick={() => setEdit({ n: Date.now() })}>
            <Plus className="size-5" /> Criar o primeiro
          </Button>
        </Empty>
      ) : (
        <>
          {groups.now.length > 0 && (
            <section>
              <SectionTitle>Para agora</SectionTitle>
              {list(groups.now)}
            </section>
          )}
          {groups.later.length > 0 && (
            <section>
              <SectionTitle>Mais tarde, hoje</SectionTitle>
              {list(groups.later)}
            </section>
          )}
          {groups.next.length > 0 && (
            <section>
              <SectionTitle>Próximos</SectionTitle>
              {list(groups.next)}
            </section>
          )}
          {groups.done.length > 0 && (
            <section>
              <button type="button" className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-muted" onClick={() => setShowDone((x) => !x)} aria-expanded={showDone}>
                <ChevronDown className={`size-4 transition ${showDone ? "rotate-180" : ""}`} /> Feitos ({groups.done.length})
              </button>
              {showDone && list(groups.done.slice(0, 30))}
            </section>
          )}
        </>
      )}

      <p className="text-center text-xs text-muted">
        O WhatsApp abre com a mensagem pronta — basta carregar em enviar. Os lembretes de cobrança usam sempre o saldo do dia.
      </p>

      {edit && <ReminderSheet key={edit.n} open onClose={() => setEdit(null)} reminder={edit.r} preset={edit.preset} />}
      {queue && <SendQueue onClose={() => setQueue(false)} />}
    </div>
  );
}

/** Goes through the reminders due now, one tap per message. */
function SendQueue({ onClose }: { onClose: () => void }) {
  const { db, pf, k, m, mutate } = useData();
  const [items] = useState(() => dueReminders(db, today()));
  const [i, setI] = useState(0);
  const r = items[i];
  const next = () => (i + 1 < items.length ? setI(i + 1) : onClose());
  if (!r) return null;
  const phone = reminderPhone(db, r);
  const text = reminderText(db, pf, k, m, r);
  const canSend = !!(phone && (r.message || r.kind));
  return (
    <Sheet open onClose={onClose} title={`Enviar lembretes · ${i + 1} de ${items.length}`}>
      <div className="grid gap-4">
        <div>
          <p className="text-lg font-bold">{r.title}</p>
          <p className="text-sm text-muted">{reminderRecipient(db, r)}</p>
        </div>
        {canSend ? <p className="max-h-60 overflow-auto rounded-2xl bg-bg p-3 text-sm whitespace-pre-line">{text}</p> : <p className="rounded-2xl bg-bg p-3 text-sm text-muted">Lembrete só para si (sem mensagem para enviar).</p>}
        {canSend ? (
          <a
            href={`https://wa.me/${normalizePhone(phone)}?text=${encodeURIComponent(text)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn w-full bg-forest text-white"
            onClick={() => {
              void mutate("reminder.done", { id: r.id, sent: true }).catch(() => {});
              next();
            }}
          >
            <MessageCircle className="size-5 text-lime" /> Enviar no WhatsApp
          </a>
        ) : (
          <Button
            block
            onClick={() => {
              void mutate("reminder.done", { id: r.id, sent: false }).catch(() => {});
              next();
            }}
          >
            Marcar como feito
          </Button>
        )}
        <Button tone="white" block onClick={next}>
          <SkipForward className="size-5" /> Saltar
        </Button>
      </div>
    </Sheet>
  );
}
