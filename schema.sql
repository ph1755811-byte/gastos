-- =====================================================================
-- Controle de Gastos da Família — esquema do banco (Supabase / Postgres)
-- Cole tudo no "SQL Editor" do Supabase e clique em "Run". Pode rodar
-- de novo sem problema (as funções são recriadas).
-- =====================================================================

create table if not exists households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  created_at timestamptz not null default now()
);

create table if not exists members (
  id uuid primary key references auth.users(id) on delete cascade,
  household_id uuid not null references households(id) on delete cascade,
  name text not null,
  -- senha secreta usada pelo Atalho do iPhone para lançar compras
  ingest_token text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now()
);

create table if not exists accounts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  owner_id uuid not null references members(id),
  name text not null,
  kind text not null check (kind in ('conta', 'cartao')),
  initial_balance numeric(14,2) not null default 0,
  closing_day int check (closing_day between 1 and 31),
  due_day int check (due_day between 1 and 31),
  wallet_name text,          -- nome do cartão na Carteira do iPhone (ex.: "Nubank")
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists recurring (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  account_id uuid references accounts(id) on delete cascade,
  description text not null,
  amount numeric(14,2) not null,
  day int not null check (day between 1 and 31),
  kind text not null default 'despesa' check (kind in ('despesa', 'receita')),
  category text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  name text not null,                     -- ex.: "Obra da casa", "Reforma do banheiro"
  budget numeric(14,2),                   -- orçamento previsto
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists transactions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  account_id uuid not null references accounts(id) on delete cascade,
  created_by uuid default auth.uid(),
  date date not null,
  description text not null default '',
  merchant_key text,
  amount numeric(14,2) not null,          -- negativo = saída, positivo = entrada
  category text,
  status text not null default 'a_conciliar' check (status in ('a_conciliar', 'conciliado', 'previsto')),
  source text not null default 'manual',  -- manual | atalho | importacao | fixo | openfinance
  private boolean not null default false,
  recurring_id uuid references recurring(id) on delete set null,
  ref_month text,
  external_id text,                        -- identificador do banco (confirmado pelo extrato)
  invoice_ref text,                        -- pagamento de fatura: mês de vencimento da fatura paga
  installment text,
  project_id uuid references projects(id) on delete set null,  -- obra / centro de custo
  created_at timestamptz not null default now(),
  unique (recurring_id, ref_month)
);
-- momento do "saldo atual" informado: lançamentos anteriores já estão dentro dele
alter table accounts add column if not exists balance_at timestamptz;
update accounts set balance_at = created_at where balance_at is null;
alter table transactions add column if not exists project_id uuid references projects(id) on delete set null;
create unique index if not exists transactions_external on transactions(account_id, external_id) where external_id is not null;
create index if not exists transactions_household_date on transactions(household_id, date);

create table if not exists rules (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  merchant_key text not null,
  category text not null,
  created_at timestamptz not null default now(),
  unique (household_id, merchant_key)
);

-- ---------------------------------------------------------------------
-- Segurança: cada pessoa só enxerga os dados da própria casa.
-- Lançamentos marcados como "privado" só aparecem para o dono.
-- ---------------------------------------------------------------------
create or replace function my_household() returns uuid
language sql stable security definer set search_path = public as $$
  select household_id from members where id = auth.uid()
$$;

alter table households enable row level security;
alter table members enable row level security;
alter table accounts enable row level security;
alter table recurring enable row level security;
alter table transactions enable row level security;
alter table rules enable row level security;
alter table projects enable row level security;

drop policy if exists households_sel on households;
create policy households_sel on households for select using (id = my_household());
drop policy if exists households_upd on households;
create policy households_upd on households for update using (id = my_household());

drop policy if exists members_sel on members;
create policy members_sel on members for select using (household_id = my_household());
drop policy if exists members_upd on members;
create policy members_upd on members for update using (id = auth.uid());

