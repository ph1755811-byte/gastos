-- Contas do tipo "beneficio" (Flash, Alelo, VR...): saldo informado menos os pagamentos com o iPhone
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid = 'accounts'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%kind%' loop
    execute format('alter table accounts drop constraint %I', c);
  end loop;
end $$;
alter table accounts add constraint accounts_kind_check check (kind in ('conta', 'cartao', 'beneficio'));
