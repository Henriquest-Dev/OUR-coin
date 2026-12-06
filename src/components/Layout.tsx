import { useEffect, useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import { History } from "./fa.tsx";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, BarChart3, Banknote, Bell, BookOpen, Briefcase, CalendarClock, Contact, Home, LayoutDashboard, LogOut, Menu, MessageCircle, Plus, Receipt, Settings, ShoppingCart, Package, Store, UserPlus, Users, UsersRound, Wallet, HandCoins, WifiOff, Zap } from "./fa.tsx";
import { dueReminders, reminderRecipient } from "../../shared/reminders.ts";
import { enablePush, notify, pushActive, setBadge } from "../lib/pwa.ts";
import { useData } from "../lib/store.tsx";
import { isLendingPath, isShopPath } from "../../shared/lending.ts";
import { useQuick } from "./forms.tsx";
import { offline } from "../lib/offline.ts";
import { auth, pendingAi, waitAi } from "../lib/api.ts";
import { AssistantIcon, BrandMark, Wordmark } from "./brand.tsx";
import { DropPage } from "./DropPage.tsx";
export { BrandMark };

type NavItem = { to: string; label: string; icon: typeof Home | typeof AssistantIcon; end?: boolean; ai?: boolean };

const PERSONAL: NavItem[] = [
  { to: "/", label: "Início", icon: Home, end: true },
  { to: "/carteiras", label: "Carteiras", icon: Wallet },
  { to: "/despesas", label: "Despesas", icon: Receipt },
  { to: "/historico", label: "Histórico", icon: History },
  { to: "/rendimentos", label: "Salário e comissões", icon: Briefcase },
  { to: "/cobrancas", label: "Empréstimos", icon: HandCoins },
  { to: "/pessoas", label: "Pessoas", icon: Contact },
];
/** the lending pages: one "Empréstimos" entry in Finanças opens them, with these tabs on top */
const LENDING: NavItem[] = [
  { to: "/cobrancas", label: "Painel", icon: LayoutDashboard },
  { to: "/clientes", label: "Clientes", icon: Users },
  { to: "/emprestimos", label: "Empréstimos", icon: BookOpen },
  { to: "/caixa", label: "Caixa", icon: Banknote },
  { to: "/relatorios", label: "Relatórios", icon: BarChart3 },
  { to: "/equipa", label: "Equipa", icon: UsersRound },
];
const SHOP: NavItem[] = [
  { to: "/negocio", label: "Painel", icon: Store, end: true },
  { to: "/negocio/clientes", label: "Clientes", icon: Users },
  { to: "/negocio/produtos", label: "Produtos", icon: Package },
  { to: "/negocio/caixa", label: "Caixa", icon: HandCoins },
  { to: "/negocio/relatorios", label: "Relatórios", icon: BarChart3 },
];
const SHARED: NavItem[] = [
  { to: "/lembretes", label: "Lembretes", icon: Bell },
  { to: "/assistente", label: "Assistente", icon: AssistantIcon, ai: true },
];
const NAV_GROUPS: { title: string; items: NavItem[]; panel?: Panel }[] = [
  { title: "Finanças", items: PERSONAL, panel: "pessoal" },
  { title: "Negócio", items: SHOP, panel: "negocio" },
  { title: "Geral", items: SHARED },
];
/** Two panels only: Finanças (money, wallets and lending) and Negócio (the shop). */
export type Panel = "pessoal" | "negocio";

/** Which panel the person is in, from the page they are on. Lending pages are part of Finanças. */
export function usePanel(): { panel: Panel; lendingPage: boolean } {
  const loc = useLocation();
  return { panel: isShopPath(loc.pathname) ? "negocio" : "pessoal", lendingPage: isLendingPath(loc.pathname) };
}

/** whether this person lends money (has loans or clients, or said so): shows the lending bits */
export const useLending = (): boolean => {
  const { db } = useData();
  return !!db.settings.lending || db.loans.length > 0 || db.clients.length > 0;
};

