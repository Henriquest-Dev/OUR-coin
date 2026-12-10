import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from "react-router";
import { MotionConfig } from "motion/react";
import { auth } from "./lib/api.ts";
import { NO_COPY } from "./lib/offline.ts";
import { DataProvider } from "./lib/store.tsx";
import { QuickActionsProvider } from "./components/forms.tsx";
import { Layout } from "./components/Layout.tsx";
import { BrandMark } from "./components/Layout.tsx";
import { Button, StateIcon } from "./components/ui.tsx";
import { WifiOff } from "./components/fa.tsx";
import { ClientDetail } from "./pages/Clients.tsx";
import { LoanDetail, Loans } from "./pages/Loans.tsx";
import { NewLoan } from "./pages/NewLoan.tsx";
import { More, SettingsPage } from "./pages/Other.tsx";
import { AuthPage } from "./pages/Auth.tsx";
import { Onboarding, introSeen } from "./pages/Onboarding.tsx";
import { Assistant } from "./pages/Assistant.tsx";
import { Reminders } from "./pages/Reminders.tsx";
import { Billing } from "./pages/Billing.tsx";
import { PinGate } from "./components/PinLock.tsx";
import { ConfirmHost } from "./components/Confirm.tsx";
import { ExpensesPage, IncomePage, PeoplePage, PersonDetail, PersonalHome, WalletsPage } from "./pages/Personal.tsx";
import { HistoryPage } from "./pages/History.tsx";
import { ShopCash, ShopCustomerPage, ShopCustomers, ShopHome, ShopProducts, ShopReports } from "./pages/Shop.tsx";

function Loading({ error, retry }: { error?: string; retry: () => void }) {
  return (
    <div className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="flex flex-col items-center gap-3">
        {error ? <StateIcon kind="error"><WifiOff /></StateIcon> : <span className="animate-pulse"><BrandMark size={64} /></span>}
        {error === NO_COPY ? (
          <>
            <p className="max-w-sm text-lg font-bold">Ainda não há dados guardados neste telefone</p>
            <p className="max-w-sm text-muted">Para usar sem internet, abre o OurCoin uma vez com internet. A partir daí os teus dados ficam guardados aqui e a app abre mesmo sem rede. Quando a rede voltar, isto abre sozinho.</p>
            <Button onClick={retry}>Tentar outra vez</Button>
          </>
        ) : error ? (
          <>
            <p className="max-w-sm font-bold text-coral-dark">{error}</p>
            <Button onClick={retry}>Tentar outra vez</Button>
          </>
        ) : (
          <p className="font-semibold text-muted">A abrir o OurCoin…</p>
        )}
      </div>
    </div>
  );
}

/** The intro again, opened from Settings. */
function IntroAgain() {
  const nav = useNavigate();
  return <Onboarding onDone={() => nav("/definicoes", { replace: true })} />;
}

export default function App() {
  const [authed, setAuthed] = useState(() => !!auth.get());
  const [intro, setIntro] = useState(() => !auth.get() && !introSeen());
  useEffect(() => {
    const out = () => setAuthed(false);
    window.addEventListener("ourcoin:logout", out);
    return () => window.removeEventListener("ourcoin:logout", out);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      {!authed && intro ? (
        <Onboarding onDone={() => setIntro(false)} />
      ) : !authed ? (
        <AuthPage onDone={() => setAuthed(true)} />
      ) : (
        <PinGate>
        <DataProvider fallback={(s) => <Loading {...s} />}>
          <BrowserRouter>
            <QuickActionsProvider>
              <Routes>
                <Route element={<Layout />}>
                  <Route index element={<PersonalHome />} />
                  <Route path="carteiras" element={<WalletsPage />} />
                  <Route path="despesas" element={<ExpensesPage />} />
                  <Route path="rendimentos" element={<IncomePage />} />
                  <Route path="pessoas" element={<PeoplePage />} />
                  <Route path="historico" element={<HistoryPage />} />
                  <Route path="pessoas/:id" element={<PersonDetail />} />
                  {/* no lending panel: old lending pages open the loans list in Finanças */}
                  <Route path="cobrancas" element={<Navigate to="/emprestimos" replace />} />
                  <Route path="clientes" element={<Navigate to="/emprestimos" replace />} />
                  <Route path="clientes/:id" element={<ClientDetail />} />
                  <Route path="emprestimos" element={<Loans />} />
                  <Route path="emprestimos/novo" element={<NewLoan />} />
                  <Route path="emprestimos/:id" element={<LoanDetail />} />
                  <Route path="negocio" element={<ShopHome />} />
                  <Route path="negocio/clientes" element={<ShopCustomers />} />
                  <Route path="negocio/clientes/:id" element={<ShopCustomerPage />} />
                  <Route path="negocio/produtos" element={<ShopProducts />} />
                  <Route path="negocio/caixa" element={<ShopCash />} />
                  <Route path="negocio/relatorios" element={<ShopReports />} />
                  <Route path="lembretes" element={<Reminders />} />
                  <Route path="caixa" element={<Navigate to="/emprestimos" replace />} />
                  <Route path="relatorios" element={<Navigate to="/emprestimos" replace />} />
                  <Route path="assistente" element={<Assistant />} />
                  <Route path="definicoes" element={<SettingsPage />} />
                  <Route path="mais" element={<More />} />
                  <Route path="introducao" element={<IntroAgain />} />
                  <Route path="assinatura" element={<Billing />} />
                  <Route path="*" element={<PersonalHome />} />
                </Route>
              </Routes>
            </QuickActionsProvider>
          </BrowserRouter>
        </DataProvider>
        </PinGate>
      )}
      <ConfirmHost />
    </MotionConfig>
  );
}
