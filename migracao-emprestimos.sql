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
