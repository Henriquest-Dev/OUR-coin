/**
 * OurCoin — PostgreSQL schema, applied automatically (idempotent) the first time the API connects.
 * Money columns are integer centavos (1 MT = 100). Dates are calendar dates in Africa/Maputo.
 */
export const SCHEMA = /* sql */ `
create table if not exists ourcoin_meta (
  id      int primary key default 1 check (id = 1),
  version bigint not null default 0          -- bumped on every write (optimistic locking)
);
insert into ourcoin_meta (id, version) values (1, 0) on conflict (id) do nothing;

create table if not exists settings (
  id   int primary key default 1 check (id = 1),
  data jsonb not null
);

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
  charges        jsonb not null default '[]',   -- [{id, date, amount, note}]
  closed_as      text check (closed_as in ('perdido', 'cancelado')),
  closed_at      date,
  created_at     timestamptz not null default now()
);
create index if not exists loans_client_idx on loans (client_id);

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
create index if not exists payments_loan_idx on payments (loan_id);
create index if not exists payments_date_idx on payments (date);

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

-- Supabase exposes the public schema through its REST API with the publishable key.
-- Row Level Security with no policies blocks that API completely; the app's server
-- connects as the table owner, which is not affected by RLS.
alter table ourcoin_meta enable row level security;
alter table settings     enable row level security;
alter table collectors   enable row level security;
alter table clients      enable row level security;
alter table loans        enable row level security;
alter table payments     enable row level security;
alter table expenses     enable row level security;
alter table cash_entries enable row level security;
alter table ai_jobs      enable row level security;
`;
