begin;

do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname='public' and tablename='department'
  loop execute format('drop policy %I on public.department', p.policyname); end loop;
end $$;

alter table public.department enable row level security;

create policy "department_select" on public.department for select to authenticated
  using (public.my_role() in ('admin','super_admin')
         or (public.my_role() is not null and is_deleted = false));

create policy "department_insert" on public.department for insert to authenticated
  with check (public.has_right('department.add'));

create policy "department_update" on public.department for update to authenticated
  using (public.has_right('department.edit') or public.has_right('department.delete')
         or public.my_role() in ('admin','super_admin'))
  with check (public.has_right('department.edit') or public.has_right('department.delete')
         or public.my_role() in ('admin','super_admin'));

create or replace function public.department_guard()
returns trigger language plpgsql as $$
begin
  if new.deptcode is distinct from old.deptcode then
    raise exception 'Department code cannot be changed' using errcode = '42501';
  end if;
  if new.is_deleted is distinct from old.is_deleted then
    if new.is_deleted = true then
      if not public.has_right('department.delete') then
        raise exception 'No permission to delete department' using errcode = '42501';
      end if;
    elsif coalesce(public.my_role(), '') not in ('admin','super_admin') then
      raise exception 'Only admin can restore department' using errcode = '42501';
    end if;
  elsif not public.has_right('department.edit') then
    raise exception 'No permission to edit department' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists department_guard_trg on public.department;
create trigger department_guard_trg before update on public.department
  for each row execute function public.department_guard();

commit;