drop policy if exists accounts_all on accounts;
create policy accounts_all on accounts for all using (household_id = my_household()) with check (household_id = my_household());
drop policy if exists recurring_all on recurring;
create policy recurring_all on recurring for all using (household_id = my_household()) with check (household_id = my_household());
drop policy if exists projects_all on projects;
create policy projects_all on projects for all using (household_id = my_household()) with check (household_id = my_household());
drop policy if exists rules_all on rules;
create policy rules_all on rules for all using (household_id = my_household()) with check (household_id = my_household());

drop policy if exists tx_sel on transactions;
create policy tx_sel on transactions for select using (
  household_id = my_household() and (
    not private or created_by = auth.uid()
    or account_id in (select id from accounts where owner_id = auth.uid())));
drop policy if exists tx_ins on transactions;
create policy tx_ins on transactions for insert with check (household_id = my_household());
drop policy if exists tx_upd on transactions;
create policy tx_upd on transactions for update using (
  household_id = my_household() and (
    not private or created_by = auth.uid()
    or account_id in (select id from accounts where owner_id = auth.uid())));
drop policy if exists tx_del on transactions;
create policy tx_del on transactions for delete using (
  household_id = my_household() and (
    not private or created_by = auth.uid()
    or account_id in (select id from accounts where owner_id = auth.uid())));

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on households, members, accounts, recurring, transactions, rules, projects to authenticated;

