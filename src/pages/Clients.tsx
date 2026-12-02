import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ArrowLeft, Banknote, ChevronRight, MessageCircle, Pencil, Phone, Search, Trash2, UserPlus } from "lucide-react";
import { isOpen, type ClientView } from "../../shared/finance.ts";
import { formatDate, formatMT, formatPhone, waLink } from "../../shared/format.ts";
import { PAYMENT_METHODS } from "../../shared/types.ts";
import { useData } from "../lib/store.tsx";
import { ClientSheet, useQuick } from "../components/forms.tsx";
import { Avatar, Button, Empty, GradeBadge, LinkButton, Money, ProgressBar, SectionTitle, StatusChip } from "../components/ui.tsx";
import { Mascot } from "../components/Mascot.tsx";

type Filter = "todos" | "atraso" | "ativos" | "sem";

export function Clients() {
  const { pf, db } = useData();
  const quick = useQuick();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("todos");

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return pf.clients
      .filter((c) => !term || `${c.client.name} ${c.client.nickname ?? ""} ${c.client.phone} ${c.client.address ?? ""}`.toLowerCase().includes(term))
      .filter((c) => (filter === "atraso" ? c.daysLate > 0 : filter === "ativos" ? c.balance > 0 : filter === "sem" ? c.balance === 0 : true))
      .sort((a, b) => b.daysLate - a.daysLate || b.balance - a.balance || a.client.name.localeCompare(b.client.name));
  }, [pf, q, filter]);

  const counts = {
    todos: pf.clients.length,
    atraso: pf.clients.filter((c) => c.daysLate > 0).length,
    ativos: pf.clients.filter((c) => c.balance > 0).length,
    sem: pf.clients.filter((c) => c.balance === 0).length,
  };
  const collector = new Map(db.collectors.map((c) => [c.id, c.name]));

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl font-black">Clientes</h1>
        <Button onClick={() => quick.open("client")} small>
          <UserPlus className="size-4" strokeWidth={3} /> Novo
        </Button>
      </div>

      <div className="relative">
        <Search className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
        <input className="field pl-12" placeholder="Procurar por nome, telefone ou bairro" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Procurar clientes" />
      </div>

      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {(
          [
            ["todos", "Todos"],
            ["atraso", "Em atraso"],
            ["ativos", "Com saldo"],
            ["sem", "Sem dívida"],
          ] as [Filter, string][]
        ).map(([f, label]) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            aria-pressed={filter === f}
            className={`shrink-0 rounded-2xl border-2 border-b-4 px-4 py-2 text-sm font-extrabold transition ${filter === f ? "border-sky bg-sky-soft text-sky-dark" : "border-line bg-white text-muted"}`}
          >
            {label} <span className="opacity-60">{counts[f]}</span>
          </button>
        ))}
      </div>

      {pf.clients.length === 0 ? (
        <Empty title="Ainda sem clientes" text="Adiciona o primeiro cliente para começar a registar empréstimos." mascot={<Mascot mood="pensativo" size={96} />}>
          <Button onClick={() => quick.open("client")}>Adicionar cliente</Button>
        </Empty>
      ) : list.length === 0 ? (
        <p className="card p-6 text-center font-bold text-muted">Nenhum cliente encontrado.</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {list.map((c) => (
            <li key={c.client.id}>
              <Link to={`/clientes/${c.client.id}`} className="card card-press flex items-center gap-3 p-4">
                <Avatar name={c.client.name} size={48} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-black">
                    {c.client.name}
                    {c.client.nickname && <span className="font-bold text-muted"> · {c.client.nickname}</span>}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <GradeBadge grade={c.grade} />
                    {c.daysLate > 0 && <span className="chip bg-coral-soft text-coral-dark">{c.daysLate}d atraso</span>}
                    {c.client.collectorId && <span className="chip bg-bg text-muted">{collector.get(c.client.collectorId)}</span>}
                  </div>
                </div>
                <div className="text-right">
                  <Money cents={c.balance} className={`font-black ${c.balance === 0 ? "text-muted" : ""}`} />
                  <p className="text-xs font-bold text-muted">em aberto</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ClientDetail() {
  const { id } = useParams();
  const { pf, db, mutate } = useData();
  const nav = useNavigate();
  const quick = useQuick();
  const [edit, setEdit] = useState(false);
  const c: ClientView | undefined = id ? pf.clientById.get(id) : undefined;
  if (!c) return <Empty title="Cliente não encontrado" mascot={<Mascot mood="pensativo" size={80} />} />;

  const open = c.loans.filter(isOpen);
  const loanIds = new Set(c.loans.map((l) => l.loan.id));
  const payments = db.payments.filter((p) => loanIds.has(p.loanId)).sort((a, b) => b.date.localeCompare(a.date));
  const collector = db.collectors.find((x) => x.id === c.client.collectorId);
  const remove = async () => {
    if (!window.confirm(`Apagar ${c.client.name}? Esta ação não pode ser desfeita.`)) return;
    await mutate("client.delete", { id: c.client.id }, "Cliente apagado");
    nav("/clientes");
  };
  const info: [string, string | undefined][] = [
    ["Telefone", formatPhone(c.client.phone)],
    ["Alcunha", c.client.nickname],
    ["BI", c.client.idDocument],
    ["Morada", c.client.address],
    ["Trabalho", c.client.workplace],
    ["Fiador", c.client.guarantorName ? `${c.client.guarantorName}${c.client.guarantorPhone ? ` · ${formatPhone(c.client.guarantorPhone)}` : ""}` : undefined],
    ["Cobrador", collector?.name],
    ["Cliente desde", formatDate(c.client.createdAt.slice(0, 10), { month: "long", year: "numeric" })],
    ["Notas", c.client.notes],
  ];

  return (
    <div className="space-y-6">
      <button type="button" onClick={() => nav(-1)} className="flex items-center gap-1 font-extrabold text-muted hover:text-ink">
        <ArrowLeft className="size-5" /> Voltar
      </button>

      <section className="card p-5">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={c.client.name} size={72} />
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-black">{c.client.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <GradeBadge grade={c.grade} />
              {c.score !== null && <span className="chip bg-bg text-muted">{c.score}/100 pontos</span>}
            </div>
          </div>
          <div className="flex gap-2">
            <LinkButton href={waLink(c.client.phone, `Olá ${c.client.name.split(" ")[0]}! `)} tone="leaf" small>
              <MessageCircle className="size-4" strokeWidth={3} /> WhatsApp
            </LinkButton>
            <a href={`tel:+${c.client.phone}`} className="btn border-2 border-b-4 border-line-strong bg-white !px-3 !py-2 text-ink" aria-label="Ligar">
              <Phone className="size-4" strokeWidth={3} />
            </a>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-3 text-center">
          <div className="rounded-2xl bg-bg p-3">
            <p className="text-xs font-extrabold text-muted uppercase">Em aberto</p>
            <Money cents={c.balance} className="text-lg font-black" />
          </div>
          <div className="rounded-2xl bg-bg p-3">
            <p className="text-xs font-extrabold text-muted uppercase">Já pagou</p>
            <Money cents={c.totalPaid} className="text-lg font-black text-leaf-dark" />
          </div>
          <div className="rounded-2xl bg-bg p-3">
            <p className="text-xs font-extrabold text-muted uppercase">Emprestado</p>
            <Money cents={c.totalBorrowed} className="text-lg font-black text-sky-dark" />
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <section>
          <SectionTitle
            action={
              <Button small tone="sky" onClick={() => nav(`/emprestimos/novo?cliente=${c.client.id}`)}>
                <Banknote className="size-4" strokeWidth={3} /> Emprestar
              </Button>
            }
          >
            Empréstimos
          </SectionTitle>
          {c.loans.length === 0 ? (
            <p className="card p-5 font-bold text-muted">Ainda sem empréstimos.</p>
          ) : (
            <ul className="space-y-3">
              {[...c.loans]
                .sort((a, b) => Number(isOpen(b)) - Number(isOpen(a)) || b.loan.startDate.localeCompare(a.loan.startDate))
                .map((l) => (
                  <li key={l.loan.id} className="card p-4">
                    <Link to={`/emprestimos/${l.loan.id}`} className="block">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="font-black">
                            <Money cents={l.loan.principal} /> <span className="font-bold text-muted">· {formatDate(l.loan.startDate, { day: "numeric", month: "short", year: "numeric" })}</span>
                          </p>
                          <p className="text-sm font-bold text-muted">
                            Pago {formatMT(l.paid)} de {formatMT(l.totalDue)}
                          </p>
                        </div>
                        <StatusChip status={l.status} daysLate={l.daysLate} />
                      </div>
                      <ProgressBar value={l.progress} tone={l.status === "atrasado" ? "coral" : l.status === "quitado" ? "sky" : "leaf"} className="mt-3 h-3" />
                    </Link>
                    {isOpen(l) && (
                      <div className="mt-3 flex justify-end">
                        <Button small onClick={() => quick.open("payment", { loanId: l.loan.id })}>
                          Registar pagamento
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
            </ul>
          )}

          <div className="mt-6">
            <SectionTitle>Pagamentos</SectionTitle>
            {payments.length === 0 ? (
              <p className="card p-5 font-bold text-muted">Ainda sem pagamentos.</p>
            ) : (
              <ul className="card divide-y-2 divide-line">
                {payments.slice(0, 30).map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 p-3">
                    <div>
                      <p className="font-extrabold">{formatDate(p.date, { day: "numeric", month: "short", year: "numeric" })}</p>
                      <p className="text-xs font-bold text-muted">
                        {PAYMENT_METHODS[p.method]}
                        {p.note ? ` · ${p.note}` : ""}
                      </p>
                    </div>
                    <Money cents={p.amount} className="font-black text-leaf-dark" />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section>
          <SectionTitle
            action={
              <Button small tone="white" onClick={() => setEdit(true)}>
                <Pencil className="size-4" strokeWidth={3} /> Editar
              </Button>
            }
          >
            Ficha
          </SectionTitle>
          <dl className="card divide-y-2 divide-line">
            {info
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 p-3">
                  <dt className="text-sm font-extrabold text-muted">{k}</dt>
                  <dd className="text-right font-bold">{v}</dd>
                </div>
              ))}
          </dl>
          {open.length === 0 && c.loans.length === 0 && (
            <Button tone="ghost" small className="mt-3 !text-coral-dark" onClick={remove}>
              <Trash2 className="size-4" /> Apagar cliente
            </Button>
          )}
          {c.loans.length > 0 && (
            <Link to={`/emprestimos?cliente=${c.client.id}`} className="mt-3 flex items-center gap-1 text-sm font-extrabold text-sky-dark">
              Ver todos os empréstimos <ChevronRight className="size-4" />
            </Link>
          )}
        </section>
      </div>
      {edit && <ClientSheet open onClose={() => setEdit(false)} client={c.client} />}
    </div>
  );
}
