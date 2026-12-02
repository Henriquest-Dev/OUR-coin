import { useEffect, useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import { BarChart3, Banknote, BookOpen, Home, LogOut, Menu, Plus, Receipt, Settings, Sparkles, UserPlus, Users, UsersRound, Wallet, HandCoins, Flame } from "lucide-react";
import { useData } from "../lib/store.tsx";
import { useQuick } from "./forms.tsx";
import { Mascot } from "./Mascot.tsx";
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

function ActionMenu({ onClose }: { onClose: () => void }) {
  const quick = useQuick();
  const nav = useNavigate();
  const items: { label: string; icon: ReactNode; cls: string; run: () => void }[] = [
    { label: "Recebi um pagamento", icon: <HandCoins />, cls: "bg-leaf border-leaf-dark", run: () => quick.open("payment") },
    { label: "Novo empréstimo", icon: <Banknote />, cls: "bg-sky border-sky-dark", run: () => nav("/emprestimos/novo") },
    { label: "Novo cliente", icon: <UserPlus />, cls: "bg-grape border-grape-dark", run: () => quick.open("client") },
    { label: "Despesa", icon: <Receipt />, cls: "bg-coral border-coral-dark", run: () => quick.open("expense") },
    { label: "Movimento de caixa", icon: <Wallet />, cls: "bg-sun border-sun-dark", run: () => quick.open("cash") },
  ];
  return (
    <motion.div className="fixed inset-0 z-40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-24 flex flex-col items-center gap-3 px-6 lg:bottom-auto lg:top-24 lg:right-8 lg:left-auto lg:items-end">
        {items.map((it, i) => (
          <motion.button
            key={it.label}
            type="button"
            initial={{ y: 20, opacity: 0, scale: 0.9 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.04, type: "spring", stiffness: 400, damping: 24 }}
            onClick={() => {
              onClose();
              it.run();
            }}
            className={`btn w-full max-w-xs justify-start border-b-4 text-white ${it.cls} ${it.cls.includes("bg-sun") ? "!text-ink" : ""}`}
          >
            <span className="[&>svg]:size-5 [&>svg]:stroke-[3]">{it.icon}</span>
            {it.label}
          </motion.button>
        ))}
      </div>
    </motion.div>
  );
}

export function Layout() {
  const { db, m } = useData();
  const [menu, setMenu] = useState(false);
  const loc = useLocation();
  useEffect(() => {
    setMenu(false);
    window.scrollTo(0, 0);
  }, [loc.pathname]);

  return (
    <div className="min-h-dvh lg:pl-64">
      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r-2 border-line bg-white p-4 lg:flex">
        <div className="mb-6 flex items-center gap-2 px-2">
          <Mascot size={48} mood={m.progress >= 1 ? "festa" : "feliz"} />
          <div>
            <p className="text-xl leading-none font-black text-leaf-dark">caderno</p>
            <p className="truncate text-xs font-bold text-muted">{db.settings.businessName}</p>
          </div>
        </div>
        <nav aria-label="Principal" className="flex flex-1 flex-col gap-1">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-2xl border-2 px-3 py-2.5 font-extrabold tracking-wide uppercase transition text-[0.82rem] ${
                  isActive ? (n.ai ? "border-grape/40 bg-grape-soft text-grape-dark" : "border-sky/40 bg-sky-soft text-sky-dark") : "border-transparent text-muted hover:bg-bg"
                }`
              }
            >
              <n.icon className="size-6" strokeWidth={2.5} />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <button type="button" onClick={logout} className="flex items-center gap-3 rounded-2xl px-3 py-2.5 text-[0.82rem] font-extrabold tracking-wide text-muted uppercase hover:bg-bg">
          <LogOut className="size-5" strokeWidth={2.5} /> Sair
        </button>
      </aside>

      {/* top bar */}
      <header className="sticky top-0 z-20 border-b-2 border-line bg-white/90 backdrop-blur lg:bg-bg/80">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5 lg:px-8">
          <div className="flex items-center gap-2 lg:hidden">
            <Mascot size={36} mood={m.progress >= 1 ? "festa" : "feliz"} />
            <span className="text-lg font-black text-leaf-dark">caderno</span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <span className={`chip border-2 border-b-4 ${m.streak > 0 ? "border-sun/50 bg-sun-soft text-sun-dark" : "border-line bg-white text-muted"}`} title="Dias seguidos com toda a cobrança feita">
              <Flame className={`size-4 ${m.streak > 0 ? "animate-flame fill-sun" : ""}`} strokeWidth={2.5} /> {m.streak}
            </span>
            <button type="button" onClick={() => setMenu(true)} className="btn hidden border-leaf-dark bg-leaf !py-2 text-white lg:inline-flex">
              <Plus className="size-5" strokeWidth={3.5} /> Registar
            </button>
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-6xl px-4 pt-5 pb-32 lg:px-8 lg:pb-12">
        <Outlet />
      </main>

      {/* mobile tab bar */}
      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5 items-end">
          <Tab to="/" icon={Home} label="Início" end />
          <Tab to="/clientes" icon={Users} label="Clientes" />
          <div className="flex justify-center">
            <button
              type="button"
              aria-label="Registar"
              onClick={() => setMenu((x) => !x)}
              className={`-mt-6 grid size-16 place-items-center rounded-[22px] border-b-[6px] border-leaf-dark bg-leaf text-white shadow-lg transition active:translate-y-1 active:border-b-2 ${menu ? "rotate-45" : ""}`}
            >
              <Plus className="size-8" strokeWidth={3.5} />
            </button>
          </div>
          <Tab to="/assistente" icon={Sparkles} label="IA" ai />
          <Tab to="/mais" icon={Menu} label="Mais" />
        </div>
      </nav>

      <AnimatePresence>{menu && <ActionMenu onClose={() => setMenu(false)} />}</AnimatePresence>
    </div>
  );
}

function Tab({ to, icon: Icon, label, end, ai }: { to: string; icon: typeof Home; label: string; end?: boolean; ai?: boolean }) {
  return (
    <NavLink to={to} end={end} className="flex flex-col items-center gap-0.5 py-2">
      {({ isActive }) => (
        <>
          <span className={`grid h-9 w-12 place-items-center rounded-xl transition ${isActive ? (ai ? "bg-grape-soft text-grape-dark" : "bg-sky-soft text-sky-dark") : "text-muted"}`}>
            <Icon className="size-6" strokeWidth={2.5} />
          </span>
          <span className={`text-[0.68rem] font-extrabold tracking-wide uppercase ${isActive ? (ai ? "text-grape-dark" : "text-sky-dark") : "text-muted"}`}>{label}</span>
        </>
      )}
    </NavLink>
  );
}

export { NAV };
