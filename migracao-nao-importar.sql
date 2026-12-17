-- Vínculo do Open Finance aceita "ignorar" (conta do banco que não deve entrar no app)
create or replace function pluggy_set_map(p_map jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare k text; v text;
begin
  for k, v in select * from jsonb_each_text(coalesce(p_map, '{}'::jsonb)) loop
    if v is not null and v <> '' and v <> 'ignorar' then
      if not exists (select 1 from accounts where id::text = v and owner_id = auth.uid()) then
        raise exception 'conta inválida no vínculo';
      end if;
    end if;
  end loop;
  update pluggy_links set account_map = coalesce(p_map, '{}'::jsonb) where member_id = auth.uid();
  return json_build_object('ok', true);
end $$;
