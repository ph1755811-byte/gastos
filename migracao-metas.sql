-- Metas por categoria + aviso da meta no Atalho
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