-- ---------------------------------------------------------------------
-- Criar a casa / entrar na casa com o código de convite
-- ---------------------------------------------------------------------
create or replace function create_household(p_name text, p_member_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare h uuid;
begin
  if auth.uid() is null then raise exception 'faça login primeiro'; end if;
  if exists (select 1 from members where id = auth.uid()) then raise exception 'você já participa de uma casa'; end if;
  insert into households(name) values (p_name) returning id into h;
  insert into members(id, household_id, name) values (auth.uid(), h, p_member_name);
  update households set admin_id = auth.uid() where id = h;
  return h;
end $$;

create or replace function join_household(p_code text, p_member_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare h uuid;
begin
  if auth.uid() is null then raise exception 'faça login primeiro'; end if;
  if exists (select 1 from members where id = auth.uid()) then raise exception 'você já participa de uma casa'; end if;
  select id into h from households where invite_code = upper(trim(p_code));
  if h is null then raise exception 'código de convite inválido'; end if;
  insert into members(id, household_id, name) values (auth.uid(), h, p_member_name);
  return h;
end $$;

create or replace function regenerate_ingest_token() returns text
language plpgsql security definer set search_path = public as $$
declare t text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  update members set ingest_token = t where id = auth.uid();
  return t;
end $$;

revoke execute on function create_household(text, text), join_household(text, text), regenerate_ingest_token() from public, anon;
grant execute on function create_household(text, text), join_household(text, text), regenerate_ingest_token() to authenticated;

-- ---------------------------------------------------------------------
-- Identificação do estabelecimento (igual à merchantKey do app, js/logic.js)
-- ---------------------------------------------------------------------
create or replace function merchant_key(t text) returns text
language sql immutable as $$
  select array_to_string((string_to_array(trim(regexp_replace(regexp_replace(
    concat_ws(' ', split_part(s, ' - ', 1), split_part(s, ' - ', 2)),
    '[^a-z ]', ' ', 'g'), '\s+', ' ', 'g')), ' '))[1:6], ' ')
  from (select regexp_replace(
          translate(lower(coalesce(t, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'),
          'parcela [0-9]+/[0-9]+', '', 'g') as s) x
$$;

-- valor no formato brasileiro: 1.234,56
create or replace function brl(v numeric) returns text language sql immutable as $$
  select translate(to_char(v, 'FM999,999,999,990.00'), ',.', '.,')
$$;

-- ---------------------------------------------------------------------
-- Alerta de pico de gasto (usado pelo Atalho logo depois da compra)
-- ---------------------------------------------------------------------
create or replace function spending_alert(p_household uuid, p_tx uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  t transactions; hoje date; dia int; atual numeric; media numeric; meses int; media_compra numeric; n int;
  gasto_hoje numeric; media_dia numeric; n60 int;
begin
  select * into t from transactions where id = p_tx;
  if t.amount >= 0 then return null; end if;
  hoje := t.date; dia := extract(day from hoje);

  -- compra muito acima do normal para a categoria (transferências, faturas e investimentos não são gasto)
  if t.category is not null and t.category not in ('Transferência', 'Pagamento de fatura', 'Investimentos') then
    select avg(-amount), count(*) into media_compra, n from transactions
      where household_id = p_household and category = t.category and amount < 0 and status <> 'previsto' and (installment is null or installment like '1/%') and project_id is null
        and id <> t.id and date between hoje - 120 and hoje - 1;
    if n >= 4 and -t.amount > media_compra * 3 and -t.amount >= 100 then
      return format('Compra alta em %s: R$ %s (normal: R$ %s)', t.category,
        brl(-t.amount), brl(media_compra));
    end if;

    -- categoria acima da média dos 3 meses anteriores, até o mesmo dia do mês
    select coalesce(sum(-amount), 0) into atual from transactions
      where household_id = p_household and category = t.category and amount < 0 and status <> 'previsto' and (installment is null or installment like '1/%') and project_id is null
        and date_trunc('month', date) = date_trunc('month', hoje) and extract(day from date) <= dia;
    select count(distinct date_trunc('month', date)) into meses from transactions
      where household_id = p_household and amount < 0 and status <> 'previsto' and (installment is null or installment like '1/%') and project_id is null
        and coalesce(category, '') not in ('Transferência', 'Pagamento de fatura', 'Investimentos')
        and date >= date_trunc('month', hoje) - interval '3 months' and date < date_trunc('month', hoje);
    if meses > 0 then
      select coalesce(sum(-amount), 0) / meses into media from transactions
        where household_id = p_household and category = t.category and amount < 0 and status <> 'previsto' and (installment is null or installment like '1/%') and project_id is null
          and date >= date_trunc('month', hoje) - interval '3 months' and date < date_trunc('month', hoje)
          and extract(day from date) <= dia;
      if media > 0 and atual > media * 1.3 and atual - media >= 100 then
        return format('%s: R$ %s no mês até hoje, %s%% acima do normal', t.category,
          brl(atual), round((atual / media - 1) * 100));
      end if;
    end if;
  end if;

  -- dia com gasto fora do padrão
  select coalesce(sum(-amount), 0) into gasto_hoje from transactions
    where household_id = p_household and amount < 0 and status <> 'previsto' and (installment is null or installment like '1/%') and project_id is null and date = hoje
      and coalesce(category, '') not in ('Transferência', 'Pagamento de fatura', 'Investimentos');
  -- média por dia do histórico que existe (até 60 dias)
  select coalesce(sum(-amount), 0) / greatest(1, least(60, hoje - min(date))), count(*) into media_dia, n60 from transactions
    where household_id = p_household and amount < 0 and status <> 'previsto' and (installment is null or installment like '1/%') and project_id is null and date between hoje - 60 and hoje - 1
      and coalesce(category, '') not in ('Transferência', 'Pagamento de fatura', 'Investimentos');
  if n60 >= 10 and gasto_hoje > media_dia * 2.5 and gasto_hoje >= 150 then
    return format('Hoje a casa já gastou R$ %s (normal: R$ %s por dia)',
      brl(gasto_hoje), brl(media_dia));
  end if;
  return null;
end $$;
revoke execute on function spending_alert(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Entrada de compras pelo Atalho do iPhone (automação "Transação" da Carteira)
-- POST {SUPABASE_URL}/rest/v1/rpc/ingest_purchase  com header "apikey"
-- corpo: {"p_token": "...", "p_amount": "R$ 45,90", "p_merchant": "Padaria", "p_card": "Nubank"}
-- ---------------------------------------------------------------------
create or replace function ingest_purchase(
  p_token text, p_amount text, p_merchant text,
  p_card text default null, p_kind text default 'saida', p_date date default null
) returns json
language plpgsql security definer set search_path = public as $$
declare
  m members; acc accounts; prev transactions; v text; amt numeric; k text; cat text; tx_id uuid; alerta text;
  meta numeric; gasto_cat numeric; meta_txt text;
  d date := coalesce(p_date, (now() at time zone 'America/Sao_Paulo')::date);
begin
  select * into m from members where ingest_token = p_token;
  if not found then raise exception 'token inválido'; end if;

  v := regexp_replace(coalesce(p_amount, ''), '[^0-9,.]', '', 'g');
  if v ~ ',[0-9]{1,2}$' then v := replace(replace(v, '.', ''), ',', '.');
  elsif v ~ '^[0-9]{1,3}(\.[0-9]{3})+$' then v := replace(v, '.', '');
  else v := replace(v, ',', ''); end if;
  if v = '' then raise exception 'valor inválido: %', p_amount; end if;
  amt := abs(v::numeric);
  if coalesce(p_kind, 'saida') <> 'entrada' then amt := -amt; end if;

  select * into acc from accounts
    where owner_id = m.id and household_id = m.household_id and not archived and coalesce(p_card, '') <> ''
      and (lower(trim(name)) = lower(trim(p_card))
           or (coalesce(wallet_name, '') <> '' and (p_card ilike '%' || wallet_name || '%' or wallet_name ilike '%' || p_card || '%')))
    order by (lower(trim(name)) = lower(trim(p_card))) desc, (kind = 'cartao') desc limit 1;
  if not found then
    select * into acc from accounts where owner_id = m.id and household_id = m.household_id and not archived
      order by (kind = 'cartao') desc, created_at limit 1;
  end if;
  if not found then raise exception 'cadastre uma conta ou cartão no app primeiro'; end if;

  k := merchant_key(p_merchant);
  select category into cat from rules where household_id = m.household_id and merchant_key = k;

  -- se havia um gasto fixo previsto parecido (ex.: assinatura), ele é confirmado em vez de duplicar
  select * into prev from transactions
    where account_id = acc.id and status = 'previsto' and abs(date - d) <= 7
      and sign(amount) = sign(amt) and abs(amount - amt) <= abs(amount) * 0.1 + 0.01
    order by abs(date - d) limit 1;
  if found then
    update transactions set date = d, amount = amt, merchant_key = k, source = 'atalho',
      category = coalesce(category, cat),
      status = case when coalesce(category, cat) is not null then 'conciliado' else 'a_conciliar' end
      where id = prev.id returning id into tx_id;
  else
    insert into transactions(household_id, account_id, created_by, date, description, merchant_key, amount, category, status, source)
      values (m.household_id, acc.id, m.id, d, coalesce(nullif(trim(p_merchant), ''), 'Compra'), k, amt, cat,
              case when cat is not null then 'conciliado' else 'a_conciliar' end, 'atalho')
      returning id into tx_id;
  end if;

  alerta := spending_alert(m.household_id, tx_id);
  -- meta da categoria no mês (se houver)
  if cat is not null and to_regclass('public.budgets') is not null then
    execute 'select amount from budgets where household_id = $1 and category = $2' into meta using m.household_id, cat;
    if meta is not null and meta > 0 then
      select coalesce(-sum(amount), 0) into gasto_cat from transactions
        where household_id = m.household_id and category = cat and status <> 'previsto'
          and date_trunc('month', date) = date_trunc('month', d);
      meta_txt := format('🎯 %s: R$ %s de R$ %s (%s%%)', cat, brl(gasto_cat), brl(meta), round(gasto_cat / meta * 100));
    end if;
  end if;
  return json_build_object(
    'ok', true, 'conta', acc.name, 'valor', amt,
    'categoria', coalesce(cat, 'a conciliar'),
    'alerta', alerta, 'meta', meta_txt,
    'mensagem', coalesce('⚠️ ' || alerta, format('Lançado: R$ %s em %s (%s)', brl(abs(amt)), acc.name, coalesce(cat, 'a conciliar')))
                || coalesce(E'\n' || meta_txt, ''));
end $$;
revoke execute on function ingest_purchase(text, text, text, text, text, date) from public;
grant execute on function ingest_purchase(text, text, text, text, text, date) to anon, authenticated;

-- ---------------------------------------------------------------------
-- -- Orçamentos (cotações) de obra. Ao aprovar, o app gera os pagamentos previstos
-- ligados ao orçamento (transactions.quote_id), que depois são baixados/conciliados.
create table if not exists quotes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  project_id uuid references projects(id) on delete set null,
  item text not null,                      -- ex.: "Móveis planejados", "Pedreiro"
  supplier text not null,                  -- fornecedor / prestador
  total numeric(14,2) not null,
  status text not null default 'cotacao' check (status in ('cotacao', 'aprovado', 'recusado', 'concluido')),
  category text,
  account_id uuid references accounts(id) on delete set null,   -- conta que vai pagar
  entry_amount numeric(14,2),              -- entrada
  entry_date date,
  installments int not null default 1 check (installments between 1 and 120),
  first_due date,                          -- 1º vencimento das parcelas
  notes text,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);
alter table transactions add column if not exists quote_id uuid references quotes(id) on delete set null;
create index if not exists transactions_quote on transactions(quote_id) where quote_id is not null;

alter table quotes enable row level security;
drop policy if exists quotes_all on quotes;
create policy quotes_all on quotes for all using (household_id = my_household()) with check (household_id = my_household());
grant select, insert, update, delete on quotes to authenticated;

do $$ begin
  alter publication supabase_realtime add table quotes;
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- Alerta diário de vencimento (Atalho do iPhone, automação "Hora do Dia")
-- POST {SUPABASE_URL}/rest/v1/rpc/daily_digest  com header "apikey", corpo {"p_token": "..."}
-- Devolve {"tem_alerta": true/false, "mensagem": "..."}: contas vencidas, de hoje e de amanhã
-- (da própria pessoa e as de obra) e as faturas de cartão que vencem hoje ou amanhã.
-- ---------------------------------------------------------------------
create or replace function dia_no_mes(base date, d int) returns date
language sql immutable as $$
  select make_date(extract(year from base)::int, extract(month from base)::int,
    least(d, extract(day from (date_trunc('month', base) + interval '1 month - 1 day'))::int))
$$;

create or replace function daily_digest(p_token text) returns json
language plpgsql security definer set search_path = public as $$
declare
  m members; c accounts; r record;
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  linhas text[] := '{}'; alvo date; fech date; fech_ant date; total numeric; pago numeric; chave text;
begin
  select * into m from members where ingest_token = p_token;
  if not found then raise exception 'token inválido'; end if;

  for r in
    select t.date, t.description, t.amount from transactions t join accounts a on a.id = t.account_id
     where t.household_id = m.household_id and t.status = 'previsto' and t.amount < 0 and t.date <= hoje + 1
       and (a.owner_id = m.id or t.project_id is not null)
     order by t.date, t.amount limit 15
  loop
    linhas := linhas || format('%s %s: R$ %s',
      case when r.date < hoje then '⚠️ Vencido ' || to_char(r.date, 'DD/MM') when r.date = hoje then '📌 Hoje' else '🗓️ Amanhã' end,
      r.description, brl(-r.amount));
  end loop;

  for c in select * from accounts where owner_id = m.id and household_id = m.household_id and kind = 'cartao' and not archived
             and closing_day is not null and due_day is not null loop
    foreach alvo in array array[hoje, hoje + 1] loop
      if alvo <> dia_no_mes(alvo, c.due_day) then continue; end if;
      if alvo < (c.created_at at time zone 'America/Sao_Paulo')::date then continue; end if;
      fech := dia_no_mes((date_trunc('month', alvo) - case when c.due_day <= c.closing_day then interval '1 month' else interval '0 month' end)::date, c.closing_day);
      fech_ant := dia_no_mes((date_trunc('month', fech) - interval '1 month')::date, c.closing_day);
      chave := to_char(alvo, 'YYYY-MM');
      select coalesce(-sum(amount), 0) into total from transactions
       where account_id = c.id and date >= fech_ant and date < fech
         and not (amount > 0 and (invoice_ref is not null or category = 'Pagamento de fatura'));
      select coalesce(sum(amount), 0) into pago from transactions
       where account_id = c.id and amount > 0
         and (invoice_ref = chave or (invoice_ref is null and category = 'Pagamento de fatura' and date >= fech and date <= alvo));
      -- pagamento que apareceu só no extrato da conta do dono (sem o crédito no cartão)
      select pago + coalesce(sum(-x.amount), 0) into pago from transactions x join accounts ca on ca.id = x.account_id
       where ca.kind = 'conta' and ca.owner_id = c.owner_id and x.amount < 0 and x.status <> 'previsto'
         and x.category = 'Pagamento de fatura' and x.invoice_ref is null and x.date >= fech and x.date <= alvo
         and ((select count(*) from accounts k where k.owner_id = c.owner_id and k.kind = 'cartao' and not k.archived) = 1
              or translate(lower(x.description), 'áàâãéêíóôõúç', 'aaaaeeiooouc') like '%' || translate(lower(c.name), 'áàâãéêíóôõúç', 'aaaaeeiooouc') || '%')
         and not exists (select 1 from transactions y where y.account_id = c.id and y.amount > 0
                           and abs(y.amount + x.amount) < 0.01 and abs(y.date - x.date) <= 3);
      if total - pago > 0.01 then
        linhas := linhas || format('%s Fatura %s: R$ %s', case when alvo = hoje then '📌 Hoje' else '🗓️ Amanhã' end, c.name, brl(total - pago));
      end if;
    end loop;
  end loop;

  return json_build_object(
    'tem_alerta', coalesce(array_length(linhas, 1), 0) > 0,
    'quantidade', coalesce(array_length(linhas, 1), 0),
    'mensagem', case when coalesce(array_length(linhas, 1), 0) = 0 then 'Nada vencendo hoje ou amanhã ✅'
                     else array_to_string(linhas, E'\n') end);
end $$;
revoke execute on function daily_digest(text) from public;
grant execute on function daily_digest(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Segurança reforçada
-- ---------------------------------------------------------------------
-- Membros: cada um só altera o próprio nome (não troca de casa nem de código),
-- e ninguém lê o código do Atalho de outra pessoa (só o próprio, pela função abaixo).
revoke select, update on members from authenticated;
grant select (id, household_id, name, created_at) on members to authenticated;
grant update (name) on members to authenticated;

create or replace function my_ingest_token() returns text
language sql stable security definer set search_path = public as $$
  select ingest_token from members where id = auth.uid()
$$;
revoke execute on function my_ingest_token() from public, anon;
grant execute on function my_ingest_token() to authenticated;

do $$ begin
  alter publication supabase_realtime drop table members;
exception when undefined_object then null; end $$;

-- Contas só podem ter como dono alguém da própria casa
drop policy if exists accounts_all on accounts;
create policy accounts_all on accounts for all using (household_id = my_household())
  with check (household_id = my_household() and owner_id in (select id from members where household_id = my_household()));

-- Lançamentos só em contas da própria casa
drop policy if exists tx_ins on transactions;
create policy tx_ins on transactions for insert with check (
  household_id = my_household() and account_id in (select id from accounts where household_id = my_household()));
drop policy if exists tx_upd on transactions;
create policy tx_upd on transactions for update using (
  household_id = my_household() and (
    not private or created_by = auth.uid()
    or account_id in (select id from accounts where owner_id = auth.uid())))
  with check (household_id = my_household() and account_id in (select id from accounts where household_id = my_household()));

-- ---------------------------------------------------------------------
-- Atualização em tempo real entre os dois celulares
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['transactions', 'accounts', 'recurring', 'rules', 'projects', 'quotes'] loop
    begin
      execute format('alter publication supabase_realtime add table %I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;


-- =====================================================================
-- Open Finance (Meu Pluggy): credenciais no cofre, mapeamento de contas e agenda
-- =====================================================================
create extension if not exists supabase_vault;
create extension if not exists pg_net;
create extension if not exists pg_cron;

-- Uma linha por pessoa. O Client Secret NÃO fica aqui: fica criptografado no Vault.
create table if not exists pluggy_links (
  member_id uuid primary key references members(id) on delete cascade,
  household_id uuid not null references households(id) on delete cascade,
  client_id text not null,
  secret_id uuid,                 -- id do segredo no vault
  item_ids text[] not null default '{}',
  account_map jsonb not null default '{}'::jsonb,   -- id da conta no Pluggy -> id da conta no app
  accounts jsonb not null default '[]'::jsonb,      -- contas encontradas no Pluggy (para a tela de vínculo)
  last_sync_at timestamptz,
  last_status text,
  created_at timestamptz not null default now()
);
alter table pluggy_links enable row level security;   -- sem políticas: ninguém lê direto, só pelas funções abaixo
revoke all on pluggy_links from anon, authenticated;

-- Segredo interno usado pelo agendamento para chamar a função de sincronização
create table if not exists app_secrets (key text primary key, value text not null);
alter table app_secrets enable row level security;
revoke all on app_secrets from anon, authenticated;
insert into app_secrets(key, value) values ('cron', replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
  on conflict (key) do nothing;

-- Salvar/atualizar as credenciais da própria pessoa (secret vazio = manter o atual)
create or replace function pluggy_save(p_client_id text, p_client_secret text, p_item_ids text[]) returns json
language plpgsql security definer set search_path = public, vault as $$
declare m members; l pluggy_links; sid uuid;
begin
  select * into m from members where id = auth.uid();
  if not found then raise exception 'faça login primeiro'; end if;
  select * into l from pluggy_links where member_id = m.id;
  sid := l.secret_id;
  if coalesce(trim(p_client_secret), '') <> '' then
    if sid is null then
      sid := vault.create_secret(trim(p_client_secret), 'pluggy_' || m.id::text, 'Client Secret do Pluggy');
    else
      perform vault.update_secret(sid, trim(p_client_secret));
    end if;
  end if;
  if sid is null then raise exception 'informe o Client Secret'; end if;
  insert into pluggy_links(member_id, household_id, client_id, secret_id, item_ids)
    values (m.id, m.household_id, trim(p_client_id), sid, coalesce(p_item_ids, '{}'))
    on conflict (member_id) do update set client_id = excluded.client_id, secret_id = excluded.secret_id, item_ids = excluded.item_ids;
  return json_build_object('ok', true);
end $$;

-- Situação da conexão da própria pessoa (nunca devolve o segredo)
create or replace function pluggy_status() returns json
language sql stable security definer set search_path = public as $$
  select coalesce((select json_build_object('conectado', true, 'client_id', l.client_id, 'item_ids', l.item_ids,
    'account_map', l.account_map, 'accounts', l.accounts, 'last_sync_at', l.last_sync_at, 'last_status', l.last_status)
    from pluggy_links l where l.member_id = auth.uid()), json_build_object('conectado', false))
$$;

-- Ligar contas do Pluggy às contas do app (só contas da própria pessoa)
create or replace function pluggy_set_map(p_map jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare k text; v text;
begin
  for k, v in select * from jsonb_each_text(coalesce(p_map, '{}'::jsonb)) loop
    if v is not null and v <> '' and not exists (select 1 from accounts where id = v::uuid and owner_id = auth.uid()) then
      raise exception 'conta inválida no vínculo';
    end if;
  end loop;
  update pluggy_links set account_map = coalesce(p_map, '{}'::jsonb) where member_id = auth.uid();
  return json_build_object('ok', true);
end $$;

create or replace function pluggy_delete() returns json
language plpgsql security definer set search_path = public, vault as $$
declare sid uuid;
begin
  delete from pluggy_links where member_id = auth.uid() returning secret_id into sid;
  if sid is not null then delete from vault.secrets where id = sid; end if;
  return json_build_object('ok', true);
end $$;

revoke execute on function pluggy_save(text, text, text[]), pluggy_status(), pluggy_set_map(jsonb), pluggy_delete() from public, anon;
grant execute on function pluggy_save(text, text, text[]), pluggy_status(), pluggy_set_map(jsonb), pluggy_delete() to authenticated;

-- Agenda a sincronização do Open Finance a cada 6 horas (horário UTC: 00:15, 06:15, 12:15, 18:15)
do $$ begin
  perform cron.unschedule('pluggy-sync');
exception when others then null; end $$;
select cron.schedule('pluggy-sync', '15 */6 * * *', $cron$
  select net.http_post(
    url := 'https://hrlgsxezabxrlxlgwdus.supabase.co/functions/v1/pluggy-sync',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select value from public.app_secrets where key = 'cron')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000)
$cron$);

-- ---------------------------------------------------------------------
-- Administrador da casa: quem criou a casa. Pode editar os dados de todos os membros
-- (contas, fixos, lançamentos não privados, orçamentos — já liberados para a casa) e também o nome dos membros.
alter table households add column if not exists admin_id uuid references members(id) on delete set null;
update households h set admin_id = (select m.id from members m where m.household_id = h.id order by m.created_at limit 1)
 where admin_id is null;

-- ninguém troca o administrador pelo app: só o nome da casa é editável
revoke update on households from authenticated;
grant update (name) on households to authenticated;

-- nome dos membros: cada um o seu, e o administrador de todos da casa
drop policy if exists members_upd on members;
create policy members_upd on members for update using (
  id = auth.uid()
  or (household_id = my_household() and exists (select 1 from households h where h.id = household_id and h.admin_id = auth.uid())))
  with check (household_id = my_household());

-- ---------------------------------------------------------------------
-- Metas de orçamento por categoria (valor por mês, da casa)
-- ---------------------------------------------------------------------
create table if not exists budgets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  category text not null,
  amount numeric(14,2) not null check (amount >= 0),
  created_at timestamptz not null default now(),
  unique (household_id, category)
);
alter table budgets enable row level security;
drop policy if exists budgets_all on budgets;
create policy budgets_all on budgets for all using (household_id = my_household()) with check (household_id = my_household());
grant select, insert, update, delete on budgets to authenticated;
do $$ begin
  alter publication supabase_realtime add table budgets;
exception when duplicate_object then null; when undefined_object then null; end $$;

-- ---------------------------------------------------------------------
-- Categorias da casa (criadas a partir das padrões; cada casa edita as suas)
-- ---------------------------------------------------------------------
create table if not exists categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 40),
  kind text not null default 'gasto' check (kind in ('gasto', 'receita')),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (household_id, name)
);
alter table categories enable row level security;
drop policy if exists categories_all on categories;
create policy categories_all on categories for all using (household_id = my_household()) with check (household_id = my_household());
grant select, insert, update, delete on categories to authenticated;
do $$ begin
  alter publication supabase_realtime add table categories;
exception when duplicate_object then null; when undefined_object then null; end $$;
-- Empréstimos vindos do Open Finance (situação de cada contrato). A função pluggy-sync grava; o app só lê.
create table if not exists loans (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  owner_id uuid not null references members(id) on delete cascade,
  external_id text not null unique,
  nome text not null,
  contrato numeric(14,2),
  saldo numeric(14,2),        -- saldo devedor (quitação hoje)
  restante numeric(14,2),     -- soma das parcelas que faltam
  parcela numeric(14,2),      -- valor da próxima parcela
  pagas int not null default 0,
  total int,
  atrasadas int not null default 0,
  proxima date,
  fim date,
  atualizado timestamptz not null default now()
);
alter table loans enable row level security;
drop policy if exists loans_sel on loans;
create policy loans_sel on loans for select using (household_id = my_household());
grant select on loans to authenticated;
