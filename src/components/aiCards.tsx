/*
 * Cards for what the assistant proposes in the personal-finance area. Nothing is saved until the
 * person taps Confirmar; the small selectors let them fix the wallet or field the model picked.
 */
import { useState, type ReactNode } from "react";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Bell, Briefcase, CalendarClock, Check, Pencil, Tags, UserPlus, Wallet as WalletIcon, X } from "lucide-react";
import { INCOME_KINDS, REPEATS, WALLET_KINDS, type IncomeKind, type ReminderRepeat, type TxnKind, type WalletKind } from "../../shared/types.ts";
import { formatDate, formatMT, normalizePhone, today } from "../../shared/format.ts";
import { walletViews } from "../../shared/money.ts";
import { useData } from "../lib/store.tsx";
import { useQuick } from "./forms.tsx";
import { Button } from "./ui.tsx";
import { CatIcon, ProviderMark } from "./icons.tsx";
import { iconKey } from "../../shared/icons.ts";
import { PROVIDERS, provider as providerById } from "../../shared/providers.ts";

type Input = Record<string, unknown>;
export const PERSONAL_TOOLS = ["propose_transaction", "propose_categories", "propose_wallet", "propose_fixed_bill", "propose_income", "propose_person", "propose_reminder"];

const toCents = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
};
const isoDate = (v: unknown, fallback = today()) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : fallback);
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const dayOf = (v: unknown) => {
  const n = Math.round(Number(v));
  return n >= 1 && n <= 31 ? n : undefined;
};

function Shell({
  tone,
  icon,
  title,
  children,
  state,
  onConfirm,
  onDiscard,
  onEdit,
  confirmLabel = "Confirmar",
  disabled,
}: {
  tone: "lime" | "coral" | "leaf" | "sky";
  icon: ReactNode;
  title: string;
  children: ReactNode;
  state?: string;
  onConfirm: () => Promise<string>;
  onDiscard: () => void;
  onEdit?: () => void;
  confirmLabel?: string;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const bg = {
    lime: "bg-lime-soft",
    coral: "bg-coral-soft",
    leaf: "bg-leaf-soft",
    sky: "bg-[#e8eefb]",
  }[tone];
  const done = state?.startsWith("Confirmado");
  return (
    <div className={`mt-3 rounded-[20px] p-3 ${bg}`}>
      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-bold tracking-wide text-forest uppercase [&>svg]:size-4">
        {icon} {title}
      </p>
      <div className="text-[0.95rem]">{children}</div>
      {state ? (
        <p className={`mt-2 flex items-center gap-1.5 text-sm font-semibold ${done ? "text-leaf-dark" : state.startsWith("Erro") ? "text-coral-dark" : "text-muted"}`}>
          {done ? <Check className="size-4" strokeWidth={3} /> : null}
          {done ? "Feito" : state.startsWith("Descartado") ? "Descartado" : state.startsWith("Aberto") ? "Aberto no formulário" : state}
        </p>
      ) : (
        <div className={`mt-2.5 grid gap-2 ${onEdit ? "grid-cols-[1fr_auto_auto]" : "grid-cols-2"}`}>
          <Button
            small
            disabled={busy || disabled}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
              } finally {
                setBusy(false);
              }
            }}
          >
            <Check className="size-4" strokeWidth={3} /> {busy ? "A guardar…" : confirmLabel}
          </Button>
          {onEdit && (
            <Button small tone="white" onClick={onEdit} aria-label="Editar antes de guardar">
              <Pencil className="size-4" />
            </Button>
          )}
          <Button small tone="white" onClick={onDiscard} aria-label="Descartar">
            <X className="size-4" strokeWidth={3} /> {onEdit ? "" : "Descartar"}
          </Button>
        </div>
      )}
    </div>
  );
}

const pill = "rounded-full border border-black/10 bg-white px-2.5 py-1 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-forest";

