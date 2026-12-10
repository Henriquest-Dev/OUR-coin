/**
 * OurCoin — PostgreSQL schema, applied automatically (idempotent) the first time the API connects.
 * Every business table carries account_id: each account only ever sees its own rows.
 * Money columns are integer centavos (1 MT = 100). Dates are calendar dates in Africa/Maputo.
 */
export const SCHEMA = /* sql */ `
-- ───────────── Contas ─────────────

create table if not exists accounts (
  id            text primary key,
  email         text not null unique,
  name          text not null,
  password_hash text not null,
  created_at    timestamptz not null default now()
);

-- versão dos dados de cada conta (bloqueio otimista: duas gravações ao mesmo tempo não se perdem)
create table if not exists account_meta (
  account_id text primary key references accounts(id) on delete cascade,
  version    bigint not null default 0
);

create table if not exists account_settings (
  account_id text primary key references accounts(id) on delete cascade,
  data       jsonb not null
);

-- segredo do servidor para assinar sessões (criado sozinho no primeiro acesso)
create table if not exists app_secret (
  id    int primary key default 1 check (id = 1),
  value text not null
);

-- configuração do site, igual para todas as contas (ex.: chave do OpenRouter, sempre cifrada)
create table if not exists app_config (
  name       text primary key,
  value      text not null,
  updated_at timestamptz not null default now()
);

-- chaves de serviços externos por conta (ex.: OpenRouter), sempre cifradas pelo servidor
create table if not exists account_secrets (
  account_id text not null references accounts(id) on delete cascade,
  name       text not null,
  value      text not null,
  updated_at timestamptz not null default now(),
  primary key (account_id, name)
);

-- ───────────── Dados do negócio ─────────────

create table if not exists collectors (
  id                 text primary key,
  name               text not null,
  phone              text not null,
  commission_percent numeric(6,2) not null default 0,
  active             boolean not null default true,
  created_at         timestamptz not null default now()
);

create table if not exists clients (
  id              text primary key,
  name            text not null,
  phone           text not null,
  nickname        text,
  id_document     text,
  address         text,
  workplace       text,
  guarantor_name  text,
  guarantor_phone text,
  collector_id    text references collectors(id) on delete set null,
  notes           text,
  tags            text[],
  created_at      timestamptz not null default now()
);

create table if not exists loans (
  id             text primary key,
  client_id      text not null references clients(id),
  principal      bigint not null check (principal > 0),
  interest_mode  text not null check (interest_mode in ('periodo', 'total')),
  rate           numeric(10,4) not null,
  frequency      text not null check (frequency in ('diaria', 'semanal', 'quinzenal', 'mensal')),
  installments   int not null check (installments between 1 and 365),
  start_date     date not null,
  first_due_date date not null,
  collateral     text,
  notes          text,
  charges        jsonb not null default '[]',   -- multas: [{id, date, amount, note}]
  closed_as      text check (closed_as in ('perdido', 'cancelado')),
  closed_at      date,
  created_at     timestamptz not null default now()
);

create table if not exists payments (
  id           text primary key,
  loan_id      text not null references loans(id),
  date         date not null,
  amount       bigint not null check (amount > 0),
  method       text not null,
  collector_id text references collectors(id) on delete set null,
  note         text,
  created_at   timestamptz not null default now()
);

create table if not exists expenses (
  id          text primary key,
  date        date not null,
  amount      bigint not null check (amount > 0),
  category    text not null,
  description text not null,
  created_at  timestamptz not null default now()
);

create table if not exists cash_entries (
  id         text primary key,
  date       date not null,
  type       text not null check (type in ('aporte', 'retirada')),
  amount     bigint not null check (amount > 0),
  note       text,
  created_at timestamptz not null default now()
);

create table if not exists ai_jobs (
  id         text primary key,
  status     text not null,
  request    jsonb,
  result     jsonb,
  error      text,
  created_at timestamptz not null default now()
);

create table if not exists reminders (
  id           text primary key,
  account_id   text references accounts(id) on delete cascade,
  title        text not null,
  message      text not null default '',
  phone        text,
  client_id    text,
  loan_id      text,
  date         date not null,
  time         text,
  repeat_every text not null default 'nunca',
  kind         text,
  last_sent_at timestamptz,
  done_at      timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists reminders_account_idx on reminders (account_id, date);

-- ───────────── Finanças pessoais ─────────────

-- carteiras: dinheiro em mão, M-Pesa, banco, empresa… (o total é a soma das carteiras)
create table if not exists wallets (
  id              text primary key,
  account_id      text references accounts(id) on delete cascade,
  name            text not null,
  kind            text not null default 'outro',
  initial_balance bigint not null default 0,
  color           text,
  archived        boolean,
  created_at      timestamptz not null default now()
);

-- campos de despesa (e de receita), com limite mensal opcional
create table if not exists categories (
  id         text primary key,
  account_id text references accounts(id) on delete cascade,
  name       text not null,
  kind       text not null default 'despesa',
  budget     bigint,
  icon       text,
  created_at timestamptz not null default now()
);

-- pessoas de quem se recebe ou a quem se dá dinheiro
create table if not exists people (
  id         text primary key,
  account_id text references accounts(id) on delete cascade,
  name       text not null,
  phone      text,
  relation   text,
  notes      text,
  created_at timestamptz not null default now()
);

-- despesas fixas mensais (renda, luz, propinas…)
create table if not exists bills (
  id          text primary key,
  account_id  text references accounts(id) on delete cascade,
  name        text not null,
  amount      bigint not null,
  day         int not null,
  category_id text,
  wallet_id   text,
  person_id   text,
  active      boolean not null default true,
  notes       text,
  created_at  timestamptz not null default now()
);

-- rendimentos regulares: salário, comissões, rendas…
create table if not exists incomes (
  id         text primary key,
  account_id text references accounts(id) on delete cascade,
  name       text not null,
  kind       text not null default 'outro',
  amount     bigint not null default 0,
  day        int,
  wallet_id  text,
  person_id  text,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

-- movimentos das carteiras: despesa, receita ou transferência (valores em centavos)
create table if not exists transactions (
  id           text primary key,
  account_id   text references accounts(id) on delete cascade,
  date         date not null,
  kind         text not null,
  amount       bigint not null check (amount > 0),
  wallet_id    text not null,
  to_wallet_id text,
  category_id  text,
  person_id    text,
  bill_id      text,
  income_id    text,
  note         text,
  created_at   timestamptz not null default now()
);

create index if not exists wallets_account_idx      on wallets (account_id);
create index if not exists categories_account_idx   on categories (account_id);
create index if not exists people_account_idx       on people (account_id);
create index if not exists bills_account_idx        on bills (account_id);
create index if not exists incomes_account_idx      on incomes (account_id);
create index if not exists transactions_account_idx on transactions (account_id, date);

create table if not exists chats (
  id         text primary key,
  account_id text not null references accounts(id) on delete cascade,
  title      text not null,
  messages   jsonb not null default '[]',
  tools      jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists chats_account_idx on chats (account_id, updated_at desc);

-- dono de cada linha (também acrescenta a coluna em bases criadas pela versão anterior)
alter table wallets      add column if not exists provider text;
alter table collectors   add column if not exists account_id text references accounts(id) on delete cascade;
alter table clients      add column if not exists account_id text references accounts(id) on delete cascade;
alter table loans        add column if not exists account_id text references accounts(id) on delete cascade;
alter table payments     add column if not exists account_id text references accounts(id) on delete cascade;
alter table expenses     add column if not exists account_id text references accounts(id) on delete cascade;
alter table cash_entries add column if not exists account_id text references accounts(id) on delete cascade;
alter table ai_jobs      add column if not exists account_id text references accounts(id) on delete cascade;

create index if not exists collectors_account_idx   on collectors (account_id);
create index if not exists clients_account_idx      on clients (account_id);
create index if not exists loans_account_idx        on loans (account_id);
create index if not exists loans_client_idx         on loans (client_id);
create index if not exists payments_account_idx     on payments (account_id);
create index if not exists payments_loan_idx        on payments (loan_id);
create index if not exists payments_date_idx        on payments (account_id, date);
create index if not exists expenses_account_idx     on expenses (account_id, date);
create index if not exists cash_entries_account_idx on cash_entries (account_id);
create index if not exists ai_jobs_account_idx      on ai_jobs (account_id);

-- ───────────── Campos novos ─────────────
-- Campos acrescentados depois das colunas acima (taxa, acerto, ligação a empréstimos e dívidas,
-- justificação…) ficam em "extra", para nunca se perderem ao gravar.
alter table collectors   add column if not exists extra jsonb;
alter table clients      add column if not exists extra jsonb;
alter table loans        add column if not exists extra jsonb;
alter table payments     add column if not exists extra jsonb;
alter table expenses     add column if not exists extra jsonb;
alter table cash_entries add column if not exists extra jsonb;
alter table reminders    add column if not exists extra jsonb;
alter table wallets      add column if not exists extra jsonb;
alter table categories   add column if not exists extra jsonb;
alter table people       add column if not exists extra jsonb;
alter table bills        add column if not exists extra jsonb;
alter table incomes      add column if not exists extra jsonb;
alter table transactions add column if not exists extra jsonb;

-- partes guardadas inteiras por conta: o Negócio (loja) e o que eu devo (dívidas)
create table if not exists account_data (
  account_id text primary key references accounts(id) on delete cascade,
  data       jsonb not null default '{}'
);

-- ───────────── Segurança (Supabase) ─────────────
-- A chave pública do Supabase dá acesso às tabelas pela API REST. RLS ativa e sem políticas
-- bloqueia essa API por completo; o servidor da app liga-se como dono das tabelas e não é afetado.
alter table app_secret       enable row level security;
alter table app_config       enable row level security;
alter table accounts         enable row level security;
alter table account_meta     enable row level security;
alter table account_settings enable row level security;
alter table account_secrets  enable row level security;
alter table collectors       enable row level security;
alter table clients          enable row level security;
alter table loans            enable row level security;
alter table payments         enable row level security;
alter table expenses         enable row level security;
alter table cash_entries     enable row level security;
alter table ai_jobs          enable row level security;
alter table reminders        enable row level security;
alter table chats            enable row level security;
alter table wallets          enable row level security;
alter table categories       enable row level security;
alter table people           enable row level security;
alter table bills            enable row level security;
alter table incomes          enable row level security;
alter table transactions     enable row level security;
alter table account_data     enable row level security;
`;