/** Finanças | Negócio switch, always on top: one tap changes panel. */
export function PanelSwitch({ className = "" }: { className?: string }) {
  const { panel } = usePanel();
  const nav = useNavigate();
  return (
    <div role="tablist" aria-label="Painel" className={`grid grid-cols-2 rounded-full bg-[#ebe9e2] p-1 text-sm font-semibold ${className}`}>
      {(
        [
          ["pessoal", "Finanças", "/"],
          ["negocio", "Negócio", "/negocio"],
        ] as const
      ).map(([k, label, to]) => (
        <button key={k} type="button" role="tab" aria-selected={panel === k} onClick={() => panel !== k && nav(to)} className="relative rounded-full px-3 py-2">
          {panel === k && <motion.span layoutId={`panel-pill-${className.includes("mb-4") ? "side" : "top"}`} className="absolute inset-0 rounded-full bg-forest shadow-sm" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
          <span className={`relative transition-colors ${panel === k ? "text-white" : "text-muted hover:text-ink"}`}>{label}</span>
        </button>
      ))}
    </div>
  );
}

/** chips on top of every lending page, so lending lives inside Finanças without crowding its menu */
function LendingTabs() {
  return (
    <nav aria-label="Empréstimos" className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:px-0">
      {LENDING.map((n) => (
        <NavLink
          key={n.to}
          to={n.to}
          end={n.to === "/emprestimos"}
          className={({ isActive }) => `flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold transition ${isActive ? "bg-forest text-white" : "bg-white text-muted shadow-sm hover:text-ink"}`}
        >
          <n.icon className="size-4" strokeWidth={2.2} />
          {n.label}
        </NavLink>
      ))}
    </nav>
  );
}

const SETTINGS: NavItem = { to: "/definicoes", label: "Definições", icon: Settings };
const BILLING: NavItem = { to: "/assinatura", label: "Assinatura", icon: Zap };
const NAV: NavItem[] = [...PERSONAL, ...LENDING.slice(1), ...SHOP, ...SHARED, BILLING, SETTINGS];

export function logout() {
  // the copy of the data kept for offline use does not stay on a phone someone signed out of
  offline.clearCopy();
  auth.set(null);
  window.dispatchEvent(new Event("ourcoin:logout"));
}

function ActionMenu({ onClose }: { onClose: () => void }) {
  const quick = useQuick();
  const nav = useNavigate();
  const { panel, lendingPage } = usePanel();
  const { db } = useData();
  const hasLoans = db.loans.length > 0;
  const all: { title: string; items: { label: string; sub: string; icon: ReactNode; run: () => void; lime?: boolean }[] }[] = [
    {
      title: "O meu dinheiro",
      items: [
        { label: "Gastei dinheiro", sub: "Despesa: chapa, comida, crédito…", icon: <ArrowUpRight />, run: () => quick.open("txn", { txnPreset: { kind: "despesa" } }), lime: true },
        { label: "Recebi dinheiro", sub: "Salário, venda, alguém me pagou", icon: <ArrowDownLeft />, run: () => quick.open("txn", { txnPreset: { kind: "receita" } }) },
        { label: "Passei entre carteiras", sub: "Ex.: do banco para o M-Pesa", icon: <ArrowLeftRight />, run: () => quick.open("txn", { txnPreset: { kind: "transferencia" } }) },
        { label: "Emprestei dinheiro", sub: "Sai de uma carteira, com prazos", icon: <Banknote />, run: () => nav("/emprestimos/novo") },
        ...(hasLoans ? [{ label: "Recebi pagamento de empréstimo", sub: "Entra numa carteira, com recibo", icon: <HandCoins />, run: () => quick.open("payment") }] : []),
        { label: "Despesa fixa", sub: "Renda, luz, escola…", icon: <CalendarClock />, run: () => quick.open("bill") },
        { label: "Lembrete", sub: "Conta a pagar, cobrança, mensagem", icon: <Bell />, run: () => quick.open("reminder") },
        { label: "Mensagem WhatsApp", sub: "Para qualquer número", icon: <MessageCircle />, run: () => quick.open("whatsapp") },
      ],
    },
    {
      title: "Empréstimos",
      items: [
        { label: "Novo cliente", sub: "Ficha completa", icon: <UserPlus />, run: () => quick.open("client") },
        { label: "Despesa dos empréstimos", sub: "Transporte, crédito, salários…", icon: <Receipt />, run: () => quick.open("expense") },
        { label: "Movimento de caixa", sub: "Pôr ou tirar dinheiro dos empréstimos", icon: <Wallet />, run: () => quick.open("cash") },
      ],
    },
    {
      title: "Negócio",
      items: [
        { label: "Nova venda", sub: "Produtos, a pronto ou fiado", icon: <ShoppingCart />, run: () => quick.open("sale") },
        { label: "Recebi fiado", sub: "Um cliente pagou o que devia", icon: <HandCoins />, run: () => quick.open("shopPay") },
        { label: "Saiu dinheiro da caixa", sub: "Renda, transporte, salários…", icon: <ArrowUpRight />, run: () => quick.open("shopMove", { moveKind: "saida" }) },
        { label: "Entrou dinheiro na caixa", sub: "Troco, um reforço…", icon: <ArrowDownLeft />, run: () => quick.open("shopMove", { moveKind: "entrada" }) },
        { label: "Chegou mercadoria", sub: "Repor o stock", icon: <Package />, run: () => quick.open("stock") },
        { label: "Novo cliente", sub: "Telefone, etiquetas, notas", icon: <UserPlus />, run: () => quick.open("shopCustomer") },
        { label: "Novo produto", sub: "Preço, custo e stock", icon: <Store />, run: () => quick.open("product") },
        { label: "Tarefa", sub: "Ligar, entregar, cobrar…", icon: <CalendarClock />, run: () => quick.open("shopTask") },
      ],
    },
  ];
  const [mine, lend, shop] = all;
  const groups = panel === "negocio" ? [shop, mine] : lendingPage ? [mine, lend] : [mine];
  for (const g of groups) for (const it of g.items) it.lime = false;
  groups[0].items[0].lime = true;
  return (
    <motion.div className="fixed inset-0 z-40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="absolute inset-0 bg-ink/45 backdrop-blur-[2px]" onClick={onClose} />
      <motion.div
        className="absolute inset-x-3 bottom-28 mx-auto max-h-[calc(100dvh-9rem)] max-w-sm overflow-y-auto overscroll-contain rounded-[28px] bg-white p-2 shadow-2xl lg:max-h-[calc(100dvh-7rem)] lg:inset-x-auto lg:top-20 lg:right-8 lg:bottom-auto lg:w-96"
        initial={{ y: 24, opacity: 0, scale: 0.97 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 24, opacity: 0 }}
        transition={{ type: "spring", stiffness: 420, damping: 32 }}
      >
        {groups.map((g) => (
          <div key={g.title}>
            <p className="px-3 pt-2 pb-1 text-xs font-bold tracking-wide text-muted uppercase">{g.title}</p>
            {g.items.map((it) => (
              <button
                key={it.label}
                type="button"
                onClick={() => {
                  onClose();
                  it.run();
                }}
                className="flex w-full items-center gap-3 rounded-[20px] px-3 py-2 text-left transition hover:bg-[#f4f3ee]"
              >
                <span className={`grid size-10 shrink-0 place-items-center rounded-full [&>svg]:size-5 ${it.lime ? "bg-lime text-forest" : "bg-[#f0eee8] text-forest"}`}>{it.icon}</span>
                <span className="min-w-0">
                  <span className="block font-semibold leading-tight">{it.label}</span>
                  <span className="block truncate text-[0.82rem] text-muted">{it.sub}</span>
                </span>
              </button>
            ))}
          </div>
        ))}
      </motion.div>
    </motion.div>
  );
}

/** While the app is open: badge on the icon and a notification when a reminder's time comes. */
function useReminderAlerts() {
  const { db, pf } = useData();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((x) => x + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    const due = dueReminders(db, pf.today);
    setBadge(due.length);
    const key = "ourcoin.notified";
    let seen: string[] = [];
    try {
      seen = JSON.parse(localStorage.getItem(key) ?? "[]");
    } catch {
      /* ignore */
    }
    const fresh = due.filter((r) => !seen.includes(`${r.id}@${r.date}`));
    if (!fresh.length) return;
    for (const r of fresh.slice(0, 3)) void notify(r.title, `${reminderRecipient(db, r)} · toque para enviar`, `rem-${r.id}`, `/lembretes?enviar=${encodeURIComponent(r.id)}`);
    try {
      localStorage.setItem(key, JSON.stringify([...seen, ...fresh.map((r) => `${r.id}@${r.date}`)].slice(-200)));
    } catch {
      /* ignore */
    }
  }, [db, pf.today, tick]);
}

