import { useEffect, useState } from "react";
import { BrowserRouter, Route, Routes } from "react-router";
import { MotionConfig } from "motion/react";
import { auth } from "./lib/api.ts";
import { DataProvider } from "./lib/store.tsx";
import { QuickActionsProvider } from "./components/forms.tsx";
import { Layout } from "./components/Layout.tsx";
import { BrandMark } from "./components/Layout.tsx";
import { Button, StateIcon } from "./components/ui.tsx";
import { WifiOff } from "lucide-react";
import { Home } from "./pages/Home.tsx";
import { ClientDetail, Clients } from "./pages/Clients.tsx";
import { LoanDetail, Loans } from "./pages/Loans.tsx";
import { NewLoan } from "./pages/NewLoan.tsx";
import { Cash, Reports } from "./pages/Money.tsx";
import { More, SettingsPage, Team } from "./pages/Other.tsx";
import { AuthPage } from "./pages/Auth.tsx";
import { Assistant } from "./pages/Assistant.tsx";
import { Reminders } from "./pages/Reminders.tsx";
import { LendingGate } from "./pages/Other.tsx";
import { ExpensesPage, IncomePage, PeoplePage, PersonDetail, PersonalHome, WalletsPage } from "./pages/Personal.tsx";

function Loading({ error, retry }: { error?: string; retry: () => void }) {
  return (
    <div className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="flex flex-col items-center gap-3">
        {error ? <StateIcon kind="error"><WifiOff /></StateIcon> : <span className="animate-pulse"><BrandMark size={64} /></span>}
        {error ? (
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

export default function App() {
  const [authed, setAuthed] = useState(() => !!auth.get());
  useEffect(() => {
    const out = () => setAuthed(false);
    window.addEventListener("ourcoin:logout", out);
    return () => window.removeEventListener("ourcoin:logout", out);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      {!authed ? (
        <AuthPage onDone={() => setAuthed(true)} />
      ) : (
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
                  <Route path="pessoas/:id" element={<PersonDetail />} />
                  <Route path="cobrancas" element={<LendingGate><Home /></LendingGate>} />
                  <Route path="clientes" element={<LendingGate><Clients /></LendingGate>} />
                  <Route path="clientes/:id" element={<LendingGate><ClientDetail /></LendingGate>} />
                  <Route path="emprestimos" element={<LendingGate><Loans /></LendingGate>} />
                  <Route path="emprestimos/novo" element={<LendingGate><NewLoan /></LendingGate>} />
                  <Route path="emprestimos/:id" element={<LendingGate><LoanDetail /></LendingGate>} />
                  <Route path="lembretes" element={<Reminders />} />
                  <Route path="caixa" element={<LendingGate><Cash /></LendingGate>} />
                  <Route path="relatorios" element={<LendingGate><Reports /></LendingGate>} />
                  <Route path="equipa" element={<LendingGate><Team /></LendingGate>} />
                  <Route path="assistente" element={<Assistant />} />
                  <Route path="definicoes" element={<SettingsPage />} />
                  <Route path="mais" element={<More />} />
                  <Route path="*" element={<PersonalHome />} />
                </Route>
              </Routes>
            </QuickActionsProvider>
          </BrowserRouter>
        </DataProvider>
      )}
    </MotionConfig>
  );
}
