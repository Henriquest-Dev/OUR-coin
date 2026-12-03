-- OurCoin — cole isto no Supabase: SQL Editor → New query → Run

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

-- ───────────── Consultas prontas (para ver os dados no Supabase) ─────────────

-- Empréstimos com juros, multas, o que já foi pago e o saldo (valores em MT).
drop view if exists v_emprestimos cascade;
create view v_emprestimos with (security_invoker = true) as
with base as (
  select
    l.*,
    c.name  as cliente,
    c.phone as telefone,
    round(l.principal * l.rate / 100.0 * case when l.interest_mode = 'periodo' then l.installments else 1 end) as juros,
    coalesce((select sum((ch->>'amount')::bigint) from jsonb_array_elements(l.charges) ch), 0)              as multas,
    coalesce((select sum(p.amount) from payments p where p.loan_id = l.id), 0)                              as pago
  from loans l
  join clients c on c.id = l.client_id
)
select
  id,
  cliente,
  telefone,
  start_date                                            as inicio,
  frequency                                             as frequencia,
  installments                                          as prestacoes,
  round(principal / 100.0, 2)                           as capital_mt,
  round(juros / 100.0, 2)                               as juros_mt,
  round(multas / 100.0, 2)                              as multas_mt,
  round(pago / 100.0, 2)                                as pago_mt,
  round(greatest(principal + juros + multas - pago, 0) / 100.0, 2) as saldo_mt,
  coalesce(closed_as, case when principal + juros + multas - pago <= 0 then 'pago' else 'aberto' end) as estado
from base;

-- Resumo do negócio num só JSON:   select ourcoin_resumo();
create or replace function ourcoin_resumo()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with hoje as (select (now() at time zone 'Africa/Maputo')::date as d)
  select jsonb_build_object(
    'clientes',            (select count(*) from clients),
    'emprestimos_abertos', (select count(*) from v_emprestimos where estado = 'aberto'),
    'a_receber_mt',        (select coalesce(sum(saldo_mt), 0) from v_emprestimos where estado = 'aberto'),
    'emprestado_total_mt', (select coalesce(sum(capital_mt), 0) from v_emprestimos where estado <> 'cancelado'),
    'recebido_total_mt',   (select round(coalesce(sum(amount), 0) / 100.0, 2) from payments),
    'recebido_mes_mt',     (select round(coalesce(sum(amount), 0) / 100.0, 2) from payments, hoje
                             where date_trunc('month', date) = date_trunc('month', hoje.d)),
    'despesas_mes_mt',     (select round(coalesce(sum(amount), 0) / 100.0, 2) from expenses, hoje
                             where date_trunc('month', date) = date_trunc('month', hoje.d)),
    'caixa_mt', round((
        (select coalesce(sum(case when type = 'aporte' then amount else -amount end), 0) from cash_entries)
      - (select coalesce(sum(principal), 0) from loans where closed_as is distinct from 'cancelado')
      + (select coalesce(sum(amount), 0) from payments)
      - (select coalesce(sum(amount), 0) from expenses)
    ) / 100.0, 2)
  );
$$;

-- Estas consultas são só para ti (no painel) e para o servidor; a chave pública não lhes chega.
revoke all on v_emprestimos from public;
revoke execute on function ourcoin_resumo() from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on v_emprestimos from anon, authenticated';
    execute 'revoke execute on function ourcoin_resumo() from anon, authenticated';
  end if;
end $$;