/** Keeps this phone registered for alerts (e.g. after the server data moved or the browser renewed it). */
function usePushRefresh() {
  useEffect(() => {
    void pushActive()
      .then((on) => (on ? enablePush() : null))
      .catch(() => {});
  }, []);
}

/** Away from the chat while the assistant answers: keep following it and say when it is ready. */
function useAiWatcher(onChat: boolean) {
  const { toast } = useData();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const f = () => setTick((x) => x + 1);
    window.addEventListener("ourcoin:ai-pending", f);
    return () => window.removeEventListener("ourcoin:ai-pending", f);
  }, []);
  useEffect(() => {
    const p = pendingAi.get();
    if (!p || onChat) return;
    const ctrl = new AbortController();
    waitAi(p.jobId, undefined, ctrl.signal, p.started)
      .then(() => {
        pendingAi.set(null);
        toast("O assistente já respondeu. Abre o Assistente para ver.");
        if (document.visibilityState === "hidden") void notify("Assistente", "Já tenho a resposta.", `ai-${p.jobId}`, `/assistente?chat=${p.chatId}`);
      })
      .catch(() => {
        if (ctrl.signal.aborted) return;
        pendingAi.set(null);
        toast("O assistente não conseguiu responder. Tenta outra vez.", "erro");
      });
    return () => ctrl.abort();
  }, [onChat, tick, toast]);
}

