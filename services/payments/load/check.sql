-- Compares what the service recorded with what was sent, worked out from the seed alone.
with sent as (
  select n, 'pay_' || md5('order-' || n)::uuid as payment_id,
    case when n % 100 < 2 then 'refund_due' when n % 100 = 2 then 'review' else 'stall' end as owner,
    2000 + n * 37 % 20000 - case when n % 100 = 2 then 500 else 0 end as paise
  from generate_series(0, :orders - 1) n
), recorded as (
  select payment_id, account as owner, -amount_paise as paise
  from payments.ledger_entry where account <> 'gateway'
), compared as (
  select count(*) filter (where r.payment_id is null) as lost,
    count(*) filter (where s.payment_id is null) as extra,
    count(*) filter (where s.paise <> r.paise or s.owner <> r.owner) as wrong
  from sent s full join recorded r using (payment_id)
), speed as (
  select extract(epoch from max(done_at) - min(received_at)) as seconds,
    percentile_cont(0.5) within group (order by extract(epoch from done_at - received_at)) as median,
    percentile_cont(0.99) within group (order by extract(epoch from done_at - received_at)) as p99
  from payments.webhook_event
)
select json_build_object(
  'orders', :orders,
  'events_saved', (select count(*) from payments.webhook_event),
  'lost_payments', lost, 'wrong_payments', wrong,
  'duplicate_charges', extra + (select count(*) - count(distinct payment_id) from recorded)
    + (select duplicate_charges from payments.audit),
  'ledger_difference_paise', (select sum(amount_paise) from payments.ledger_entry),
  'stall_total_difference_paise', (select sum(paise) from sent where owner = 'stall')
    - (select sum(amount_paise) from payments.daily_total),
  'orders_placed', (select count(*) from public.orders where status = 'placed'),
  'refunds_due', (select count(*) from recorded where owner = 'refund_due'),
  'needs_review', (select count(*) from recorded where owner = 'review'),
  'orders_per_second', round(:orders / seconds),
  'seconds', round(seconds, 1),
  'paid_to_placed_median_s', round(median::numeric, 2),
  'paid_to_placed_p99_s', round(p99::numeric, 2)
) from compared, speed;
