-- Issue #140: Employee soft delete / restore
-- Pinapalawak ang employee_update policy ng #139 para gumana ang soft delete
-- (UPDATE na nagse-set ng is_deleted = true) at restore.
--
-- Mga patakaran:
--   * Edit    : admin, o may employee.edit right sa active na row
--   * Delete  : admin, o may employee.delete right sa active na row
--               (ginagawang is_deleted = true; hindi binubura ang row)
--   * Restore : admin lang (ang deleted na row ay admin lang ang nakakakita
--               at nakaka-update)
--
-- I-RUN SA SUPABASE SQL EDITOR. Para masubukan nang hindi nase-save,
-- palitan ang huling "commit;" ng "rollback;".

begin;

drop policy if exists employee_update on public.employee;
create policy employee_update on public.employee
  for update to authenticated
  using (
    my_role() = any (array['admin', 'super_admin'])
    or (
      is_deleted = false
      and (has_right('employee.edit') or has_right('employee.delete'))
    )
  )
  with check (
    my_role() = any (array['admin', 'super_admin'])
    or (is_deleted = false and has_right('employee.edit'))
    or (is_deleted = true  and has_right('employee.delete'))
  );

commit;

-- ROLLBACK (ibalik ang policy ng #139):
--   drop policy if exists employee_update on public.employee;
--   create policy employee_update on public.employee
--     for update to authenticated
--     using (
--       my_role() = any (array['admin', 'super_admin'])
--       or (is_deleted = false and has_right('employee.edit'))
--     )
--     with check (
--       my_role() = any (array['admin', 'super_admin'])
--       or (is_deleted = false and has_right('employee.edit'))
--     );
