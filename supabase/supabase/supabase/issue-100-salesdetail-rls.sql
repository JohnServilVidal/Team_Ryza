begin;

-- Presyong may bisa sa isang petsa
create or replace function public.price_as_of(p_prodcode text, p_date date)
returns numeric language sql stable security definer set search_path = public as $$
  select unitprice from public.pricehist
  where prodcode = p_prodcode and effdate <= p_date and is_deleted = false
  order by effdate desc limit 1
$$;
grant execute on function public.price_as_of(text, date) to authenticated;

-- Awtomatikong presyo sa insert (galing sa server)
create or replace function public.salesdetail_price()
returns trigger language plpgsql security definer set search_path = public as $$
declare d date; p numeric;
begin
  select salesdate into d from public.sales where transno = new.transno;
  if d is null then raise exception 'Sale not found'; end if;
  p := public.price_as_of(new.prodcode, d);
  if p is null then raise exception 'No price found for this product as of the sales date'; end if;
  new.price := p;
  return new;
end $$;

drop trigger if exists salesdetail_price_trg on public.salesdetail;
create trigger salesdetail_price_trg before insert on public.salesdetail
  for each row execute function public.salesdetail_price();

-- Alisin ang lumang policies
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname='public' and tablename='salesdetail'
  loop execute format('drop policy %I on public.salesdetail', p.policyname); end loop;
end $$;

alter table public.salesdetail enable row level security;

create policy "salesdetail_select" on public.salesdetail for select to authenticated
  using (public.my_role() in ('admin','super_admin')
         or (public.my_role() is not null and is_deleted = false));

create policy "salesdetail_insert" on public.salesdetail for insert to authenticated
  with check (public.has_right('saledetail.add'));

create policy "salesdetail_update" on public.salesdetail for update to authenticated
  using (public.has_right('saledetail.edit') or public.has_right('saledetail.delete')
         or public.my_role() in ('admin','super_admin'))
  with check (public.has_right('saledetail.edit') or public.has_right('saledetail.delete')
         or public.my_role() in ('admin','super_admin'));

-- Guard: edit, delete, restore
create or replace function public.salesdetail_guard()
returns trigger language plpgsql as $$
begin
  if new.transno is distinct from old.transno or new.prodcode is distinct from old.prodcode then
    raise exception 'Transaction and product cannot be changed' using errcode = '42501';
  end if;
  if new.is_deleted is distinct from old.is_deleted then
    if new.is_deleted = true then
      if not public.has_right('saledetail.delete') then
        raise exception 'No permission to delete sale detail' using errcode = '42501';
      end if;
    elsif coalesce(public.my_role(), '') not in ('admin','super_admin') then
      raise exception 'Only admin can restore sale detail' using errcode = '42501';
    end if;
  else
    if not public.has_right('saledetail.edit') then
      raise exception 'No permission to edit sale detail' using errcode = '42501';
    end if;
    new.price := old.price;  -- hindi nagbabago ang presyo ng line
  end if;
  return new;
end $$;

drop trigger if exists salesdetail_guard_trg on public.salesdetail;
create trigger salesdetail_guard_trg before update on public.salesdetail
  for each row execute function public.salesdetail_guard();

commit;