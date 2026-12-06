/*
 * Negócio: the panel for shops and small businesses. Painel (today at a glance), Clientes (CRM:
 * profile, fiado, history, tasks), Produtos (price, cost, stock), Caixa (money in and out by
 * payment method, closing the day) and Relatórios (best sellers, best customers, profit).
 */
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { motion } from "motion/react";
import type { Sale } from "../../shared/types.ts";
import { SHOP_PAY } from "../../shared/types.ts";
import { cashBetween, customerView, customerViews, fiadoReminder, lowStock, owedOn, receiptText, saleProfit, shopOf, shopReport, shopSummary, tillExpected } from "../../shared/shop.ts";
import { addDays, formatDate, formatMT, formatPhone } from "../../shared/format.ts";
import { useData } from "../lib/store.tsx";
import { openWhatsApp } from "../lib/share.ts";
import { useQuick } from "../components/forms.tsx";
import { Avatar, Button, Empty, SectionTitle } from "../components/ui.tsx";
import { ask } from "../components/Confirm.tsx";
import { PanelSwitch } from "../components/Layout.tsx";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  HandCoins,
  MessageCircle,
  Package,
  Pencil,
  Phone,
  Plus,
  Receipt,
  Search,
  ShoppingCart,
  Store,
  Trash2,
  UserPlus,
  Wallet,
} from "../components/fa.tsx";

const Tile = ({ label, value, sub, tone = "white" }: { label: string; value: string; sub?: string; tone?: "white" | "leaf" | "coral" | "sun" }) => (
  <div className={`rounded-[22px] p-4 ${{ white: "bg-white shadow-sm", leaf: "bg-leaf-soft", coral: "bg-coral-soft", sun: "bg-[#fff4d6]" }[tone]}`}>
    <p className="text-xs font-semibold text-muted">{label}</p>
    <p className="mt-0.5 text-lg font-bold tabular-nums">{value}</p>
    {sub && <p className="text-xs text-muted">{sub}</p>}
  </div>
);

/** the shop has no name yet: ask once, right on the panel */
function NameShop() {
  const { mutate } = useData();
  const [name, setName] = useState("");
  return (
    <section className="card p-5">
      <p className="text-lg font-bold">Como se chama o teu negócio?</p>
      <p className="mb-3 text-sm text-muted">Aparece nos recibos e nos lembretes que envias aos clientes.</p>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) void mutate("shop.settings", { name: name.trim() }, "Pronto ✓").catch(() => {});
        }}
      >
        <input className="field min-w-0 flex-1" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Mercearia da Rosa, Barbearia Top" aria-label="Nome do negócio" />
        <Button type="submit" disabled={!name.trim()}>
          Guardar
        </Button>
      </form>
    </section>
  );
}

/* ───────── Painel ───────── */

