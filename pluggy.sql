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
