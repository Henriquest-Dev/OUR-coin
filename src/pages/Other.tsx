import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { motion } from "motion/react";
import { ArrowLeftRight, Bell, CheckCircle2, WifiOff, HandCoins, Store, ChevronRight, FileDown, KeyRound, LogOut, MessageCircle, Pencil, Send, Trash2, UserPlus, UsersRound, Zap } from "../components/fa.tsx";
import { normalizePhone } from "../../shared/format.ts";
import { dailyReportMessage } from "../../shared/messages.ts";
import { dueReminders } from "../../shared/reminders.ts";
import { openWhatsApp } from "../lib/share.ts";
import { debtorsDoc } from "../lib/docs.ts";
import { DocButton } from "../components/whatsapp.tsx";
import { InstallCard } from "../components/install.tsx";
import { AiAvatar } from "../components/AiFace.tsx";
import type { Frequency, InterestMode } from "../../shared/types.ts";
import { FREQUENCIES } from "../../shared/types.ts";
import { collectorStats, dueToday } from "../../shared/finance.ts";
import { formatMT, formatPhone, monthOf, waLink } from "../../shared/format.ts";
import { useData } from "../lib/store.tsx";
import { api, ApiError } from "../lib/api.ts";
import { CollectorSheet } from "../components/forms.tsx";
import { Avatar, Button, Empty, Field, LinkButton, Money, SectionTitle, Segmented, Sheet, StateIcon, Toggle } from "../components/ui.tsx";
import { bigText, pinLock } from "../lib/prefs.ts";
import { offline } from "../lib/offline.ts";
import { useNudge } from "../components/FirstSteps.tsx";
import { BILLING, NAV_GROUPS, PanelSwitch, SETTINGS, logout, useLending, usePanel, useSecondPanel, type SecondPanel } from "../components/Layout.tsx";
import { ask } from "../components/Confirm.tsx";

/* ───────── Equipa ───────── */

