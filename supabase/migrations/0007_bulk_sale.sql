-- Store-wide sale pricing that can be undone exactly.
--
-- Rather than overwriting prices and hoping, every variant's prices are
-- snapshotted before they change. Ending the sale restores those snapshots to
-- the cent, including any compare-at price a product already had.

create table if not exists public.bulk_sale (
  id          int primary key default 1 check (id = 1), -- one sale at a time
  percent     numeric(5,2) not null check (percent > 0 and percent < 100),
  label       text,
  started_at  timestamptz not null default now(),
  started_by  uuid references auth.users (id) on delete set null
);

create table if not exists public.bulk_sale_prices (
  variant_id          uuid primary key references public.product_variants (id) on delete cascade,
  original_price      numeric(10,2) not null,
  original_compare_at numeric(10,2),
  created_at          timestamptz not null default now()
);

alter table public.bulk_sale enable row level security;
alter table public.bulk_sale_prices enable row level security;

-- Shoppers never read these: the sale shows through the prices themselves.
drop policy if exists staff_all on public.bulk_sale;
create policy staff_all on public.bulk_sale for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists staff_all on public.bulk_sale_prices;
create policy staff_all on public.bulk_sale_prices for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

/**
 * Puts every active product on sale at `pct` percent off.
 *
 * Idempotent: the discount is always computed from the snapshotted original,
 * so running 20 then 30 leaves 30% off the original price, never 30% off an
 * already-discounted one.
 */
create or replace function public.apply_bulk_sale(pct numeric, sale_label text default null)
returns table (variants_changed int, products_changed int)
language plpgsql security definer set search_path = public as $$
declare
  v_variants int;
  v_products int;
begin
  if not public.is_staff() then
    raise exception 'Only staff can change prices.';
  end if;
  if pct is null or pct <= 0 or pct >= 100 then
    raise exception 'The discount must be between 1 and 99 percent.';
  end if;

  -- Snapshot anything not already snapshotted, so the original survives.
  insert into bulk_sale_prices (variant_id, original_price, original_compare_at)
  select v.id, v.price, v.compare_at_price
    from product_variants v
    join products p on p.id = v.product_id
   where p.status = 'active'
     and not exists (select 1 from bulk_sale_prices s where s.variant_id = v.id);

  -- Always price from the snapshot, never from the current (possibly sale) price.
  update product_variants v
     set price = round(s.original_price * (1 - pct / 100.0), 2),
         compare_at_price = s.original_price
    from bulk_sale_prices s
   where s.variant_id = v.id
     and round(s.original_price * (1 - pct / 100.0), 2) > 0;

  get diagnostics v_variants = row_count;

  select count(distinct v.product_id) into v_products
    from product_variants v join bulk_sale_prices s on s.variant_id = v.id;

  insert into bulk_sale (id, percent, label, started_by)
  values (1, pct, sale_label, auth.uid())
  on conflict (id) do update set percent = excluded.percent, label = excluded.label, started_at = now();

  return query select v_variants, v_products;
end;
$$;

/** Puts every price back exactly as it was before the sale started. */
create or replace function public.end_bulk_sale()
returns table (variants_restored int)
language plpgsql security definer set search_path = public as $$
declare
  v_count int;
begin
  if not public.is_staff() then
    raise exception 'Only staff can change prices.';
  end if;

  update product_variants v
     set price = s.original_price,
         compare_at_price = s.original_compare_at
    from bulk_sale_prices s
   where s.variant_id = v.id;

  get diagnostics v_count = row_count;

  delete from bulk_sale_prices;
  delete from bulk_sale;

  return query select v_count;
end;
$$;

revoke all on function public.apply_bulk_sale(numeric, text) from anon;
revoke all on function public.end_bulk_sale() from anon;