export function ShopHome() {
  const { db, pf, mutate } = useData();
  const quick = useQuick();
  const shop = shopOf(db);
  const s = shopSummary(db, pf.today);
  const recent = [...shop.sales].sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt)).slice(0, 5);
  const fresh = !shop.sales.length && !shop.customers.length && !shop.products.length;
  const actions = [
    { label: "Vender", icon: <ShoppingCart />, run: () => quick.open("sale"), lime: true },
    { label: "Recebi fiado", icon: <HandCoins />, run: () => quick.open("shopPay") },
    { label: "Saiu dinheiro", icon: <ArrowUpRight />, run: () => quick.open("shopMove", { moveKind: "saida" }) },
    { label: "Cliente", icon: <UserPlus />, run: () => quick.open("shopCustomer") },
  ];
  return (
    <div className="space-y-6">
      <PanelSwitch className="lg:hidden" />
      <header className="flex items-center gap-3">
        <span className="grid size-12 place-items-center rounded-full bg-forest text-lime">
          <Store className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted">O meu negócio</p>
          <h1 className="truncate text-xl font-bold">{shop.name || "Negócio"}</h1>
        </div>
      </header>

      {!shop.name && <NameShop />}

      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <div className="min-w-0 space-y-6">
          <section className="hero relative overflow-hidden p-5">
            <span className="absolute -top-16 -right-10 size-52 rounded-full bg-lime/15 blur-3xl" aria-hidden />
            <p className="relative text-sm font-semibold text-white/70">Vendas de hoje</p>
            <p className="relative mt-1 text-[2.4rem] leading-tight font-bold tabular-nums">{formatMT(s.todaySales)}</p>
            <div className="relative mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-white/75">
              <span>{s.todayCount === 1 ? "1 venda" : `${s.todayCount} vendas`}</span>
              {s.todayProfit > 0 && <span>lucro {formatMT(s.todayProfit, { compact: true })}</span>}
              <span>caixa {formatMT(s.todayCash.net, { compact: true })}</span>
            </div>
            <Button tone="sky" className="relative mt-4" onClick={() => quick.open("sale")}>
              <ShoppingCart className="size-5" /> Nova venda
            </Button>
          </section>

          <section className="grid grid-cols-4 gap-2">
            {actions.map((a) => (
              <button key={a.label} type="button" onClick={a.run} className="flex flex-col items-center gap-1.5 rounded-[22px] py-2 text-center text-sm font-semibold transition active:scale-95">
                <span className={`grid size-14 place-items-center rounded-full [&>svg]:size-6 ${a.lime ? "bg-lime text-forest" : "bg-white text-forest shadow-sm"}`}>{a.icon}</span>
                {a.label}
              </button>
            ))}
          </section>

          {fresh && (
            <section className="card p-5">
              <p className="font-bold">Começa assim</p>
              <ol className="mt-2 grid gap-2 text-sm">
                <li>
                  <button type="button" className="font-semibold text-forest underline" onClick={() => quick.open("product")}>
                    1. Junta os produtos ou serviços
                  </button>{" "}
                  com o preço (e o custo, para veres o lucro).
                </li>
                <li>
                  <button type="button" className="font-semibold text-forest underline" onClick={() => quick.open("shopCustomer")}>
                    2. Junta os clientes
                  </button>{" "}
                  que compram fiado ou que voltam sempre.
                </li>
                <li>
                  <button type="button" className="font-semibold text-forest underline" onClick={() => quick.open("sale")}>
                    3. Regista a primeira venda.
                  </button>
                </li>
              </ol>
            </section>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Tile label="Fiado por receber" value={formatMT(s.fiado)} sub={s.debtors.length ? `${s.debtors.length} cliente(s)` : "ninguém deve"} tone={s.fiado ? "sun" : "white"} />
            <Tile label="Vendas do mês" value={formatMT(s.monthSales, { compact: true })} sub={s.monthProfit ? `lucro ${formatMT(s.monthProfit, { compact: true })}` : undefined} />
          </div>

          {s.tasks.length > 0 && (
            <section className="space-y-3">
              <SectionTitle>Para fazer hoje</SectionTitle>
              <ul className="card divide-y divide-line overflow-hidden">
                {s.tasks.map((t) => {
                  const c = shop.customers.find((x) => x.id === t.customerId);
                  return (
                    <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                      <button type="button" aria-label="Feito" onClick={() => void mutate("shop.task.done", { id: t.id, done: true }, "Feito ✓").catch(() => {})} className="grid size-7 shrink-0 place-items-center rounded-full border-2 border-line-strong hover:border-leaf" />
                      <button type="button" onClick={() => quick.open("shopTask", { task: t })} className="min-w-0 flex-1 text-left">
                        <span className="block truncate font-semibold">{t.title}</span>
                        <span className={`block text-xs ${t.due < pf.today ? "text-coral-dark" : "text-muted"}`}>
                          {t.due < pf.today ? `atrasada · ${formatDate(t.due)}` : "hoje"}
                          {c ? ` · ${c.name}` : ""}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section className="space-y-3">
            <SectionTitle
              action={
                <Link to="/negocio/caixa" className="text-sm font-semibold text-muted hover:text-ink">
                  Caixa
                </Link>
              }
            >
              Últimas vendas
            </SectionTitle>
            {recent.length ? <SaleList sales={recent} /> : <p className="card p-6 text-center text-muted">Ainda sem vendas.</p>}
          </section>
        </div>

        <div className="min-w-0 space-y-6">
          <section className="space-y-3">
            <SectionTitle
              action={
                <Link to="/negocio/clientes?f=devem" className="text-sm font-semibold text-muted hover:text-ink">
                  Todos
                </Link>
              }
            >
              A cobrar
            </SectionTitle>
            {s.debtors.length ? (
              <ul className="card divide-y divide-line overflow-hidden">
                {s.debtors.slice(0, 5).map((v) => (
                  <li key={v.customer.id} className="flex items-center gap-3 px-4 py-3">
                    <Link to={`/negocio/clientes/${v.customer.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                      <Avatar name={v.customer.name} size={40} />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{v.customer.name}</span>
                        <span className="block text-xs text-muted">desde {formatDate(v.owingSince ?? pf.today)}</span>
                      </span>
                    </Link>
                    <span className="font-bold text-[#8a6300] tabular-nums">{formatMT(v.owes)}</span>
                    {v.customer.phone && (
                      <button type="button" aria-label={`Lembrar ${v.customer.name} no WhatsApp`} onClick={() => openWhatsApp(v.customer.phone, fiadoReminder(db, v))} className="grid size-9 place-items-center rounded-full bg-leaf-soft text-leaf-dark">
                        <MessageCircle className="size-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="card p-6 text-center text-muted">Ninguém deve nada.</p>
            )}
          </section>

          {s.low.length > 0 && (
            <section className="space-y-3">
              <SectionTitle
                action={
                  <Link to="/negocio/produtos" className="text-sm font-semibold text-muted hover:text-ink">
                    Produtos
                  </Link>
                }
              >
                Stock a acabar
              </SectionTitle>
              <ul className="card divide-y divide-line overflow-hidden">
                {s.low.slice(0, 6).map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                    <AlertTriangle className="size-4 shrink-0 text-[#c98a12]" />
                    <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
                    <span className={`text-sm font-bold ${p.stock! <= 0 ? "text-coral-dark" : "text-[#8a6300]"}`}>{p.stock! <= 0 ? "acabou" : `${p.stock} ${p.stock === 1 ? "fica" : "ficam"}`}</span>
                    <Button small tone="white" onClick={() => quick.open("stock", { productId: p.id })}>
                      Repor
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function SaleList({ sales }: { sales: Sale[] }) {
  const { db, mutate } = useData();
  const shop = shopOf(db);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <ul className="card divide-y divide-line overflow-hidden">
      {sales.map((s) => {
        const c = shop.customers.find((x) => x.id === s.customerId);
        const owed = owedOn(s);
        const isOpen = open === s.id;
        return (
          <li key={s.id}>
            <button type="button" onClick={() => setOpen(isOpen ? null : s.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-bg" aria-expanded={isOpen}>
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-leaf-soft">
                <Receipt className="size-5 text-leaf-dark" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{s.items.map((i) => (i.qty > 1 ? `${i.qty}× ${i.name}` : i.name)).join(", ")}</span>
                <span className="block truncate text-xs text-muted">
                  {[c?.name, owed ? `fiado ${formatMT(owed)}` : SHOP_PAY[s.method], formatDate(s.date)].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="shrink-0 font-bold tabular-nums text-leaf-dark">+{formatMT(s.total)}</span>
            </button>
            {isOpen && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} className="overflow-hidden bg-bg/60 px-4 pb-3">
                <ul className="py-2 text-sm">
                  {s.items.map((i, k) => (
                    <li key={k} className="flex justify-between gap-2 py-0.5">
                      <span>
                        {i.qty} × {i.name}
                      </span>
                      <span className="tabular-nums">{formatMT(Math.round(i.price * i.qty))}</span>
                    </li>
                  ))}
                  {s.discount > 0 && (
                    <li className="flex justify-between py-0.5 text-muted">
                      <span>Desconto</span>
                      <span>−{formatMT(s.discount)}</span>
                    </li>
                  )}
                  {saleProfit(s) > 0 && (
                    <li className="flex justify-between py-0.5 text-leaf-dark">
                      <span>Lucro</span>
                      <span>{formatMT(saleProfit(s))}</span>
                    </li>
                  )}
                </ul>
                <div className="flex flex-wrap gap-2">
                  <Button small tone="white" onClick={() => openWhatsApp(c?.phone, receiptText(db, s))}>
                    <MessageCircle className="size-4" /> Recibo
                  </Button>
                  <Button
                    small
                    tone="ghost"
                    className="!text-coral-dark"
                    onClick={() =>
                      void ask({ title: "Anular esta venda?", text: "Os produtos voltam ao stock e o fiado desta venda sai.", danger: true, ok: "Anular" }).then((ok) => {
                        if (ok) void mutate("shop.sale.delete", { id: s.id }, "Venda anulada").catch(() => {});
                      })
                    }
                  >
                    <Trash2 className="size-4" /> Anular
                  </Button>
                </div>
              </motion.div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/* ───────── Clientes ───────── */

export function ShopCustomers() {
  const { db, pf } = useData();
  const quick = useQuick();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState(() => new URLSearchParams(window.location.search).get("f") ?? "todos");
  const views = customerViews(db).filter((v) => !v.customer.archived);
  const tags = [...new Set(views.flatMap((v) => v.customer.tags ?? []))].slice(0, 8);
  const month = pf.today.slice(5, 7);
  const shown = views
    .filter((v) => {
      const n = q.trim().toLowerCase();
      if (n && !v.customer.name.toLowerCase().includes(n) && !(v.customer.phone ?? "").includes(n.replace(/\D/g, "") || "§")) return false;
      if (filter === "devem") return v.owes > 0;
      if (filter === "sumidos") return !!v.lastVisit && v.lastVisit < addDays(pf.today, -30);
      if (filter === "aniversario") return v.customer.birthday?.startsWith(month);
      if (filter.startsWith("tag:")) return v.customer.tags?.includes(filter.slice(4));
      return true;
    })
    .sort((a, b) => (filter === "devem" ? b.owes - a.owes : (b.lastVisit ?? "").localeCompare(a.lastVisit ?? "") || a.customer.name.localeCompare(b.customer.name)));
  const chips: [string, string][] = [
    ["todos", "Todos"],
    ["devem", "Devem"],
    ["sumidos", "Sumidos +30 dias"],
    ["aniversario", "Fazem anos este mês"],
    ...tags.map((t) => [`tag:${t}`, t] as [string, string]),
  ];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Clientes</h1>
          <p className="text-sm text-muted">{views.length} cliente(s)</p>
        </div>
        <Button small onClick={() => quick.open("shopCustomer")}>
          <UserPlus className="size-4" /> Cliente
        </Button>
      </div>
      <div className="relative">
        <Search className="absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" />
        <input className="field !pl-11" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Procurar por nome ou telefone" aria-label="Procurar cliente" />
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {chips.map(([k, l]) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-semibold ${filter === k ? "bg-forest text-white" : "bg-white shadow-sm"}`}>
            {l}
          </button>
        ))}
      </div>
      {!views.length ? (
        <Empty title="Ainda sem clientes" text="Junta quem compra fiado ou volta sempre: vês o que deve, o que compra e mandas lembretes no WhatsApp.">
          <Button onClick={() => quick.open("shopCustomer")}>
            <UserPlus className="size-5" /> Novo cliente
          </Button>
        </Empty>
      ) : shown.length ? (
        <ul className="card divide-y divide-line overflow-hidden">
          {shown.map((v) => (
            <li key={v.customer.id}>
              <Link to={`/negocio/clientes/${v.customer.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-bg">
                <Avatar name={v.customer.name} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{v.customer.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {[v.customer.tags?.join(", "), v.lastVisit ? `última compra ${formatDate(v.lastVisit)}` : "sem compras", v.customer.phone ? formatPhone(v.customer.phone) : ""].filter(Boolean).join(" · ")}
                  </span>
                </span>
                {v.owes > 0 ? <span className="rounded-full bg-[#fff4d6] px-2.5 py-1 text-sm font-bold text-[#8a6300] tabular-nums">{formatMT(v.owes, { compact: true })}</span> : <ChevronRight className="size-4 text-muted" />}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="card p-6 text-center text-muted">Nenhum cliente com este filtro.</p>
      )}
    </div>
  );
}

export function ShopCustomerPage() {
  const { id } = useParams();
  const { db, pf, mutate } = useData();
  const quick = useQuick();
  const nav = useNavigate();
  const shop = shopOf(db);
  const c = shop.customers.find((x) => x.id === id);
  if (!c) {
    return (
      <Empty title="Cliente não encontrado">
        <Button onClick={() => nav("/negocio/clientes")}>Ver clientes</Button>
      </Empty>
    );
  }
  const v = customerView(shop, c);
  const sales = shop.sales.filter((s) => s.customerId === c.id);
  const payments = shop.payments.filter((p) => p.customerId === c.id);
  const tasks = shop.tasks.filter((t) => t.customerId === c.id && !t.doneAt);
  const timeline = [
    ...sales.map((s) => ({ kind: "sale" as const, date: s.date, at: s.createdAt, s })),
    ...payments.map((p) => ({ kind: "pay" as const, date: p.date, at: p.createdAt, p })),
  ].sort((a, b) => (b.date + b.at).localeCompare(a.date + a.at));
  const counts = new Map<string, number>();
  for (const s of sales) for (const i of s.items) counts.set(i.name, (counts.get(i.name) ?? 0) + i.qty);
  const favourite = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const bday = c.birthday && c.birthday === pf.today.slice(5);
  return (
    <div className="space-y-5">
      <button type="button" onClick={() => nav(-1)} className="flex items-center gap-2 text-sm font-semibold text-muted">
        <ArrowLeft className="size-4" /> Clientes
      </button>
      <section className="card p-5">
        <div className="flex items-start gap-4">
          <Avatar name={c.name} size={60} />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-2xl font-bold">{c.name}</h1>
            {c.phone && <p className="text-muted">{formatPhone(c.phone)}</p>}
            {!!c.tags?.length && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {c.tags.map((t) => (
                  <span key={t} className="rounded-full bg-[#f0eee8] px-2.5 py-0.5 text-xs font-semibold">
                    {t}
                  </span>
                ))}
              </div>
            )}
          </div>
          <button type="button" aria-label="Editar cliente" onClick={() => quick.open("shopCustomer", { shopCustomer: c })} className="grid size-10 place-items-center rounded-full bg-[#f0eee8]">
            <Pencil className="size-4" />
          </button>
        </div>
        {bday && <p className="mt-3 rounded-2xl bg-leaf-soft p-3 text-sm font-semibold text-leaf-dark">🎂 Faz anos hoje!</p>}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Button small onClick={() => quick.open("sale", { customerId: c.id })}>
            <ShoppingCart className="size-4" /> Vender
          </Button>
          {v.owes > 0 && (
            <Button small tone="sky" onClick={() => quick.open("shopPay", { customerId: c.id })}>
              <HandCoins className="size-4" /> Pagou
            </Button>
          )}
          {c.phone && (
            <Button small tone="white" onClick={() => openWhatsApp(c.phone, v.owes ? fiadoReminder(db, v) : bday ? `Parabéns, ${c.name.split(/\s+/)[0]}! 🎉 Muitas felicidades da parte da ${shop.name || "nossa loja"}.` : `Olá ${c.name.split(/\s+/)[0]}! `)}>
              <MessageCircle className="size-4" /> WhatsApp
            </Button>
          )}
          {c.phone && (
            <a href={`tel:+${c.phone}`} className="btn bg-white !px-4 !py-2.5 !text-sm text-ink shadow-sm">
              <Phone className="size-4" /> Ligar
            </a>
          )}
        </div>
      </section>

      <div className="grid grid-cols-3 gap-2">
        <Tile label="Deve" value={formatMT(v.owes, { compact: true })} tone={v.owes ? "sun" : "white"} sub={v.owingSince ? `desde ${formatDate(v.owingSince)}` : undefined} />
        <Tile label="Já comprou" value={formatMT(v.spent, { compact: true })} sub={`${v.visits} compra(s)`} />
        <Tile label="Última vez" value={v.lastVisit ? formatDate(v.lastVisit) : "—"} sub={c.creditLimit ? `limite ${formatMT(c.creditLimit, { compact: true })}` : undefined} />
      </div>

      {(c.notes || favourite.length > 0) && (
        <section className="card grid gap-3 p-5">
          {favourite.length > 0 && (
            <p className="text-sm">
              <b>Compra mais:</b> {favourite.map(([n, q]) => `${n} (${q})`).join(", ")}
            </p>
          )}
          {c.notes && <p className="text-sm whitespace-pre-line text-muted">{c.notes}</p>}
        </section>
      )}

      <section className="space-y-3">
        <SectionTitle
          action={
            <Button small tone="white" onClick={() => quick.open("shopTask", { customerId: c.id })}>
              <Plus className="size-4" /> Tarefa
            </Button>
          }
        >
          Seguimento
        </SectionTitle>
        {tasks.length ? (
          <ul className="card divide-y divide-line overflow-hidden">
            {tasks.map((t) => (
              <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                <button type="button" aria-label="Feito" onClick={() => void mutate("shop.task.done", { id: t.id, done: true }, "Feito ✓").catch(() => {})} className="grid size-7 shrink-0 place-items-center rounded-full border-2 border-line-strong hover:border-leaf">
                  <Check className="size-3.5 opacity-0 hover:opacity-60" />
                </button>
                <button type="button" onClick={() => quick.open("shopTask", { task: t })} className="min-w-0 flex-1 text-left">
                  <span className="block truncate font-semibold">{t.title}</span>
                  <span className={`block text-xs ${t.due < pf.today ? "text-coral-dark" : "text-muted"}`}>{formatDate(t.due)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Nada pendente. Ex.: “Ligar sobre a encomenda na sexta”.</p>
        )}
      </section>

      <section className="space-y-3">
        <SectionTitle>Histórico</SectionTitle>
        {timeline.length ? (
          <ul className="card divide-y divide-line overflow-hidden">
            {timeline.map((e) =>
              e.kind === "sale" ? (
                <li key={e.s.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#f0eee8]">
                    <ShoppingCart className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{e.s.items.map((i) => (i.qty > 1 ? `${i.qty}× ${i.name}` : i.name)).join(", ")}</span>
                    <span className="block text-xs text-muted">
                      {formatDate(e.s.date)}
                      {owedOn(e.s) ? ` · fiado ${formatMT(owedOn(e.s))}` : ` · ${SHOP_PAY[e.s.method]}`}
                    </span>
                  </span>
                  <span className="font-bold tabular-nums">{formatMT(e.s.total)}</span>
                </li>
              ) : (
                <li key={e.p.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-leaf-soft">
                    <HandCoins className="size-4 text-leaf-dark" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">Pagou fiado</span>
                    <span className="block text-xs text-muted">
                      {formatDate(e.p.date)} · {SHOP_PAY[e.p.method]}
                    </span>
                  </span>
                  <span className="font-bold text-leaf-dark tabular-nums">−{formatMT(e.p.amount)}</span>
                  <button
                    type="button"
                    aria-label="Apagar pagamento"
                    onClick={() =>
                      void ask({ title: "Apagar este pagamento?", text: "O valor volta a ficar em dívida.", danger: true, ok: "Apagar" }).then((ok) => {
                        if (ok) void mutate("shop.payment.delete", { id: e.p.id }, "Pagamento apagado").catch(() => {});
                      })
                    }
                    className="grid size-8 place-items-center rounded-full text-muted hover:bg-black/5"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </li>
              ),
            )}
          </ul>
        ) : (
          <p className="card p-6 text-center text-muted">Ainda sem compras.</p>
        )}
      </section>
    </div>
  );
}

/* ───────── Produtos ───────── */

export function ShopProducts() {
  const { db } = useData();
  const quick = useQuick();
  const [q, setQ] = useState("");
  const all = shopOf(db).products.filter((p) => !p.archived);
  const low = new Set(lowStock(db).map((p) => p.id));
  const shown = all.filter((p) => !q.trim() || `${p.name} ${p.category ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => Number(low.has(b.id)) - Number(low.has(a.id)) || a.name.localeCompare(b.name));
  const worth = all.reduce((t, p) => t + (p.stock && p.stock > 0 ? Math.round((p.cost ?? 0) * p.stock) : 0), 0);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Produtos</h1>
          <p className="text-sm text-muted">
            {all.length} produto(s){worth ? ` · stock vale ${formatMT(worth)} (ao custo)` : ""}
          </p>
        </div>
        <div className="flex gap-2">
          <Button small tone="white" onClick={() => quick.open("stock")} disabled={!all.length}>
            <Package className="size-4" /> Mercadoria
          </Button>
          <Button small onClick={() => quick.open("product")}>
            <Plus className="size-4" /> Produto
          </Button>
        </div>
      </div>
      {all.length > 6 && (
        <div className="relative">
          <Search className="absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" />
          <input className="field !pl-11" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Procurar produto" aria-label="Procurar produto" />
        </div>
      )}
      {!all.length ? (
        <Empty title="Ainda sem produtos" text="Junta o que vendes (ou os serviços) com o preço. Com o custo, vês o lucro de cada venda; com a quantidade, o stock desce sozinho.">
          <Button onClick={() => quick.open("product")}>
            <Plus className="size-5" /> Novo produto
          </Button>
        </Empty>
      ) : (
        <ul className="card divide-y divide-line overflow-hidden">
          {shown.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => quick.open("product", { product: p })} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-bg">
                <span className={`grid size-11 shrink-0 place-items-center rounded-2xl ${low.has(p.id) ? "bg-[#fff4d6] text-[#8a6300]" : "bg-[#f0eee8]"}`}>
                  <Package className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{p.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {[p.category, p.cost ? `custo ${formatMT(p.cost)} · ganha ${formatMT(p.price - p.cost)}` : "sem custo"].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-bold tabular-nums">{formatMT(p.price)}</span>
                  {p.stock !== undefined && <span className={`block text-xs font-semibold ${p.stock <= 0 ? "text-coral-dark" : low.has(p.id) ? "text-[#8a6300]" : "text-muted"}`}>{p.stock <= 0 ? "esgotado" : `${p.stock} em stock`}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ───────── Caixa ───────── */

export function ShopCash() {
  const { db, pf } = useData();
  const quick = useQuick();
  const [day, setDay] = useState(pf.today);
  const shop = shopOf(db);
  const cash = cashBetween(db, day, day);
  const closing = shop.closings.find((c) => c.date === day);
  type Row = { id: string; at: string; title: string; sub: string; amount: number; onClick?: () => void };
  const rows: Row[] = [
    ...shop.sales
      .filter((s) => s.date === day && s.paid > 0)
      .map((s) => ({ id: s.id, at: s.createdAt, title: s.items.map((i) => i.name).join(", "), sub: `Venda · ${SHOP_PAY[s.method]}${shop.customers.find((c) => c.id === s.customerId) ? ` · ${shop.customers.find((c) => c.id === s.customerId)!.name}` : ""}`, amount: s.paid })),
    ...shop.payments.filter((p) => p.date === day).map((p) => ({ id: p.id, at: p.createdAt, title: `Fiado pago · ${shop.customers.find((c) => c.id === p.customerId)?.name ?? ""}`, sub: SHOP_PAY[p.method], amount: p.amount })),
    ...shop.moves
      .filter((m) => m.date === day && m.amount > 0)
      .map((m) => ({ id: m.id, at: m.createdAt, title: m.reason, sub: `${m.kind === "saida" ? "Saída" : "Entrada"} · ${SHOP_PAY[m.method]}`, amount: m.kind === "saida" ? -m.amount : m.amount, onClick: () => quick.open("shopMove", { move: m }) })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const methods = (Object.keys(SHOP_PAY) as (keyof typeof SHOP_PAY)[]).filter((k) => cash.by[k]);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Caixa</h1>
        <div className="flex gap-2">
          <Button small tone="white" onClick={() => quick.open("shopMove", { moveKind: "entrada" })}>
            <ArrowDownLeft className="size-4 text-leaf" /> Entrou
          </Button>
          <Button small onClick={() => quick.open("shopMove", { moveKind: "saida" })}>
            <ArrowUpRight className="size-4" /> Saiu
          </Button>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Dia anterior" onClick={() => setDay(addDays(day, -1))} className="grid size-11 place-items-center rounded-full bg-white shadow-sm">
          <ArrowLeft className="size-4" />
        </button>
        <p className="flex-1 text-center font-bold">{day === pf.today ? "Hoje" : formatDate(day, { weekday: "long", day: "numeric", month: "long" })}</p>
        <button type="button" aria-label="Dia seguinte" disabled={day >= pf.today} onClick={() => setDay(addDays(day, 1))} className="grid size-11 place-items-center rounded-full bg-white shadow-sm disabled:opacity-40">
          <ChevronRight className="size-4" />
        </button>
      </div>
      <section className="hero p-5">
        <p className="text-sm font-semibold text-white/70">Ficou na caixa</p>
        <p className={`text-[2.2rem] leading-tight font-bold tabular-nums ${cash.net < 0 ? "text-coral" : ""}`}>{formatMT(cash.net)}</p>
        <div className="mt-2 grid grid-cols-3 gap-2 text-sm">
          <span>
            <span className="block text-white/60">Vendas</span>
            <b className="tabular-nums">{formatMT(cash.sales, { compact: true })}</b>
          </span>
          <span>
            <span className="block text-white/60">Fiado pago</span>
            <b className="tabular-nums">{formatMT(cash.fiadoIn, { compact: true })}</b>
          </span>
          <span>
            <span className="block text-white/60">Saídas</span>
            <b className="tabular-nums">{formatMT(cash.out, { compact: true })}</b>
          </span>
        </div>
      </section>
      {methods.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {methods.map((k) => (
            <span key={k} className="rounded-full bg-white px-3.5 py-2 text-sm font-semibold shadow-sm">
              {SHOP_PAY[k]}: <span className={`tabular-nums ${cash.by[k] < 0 ? "text-coral-dark" : ""}`}>{formatMT(cash.by[k])}</span>
            </span>
          ))}
        </div>
      )}
      <section className="card flex flex-wrap items-center gap-3 p-4">
        <Wallet className="size-5 shrink-0 text-forest" />
        <p className="min-w-0 flex-1 text-sm">
          {closing ? (
            <>
              Dia fechado: contou <b>{formatMT(closing.counted)}</b>
              {closing.counted === closing.expected ? " · certo ✓" : closing.counted > closing.expected ? ` · ${formatMT(closing.counted - closing.expected)} a mais` : ` · faltaram ${formatMT(closing.expected - closing.counted)}`}
            </>
          ) : (
            <>
              Em dinheiro vivo devia haver <b>{formatMT(tillExpected(db, day))}</b> na caixa.
            </>
          )}
        </p>
        <Button small tone={closing ? "white" : "leaf"} onClick={() => quick.open("closeDay", { day })}>
          {closing ? "Contar outra vez" : "Fechar o dia"}
        </Button>
      </section>
      {rows.length ? (
        <ul className="card divide-y divide-line overflow-hidden">
          {rows.map((r) => (
            <li key={r.id}>
              <button type="button" disabled={!r.onClick} onClick={r.onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left enabled:hover:bg-bg">
                <span className={`grid size-10 shrink-0 place-items-center rounded-full ${r.amount < 0 ? "bg-coral-soft" : "bg-leaf-soft"}`}>{r.amount < 0 ? <ArrowUpRight className="size-4 text-coral-dark" /> : <ArrowDownLeft className="size-4 text-leaf-dark" />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{r.title}</span>
                  <span className="block truncate text-xs text-muted">{r.sub}</span>
                </span>
                <span className={`shrink-0 font-bold tabular-nums ${r.amount < 0 ? "" : "text-leaf-dark"}`}>
                  {r.amount < 0 ? "−" : "+"}
                  {formatMT(Math.abs(r.amount))}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="card p-6 text-center text-muted">Nada neste dia.</p>
      )}
    </div>
  );
}

/* ───────── Relatórios ───────── */

export function ShopReports() {
  const { db, pf } = useData();
  const [days, setDays] = useState(30);
  const r = shopReport(db, pf.today, days);
  const max = Math.max(1, ...r.days.map((d) => d.total));
  const methods = (Object.keys(SHOP_PAY) as (keyof typeof SHOP_PAY)[]).filter((k) => r.byMethod[k] > 0);
  const totalIn = methods.reduce((t, k) => t + r.byMethod[k], 0);
  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-bold">Relatórios</h1>
      <div className="grid grid-cols-3 gap-1 rounded-full bg-[#ebe9e2] p-1 text-sm font-semibold">
        {[7, 30, 90].map((n) => (
          <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)} className={`rounded-full py-2 ${days === n ? "bg-forest text-white" : "text-muted"}`}>
            {n} dias
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Vendas" value={formatMT(r.total, { compact: true })} sub={`${r.count} venda(s)`} />
        <Tile label="Lucro" value={formatMT(r.profit, { compact: true })} sub={r.total ? `${Math.round((r.profit / r.total) * 100)}% das vendas` : undefined} tone="leaf" />
        <Tile label="Venda média" value={formatMT(r.average, { compact: true })} />
        <Tile label="Fiado por receber" value={formatMT(shopSummary(db, pf.today).fiado, { compact: true })} tone="sun" />
      </div>
      <section className="card p-5">
        <SectionTitle>Vendas por dia</SectionTitle>
        <div className="mt-3 flex h-28 items-end gap-[2px]" role="img" aria-label={`Vendas dos últimos ${days} dias`}>
          {r.days.map((d) => (
            <div key={d.date} title={`${formatDate(d.date)}: ${formatMT(d.total)}`} className={`flex-1 rounded-t ${d.date === pf.today ? "bg-lime" : "bg-forest"}`} style={{ height: `${Math.max(3, (d.total / max) * 100)}%`, opacity: d.total ? 1 : 0.15 }} />
          ))}
        </div>
      </section>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="space-y-3">
          <SectionTitle>O que mais vende</SectionTitle>
          {r.products.length ? (
            <ul className="card divide-y divide-line overflow-hidden">
              {r.products.slice(0, 8).map((p, i) => (
                <li key={p.name + i} className="flex items-center gap-3 px-4 py-3">
                  <span className="w-5 text-center font-bold text-muted">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{p.name}</span>
                    <span className="block text-xs text-muted">
                      {p.qty} vendido(s){p.profit ? ` · lucro ${formatMT(p.profit)}` : ""}
                    </span>
                  </span>
                  <span className="font-bold tabular-nums">{formatMT(p.total, { compact: true })}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="card p-6 text-center text-muted">Sem vendas neste período.</p>
          )}
        </section>
        <section className="space-y-3">
          <SectionTitle>Melhores clientes</SectionTitle>
          {r.customers.length ? (
            <ul className="card divide-y divide-line overflow-hidden">
              {r.customers.slice(0, 8).map((x) => (
                <li key={x.customer!.id}>
                  <Link to={`/negocio/clientes/${x.customer!.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-bg">
                    <Avatar name={x.customer!.name} size={36} />
                    <span className="min-w-0 flex-1 truncate font-semibold">{x.customer!.name}</span>
                    <span className="font-bold tabular-nums">{formatMT(x.total, { compact: true })}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="card p-6 text-center text-muted">Ainda sem vendas com cliente.</p>
          )}
        </section>
      </div>
      {totalIn > 0 && (
        <section className="card p-5">
          <SectionTitle>Como te pagam</SectionTitle>
          <div className="mt-3 flex h-3 overflow-hidden rounded-full">
            {methods.map((k, i) => (
              <div key={k} style={{ width: `${(r.byMethod[k] / totalIn) * 100}%` }} className={["bg-forest", "bg-lime", "bg-leaf", "bg-[#c98a12]", "bg-coral", "bg-ink"][i % 6]} />
            ))}
          </div>
          <ul className="mt-3 grid grid-cols-2 gap-2 text-sm">
            {methods.map((k, i) => (
              <li key={k} className="flex items-center gap-2">
                <span className={`size-2.5 rounded-full ${["bg-forest", "bg-lime", "bg-leaf", "bg-[#c98a12]", "bg-coral", "bg-ink"][i % 6]}`} />
                {SHOP_PAY[k]} <b className="ml-auto tabular-nums">{Math.round((r.byMethod[k] / totalIn) * 100)}%</b>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

