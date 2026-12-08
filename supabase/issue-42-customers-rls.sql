-- Issue #42: RLS for customer table
-- Applied in Supabase SQL Editor (production)
-- Requires: public.my_role() and public.has_right() from issue #21

begin;

-- tanggalin ang lahat ng lumang policy ng customer
do $$
declare p record;
begin
  for p in select policyname from pg_policies
           where schemaname = 'public' and tablename = 'customer'
  loop
    execute format('drop policy %I on public.customer', p.policyname);
  end loop;
end $$;

alter table public.customer enable row level security;

create policy "customer_select" on public.customer
  for select to authenticated
  using (
    public.my_role() in ('admin', 'super_admin')
    or (public.my_role() is not null and is_deleted = false)
  );

create policy "customer_insert" on public.customer
  for insert to authenticated
  with check (public.has_right('customer.add'));

create policy "customer_update" on public.customer
  for update to authenticated
  using (public.has_right('customer.edit') or public.has_right('customer.delete')
         or public.my_role() in ('admin', 'super_admin'))
  with check (public.has_right('customer.edit') or public.has_right('customer.delete')
         or public.my_role() in ('admin', 'super_admin'));

-- trigger: ihihiwalay ang edit, delete, at restore
create or replace function public.customer_guard()
returns trigger language plpgsql as $$
begin
  if new.is_deleted is distinct from old.is_deleted then
    if new.is_deleted = true then
      if not public.has_right('customer.delete') then
        raise exception 'No permission to delete customer' using errcode = '42501';
      end if;
    else
      if coalesce(public.my_role(), '') not in ('admin', 'super_admin') then
        raise exception 'Only admin can restore customer' using errcode = '42501';
      end if;
    end if;
  else
    if not public.has_right('customer.edit') then
      raise exception 'No permission to edit customer' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists customer_guard_trg on public.customer;
create trigger customer_guard_trg before update on public.customer
  for each row execute function public.customer_guard();

commit;