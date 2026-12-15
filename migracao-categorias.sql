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
