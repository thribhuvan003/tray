-- Benchmark fixture. Safe to re-run: it replaces the bench tenant's rows.
delete from public.tenants where slug = 'bench-load' or slug like 'bench-bg-%';

insert into auth.users (id, email)
values ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'bench@example.com')
on conflict (id) do nothing;

insert into public.tenants (id, slug, name, college_name, payment_mode, is_open)
values (
  'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
  'bench-load',
  'Bench Load',
  'Bench College',
  'direct_upi',
  true
);

-- Background tenants make unindexed menu and kitchen scans visible.
insert into public.tenants (id, slug, name, college_name, payment_mode, is_open)
select
  ('10000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid,
  'bench-bg-' || g,
  'Background ' || g,
  'Bench College',
  'direct_upi',
  true
from generate_series(1, 40) as g;

insert into public.menu_items (tenant_id, name, price_paise, stock_qty, in_stock, status, sort_order)
select
  t.id,
  'Item ' || g,
  1500 + (g * 10),
  null,
  true,
  'live',
  g
from public.tenants t
cross join generate_series(1, 80) as g
where t.slug = 'bench-load' or t.slug like 'bench-bg-%';

insert into public.orders (
  tenant_id, user_id, short_code, status, total_paise, customer_name, placed_at, payment_verified
)
select
  t.id,
  'dddddddd-dddd-dddd-dddd-dddddddddddd',
  'B-' || t.slug || '-' || g,
  'collected',
  2500,
  'Background Student',
  now() - interval '2 days',
  true
from public.tenants t
cross join generate_series(1, 200) as g
where t.slug like 'bench-bg-%';

insert into public.orders (
  tenant_id, user_id, short_code, status, total_paise, customer_name, placed_at, payment_verified
)
select
  'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
  'dddddddd-dddd-dddd-dddd-dddddddddddd',
  'T-' || (3000 + g),
  case
    when g % 11 = 0 then 'collected'::public.order_status
    when g % 7 = 0 then 'ready'::public.order_status
    when g % 5 = 0 then 'preparing'::public.order_status
    else 'placed'::public.order_status
  end,
  2500,
  'Bench Student',
  now() - ((g % 180) || ' minutes')::interval,
  true
from generate_series(1, 4000) as g;

insert into public.order_items (order_id, tenant_id, menu_item_id, name_snapshot, price_paise_snapshot, diet_snapshot, qty)
select
  o.id,
  o.tenant_id,
  m.id,
  m.name,
  m.price_paise,
  m.diet,
  1
from public.orders o
join public.menu_items m
  on m.tenant_id = o.tenant_id
 and m.sort_order = 1 + (abs(hashtext(o.id::text)) % 80)
where o.tenant_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';

analyze public.orders;
analyze public.order_items;
analyze public.menu_items;
