-- Run after supabase_stub.sql and every migration, on a throwaway database.
begin;
insert into tenants (id, slug, name, college_name, payment_mode)
values ('00000000-0000-0000-0000-000000000001', 'stall', 'Stall', 'College', 'razorpay');

create function pg_temp.new_order(code text, state order_status, ready timestamptz default null)
returns uuid language plpgsql as $$
declare v_id uuid;
begin
  insert into orders (tenant_id, short_code, total_paise)
  values ('00000000-0000-0000-0000-000000000001', code, 5000) returning id into v_id;
  insert into payments (order_id, tenant_id, razorpay_order_id, amount_paise)
  values (v_id, '00000000-0000-0000-0000-000000000001', 'order_' || code, 5000);
  update orders set status = state, ready_at = ready where id = v_id;
  return v_id;
end $$;

create function pg_temp.pay(o uuid, code text, pid text) returns text language sql as $$
  select safe_capture_payment(o, '00000000-0000-0000-0000-000000000001',
    pid, 'order_' || code, 5000, 'evt_' || pid)
$$;

do $$
declare o uuid; r text; s text;
begin
  foreach s in array array['expired', 'payment_failed', 'rejected', 'cancelled_by_kitchen'] loop
    o := pg_temp.new_order(s, s::order_status);
    r := pg_temp.pay(o, s, 'pay_' || s);
    assert r = 'late_payment', s || ' returned ' || r;
    r := pg_temp.pay(o, s, 'pay_' || s);
    assert r = 'already_captured', s || ' repeat returned ' || r;
    assert (select count(*) = 1 from payments where order_id = o and status = 'captured'
      and razorpay_payment_id = 'pay_' || s), s || ': payment not saved once';
    assert (select count(*) = 1 from order_events where order_id = o
      and event_type = 'late_payment'), s || ': event not saved once';
    assert (select status = s::order_status from orders where id = o), s || ': order reopened';
  end loop;

  o := pg_temp.new_order('ontime', 'pending_payment');
  assert pg_temp.pay(o, 'ontime', 'pay_ontime') = 'captured';
  assert pg_temp.pay(o, 'ontime', 'pay_ontime') = 'already_captured';

  -- Cooked but never collected: also 'expired', and must not be refunded.
  o := pg_temp.new_order('uncollected', 'expired', now());
  assert pg_temp.pay(o, 'uncollected', 'pay_uncollected') = 'already_captured';
  assert not exists (select 1 from order_events where order_id = o and event_type = 'late_payment');
end $$;
rollback;
