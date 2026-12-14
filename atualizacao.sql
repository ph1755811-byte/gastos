-- Atualização: orçamentos, alerta de vencimento e segurança
-- Orçamentos (cotações) de obra. Ao aprovar, o app gera os pagamentos previstos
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

-- alertas de pico não consideram gastos de obra (têm orçamento próprio)
create or replace function spending_alert(p_household uuid, p_tx uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  t transactions; hoje date; dia int; atual numeric; media numeric; meses int; media_compra numeric; n int;
  gasto_hoje numeric; media_dia numeric; n60 int;
begin
  select * into t from transactions where id = p_tx;
  if t.amount >= 0 then return null; end if;
  hoje := t.date; dia := extract(day from hoje);

  -- compra muito acima do normal para a categoria
  if t.category is not null then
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
  select coalesce(sum(-amount), 0) / 60, count(*) into media_dia, n60 from transactions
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
      if alvo < c.created_at::date then continue; end if;
      fech := dia_no_mes((date_trunc('month', alvo) - case when c.due_day <= c.closing_day then interval '1 month' else interval '0 month' end)::date, c.closing_day);
      fech_ant := dia_no_mes((date_trunc('month', fech) - interval '1 month')::date, c.closing_day);
      chave := to_char(alvo, 'YYYY-MM');
      select coalesce(-sum(amount), 0) into total from transactions
       where account_id = c.id and date >= fech_ant and date < fech
         and not (amount > 0 and (invoice_ref is not null or category = 'Pagamento de fatura'));
      select coalesce(sum(amount), 0) into pago from transactions
       where account_id = c.id and amount > 0
         and (invoice_ref = chave or (invoice_ref is null and category = 'Pagamento de fatura' and date >= fech and date <= alvo));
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

create or replace function ingest_purchase(
  p_token text, p_amount text, p_merchant text,
  p_card text default null, p_kind text default 'saida', p_date date default null
) returns json
language plpgsql security definer set search_path = public as $$
declare
  m members; acc accounts; prev transactions; v text; amt numeric; k text; cat text; tx_id uuid; alerta text;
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
  return json_build_object(
    'ok', true, 'conta', acc.name, 'valor', amt,
    'categoria', coalesce(cat, 'a conciliar'),
    'alerta', alerta,
    'mensagem', coalesce('⚠️ ' || alerta, format('Lançado: R$ %s em %s (%s)', brl(-amt), acc.name, coalesce(cat, 'a conciliar'))));
end $$;
revoke execute on function ingest_purchase(text, text, text, text, text, date) from public;
grant execute on function ingest_purchase(text, text, text, text, text, date) to anon, authenticated;
