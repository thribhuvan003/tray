-- 50 stalls and :orders orders. The payment rules here and in webhooks.js must match:
-- of every 100 orders, 2 are already expired and 1 is paid with the wrong amount.
insert into tenants (id, slug, name, college_name, payment_mode)
select md5('stall-' || n)::uuid, 'load-' || n, 'Stall ' || n, 'Load test', 'razorpay'
from generate_series(0, 49) n;

insert into orders (id, tenant_id, short_code, status, total_paise, payment_expires_at)
select md5('order-' || n)::uuid, md5('stall-' || n % 50)::uuid, 'L-' || n,
  case when n % 100 < 2 then 'expired' else 'pending_payment' end::order_status,
  2000 + n * 37 % 20000, now() + interval '1 day'
from generate_series(0, :orders - 1) n;

insert into payments (order_id, tenant_id, razorpay_order_id, amount_paise)
select id, tenant_id, 'order_' || id, total_paise from orders;
analyze;
