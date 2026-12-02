import { useEffect, useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import { BarChart3, Banknote, BookOpen, Home, LogOut, Menu, Plus, Receipt, Settings, Sparkles, UserPlus, Users, UsersRound, Wallet, HandCoins } from "lucide-react";
import { useData } from "../lib/store.tsx";
import { useQuick } from "./forms.tsx";
import { auth } from "../lib/api.ts";

const NAV = [
  { to: "/", label: "Início", icon: Home, end: true },
  { to: "/clientes", label: "Clientes", icon: Users },
  { to: "/emprestimos", label: "Empréstimos", icon: BookOpen },
  { to: "/caixa", label: "Caixa", icon: Wallet },
  { to: "/relatorios", label: "Relatórios", icon: BarChart3 },
  { to: "/equipa", label: "Equipa", icon: UsersRound },
  { to: "/assistente", label: "Assistente IA", icon: Sparkles, ai: true },
  { to: "/definicoes", label: "Definições", icon: Settings },
];

export function logout() {
  auth.set(null);
  window.dispatchEvent(new Event("caderno:logout"));
}

export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <span className="inline-grid shrink-0 place-items-center rounded-[30%] bg-forest" style={{ width: size, height: size }} aria-hidden>
      <svg viewBox="0 0 24 24" width={size * 0.56} height={size * 0.56} fill="none" stroke="var(--color-lime)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 4h9a3 3 0 0 1 3 3v13l-3-2-3 2-3-2-3 2V4z" />
        <path d="M9.5 9.5h5M9.5 13h3" />
      </svg>
    </span>
  );
}

function ActionMenu({ onClose }: { onClose: () => void }) {
  const quick = useQuick();
  const nav = useNavigate();
  const items: { label: string; sub: string; icon: ReactNode; run: () => void }[] = [
    { label: "Recebi um pagamento", sub: "Registar e enviar recibo", icon: <HandCoins />, run: () => quick.open("payment") },
    { label: "Novo empréstimo", sub: "Em 4 passos", icon: <Banknote />, run: () => nav("/emprestimos/novo") },
    { label: "Novo cliente", sub: "Ficha completa", icon: <UserPlus />, run: () => quick.open("client") },
    { label: "Despesa", sub: "Transporte, crédito, salários…", icon: <Receipt />, run: () => quick.open("expense") },
    { label: "Movimento de caixa", sub: "Pôr ou tirar dinheiro", icon: <Wallet />, run: () => quick.open("cash") },
  ];
  return (
    <motion.div className="fixed inset-0 z-40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="absolute inset-0 bg-ink/45 backdrop-blur-[2px]" onClick={onClose} />
      <motion.div
        className="absolute inset-x-3 bottom-28 mx-auto max-w-sm rounded-[28px] bg-white p-2 shadow-2xl lg:inset-x-auto lg:top-20 lg:right-8 lg:bottom-auto lg:w-96"
        initial={{ y: 24, opacity: 0, scale: 0.97 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 24, opacity: 0 }}
        transition={{ type: "spring", stiffness: 420, damping: 32 }}
      >
        {items.map((it, i) => (
          <button
            key={it.label}
            type="button"
            onClick={() => {
              onClose();
              it.run();
            }}
            className="flex w-full items-center gap-3.5 rounded-[22px] p-3 text-left transition hover:bg-[#f4f3ee]"
          >
            <span className={`grid size-11 shrink-0 place-items-center rounded-full [&>svg]:size-5 ${i === 0 ? "bg-lime text-forest" : "bg-[#f0eee8] text-forest"}`}>{it.icon}</span>
            <span className="min-w-0">
              <span className="block font-semibold">{it.label}</span>
              <span className="block text-sm text-muted">{it.sub}</span>
            </span>
          </button>
        ))}
      </motion.div>
    </motion.div>
  );
}

export function Layout() {
  const { db } = useData();
  const [menu, setMenu] = useState(false);
  const loc = useLocation();
  useEffect(() => {
    setMenu(false);
    window.scrollTo(0, 0);
  }, [loc.pathname]);

  return (
    <div className="min-h-dvh lg:pl-[17rem]">
      {/* desktop sidebar */}
      <aside className="fixed inset-y-3 left-3 z-30 hidden w-64 flex-col rounded-[28px] bg-white p-4 shadow-[0_8px_30px_-16px_rgb(15_26_21/0.18)] lg:flex">
        <div className="mb-7 flex items-center gap-3 px-2 pt-1">
          <BrandMark size={40} />
          <div className="min-w-0">
            <p className="text-lg leading-none font-bold tracking-tight">Caderno</p>
            <p className="mt-1 truncate text-xs text-muted">{db.settings.businessName}</p>
          </div>
        </div>
        <nav aria-label="Principal" className="flex flex-1 flex-col gap-1">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) => `flex items-center gap-3 rounded-full px-4 py-2.5 text-[0.92rem] font-semibold transition ${isActive ? "bg-forest text-white" : "text-muted hover:bg-[#f4f3ee] hover:text-ink"}`}
            >
              {({ isActive }) => (
                <>
                  <n.icon className={`size-[1.15rem] ${isActive && n.ai ? "text-lime" : ""}`} strokeWidth={2.2} />
                  {n.label}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <button type="button" onClick={() => setMenu(true)} className="btn mb-2 bg-lime text-forest">
          <Plus className="size-5" strokeWidth={2.6} /> Registar
        </button>
        <button type="button" onClick={logout} className="flex items-center gap-3 rounded-full px-4 py-2.5 text-[0.92rem] font-semibold text-muted hover:bg-[#f4f3ee]">
          <LogOut className="size-[1.15rem]" strokeWidth={2.2} /> Sair
        </button>
      </aside>

      <main id="main" className="mx-auto max-w-6xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-36 lg:px-8 lg:pt-8 lg:pb-12">
        <Outlet />
      </main>

      {/* mobile floating tab bar */}
      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:hidden">
        <div className="flex w-full max-w-sm items-center justify-between rounded-full bg-[#101a15] p-2 shadow-[0_14px_40px_-10px_rgb(15_26_21/0.55)]">
          <Tab to="/" icon={Home} label="Início" end />
          <Tab to="/clientes" icon={Users} label="Clientes" />
          <button
            type="button"
            aria-label="Registar"
            aria-expanded={menu}
            onClick={() => setMenu((x) => !x)}
            className={`grid size-14 place-items-center rounded-full bg-lime text-forest transition active:scale-95 ${menu ? "rotate-45" : ""}`}
          >
            <Plus className="size-7" strokeWidth={2.6} />
          </button>
          <Tab to="/assistente" icon={Sparkles} label="IA" />
          <Tab to="/mais" icon={Menu} label="Mais" />
        </div>
      </nav>

      <AnimatePresence>{menu && <ActionMenu onClose={() => setMenu(false)} />}</AnimatePresence>
    </div>
  );
}

function Tab({ to, icon: Icon, label, end }: { to: string; icon: typeof Home; label: string; end?: boolean }) {
  return (
    <NavLink to={to} end={end} aria-label={label} className="grid size-14 place-items-center rounded-full">
      {({ isActive }) => (
        <span className={`grid size-12 place-items-center rounded-full transition ${isActive ? "bg-white/12 text-lime" : "text-white/60"}`}>
          <Icon className="size-[1.35rem]" strokeWidth={2.2} />
        </span>
      )}
    </NavLink>
  );
}

export { NAV };
