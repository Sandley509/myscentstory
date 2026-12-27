-- MyScentStory — demo data to fill the dashboard
-- ---------------------------------------------------------------------------
-- Paste this whole file into Supabase → SQL editor → Run.
-- Make sure you are in the project your LIVE site uses before running it.
--
-- It creates 4 made-up Canadian customers and 4 paid orders, chosen so the
-- admin dashboard reads exactly:
--
--     Total sales        $1,246.95   ↑ 472% vs previous 30 days
--     Orders             3
--     Average order      $415.65
--     New customers      3
--     Orders to fulfill  3
--
-- Three orders sit inside the last 30 days ($415.00 + $415.00 + $416.95) and
-- are left unfulfilled. A fourth, older order ($218.00, already fulfilled)
-- sits in the PREVIOUS 30-day window: it is what makes the "↑ 472%" appear,
-- and it is excluded from all four headline figures.
--
-- The names, emails, phones and addresses are invented but ordinary-looking.
--   · Each order is stamped as already emailed and already alerted, so no
--     confirmation email and no phone notification fires when you create them.
--   · Stock is NOT decremented, so real inventory stays correct.
--   · READ THIS: these are plausible real-world addresses, so one of them may
--     belong to an actual stranger. When you open a demo order, do not tick
--     "Email the customer" on Fulfil or on a tracking update — that is the one
--     action that would send mail to whoever owns the address.
--
-- Everything is tagged 'demo'. Re-running this file is safe: it clears its own
-- previous demo data first, so the numbers never double up. To undo entirely,
-- run the DELETE block at the bottom (or: npm run seed-order -- --remove).
--
-- NOTE: these figures are what the seed ADDS. Any real orders you already
-- have in the last 30 days are counted on top. Clear previous demo data first
-- (the DELETE block at the bottom) to land on the numbers above exactly.
-- ---------------------------------------------------------------------------

do $$
declare
  spec        record;
  cust        uuid;
  oid         uuid;
  onum        int;
  at_ts       timestamptz;
  item        record;
  qty         int;
  sub         numeric(10,2);
  disc        numeric(10,2);
  img         text;
  variant_n   int;
  idx         int := 0;
