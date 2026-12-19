import { useEffect, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Eye, EyeOff, Lock, Mail, Store, Ticket, User as UserIcon } from "../components/fa.tsx";
import { api, ApiError, auth } from "../lib/api.ts";
import { Button } from "../components/ui.tsx";
import { BrandMark } from "../components/brand.tsx";

type Mode = "entrar" | "criar";
const LAST_EMAIL = "ourcoin.email";

function InputRow({
  id,
  label,
  icon,
  children,
  hint,
}: {
  id: string;
  label: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted [&>svg]:size-[1.05rem]">{icon}</span>
        {children}
      </div>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

function strength(p: string): { score: number; label: string } {
  let s = 0;
  if (p.length >= 8) s++;
  if (p.length >= 12) s++;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++;
  if (/\d/.test(p) && /[^\w\s]/.test(p)) s++;
  return { score: s, label: ["Muito fraca", "Fraca", "Razoável", "Boa", "Forte"][s] };
}

export function AuthPage({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<Mode>(() => {
    try {
      return localStorage.getItem(LAST_EMAIL) ? "entrar" : "criar";
    } catch {
      return "entrar";
    }
  });
  const [needsCode, setNeedsCode] = useState(false);
  const [f, setF] = useState(() => {
    let email = "";
    try {
      email = localStorage.getItem(LAST_EMAIL) ?? "";
    } catch {
      /* ignore */
    }
    return { name: "", businessName: "", email, password: "", code: "" };
  });
  const [show, setShow] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .config()
      .then((c) => setNeedsCode(c.signupCode))
      .catch((e) => e instanceof ApiError && e.status === 503 && setErr(e.message));
  }, []);

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const st = strength(f.password);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const r =
        mode === "entrar"
          ? await api.login(f.email, f.password)
          : await api.signup({ name: f.name, businessName: f.businessName, email: f.email, password: f.password, code: f.code || undefined });
      auth.set(r.token);
      try {
        localStorage.setItem(LAST_EMAIL, r.user.email);
      } catch {
        /* ignore */
      }
      onDone();
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.message : "Não foi possível continuar.");
      if (e2 instanceof ApiError && e2.status === 409) setMode("entrar");
    } finally {
      setBusy(false);
    }
  };

  const switchTo = (m: Mode) => {
    setMode(m);
    setErr("");
  };

  return (
    <div className="hero flex min-h-dvh flex-col !rounded-none px-5 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] lg:grid lg:grid-cols-2 lg:items-center lg:gap-16 lg:px-16">
      {/* brand side */}
      <div className="mx-auto w-full max-w-md lg:mx-0">
        <div className="flex items-center gap-3">
          <BrandMark size={44} />
          <span className="text-xl font-bold tracking-tight">
            Our<span className="text-lime">Coin</span>
          </span>
        </div>
        <h1 className="mt-8 text-[2.4rem] leading-[1.05] font-bold tracking-tight lg:mt-10 lg:text-6xl">
          O teu dinheiro,
          <br />
          <span className="text-lime">bem cuidado.</span>
        </h1>
        <p className="mt-4 max-w-sm text-white/70">O teu dinheiro, despesas, poupança e empréstimos num só lugar — com um assistente que te ajuda a decidir.</p>
        <ul className="mt-8 hidden space-y-3 text-sm text-white/80 lg:block">
          {["Cada conta tem os seus próprios dados, separados e protegidos.", "Entra de qualquer telemóvel ou computador.", "Cópia de segurança sempre que quiseres."].map((t) => (
            <li key={t} className="flex items-center gap-3">
              <span className="grid size-6 place-items-center rounded-full bg-lime text-[0.7rem] font-bold text-forest">✓</span>
              {t}
            </li>
          ))}
        </ul>
      </div>

      {/* form card */}
      <motion.div layout className="mx-auto mt-8 w-full max-w-md rounded-[30px] bg-white p-2 text-ink shadow-2xl lg:mt-0">
        <div className="tabs !bg-[#f0eee8]" role="tablist" aria-label="Entrar ou criar conta">
          {(
            [
              ["entrar", "Entrar"],
              ["criar", "Criar conta"],
            ] as const
          ).map(([m, label]) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} aria-pressed={mode === m} className="tab" onClick={() => switchTo(m)}>
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="space-y-4 p-4 pt-5" noValidate>
          <div>
            <h2 className="text-xl font-bold tracking-tight">{mode === "entrar" ? "Bem-vindo de volta" : "Cria a tua conta"}</h2>
            <p className="text-sm text-muted">{mode === "entrar" ? "Entra com o teu email e palavra-passe." : "Leva menos de um minuto. Os teus dados ficam só na tua conta."}</p>
          </div>

          <AnimatePresence initial={false}>
            {mode === "criar" && (
              <motion.div key="signup-fields" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="space-y-4 overflow-hidden">
                <InputRow id="name" label="O teu nome" icon={<UserIcon />}>
                  <input id="name" className="field pl-11" value={f.name} onChange={set("name")} autoComplete="name" required placeholder="Ex.: Dércio Mondlane" />
                </InputRow>
                <InputRow id="biz" label="Nome do negócio (opcional)" icon={<Store />} hint="Só se usares para um negócio. Para uso pessoal, deixa em branco.">
                  <input id="biz" className="field pl-11" value={f.businessName} onChange={set("businessName")} autoComplete="organization" placeholder="Deixa em branco se for pessoal" />
                </InputRow>
              </motion.div>
            )}
          </AnimatePresence>

          <InputRow id="email" label="Email" icon={<Mail />}>
            <input id="email" type="email" inputMode="email" className="field pl-11" value={f.email} onChange={set("email")} autoComplete={mode === "entrar" ? "username" : "email"} required placeholder="nome@exemplo.com" />
          </InputRow>

          <div>
            <InputRow id="pw" label="Palavra-passe" icon={<Lock />}>
              <input
                id="pw"
                type={show ? "text" : "password"}
                className="field pr-12 pl-11"
                value={f.password}
                onChange={set("password")}
                autoComplete={mode === "entrar" ? "current-password" : "new-password"}
                required
                minLength={8}
                placeholder={mode === "criar" ? "Pelo menos 8 caracteres" : ""}
              />
              <button type="button" onClick={() => setShow((x) => !x)} className="absolute top-1/2 right-3 grid size-9 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-black/5" aria-label={show ? "Esconder palavra-passe" : "Mostrar palavra-passe"}>
                {show ? <EyeOff className="size-[1.05rem]" /> : <Eye className="size-[1.05rem]" />}
              </button>
            </InputRow>
            {mode === "criar" && f.password && (
              <div className="mt-2 flex items-center gap-2" aria-live="polite">
                <div className="flex flex-1 gap-1">
                  {[0, 1, 2, 3].map((i) => (
                    <span key={i} className={`h-1.5 flex-1 rounded-full ${i < st.score ? (st.score <= 1 ? "bg-coral" : st.score === 2 ? "bg-sun" : "bg-leaf") : "bg-line"}`} />
                  ))}
                </div>
                <span className="text-xs font-semibold text-muted">{f.password.length < 8 ? `Faltam ${8 - f.password.length}` : st.label}</span>
              </div>
            )}
          </div>

          {mode === "criar" && needsCode && (
            <InputRow id="code" label="Código de convite" icon={<Ticket />} hint="Pede o código a quem gere o OurCoin.">
              <input id="code" className="field pl-11" value={f.code} onChange={set("code")} autoComplete="off" required />
            </InputRow>
          )}

          {err && (
            <p className="rounded-2xl bg-coral-soft px-4 py-3 text-sm font-semibold text-coral-dark" role="alert">
              {err}
            </p>
          )}

          <Button
            type="submit"
            block
            disabled={busy || !f.email || f.password.length < (mode === "criar" ? 8 : 1) || (mode === "criar" && (!f.name.trim() || (needsCode && !f.code.trim())))}
          >
            {busy ? (mode === "entrar" ? "A entrar…" : "A criar conta…") : mode === "entrar" ? "Entrar" : "Criar conta"} <ArrowRight className="size-4" />
          </Button>

          <p className="text-center text-sm text-muted">
            {mode === "entrar" ? (
              <>
                Ainda não tens conta?{" "}
                <button type="button" className="font-semibold text-leaf-dark hover:underline" onClick={() => switchTo("criar")}>
                  Criar conta
                </button>
              </>
            ) : (
              <>
                Já tens conta?{" "}
                <button type="button" className="font-semibold text-leaf-dark hover:underline" onClick={() => switchTo("entrar")}>
                  Entrar
                </button>
              </>
            )}
          </p>
        </form>
      </motion.div>
    </div>
  );
}
