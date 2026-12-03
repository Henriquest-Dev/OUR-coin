import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { ArrowRight, ChevronRight, LogOut, MessageCircle, Pencil, Trash2, UserPlus, UsersRound } from "lucide-react";
import type { Frequency, InterestMode } from "../../shared/types.ts";
import { FREQUENCIES } from "../../shared/types.ts";
import { collectorStats, dueToday } from "../../shared/finance.ts";
import { formatMT, formatPhone, monthOf, waLink } from "../../shared/format.ts";
import { useData } from "../lib/store.tsx";
import { api, ApiError, auth } from "../lib/api.ts";
import { CollectorSheet } from "../components/forms.tsx";
import { Avatar, Button, Empty, Field, LinkButton, Money, SectionTitle, Segmented, StateIcon } from "../components/ui.tsx";
import { BrandMark, NAV, logout } from "../components/Layout.tsx";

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
      `Olá ${c.name.split(" ")[0]}! 👋 Lista de cobrança de hoje:`,
      ``,
      ...mine.map((d) => `• ${d.client.client.name} — ${formatMT(d.amount)}${d.daysLate > 0 ? ` (${d.daysLate}d atraso)` : ""} — ${formatPhone(d.client.client.phone)}${d.client.client.address ? ` — ${d.client.client.address}` : ""}`),
      ``,
      `Total: ${formatMT(mine.reduce((s, d) => s + d.amount, 0))}. Lembra-te: sempre com respeito. 🙏`,
    ].join("\n");
  };
  const remove = async (id: string) => {
    if (!window.confirm("Remover este cobrador? Os clientes dele passam a ser teus.")) return;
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
        <Empty title="Trabalhas sozinho?" text="Se tiveres cobradores, adiciona-os aqui: atribuis clientes, envias a lista do dia por WhatsApp e vês a comissão de cada um." mascot={<StateIcon kind="empty"><UsersRound /></StateIcon>}>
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

export function SettingsPage() {
  const { db, mutate, aiEnabled, storage } = useData();
  const s = db.settings;
  const [f, setF] = useState({
    businessName: s.businessName,
    ownerName: s.ownerName,
    ownerPhone: s.ownerPhone,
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
        ownerPhone: f.ownerPhone,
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
      <section className="card grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Nome do negócio">{(id) => <input id={id} className="field" value={f.businessName} onChange={set("businessName")} />}</Field>
        <Field label="O teu nome">{(id) => <input id={id} className="field" value={f.ownerName} onChange={set("ownerName")} />}</Field>
        <Field label="O teu WhatsApp" hint="Para receberes o resumo do dia. Ex.: 84 123 4567">
          {(id) => <input id={id} className="field" value={f.ownerPhone} onChange={set("ownerPhone")} inputMode="tel" />}
        </Field>
      </section>
      <section className="card grid gap-4 p-5">
        <SectionTitle>Valores por defeito nos empréstimos novos</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Juros (%)">{(id) => <input id={id} className="field" value={f.defaultRate} onChange={set("defaultRate")} inputMode="decimal" />}</Field>
          <Field label="Nº de prestações">{(id) => <input id={id} className="field" value={f.defaultInstallments} onChange={set("defaultInstallments")} inputMode="numeric" />}</Field>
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
          {() => <Segmented label="Frequência" value={freq} onChange={setFreq} options={(Object.keys(FREQUENCIES) as Frequency[]).map((x) => ({ value: x, label: FREQUENCIES[x].label }))} />}
        </Field>
        <Field label="Avisar quando a taxa anual passar de (%)">{(id) => <input id={id} className="field sm:max-w-xs" value={f.rateWarningAnnualPercent} onChange={set("rateWarningAnnualPercent")} inputMode="decimal" />}</Field>
      </section>
      <section className="card flex items-center gap-4 p-5">
        <span className={`size-3 rounded-full ${storage === "postgres" ? "bg-leaf" : "bg-sun"}`} />
        <p className="font-bold">
          {storage === "postgres"
            ? "Dados guardados na base de dados PostgreSQL."
            : storage === "netlify-blobs"
              ? "Dados guardados no Netlify Blobs. Para usar uma base de dados, liga a Netlify DB (ou define DATABASE_URL)."
              : "Dados guardados num ficheiro local (modo de desenvolvimento)."}
        </p>
      </section>
      <section className="card flex items-center gap-4 p-5">
        <span className={`size-3 rounded-full ${aiEnabled ? "bg-leaf" : "bg-coral"}`} />
        <p className="font-bold">{aiEnabled ? "Assistente ligado." : "Assistente desligado: falta OPENROUTER_API_KEY no Netlify."}</p>
      </section>
      <div className="flex flex-wrap gap-3">
        <Button type="submit">Guardar</Button>
        <Button tone="white" onClick={logout}>
          <LogOut className="size-4" /> Sair
        </Button>
      </div>
    </form>
  );
}

/* ───────── Mais (mobile) ───────── */

export function More() {
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">Mais</h1>
      <ul className="card divide-y divide-line overflow-hidden">
        {NAV.filter((n) => n.to !== "/").map((n) => (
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

/* ───────── Login ───────── */

export function Login({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const { token } = await api.login(pw);
      auth.set(token);
      onDone();
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.message : "Não foi possível entrar.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="hero flex min-h-dvh flex-col !rounded-none px-6 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:grid lg:grid-cols-2 lg:items-center lg:gap-16 lg:px-16">
      <div className="mx-auto w-full max-w-md lg:mx-0">
        <div className="flex items-center gap-3">
          <BrandMark size={44} />
          <span className="text-xl font-bold tracking-tight">
            Our<span className="text-lime">Coin</span>
          </span>
        </div>
        <h1 className="mt-10 text-[2.75rem] leading-[1.05] font-bold tracking-tight lg:text-6xl">
          O teu dinheiro,
          <br />
          <span className="text-lime">bem cuidado.</span>
        </h1>
        <p className="mt-4 max-w-sm text-white/70">Clientes, empréstimos, cobranças e caixa num só lugar — com um assistente que te avisa de tudo.</p>
        {/* decorative stat stack */}
        <div className="relative mt-10 hidden h-44 sm:block" aria-hidden>
          <div className="absolute top-6 left-10 w-60 rotate-[-6deg] rounded-[22px] bg-white/10 p-4 backdrop-blur">
            <p className="text-xs text-white/60">Cobrado hoje</p>
            <p className="text-2xl font-bold">12 450 MT</p>
          </div>
          <div className="absolute top-0 left-0 w-56 rounded-[22px] bg-lime p-4 text-forest shadow-xl">
            <p className="text-xs font-semibold opacity-70">Meta do dia</p>
            <p className="text-2xl font-bold">86%</p>
            <div className="mt-2 flex gap-1">
              {Array.from({ length: 14 }, (_, i) => (
                <span key={i} className={`h-1.5 flex-1 rounded-full ${i < 12 ? "bg-forest" : "bg-forest/20"}`} />
              ))}
            </div>
          </div>
        </div>
      </div>
      <form onSubmit={submit} className="mx-auto mt-auto w-full max-w-md rounded-[28px] bg-white p-6 text-ink lg:mt-0">
        <h2 className="text-xl font-bold tracking-tight">Entrar</h2>
        <p className="mb-5 text-sm text-muted">Usa a palavra-passe do teu OurCoin.</p>
        <label className="label" htmlFor="pw">
          Palavra-passe
        </label>
        <input id="pw" type="password" className="field" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus autoComplete="current-password" required />
        {err && <p className="mt-2 text-sm font-semibold text-coral-dark">{err}</p>}
        <Button type="submit" block className="mt-5" disabled={busy || !pw}>
          {busy ? "A entrar…" : "Entrar"} <ArrowRight className="size-4" />
        </Button>
      </form>
    </div>
  );
}
