-- Issue #139: RLS para sa employee table
-- Kasalukuyan: rls_enabled = false at walang policy, kaya bukas ang table.
-- Ginagaya nito ang istilo ng job policies (my_role() at has_right()).
--
-- I-RUN MUNA SA DEV. Para masubukan nang hindi nase-save, palitan ang
-- huling "commit;" ng "rollback;".
--
-- Pagkatapos, subukan: employees list (admin at staff), /employees/profile,
-- Sales page (employee dropdown), at reports/lists.

begin;

alter table public.employee enable row level security;

-- Basa: admin lahat; ang iba, active lang
drop policy if exists employee_select on public.employee;
create policy employee_select on public.employee
  for select to authenticated
  using (
    my_role() = any (array['admin', 'super_admin'])
    or is_deleted = false
  );

-- Add: admin, o may employee.add right
drop policy if exists employee_insert on public.employee;
create policy employee_insert on public.employee
  for insert to authenticated
  with check (
    my_role() = any (array['admin', 'super_admin'])
    or has_right('employee.add')
  );

-- Edit: admin, o may employee.edit right sa active na row.
-- TANDAAN: ang soft delete at restore (ibang issue) ay mga UPDATE rin,
-- kaya palalawakin ang policy na ito sa issue na iyon.
drop policy if exists employee_update on public.employee;
create policy employee_update on public.employee
  for update to authenticated
  using (
    my_role() = any (array['admin', 'super_admin'])
    or (is_deleted = false and has_right('employee.edit'))
  )
  with check (
    my_role() = any (array['admin', 'super_admin'])
    or (is_deleted = false and has_right('employee.edit'))
  );

-- Walang DELETE policy: hindi puwedeng burahin nang tuluyan ang employee.

commit;

-- ROLLBACK (kung may nasira):
--   drop policy if exists employee_select on public.employee;
--   drop policy if exists employee_insert on public.employee;
--   drop policy if exists employee_update on public.employee;
--   alter table public.employee disable row level security;