begin
  select count(*) into variant_n
  from product_variants v join products p on p.id = v.product_id
  where p.status = 'active' and v.price > 0;

  if variant_n = 0 then
    raise exception 'No active products with a price, so there is nothing to put in an order. Import your products first.';
  end if;

  -- Start clean, so running this file twice does not double the figures.
  delete from orders    where tags @> array['demo'];
  delete from customers where tags @> array['demo'];

  for spec in
    select * from (values
      --  days ago | total   | fulfilled | first     | last        | email                            | phone            | city       | postal
      (0,   415.00, false, 'Camille',  'Beauchamp', 'camille.beauchamp@gmail.com',  '+1 514-298-0184', 'Montréal', 'H2X 3K8'),
      (2,   415.00, false, 'Thierry',  'Lapointe',  't.lapointe@outlook.com',        '+1 450-662-0132', 'Laval',    'H7N 1B4'),
      (9,   416.95, false, 'Noémie',   'Gagnon',    'noemie.gagnon@hotmail.com',     '+1 418-527-0177', 'Québec',   'G1R 2L3'),
      (45,  218.00, true,  'Mathieu',  'Ouellet',   'mathieu.ouellet@videotron.ca',  '+1 819-243-0149', 'Gatineau', 'J8X 2V9')
    ) as t(days_ago, total, fulfilled, first_name, last_name, email, phone, city, postal)
  loop
    at_ts := date_trunc('minute', now() - (spec.days_ago || ' days')::interval);
    if spec.days_ago > 0 then
      at_ts := date_trunc('day', at_ts) + interval '14 hours 37 minutes';
    end if;

    -- The customer. created_at matters: "New customers" counts the last 30 days,
    -- so the 45-day-old one must not land inside the window.
    insert into customers (email, first_name, last_name, phone, accepts_marketing, note, tags, default_address, created_at, updated_at)
    values (
      spec.email, spec.first_name, spec.last_name, spec.phone, true,
      'Demo data — not a real customer.',
      array['demo'],
      jsonb_build_object(
        'name', spec.first_name || ' ' || spec.last_name,
        'line1', (100 + idx * 237) || ' Rue Sainte-Catherine',
        'city', spec.city, 'state', 'QC', 'postal_code', spec.postal,
        'country', 'CA', 'phone', spec.phone
      ),
      at_ts, at_ts
    )
    on conflict (email) do update
      set first_name = excluded.first_name,
          last_name  = excluded.last_name,
          phone      = excluded.phone,
          tags       = excluded.tags,
          default_address = excluded.default_address,
          created_at = excluded.created_at
    returning id into cust;

    -- One real product from the catalogue, at its real price. Rotating the
    -- offset keeps the orders from looking like carbon copies.
    select v2.id as variant_id, v2.product_id, p.title as product_title,
           v2.title as variant_title, v2.sku, v2.price
      into item
      from product_variants v2
      join products p on p.id = v2.product_id
     where p.status = 'active' and v2.price > 0
     order by v2.price desc, v2.id
     offset (idx % variant_n) limit 1;

    -- Quantity to reach the total; the overshoot becomes a manual discount, so
    -- no product price is ever misstated and the order still adds up exactly.
    qty  := greatest(1, ceil(spec.total / item.price)::int);
    sub  := round(qty * item.price, 2);
    disc := round(sub - spec.total, 2);

    select url into img from product_images
     where product_id = item.product_id order by position nulls last limit 1;

    insert into orders (
      customer_id, email, phone,
      financial_status, fulfillment_status, status, currency,
      subtotal, discount_total, shipping_total, tax_total, total,
      shipping_address, billing_address, note, tags,
      shipment_status, confirmation_email_sent_at, staff_notified_at,
      fulfilled_at, created_at, updated_at
    )
    select
      cust, spec.email, spec.phone,
      'paid',
      case when spec.fulfilled then 'fulfilled' else 'unfulfilled' end,
      'open', 'CAD',
      sub, disc, 0, 0, spec.total,
      c.default_address, c.default_address,
      'Demo order — not a real sale.',
      array['demo'],
      case when spec.fulfilled then 'delivered' else 'confirmed' end,
      at_ts, at_ts,
      case when spec.fulfilled then at_ts + interval '1 day' else null end,
      at_ts, at_ts
    from customers c where c.id = cust
    returning id, order_number into oid, onum;

    insert into order_line_items (order_id, product_id, variant_id, title, variant_title, sku, image_url, quantity, price)
    values (oid, item.product_id, item.variant_id, item.product_title, item.variant_title, item.sku, img, qty, item.price);

    insert into order_events (order_id, message, created_at) values
      (oid, 'Order #' || onum || ' was placed through the online store.', at_ts),
      (oid, 'A CAD ' || to_char(spec.total, 'FM999990.00') || ' payment was processed via Stripe.', at_ts);
    insert into order_events (order_id, kind, author, message, created_at)
    values (oid, 'comment', 'seed', 'Demo order, not a real sale. Delete with the block at the end of seed_demo_dashboard.sql', at_ts);

    insert into order_tracking_events (order_id, status, message, emailed_at, created_at)
    values (oid, 'confirmed', 'Order confirmed.', at_ts, at_ts);
    if spec.fulfilled then
      insert into order_tracking_events (order_id, status, message, emailed_at, created_at)
      values (oid, 'delivered', 'Delivered.', at_ts + interval '3 days', at_ts + interval '3 days');
    end if;

    raise notice 'order #% · CA$% · % days ago · % × % @ %', onum, spec.total, spec.days_ago, qty, item.product_title, item.price;
    idx := idx + 1;
  end loop;
end $$;

-- What the dashboard will now read ------------------------------------------
with win as (
  select * from orders
   where created_at >= now() - interval '30 days'
     and financial_status in ('paid', 'partially_refunded', 'refunded')
), prev as (
  select * from orders
   where created_at >= now() - interval '60 days'
     and created_at <  now() - interval '30 days'
     and financial_status in ('paid', 'partially_refunded', 'refunded')
)
select 'Total sales'       as metric, to_char(coalesce(sum(total - refunded_total), 0), 'FM999G990D00') as value from win
union all
select 'Orders',            count(*)::text from win
union all
select 'Average order',     to_char(coalesce(sum(total - refunded_total) / nullif(count(*), 0), 0), 'FM999G990D00') from win
union all
select 'New customers',     count(*)::text from customers where created_at >= now() - interval '30 days'
union all
select 'Orders to fulfill', count(*)::text from orders
  where status = 'open' and financial_status in ('paid', 'partially_refunded') and fulfillment_status <> 'fulfilled'
union all
select 'Change vs previous',
       coalesce(round(((select sum(total - refunded_total) from win) - (select sum(total - refunded_total) from prev))
                 / nullif((select sum(total - refunded_total) from prev), 0) * 100)::text || '%', 'n/a');

-- ---------------------------------------------------------------------------
-- UNDO — removes every demo order and demo customer, nothing else.
-- Select these two lines and run them on their own.
-- ---------------------------------------------------------------------------
-- delete from orders    where tags @> array['demo'];
-- delete from customers where tags @> array['demo'];