export function PersonalToolCard({ name, input: i, state, mark }: { name: string; input: Input; state?: string; mark: (outcome: string) => void }) {
  const { db, pf, mutate } = useData();
  const quick = useQuick();
  const wallets = walletViews(db, pf.today.slice(0, 7)).filter((v) => !v.wallet.archived);
  const walletOk = (id: unknown) => (wallets.some((w) => w.wallet.id === id) ? String(id) : "");
  const catOk = (id: unknown) => (db.categories.some((c) => c.id === id) ? String(id) : "");
  const personOk = (id: unknown) => (db.people.some((p) => p.id === id) ? String(id) : "");

  // editable bits of a movement
  const kind: TxnKind = (["despesa", "receita", "transferencia"] as const).includes(i.kind as TxnKind) ? (i.kind as TxnKind) : "despesa";
  const [walletId, setWalletId] = useState(() => walletOk(i.wallet_id) || wallets[0]?.wallet.id || "");
  const [toWalletId, setToWalletId] = useState(() => walletOk(i.to_wallet_id) || wallets.find((w) => w.wallet.id !== walletId)?.wallet.id || "");
  const [categoryId, setCategoryId] = useState(() => catOk(i.category_id));

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      mark(`Confirmado: ${ok}`);
      return ok;
    } catch (e) {
      mark(`Erro ao guardar: ${(e as Error).message}`);
      return "";
    }
  };
  const discard = () => mark("Descartado pelo dono.");
  const walletName = (id: string) => db.wallets.find((w) => w.id === id)?.name ?? "—";

  if (name === "propose_transaction") {
    const amount = toCents(i.amount_mt);
    const date = isoDate(i.date) > today() ? today() : isoDate(i.date);
    const personId = personOk(i.person_id);
    const note = str(i.note);
    const icon = kind === "receita" ? <ArrowDownLeft /> : kind === "transferencia" ? <ArrowLeftRight /> : <ArrowUpRight />;
    const cats = db.categories.filter((c) => c.kind === (kind === "receita" ? "receita" : "despesa"));
    const noWallets = wallets.length === 0;
    return (
      <Shell
        tone={kind === "receita" ? "leaf" : kind === "transferencia" ? "sky" : "coral"}
        icon={icon}
        title={kind === "receita" ? "Registar receita?" : kind === "transferencia" ? "Transferir entre carteiras?" : "Registar despesa?"}
        state={state}
        disabled={noWallets || !amount || (kind === "transferencia" && (!toWalletId || toWalletId === walletId))}
        onDiscard={discard}
        onEdit={() => {
          mark("Aberto no formulário para o dono ajustar.");
          quick.open("txn", {
            txnPreset: {
              kind,
              amount,
              walletId,
              toWalletId: kind === "transferencia" ? toWalletId : undefined,
              categoryId: categoryId || undefined,
              personId: personId || undefined,
              note,
              date,
            },
          });
        }}
        onConfirm={() =>
          run(
            () =>
              mutate(
                "txn.upsert",
                {
                  kind,
                  amount,
                  date,
                  walletId,
                  toWalletId: kind === "transferencia" ? toWalletId : undefined,
                  categoryId: kind === "transferencia" ? undefined : categoryId || undefined,
                  personId: personId || undefined,
                  note: note || undefined,
                },
                kind === "receita" ? "Receita registada ✓" : kind === "transferencia" ? "Transferência feita ✓" : "Despesa registada ✓",
              ),
            `${kind} de ${formatMT(amount)} na carteira ${walletName(walletId)}.`,
          )
        }
      >
        <p className="text-xl font-bold tabular-nums">{formatMT(amount)}</p>
        <p className="text-sm text-muted">{[note, personId ? db.people.find((p) => p.id === personId)?.name : "", formatDate(date)].filter(Boolean).join(" · ")}</p>
        {noWallets ? (
          <p className="mt-2 text-sm font-semibold text-coral-dark">Primeiro crie as carteiras (no Início).</p>
        ) : (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-sm">
            <span className="text-muted">{kind === "receita" ? "Entra em" : "Sai de"}</span>
            <select className={pill} value={walletId} onChange={(e) => setWalletId(e.target.value)} aria-label="Carteira" disabled={!!state}>
              {wallets.map((w) => (
                <option key={w.wallet.id} value={w.wallet.id}>
                  {w.wallet.name} ({formatMT(w.balance, { compact: true })})
                </option>
              ))}
            </select>
            {kind === "transferencia" ? (
              <>
                <span className="text-muted">para</span>
                <select className={pill} value={toWalletId} onChange={(e) => setToWalletId(e.target.value)} aria-label="Carteira de destino" disabled={!!state}>
                  {wallets
                    .filter((w) => w.wallet.id !== walletId)
                    .map((w) => (
                      <option key={w.wallet.id} value={w.wallet.id}>
                        {w.wallet.name}
                      </option>
                    ))}
                </select>
              </>
            ) : (
              <select className={pill} value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label="Campo" disabled={!!state}>
                <option value="">Sem campo</option>
                {cats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </Shell>
    );
  }

  if (name === "propose_categories") {
    const items = (Array.isArray(i.items) ? (i.items as Input[]) : [])
      .map((x) => ({
        name: str(x.name).slice(0, 40),
        kind: x.kind === "receita" ? ("receita" as const) : ("despesa" as const),
        budget: toCents(x.monthly_limit_mt),
        icon: iconKey(str(x.icon) || undefined, str(x.name), x.kind === "receita" ? "receita" : "despesa"),
      }))
      .filter((x) => x.name)
      .slice(0, 20);
    return (
      <Shell
        tone="lime"
        icon={<Tags />}
        title={items.length === 1 ? "Criar campo?" : `Criar ${items.length} campos?`}
        state={state}
        disabled={!items.length}
        onDiscard={discard}
        confirmLabel={items.length > 1 ? "Criar todos" : "Criar"}
        onConfirm={() =>
          run(
            async () => {
              for (const c of items) {
                const existing = db.categories.find((x) => x.kind === c.kind && x.name.toLowerCase() === c.name.toLowerCase());
                await mutate("category.upsert", {
                  id: existing?.id,
                  name: c.name,
                  kind: c.kind,
                  budget: c.budget || existing?.budget,
                  icon: c.icon,
                });
              }
            },
            `${items.length} campo(s) criados/atualizados: ${items.map((c) => c.name).join(", ")}.`,
          )
        }
      >
        <ul className="flex flex-wrap gap-1.5">
          {items.map((c) => {
            const exists = db.categories.some((x) => x.kind === c.kind && x.name.toLowerCase() === c.name.toLowerCase());
            return (
              <li key={c.name} className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-sm font-semibold">
                <CatIcon category={c} className="size-4 text-forest" /> {c.name}
                {c.budget ? <span className="font-normal text-muted"> · limite {formatMT(c.budget, { compact: true })}</span> : null}
                {exists ? <span className="font-normal text-muted"> · já existe</span> : null}
              </li>
            );
          })}
        </ul>
      </Shell>
    );
  }

  if (name === "propose_wallet") {
    const prov = providerById(str(i.provider)) ?? PROVIDERS.find((p) => p.kind === str(i.kind) && !p.mark);
    const kindW = (prov?.kind ?? (str(i.kind) in WALLET_KINDS ? str(i.kind) : "outro")) as WalletKind;
    const balance = Math.round(Number(i.balance_mt) * 100) || 0;
    const nm = str(i.name).slice(0, 40) || prov?.name || WALLET_KINDS[kindW];
    return (
      <Shell
        tone="lime"
        icon={<WalletIcon />}
        title="Criar carteira?"
        state={state}
        onDiscard={discard}
        onEdit={() => {
          mark("Aberto no formulário para o dono ajustar.");
          quick.open("wallet");
        }}
        onConfirm={() =>
          run(
            () =>
              mutate(
                "wallet.upsert",
                {
                  name: nm,
                  kind: kindW,
                  provider: prov?.id,
                  color: prov?.color,
                  initialBalance: balance,
                },
                "Carteira criada ✓",
              ),
            `carteira ${nm} criada com ${formatMT(balance)}.`,
          )
        }
      >
        <div className="flex items-center gap-3">
          <ProviderMark p={prov ?? PROVIDERS.find((p) => p.id === "outro")!} size={40} rounded="xl" />
          <div className="min-w-0">
            <p className="font-bold">{nm}</p>
            <p className="text-sm text-muted">
              {WALLET_KINDS[kindW]} · saldo de hoje <b className="text-ink">{formatMT(balance)}</b>
            </p>
          </div>
        </div>
      </Shell>
    );
  }

  if (name === "propose_fixed_bill") {
    const amount = toCents(i.amount_mt);
    const day = dayOf(i.day) ?? 1;
    const nm = str(i.name).slice(0, 60);
    const cat = catOk(i.category_id);
    const wal = walletOk(i.wallet_id);
    return (
      <Shell
        tone="coral"
        icon={<CalendarClock />}
        title="Criar despesa fixa?"
        state={state}
        disabled={!nm || !amount}
        onDiscard={discard}
        onConfirm={() =>
          run(
            () =>
              mutate(
                "bill.upsert",
                {
                  name: nm,
                  amount,
                  day,
                  categoryId: cat || undefined,
                  walletId: wal || undefined,
                  active: true,
                },
                "Despesa fixa criada ✓",
              ),
            `despesa fixa ${nm} de ${formatMT(amount)} no dia ${day}.`,
          )
        }
      >
        <p className="font-bold">
          {nm} · <span className="tabular-nums">{formatMT(amount)}</span>
        </p>
        <p className="text-sm text-muted">
          Todos os meses, dia {day}
          {cat ? ` · ${db.categories.find((c) => c.id === cat)?.name}` : ""}
          {wal ? ` · paga com ${walletName(wal)}` : ""}
        </p>
      </Shell>
    );
  }

  if (name === "propose_income") {
    const k = (str(i.kind) in INCOME_KINDS ? str(i.kind) : "outro") as IncomeKind;
    const amount = Math.max(0, Math.round(Number(i.amount_mt) * 100) || 0);
    const day = dayOf(i.day);
    const nm = str(i.name).slice(0, 60) || INCOME_KINDS[k];
    const wal = walletOk(i.wallet_id);
    return (
      <Shell
        tone="leaf"
        icon={<Briefcase />}
        title={`Registar ${INCOME_KINDS[k].toLowerCase()}?`}
        state={state}
        onDiscard={discard}
        onConfirm={() =>
          run(
            () =>
              mutate(
                "income.upsert",
                {
                  name: nm,
                  kind: k,
                  amount,
                  day,
                  walletId: wal || undefined,
                  active: true,
                },
                "Rendimento guardado ✓",
              ),
            `${INCOME_KINDS[k]} ${nm} guardado.`,
          )
        }
      >
        <p className="font-bold">
          {nm} · <span className="tabular-nums">{amount ? formatMT(amount) : "valor variável"}</span>
        </p>
        <p className="text-sm text-muted">
          {day ? `Entra no dia ${day}` : "Sem dia certo"}
          {wal ? ` · em ${walletName(wal)}` : ""}
        </p>
      </Shell>
    );
  }

  if (name === "propose_person") {
    const nm = str(i.name).slice(0, 80);
    const ph = str(i.phone) ? normalizePhone(str(i.phone)) : "";
    const rel = str(i.relation).slice(0, 40);
    return (
      <Shell
        tone="lime"
        icon={<UserPlus />}
        title="Adicionar pessoa?"
        state={state}
        disabled={!nm}
        onDiscard={discard}
        onConfirm={() =>
          run(
            () =>
              mutate(
                "person.upsert",
                {
                  name: nm,
                  phone: ph.length >= 9 ? ph : undefined,
                  relation: rel || undefined,
                },
                "Pessoa adicionada ✓",
              ),
            `pessoa ${nm} adicionada.`,
          )
        }
      >
        <p className="font-bold">{nm}</p>
        <p className="text-sm text-muted">{[rel, ph ? `+${ph}` : ""].filter(Boolean).join(" · ") || "Sem telefone"}</p>
      </Shell>
    );
  }

  if (name === "propose_reminder") {
    const title = str(i.title).slice(0, 120);
    const date = isoDate(i.date) < today() ? today() : isoDate(i.date);
    const time = /^\d{2}:\d{2}$/.test(str(i.time)) ? str(i.time) : undefined;
    const repeat = (str(i.repeat) in REPEATS ? str(i.repeat) : "nunca") as ReminderRepeat;
    const message = str(i.message).slice(0, 2000);
    const ph = str(i.phone) ? normalizePhone(str(i.phone)) : "";
    return (
      <Shell
        tone="sky"
        icon={<Bell />}
        title="Criar lembrete?"
        state={state}
        disabled={!title}
        onDiscard={discard}
        onConfirm={() =>
          run(
            () =>
              mutate(
                "reminder.upsert",
                {
                  title,
                  date,
                  time,
                  repeat,
                  message,
                  phone: ph.length >= 9 ? ph : undefined,
                },
                "Lembrete criado ✓",
              ),
            `lembrete "${title}" para ${formatDate(date)}.`,
          )
        }
      >
        <p className="font-bold">{title}</p>
        <p className="text-sm text-muted">
          {formatDate(date)}
          {time ? ` às ${time}` : ""} · {REPEATS[repeat]}
          {ph ? ` · WhatsApp +${ph}` : ""}
        </p>
        {message && <p className="mt-1.5 line-clamp-3 rounded-xl bg-white p-2 text-sm">{message}</p>}
      </Shell>
    );
  }
  return null;
}