export function Team() {
  const { db, pf, mutate } = useData();
  const [edit, setEdit] = useState<string | "novo" | null>(null);
  const stats = collectorStats(db, monthOf(pf.today));
  const due = dueToday(pf);
  const listFor = (collectorId: string) => {
    const mine = due.filter((d) => d.client.client.collectorId === collectorId);
    const c = db.collectors.find((x) => x.id === collectorId)!;
    return [
      `Olá ${c.name.split(" ")[0]}! Lista de cobrança de hoje:`,
      ``,
      ...mine.map(
        (d) =>
          `• ${d.client.client.name} — ${formatMT(d.amount)}${d.daysLate > 0 ? ` (${d.daysLate}d atraso)` : ""} — ${formatPhone(d.client.client.phone)}${d.client.client.address ? ` — ${d.client.client.address}` : ""}`,
      ),
      ``,
      `Total: ${formatMT(mine.reduce((s, d) => s + d.amount, 0))}. Lembra-te: sempre com respeito.`,
    ].join("\n");
  };
  const remove = async (id: string) => {
    if (!(await ask({ title: "Remover este cobrador?", text: "Os clientes dele passam a ser teus.", danger: true, ok: "Remover" }))) return;
    await mutate("collector.delete", { id }, "Cobrador removido");
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Equipa</h1>
        <Button small onClick={() => setEdit("novo")}>
          <UserPlus className="size-4" strokeWidth={3} /> Cobrador
        </Button>
      </div>
      {db.collectors.length === 0 ? (
        <Empty
          title="Trabalhas sozinho?"
          text="Se tiveres cobradores, adiciona-os aqui: atribuis clientes, envias a lista do dia por WhatsApp e vês a comissão de cada um."
          mascot={
            <StateIcon kind="empty">
              <UsersRound />
            </StateIcon>
          }
        >
          <Button onClick={() => setEdit("novo")}>Adicionar cobrador</Button>
        </Empty>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {stats.map((s) => {
            const todayCount = due.filter((d) => d.client.client.collectorId === s.collector.id).length;
            return (
              <li key={s.collector.id} className={`card p-5 ${s.collector.active ? "" : "opacity-60"}`}>
                <div className="flex items-center gap-3">
                  <Avatar name={s.collector.name} size={52} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-lg font-bold">{s.collector.name}</p>
                    <p className="text-sm font-bold text-muted">
                      {s.clients} clientes · comissão {s.collector.commissionPercent}%{s.collector.active ? "" : " · inativo"}
                    </p>
                  </div>
                  <button type="button" onClick={() => setEdit(s.collector.id)} className="text-muted hover:text-ink" aria-label="Editar">
                    <Pencil className="size-5" />
                  </button>
                  <button type="button" onClick={() => remove(s.collector.id)} className="text-muted hover:text-coral" aria-label="Remover">
                    <Trash2 className="size-5" />
                  </button>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-2xl bg-bg p-2">
                    <p className="text-[0.7rem] font-semibold text-muted">Cobrou no mês</p>
                    <Money cents={s.collected} compact className="font-bold text-leaf-dark" />
                  </div>
                  <div className="rounded-2xl bg-bg p-2">
                    <p className="text-[0.7rem] font-semibold text-muted">Comissão</p>
                    <Money cents={s.commission} compact className="font-bold" />
                  </div>
                  <div className="rounded-2xl bg-bg p-2">
                    <p className="text-[0.7rem] font-semibold text-muted">Hoje</p>
                    <p className="font-bold">{todayCount} cobranças</p>
                  </div>
                </div>
                {todayCount > 0 && (
                  <LinkButton href={waLink(s.collector.phone, listFor(s.collector.id))} small block className="mt-4">
                    <MessageCircle className="size-4" strokeWidth={3} /> Enviar lista de hoje
                  </LinkButton>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {edit && <CollectorSheet open onClose={() => setEdit(null)} collector={edit === "novo" ? undefined : db.collectors.find((c) => c.id === edit)} />}
    </div>
  );
}

/* ───────── Definições ───────── */

const PANELS: Record<SecondPanel, { title: string; sub: string; icon: typeof Store }> = {
  negocio: { title: "Negócio", sub: "Vendas, fiado, clientes, stock e caixa da loja", icon: Store },
  emprestimos: { title: "Empréstimos", sub: "Clientes, empréstimos, cobranças e cobradores", icon: HandCoins },
};

function PanelTile({ k, active, onClick }: { k: SecondPanel; active: boolean; onClick?: () => void }) {
  const P = PANELS[k];
  return (
    <motion.button
      layoutId={`panel-tile-${k}`}
      type="button"
      onClick={onClick}
      disabled={!onClick}
      transition={{ type: "spring", stiffness: 380, damping: 30 }}
      className={`flex w-full items-center gap-3 rounded-[22px] p-3 text-left ${active ? "bg-forest text-white shadow-[0_10px_30px_-12px_rgb(15_26_21/0.6)]" : "border-2 border-dashed border-line-strong bg-white text-ink enabled:hover:border-forest"}`}
    >
      <span className={`grid size-11 shrink-0 place-items-center rounded-full ${active ? "bg-lime text-forest" : "bg-[#f0eee8] text-forest"}`}>
        <P.icon className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block font-bold">{P.title}</span>
        <span className={`block text-xs ${active ? "text-white/70" : "text-muted"}`}>{P.sub}</span>
      </span>
    </motion.button>
  );
}

/**
 * The second panel next to Finanças: Empréstimos or Negócio. Only one is in the menu at a time so
 * the app stays simple; "Trocar" swaps them (the tiles fly into each other's place). Nothing is
 * deleted: the panel put away keeps all its data and comes back as it was.
 */
function PanelChoice() {
  const { db, mutate } = useData();
  const nav = useNavigate();
  const current = useSecondPanel();
  const [turn, setTurn] = useState(0);
  const other: SecondPanel = current === "negocio" ? "emprestimos" : "negocio";
  const put = (p: SecondPanel | "", ok: string) => void mutate("settings.update", { panel2: p }, ok).catch(() => {});
  const swap = () => {
    setTurn((t) => t + 1);
    put(other, `Agora tens o painel ${PANELS[other].title} ✓`);
  };
  const keeps = current === "emprestimos" ? db.loans.length + db.clients.length > 0 : current === "negocio" ? !!db.shop?.sales.length || !!db.shop?.customers.length : false;
  return (
    <section className="card p-5">
      <SectionTitle>O teu segundo painel</SectionTitle>
      <p className="mt-1 mb-4 text-sm text-muted">Ao lado de Finanças podes ter um painel para o teu trabalho. Só um fica no menu; trocas quando quiseres.</p>
      {current ? (
        <div className="grid items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
          <div>
            <p className="mb-1.5 px-1 text-xs font-bold tracking-wide text-muted uppercase">No menu</p>
            <PanelTile k={current} active onClick={() => nav(current === "negocio" ? "/negocio" : "/cobrancas")} />
          </div>
          <motion.button
            type="button"
            onClick={swap}
            aria-label={`Trocar para ${PANELS[other].title}`}
            animate={{ rotate: turn * 180 }}
            whileTap={{ scale: 0.9 }}
            transition={{ type: "spring", stiffness: 300, damping: 18 }}
            className="mx-auto mt-5 grid size-12 place-items-center rounded-full bg-lime text-forest shadow-sm sm:mt-5"
          >
            <ArrowLeftRight className="size-5 rotate-90 sm:rotate-0" />
          </motion.button>
          <div>
            <p className="mb-1.5 px-1 text-xs font-bold tracking-wide text-muted uppercase">Guardado</p>
            <PanelTile k={other} active={false} onClick={swap} />
          </div>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {(["negocio", "emprestimos"] as const).map((k) => (
            <PanelTile key={k} k={k} active={false} onClick={() => put(k, `Painel ${PANELS[k].title} à vista ✓`)} />
          ))}
        </div>
      )}
      {current && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="text-muted">{keeps ? "Ao trocar, nada se apaga: os dados ficam guardados e voltam quando trocares outra vez." : "Ao trocar, nada se apaga."}</p>
          <button type="button" onClick={() => put("", "Ficas só com Finanças")} className="font-semibold text-muted underline hover:text-ink">
            Só quero Finanças
          </button>
        </div>
      )}
    </section>
  );
}

/** how the app behaves for this person: evening nudge, Sunday summary, text size, PIN */
function AppWaySection() {
  const { db, mutate } = useData();
  const s = db.settings;
  const [big, setBig] = useState(bigText.get());
  // read on each render: the copy is refreshed whenever the data changes
  const copy = offline.load();
  const [pinOn, setPinOn] = useState(pinLock.on());
  const [pinSheet, setPinSheet] = useState(false);
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const save = (v: Parameters<typeof mutate<"settings.update">>[1], ok: string) => void mutate("settings.update", v, ok).catch(() => {});
  const nudge = useNudge();
  const nudgeOn = (on: boolean) => nudge(on, s.dailyNudge || "20:00");
  const Row = ({ title, sub, right }: { title: string; sub: string; right: ReactNode }) => (
    <div className="flex items-center gap-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        <p className="text-sm text-muted">{sub}</p>
      </div>
      {right}
    </div>
  );
  return (
    <section className="card p-5">
      <SectionTitle>A app à tua maneira</SectionTitle>
      <div className="divide-y divide-line">
        <Row
          title="Lembrete à noite"
          sub={s.dailyNudge ? `Às ${s.dailyNudge}: “Gastaste alguma coisa hoje?”` : "Uma notificação para não te esqueceres de registar"}
          right={
            <div className="flex items-center gap-2">
              {s.dailyNudge && (
                <input type="time" aria-label="Hora do lembrete" className="field !w-auto !py-1.5" value={s.dailyNudge} onChange={(e) => e.target.value && save({ dailyNudge: e.target.value }, `Lembrete às ${e.target.value} ✓`)} />
              )}
              <Toggle on={!!s.dailyNudge} onChange={(v) => void nudgeOn(v)} label="Lembrete à noite" />
            </div>
          }
        />
        <Row title="Resumo de domingo" sub="Quanto gastaste na semana e em quê, em palavras simples" right={<Toggle on={!!s.weeklySummary} onChange={(v) => save({ weeklySummary: v }, v ? "Resumo de domingo ligado ✓" : "Resumo de domingo desligado")} label="Resumo de domingo" />} />
        <Row
          title="Usar sem internet"
          sub={copy ? `Pronto: os teus dados estão guardados neste telefone (atualizados ${new Date(copy.at).toLocaleString("pt-MZ", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}). Sem rede, a app abre e regista; envia tudo quando a rede voltar.` : "Ainda não há cópia neste telefone. Fica guardada sozinha na próxima vez que abrires com internet."}
          right={<span className={`grid size-9 shrink-0 place-items-center rounded-full ${copy ? "bg-leaf-soft text-leaf-dark" : "bg-[#fff4d6] text-[#8a6300]"}`}>{copy ? <CheckCircle2 className="size-5" /> : <WifiOff className="size-5" />}</span>}
        />
        <Row
          title="Letras maiores"
          sub="Só neste telefone"
          right={
            <Toggle
              on={big}
              onChange={(v) => {
                bigText.set(v);
                setBig(v);
              }}
              label="Letras maiores"
            />
          }
        />
        <Row
          title="Bloquear com PIN"
          sub="Pede um PIN de 4 números ao abrir a app neste telefone"
          right={
            <Toggle
              on={pinOn}
              onChange={(v) => {
                if (v) {
                  setPin("");
                  setPin2("");
                  setPinSheet(true);
                } else void pinLock.set(null).then(() => setPinOn(false));
              }}
              label="Bloquear com PIN"
            />
          }
        />
      </div>
      <Sheet open={pinSheet} onClose={() => setPinSheet(false)} title="Escolhe um PIN">
        {/* not a <form>: this sits inside the settings form */}
        <div className="grid gap-4">
          <Field label="PIN (4 números)">{(id) => <input id={id} className="field text-center text-2xl tracking-[0.5em]" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} autoFocus />}</Field>
          <Field label="Repete o PIN" error={pin2.length === 4 && pin !== pin2 ? "Os PINs não são iguais" : undefined}>
            {(id) => <input id={id} className="field text-center text-2xl tracking-[0.5em]" inputMode="numeric" autoComplete="off" maxLength={4} value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ""))} />}
          </Field>
          <p className="text-sm text-muted">Se te esqueceres do PIN, entras outra vez com o teu email e palavra-passe.</p>
          <Button
            block
            disabled={!/^\d{4}$/.test(pin) || pin !== pin2}
            onClick={() =>
              void pinLock.set(pin).then(() => {
                setPinOn(true);
                setPinSheet(false);
              })
            }
          >
            Ligar o PIN
          </Button>
        </div>
      </Sheet>
    </section>
  );
}

export function SettingsPage() {
  const { db, mutate, aiEnabled } = useData();
  const lending = useLending();
  const s = db.settings;
  const [f, setF] = useState({
    businessName: s.businessName,
    ownerName: s.ownerName,
    defaultRate: String(s.defaultRate),
    defaultInstallments: String(s.defaultInstallments),
    suggestedLateFeePercent: String(s.suggestedLateFeePercent),
    rateWarningAnnualPercent: String(s.rateWarningAnnualPercent),
  });
  const [mode, setMode] = useState<InterestMode>(s.defaultInterestMode);
  const [freq, setFreq] = useState<Frequency>(s.defaultFrequency);
  const num = (v: string) => Number(v.replace(",", ".")) || 0;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void mutate(
      "settings.update",
      {
        businessName: f.businessName || "OurCoin",
        ownerName: f.ownerName,
        defaultRate: num(f.defaultRate),
        defaultInterestMode: mode,
        defaultFrequency: freq,
        defaultInstallments: Math.max(1, Math.round(num(f.defaultInstallments))),
        suggestedLateFeePercent: num(f.suggestedLateFeePercent),
        rateWarningAnnualPercent: num(f.rateWarningAnnualPercent),
      },
      "Definições guardadas ✓",
    ).catch(() => {});
  };
  return (
    <form onSubmit={submit} className="space-y-6">
      <h1 className="text-3xl font-bold">Definições</h1>
      <AccountSection />
      <section className="card grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Nome do negócio (opcional)">{(id) => <input id={id} className="field" value={f.businessName} onChange={set("businessName")} />}</Field>
        <Field label="O teu nome">{(id) => <input id={id} className="field" value={f.ownerName} onChange={set("ownerName")} />}</Field>
      </section>
      <PanelChoice />
      <AppWaySection />
      <WhatsAppSection />
      <InstallCard />
      {lending && (
      <section className="card grid gap-4 p-5">
        <SectionTitle>Valores por defeito nos empréstimos novos</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Juros (%)">{(id) => <input id={id} className="field" value={f.defaultRate} onChange={set("defaultRate")} inputMode="decimal" />}</Field>
          <Field label="Nº de prestações">
            {(id) => <input id={id} className="field" value={f.defaultInstallments} onChange={set("defaultInstallments")} inputMode="numeric" />}
          </Field>
          <Field label="Multa sugerida (%)" hint="Só uma sugestão; nunca é aplicada sozinha">
            {(id) => <input id={id} className="field" value={f.suggestedLateFeePercent} onChange={set("suggestedLateFeePercent")} inputMode="decimal" />}
          </Field>
        </div>
        <Field label="Tipo de juros">
          {() => (
            <Segmented
              label="Tipo de juros"
              value={mode}
              onChange={setMode}
              options={[
                { value: "total", label: "Sobre o total" },
                { value: "periodo", label: "Por prestação" },
              ]}
            />
          )}
        </Field>
        <Field label="Frequência">
          {() => (
            <Segmented
              label="Frequência"
              value={freq}
              onChange={setFreq}
              options={(Object.keys(FREQUENCIES) as Frequency[]).map((x) => ({
                value: x,
                label: FREQUENCIES[x].label,
              }))}
            />
          )}
        </Field>
        <Field label="Avisar quando a taxa anual passar de (%)">
          {(id) => <input id={id} className="field sm:max-w-xs" value={f.rateWarningAnnualPercent} onChange={set("rateWarningAnnualPercent")} inputMode="decimal" />}
        </Field>
      </section>
      )}
      <section className="card p-5">
        <SectionTitle
          action={<span className={`chip ${aiEnabled ? "bg-leaf-soft text-leaf-dark" : "bg-coral-soft text-coral-dark"}`}>{aiEnabled ? "Ligado" : "Indisponível"}</span>}
        >
          Assistente
        </SectionTitle>
        <p className="text-sm text-muted">
          {aiEnabled ? "Pronto para conversar por escrito ou por voz, com voz feminina ou masculina." : "O assistente não está disponível de momento. Tenta mais tarde."}
        </p>
      </section>
      <Link to="/introducao" className="card flex items-center gap-4 p-4 transition active:scale-[0.99]">
        <AiAvatar size={44} />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Ver a introdução outra vez</span>
          <span className="text-sm text-muted">Os ecrãs de boas-vindas com o que o OurCoin faz.</span>
        </span>
        <ChevronRight className="size-5 text-muted" />
      </Link>
      <div className="flex flex-wrap gap-3">
        <Button type="submit">Guardar</Button>
        <Button tone="white" onClick={logout}>
          <LogOut className="size-4" /> Sair
        </Button>
      </div>
    </form>
  );
}

/* ───────── WhatsApp ───────── */

/** The owner's own number: where reports and personal reminders go, and the sender shown on documents. */
function WhatsAppSection() {
  const { db, pf, k, m, mutate } = useData();
  const saved = db.settings.ownerPhone;
  const [phone, setPhone] = useState(saved ? formatPhone(saved) : "");
  const [busy, setBusy] = useState(false);
  const digits = normalizePhone(phone);
  const changed = digits !== saved;
  const connect = async () => {
    setBusy(true);
    try {
      await mutate("settings.update", { ownerPhone: digits ? phone : "" }, digits ? "WhatsApp ligado ✓" : "WhatsApp desligado");
    } catch {
      /* toast shown */
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card p-5">
      <SectionTitle action={<span className={`chip ${saved ? "bg-leaf-soft text-leaf-dark" : "bg-[#f0eee8] text-muted"}`}>{saved ? "Ligado" : "Por ligar"}</span>}>
        WhatsApp
      </SectionTitle>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1">
          <Field label="O meu número de WhatsApp" hint="Recebe aqui o resumo do dia e os seus lembretes. Ex.: 84 123 4567">
            {(id) => <input id={id} className="field" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="84 123 4567" />}
          </Field>
        </div>
        {(changed || !saved) && (
          <Button onClick={connect} disabled={busy || (!!phone && digits.length < 9)} className="mb-6">
            <MessageCircle className="size-4" /> {saved ? "Guardar número" : "Ligar WhatsApp"}
          </Button>
        )}
      </div>
      {saved && !changed && (
        <>
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-leaf-dark">
            <CheckCircle2 className="size-4" /> Ligado a {formatPhone(saved)}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button small tone="white" onClick={() => openWhatsApp(saved, "Olá! Este é um teste do OurCoin. Se recebeu esta mensagem, o WhatsApp está ligado.")}>
              <Send className="size-4" /> Testar
            </Button>
            <Button small tone="white" onClick={() => openWhatsApp(saved, dailyReportMessage(db, pf, k, m))}>
              <MessageCircle className="size-4" /> Resumo de hoje
            </Button>
            <DocButton small make={() => debtorsDoc(db, pf)} phone={saved} text="Lista de cobranças em aberto">
              Cobranças PDF
            </DocButton>
            <Link to="/lembretes" className="btn bg-white !px-4 !py-2.5 !text-sm text-ink shadow-sm">
              <Bell className="size-4" /> Lembretes
              {dueReminders(db, pf.today).length ? ` (${dueReminders(db, pf.today).length})` : ""}
            </Link>
          </div>
        </>
      )}
      <div className="mt-4 grid gap-2 rounded-2xl bg-bg p-3 text-sm text-muted sm:grid-cols-3">
        <p className="flex gap-2">
          <MessageCircle className="mt-0.5 size-4 shrink-0 text-forest" /> Mensagens de cobrança, recibos e extratos abrem já escritos na conversa certa.
        </p>
        <p className="flex gap-2">
          <FileDown className="mt-0.5 size-4 shrink-0 text-forest" /> Documentos em PDF seguem anexados pelo menu de partilha do telemóvel.
        </p>
        <p className="flex gap-2">
          <Bell className="mt-0.5 size-4 shrink-0 text-forest" /> Lembretes avisam na hora certa; um toque e a mensagem está enviada.
        </p>
      </div>
    </section>
  );
}

/* ───────── Mais (mobile) ───────── */

function ProfileCard() {
  const { user, db } = useData();
  return (
    <Link to="/definicoes" className="hero flex items-center gap-4 p-5 transition active:scale-[0.99]">
      <span className="grid size-14 shrink-0 place-items-center rounded-full bg-lime text-lg font-bold text-forest">
        {user.name
          .split(/\s+/)
          .map((x) => x[0])
          .slice(0, 2)
          .join("")
          .toUpperCase()}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-lg font-bold">{user.name}</span>
        <span className="block truncate text-sm text-white/65">{user.email}</span>
        {db.settings.businessName && db.settings.businessName !== "OurCoin" && (
          <span className="mt-1 inline-block rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-semibold text-lime">{db.settings.businessName}</span>
        )}
      </span>
      <ChevronRight className="size-5 text-white/60" />
    </Link>
  );
}

function PlanBanner() {
  return (
    <Link to="/assinatura" className="relative flex items-center gap-4 overflow-hidden rounded-[26px] bg-lime p-4 text-forest transition active:scale-[0.98]">
      <motion.span aria-hidden className="absolute -right-6 -bottom-10 size-32 rounded-full bg-white/40" animate={{ scale: [1, 1.2, 1] }} transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }} />
      <span className="relative grid size-12 shrink-0 place-items-center rounded-full bg-forest text-lime">
        <Zap className="size-6" />
      </span>
      <span className="relative min-w-0 flex-1">
        <span className="block font-bold">OurCoin Completo</span>
        <span className="block text-sm font-semibold text-forest/70">Todas as funções por 250 MT/mês</span>
      </span>
      <ChevronRight className="relative size-5" />
    </Link>
  );
}

export function More() {
  const { panel } = usePanel();
  const second = useSecondPanel();
  const groups = NAV_GROUPS.filter((g) => !g.panel || g.panel === "pessoal" || g.panel === second || g.panel === panel);
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">Mais</h1>
      <ProfileCard />
      <PlanBanner />
      <InstallCard compact />
      <PanelSwitch />
      {[...[...groups].sort((a, b) => Number(b.panel === panel) - Number(a.panel === panel)), { title: "Conta", items: [BILLING, SETTINGS] }].map((g) => (
        <section key={g.title}>
          <p className="mb-2 px-1 text-xs font-bold tracking-wider text-muted uppercase">{g.title}</p>
          <ul className="card divide-y divide-line overflow-hidden">
            {g.items
              .filter((n) => n.to !== "/")
              .map((n) => (
                <li key={n.to}>
                  <Link to={n.to} className="flex items-center gap-4 p-4 font-semibold hover:bg-bg">
                    <span className={`grid size-11 place-items-center rounded-full ${n.ai ? "bg-forest text-lime" : "bg-[#f0eee8] text-forest"}`}>
                      <n.icon className="size-6" strokeWidth={2.5} />
                    </span>
                    <span className="flex-1">{n.label}</span>
                    <ChevronRight className="text-muted" />
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}
      <ul className="card divide-y divide-line overflow-hidden">
        <li>
          <button type="button" onClick={logout} className="flex w-full items-center gap-4 p-4 font-semibold text-coral-dark hover:bg-bg">
            <span className="grid size-11 place-items-center rounded-full bg-coral-soft">
              <LogOut className="size-6" strokeWidth={2.5} />
            </span>
            Sair
          </button>
        </li>
      </ul>
    </div>
  );
}

/* ───────── Conta ───────── */

function AccountSection() {
  const { user, toast } = useData();
  const [open, setOpen] = useState(false);
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const save = async () => {
    setBusy(true);
    setErr("");
    try {
      await api.changePassword(cur, next);
      toast("Palavra-passe alterada ✓");
      setCur("");
      setNext("");
      setOpen(false);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Não foi possível alterar.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card p-5">
      <SectionTitle>Conta</SectionTitle>
      <div className="flex items-center gap-3">
        <Avatar name={user.name} size={48} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{user.name}</p>
          <p className="truncate text-sm text-muted">{user.email}</p>
        </div>
        <Button tone="white" small onClick={() => setOpen((x) => !x)} aria-expanded={open}>
          <KeyRound className="size-4" /> Palavra-passe
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted">
        Conta criada em{" "}
        {new Date(user.createdAt).toLocaleDateString("pt-PT", {
          day: "numeric",
          month: "long",
          year: "numeric",
        })}
        .
      </p>
      {open && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Palavra-passe atual">
            {(id) => <input id={id} type="password" className="field" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" />}
          </Field>
          <Field label="Nova palavra-passe" hint="Pelo menos 8 caracteres">
            {(id) => <input id={id} type="password" className="field" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />}
          </Field>
          {err && <p className="text-sm font-semibold text-coral-dark sm:col-span-2">{err}</p>}
          <div className="sm:col-span-2">
            <Button onClick={save} disabled={busy || !cur || next.length < 8}>
              {busy ? "A guardar…" : "Alterar palavra-passe"}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
