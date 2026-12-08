begin;

create or replace function public.next_transno()
returns text language sql security definer set search_path = public as $$
  select 'TR' || lpad((coalesce(max(substring(transno from 3)::int), 0) + 1)::text, 6, '0')
  from public.sales where transno ~ '^TR[0-9]{6}$'
$$;
grant execute on function public.next_transno() to authenticated;

do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname='public' and tablename='sales'
  loop execute format('drop policy %I on public.sales', p.policyname); end loop;
end $$;

alter table public.sales enable row level security;

create policy "sales_select" on public.sales for select to authenticated
  using (public.my_role() in ('admin','super_admin')
         or (public.my_role() is not null and is_deleted = false));

create policy "sales_insert" on public.sales for insert to authenticated
  with check (public.has_right('sale.add'));

create policy "sales_update" on public.sales for update to authenticated
  using (public.has_right('sale.edit') or public.has_right('sale.delete')
         or public.my_role() in ('admin','super_admin'))
  with check (public.has_right('sale.edit') or public.has_right('sale.delete')
         or public.my_role() in ('admin','super_admin'));

create or replace function public.sales_guard()
returns trigger language plpgsql as $$
begin
  if new.is_deleted is distinct from old.is_deleted then
    if new.is_deleted = true then
      if not public.has_right('sale.delete') then
        raise exception 'No permission to delete sale' using errcode = '42501';
      end if;
    elsif coalesce(public.my_role(), '') not in ('admin','super_admin') then
      raise exception 'Only admin can restore sale' using errcode = '42501';
    end if;
  elsif not public.has_right('sale.edit') then
    raise exception 'No permission to edit sale' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists sales_guard_trg on public.sales;
create trigger sales_guard_trg before update on public.sales
  for each row execute function public.sales_guard();

commit;