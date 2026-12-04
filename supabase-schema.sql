-- OurCoin — cole isto no Supabase: SQL Editor → New query → Run
-- Pode correr mais de uma vez: só cria o que falta.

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

-- ───────────── Consultas prontas (para ver os dados no painel do Supabase) ─────────────

-- Contas com o número de clientes e empréstimos.
drop view if exists v_contas cascade;
create view v_contas with (security_invoker = true) as
select
  a.email,
  a.name                                                       as nome,
  s.data->>'businessName'                                      as negocio,
  a.created_at                                                 as criada_em,
  (select count(*) from clients c where c.account_id = a.id)   as clientes,
  (select count(*) from loans l where l.account_id = a.id)     as emprestimos
from accounts a
left join account_settings s on s.account_id = a.id;

-- Empréstimos com juros, multas, o que já foi pago e o saldo (valores em MT).
drop view if exists v_emprestimos cascade;
create view v_emprestimos with (security_invoker = true) as
with base as (
  select
    l.*,
    a.email as conta,
    c.name  as cliente,
    c.phone as telefone,
    round(l.principal * l.rate / 100.0 * case when l.interest_mode = 'periodo' then l.installments else 1 end) as juros,
    coalesce((select sum((ch->>'amount')::bigint) from jsonb_array_elements(l.charges) ch), 0)              as multas,
    coalesce((select sum(p.amount) from payments p where p.loan_id = l.id), 0)                              as pago
  from loans l
  join clients c  on c.id = l.client_id
  join accounts a on a.id = l.account_id
)
select
  id,
  conta,
  cliente,
  telefone,
  start_date                                                       as inicio,
  frequency                                                        as frequencia,
  installments                                                     as prestacoes,
  round(principal / 100.0, 2)                                      as capital_mt,
  round(juros / 100.0, 2)                                          as juros_mt,
  round(multas / 100.0, 2)                                         as multas_mt,
  round(pago / 100.0, 2)                                           as pago_mt,
  round(greatest(principal + juros + multas - pago, 0) / 100.0, 2) as saldo_mt,
  coalesce(closed_as, case when principal + juros + multas - pago <= 0 then 'pago' else 'aberto' end) as estado
from base;

-- Resumo de uma conta:   select ourcoin_resumo('email@da.conta');
create or replace function ourcoin_resumo(p_email text)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with acc  as (select id, email from accounts where email = lower(trim(p_email))),
       hoje as (select (now() at time zone 'Africa/Maputo')::date as d)
  select case when not exists (select 1 from acc) then jsonb_build_object('erro', 'conta não encontrada') else
  jsonb_build_object(
    'conta',               (select email from acc),
    'clientes',            (select count(*) from clients where account_id = (select id from acc)),
    'emprestimos_abertos', (select count(*) from v_emprestimos where conta = (select email from acc) and estado = 'aberto'),
    'a_receber_mt',        (select coalesce(sum(saldo_mt), 0) from v_emprestimos where conta = (select email from acc) and estado = 'aberto'),
    'emprestado_total_mt', (select coalesce(sum(capital_mt), 0) from v_emprestimos where conta = (select email from acc) and estado <> 'cancelado'),
    'recebido_total_mt',   (select round(coalesce(sum(amount), 0) / 100.0, 2) from payments where account_id = (select id from acc)),
    'recebido_mes_mt',     (select round(coalesce(sum(amount), 0) / 100.0, 2) from payments, hoje
                             where account_id = (select id from acc) and date_trunc('month', date) = date_trunc('month', hoje.d)),
    'despesas_mes_mt',     (select round(coalesce(sum(amount), 0) / 100.0, 2) from expenses, hoje
                             where account_id = (select id from acc) and date_trunc('month', date) = date_trunc('month', hoje.d)),
    'caixa_mt', round((
        (select coalesce(sum(case when type = 'aporte' then amount else -amount end), 0) from cash_entries where account_id = (select id from acc))
      - (select coalesce(sum(principal), 0) from loans where account_id = (select id from acc) and closed_as is distinct from 'cancelado')
      + (select coalesce(sum(amount), 0) from payments where account_id = (select id from acc))
      - (select coalesce(sum(amount), 0) from expenses where account_id = (select id from acc))
    ) / 100.0, 2)
  ) end;
$$;

-- Vistas e função só para ti (no painel) e para o servidor; a chave pública não lhes chega.
drop function if exists ourcoin_resumo();
revoke all on v_contas, v_emprestimos from public;
revoke execute on function ourcoin_resumo(text) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on v_contas, v_emprestimos from anon, authenticated';
    execute 'revoke execute on function ourcoin_resumo(text) from anon, authenticated';
  end if;
end $$;

-- ───────────── Acesso do servidor ─────────────
create or replace function public.oc_exec(p_token text, p_statements jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  st jsonb;
  res jsonb;
  outv jsonb := '[]'::jsonb;
begin
  if p_token is null or encode(sha256(convert_to(p_token, 'UTF8')), 'hex') <> '2486786f0dc05ef4464ba4b39c6cef542219ef6e2bf52493642acb592c4385ee' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  for st in select value from jsonb_array_elements(p_statements) loop
    if coalesce((st->>'run')::boolean, false) then
      -- schema upkeep: plain statements, no parameters, nothing returned
      execute st->>'q';
      outv := outv || jsonb_build_array('[]'::jsonb);
      continue;
    end if;
    execute format('with t as (%s) select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from t', st->>'q')
      into res using coalesce(st->'p', '[]'::jsonb);
    if st ? 'expect' and jsonb_array_length(res) <> (st->>'expect')::int then
      raise exception 'ourcoin_conflict' using errcode = 'P0001';
    end if;
    outv := outv || jsonb_build_array(res);
  end loop;
  return outv;
end
$fn$;

revoke all on function public.oc_exec(text, jsonb) from public;
grant execute on function public.oc_exec(text, jsonb) to anon, authenticated, service_role;
notify pgrst, 'reload schema';