/** thin bar while there is no network, or while changes made offline are still on the phone */
function NetBar() {
  const { offline, pending } = useData();
  if (!offline && !pending) return null;
  return (
    <div role="status" className="mb-3 flex items-center gap-2 rounded-2xl bg-[#fff4d6] px-4 py-2.5 text-sm font-semibold text-[#6b4e00]">
      <WifiOff className="size-4 shrink-0" />
      <span className="min-w-0">
        {offline ? "Sem rede. Podes continuar a registar: fica guardado no telefone." : "A enviar o que fizeste sem rede…"}
        {pending > 0 && <span className="font-normal"> {pending === 1 ? "1 alteração por enviar." : `${pending} alterações por enviar.`}</span>}
      </span>
    </div>
  );
}

export function Layout() {
  const { db, pf } = useData();
  useReminderAlerts();
  usePushRefresh();
  const dueCount = dueReminders(db, pf.today).length;
  const [menu, setMenu] = useState(false);
  const loc = useLocation();
  const { panel, lendingPage } = usePanel();
  useAiWatcher(loc.pathname === "/assistente");
  useEffect(() => {
    setMenu(false);
    window.scrollTo(0, 0);
  }, [loc.pathname]);

  return (
    <div className="min-h-dvh lg:pl-[17rem]">
      {/* desktop sidebar */}
      <aside className="fixed inset-y-3 left-3 z-30 hidden w-64 flex-col rounded-[28px] bg-white p-4 shadow-[0_8px_30px_-16px_rgb(15_26_21/0.18)] lg:flex">
        <div className="mb-5 flex items-center gap-3 px-2 pt-1">
          <BrandMark size={40} />
          <div className="min-w-0">
            <p className="text-lg leading-none"><Wordmark /></p>
            <p className="mt-1 truncate text-xs text-muted">{db.settings.businessName || db.settings.ownerName || "Finanças pessoais"}</p>
          </div>
        </div>
        <PanelSwitch className="mb-4" />
        <nav aria-label="Principal" className="-mx-1 flex flex-1 flex-col gap-0.5 overflow-y-auto px-1">
          {[{ title: "", items: panel === "negocio" ? SHOP : PERSONAL }, { title: "", items: SHARED }, { title: "end", items: [BILLING, SETTINGS] }].map((g, gi) => (
            <div key={gi} className={g.title === "end" ? "mt-auto" : gi ? "mt-3 border-t border-line pt-3" : ""}>
              {g.items.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  end={n.end}
                  className={({ isActive }) => `relative flex items-center gap-3 rounded-full px-4 py-2.5 text-[0.92rem] font-semibold transition-colors ${isActive || (n.to === "/cobrancas" && lendingPage) ? "text-white" : "text-muted hover:bg-[#f4f3ee] hover:text-ink"}`}
                >
                  {({ isActive: active }) => {
                    const isActive = active || (n.to === "/cobrancas" && lendingPage);
                    return (
                    <>
                      {isActive && <LiquidPill id="side-drop" className="bg-forest" />}
                      <n.icon className={`relative size-[1.15rem] ${isActive && n.ai ? "text-lime" : ""}`} strokeWidth={2.2} />
                      <span className="relative flex-1">{n.label}</span>
                      {n.to === "/lembretes" && dueCount > 0 && <span className={`relative grid min-w-6 place-items-center rounded-full px-1.5 text-xs font-bold ${isActive ? "bg-lime text-forest" : "bg-coral text-white"}`}>{dueCount}</span>}
                    </>
                    );
                  }}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <button type="button" onClick={() => setMenu(true)} className="btn mt-2 mb-1 bg-lime text-forest">
          <Plus className="size-5" strokeWidth={2.6} /> Registar
        </button>
        <button type="button" onClick={logout} className="flex items-center gap-3 rounded-full px-4 py-2.5 text-[0.92rem] font-semibold text-muted hover:bg-[#f4f3ee]">
          <LogOut className="size-[1.15rem]" strokeWidth={2.2} /> Sair
        </button>
      </aside>

      <main id="main" className="mx-auto max-w-6xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-36 lg:px-8 lg:pt-8 lg:pb-12">
        <NetBar />
        {lendingPage && !loc.pathname.startsWith("/emprestimos/novo") && (
          <>
            <PanelSwitch className="mb-3 lg:hidden" />
            <LendingTabs />
          </>
        )}
        <DropPage key={loc.pathname} id={loc.pathname}>
          <Outlet />
        </DropPage>
      </main>

      {/* mobile floating tab bar */}
      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:hidden">
        <div className="flex w-full max-w-sm items-center justify-between rounded-full bg-[#101a15] p-2 shadow-[0_14px_40px_-10px_rgb(15_26_21/0.55)]">
          {panel === "negocio" ? (
            <>
              <Tab to="/negocio" icon={Store} label="Negócio" end />
              <Tab to="/negocio/clientes" icon={Users} label="Clientes" />
            </>
          ) : (
            <>
              <Tab to="/" icon={Home} label="Início" end />
              <Tab to="/carteiras" icon={Wallet} label="Carteiras" />
            </>
          )}
          <button
            type="button"
            aria-label="Registar"
            aria-expanded={menu}
            onClick={() => setMenu((x) => !x)}
            className={`grid size-14 place-items-center rounded-full bg-lime text-forest transition active:scale-95 ${menu ? "rotate-45" : ""}`}
          >
            <Plus className="size-7" strokeWidth={2.6} />
          </button>
          <Tab to="/assistente" icon={AssistantIcon} label="Assistente" />
          <Tab to="/mais" icon={Menu} label="Mais" badge={dueCount} />
        </div>
      </nav>

      <AnimatePresence>{menu && <ActionMenu onClose={() => setMenu(false)} />}</AnimatePresence>
    </div>
  );
}

/**
 * The highlight behind the current tab: it slides to the new tab like a drop of liquid,
 * stretching on the way and settling with a small wobble.
 */
function LiquidPill({ id, className }: { id: string; className: string }) {
  return (
    <motion.span
      layoutId={id}
      aria-hidden
      className={`absolute inset-0 rounded-full ${className}`}
      transition={{ layout: { type: "spring", stiffness: 420, damping: 30, mass: 0.9 } }}
      initial={false}
      animate={{ scaleX: [1.28, 0.92, 1.03, 1], scaleY: [0.78, 1.08, 0.98, 1] }}
      style={{ originX: 0.5, originY: 0.5 }}
    />
  );
}

function Tab({ to, icon: Icon, label, end, badge = 0 }: { to: string; icon: typeof Home | typeof AssistantIcon; label: string; end?: boolean; badge?: number }) {
  return (
    <NavLink to={to} end={end} aria-label={badge ? `${label} (${badge} lembretes)` : label} className="grid size-14 place-items-center rounded-full">
      {({ isActive }) => (
        <span className={`relative grid size-12 place-items-center rounded-full transition-colors ${isActive ? "text-lime" : "text-white/60"}`}>
          {isActive && <LiquidPill id="tab-drop" className="bg-white/14" />}
          <Icon className="relative size-[1.35rem]" strokeWidth={2.2} />
          {badge > 0 && <span className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-coral ring-2 ring-[#101a15]" />}
        </span>
      )}
    </NavLink>
  );
}

export { NAV, NAV_GROUPS, SETTINGS, BILLING, LENDING, SHOP };
