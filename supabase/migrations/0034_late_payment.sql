-- A payment can arrive after its order has expired or failed. Until now
-- safe_capture_payment called that a duplicate: the money was not recorded and
-- never refunded. It now saves the payment and returns 'late_payment', and the
-- reconcile job refunds it.

create or replace function public.safe_capture_payment(
  p_order_id uuid,
  p_tenant_id uuid,
  p_razorpay_pid text,
  p_razorpay_oid text,
  p_amount_paise bigint,
  p_raw_event_id text
) returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_status public.order_status;
  v_total_paise bigint;
  v_payment_id uuid;
  v_ready_at timestamptz;
begin
  if p_order_id is null
     or p_tenant_id is null
     or p_razorpay_pid is null
     or btrim(p_razorpay_pid) = ''
     or p_razorpay_oid is null
     or btrim(p_razorpay_oid) = ''
     or p_amount_paise is null
     or p_raw_event_id is null
     or btrim(p_raw_event_id) = ''
  then
    raise exception 'capture identifiers and amount are required'
      using errcode = '22004';
  end if;

  select status, total_paise, ready_at
  into v_status, v_total_paise, v_ready_at
  from public.orders
  where id = p_order_id
    and tenant_id = p_tenant_id
  for update;

  if not found then
    return 'not_found';
  end if;
  if v_status <> 'pending_payment' then
    -- A payment we already hold is a repeated delivery. An order that was paid
    -- for (or handed over) keeps the old answer.
    if exists (
      select 1 from public.payments where razorpay_payment_id = p_razorpay_pid
    )
      or v_status not in (
        'expired', 'payment_failed', 'rejected', 'cancelled_by_kitchen'
      )
      or (v_status = 'expired' and v_ready_at is not null)
    then
      return 'already_captured';
    end if;

    -- The order closed before this money arrived. Save what was really paid, so
    -- the refund returns the same amount. A payment that is already captured is
    -- never overwritten: the insert below fails instead, and the webhook queues it.
    update public.payments
    set
      razorpay_payment_id = p_razorpay_pid,
      amount_paise = p_amount_paise,
      status = 'captured',
      raw_event_id = p_raw_event_id
    where tenant_id = p_tenant_id
      and order_id = p_order_id
      and razorpay_order_id = p_razorpay_oid
      and status in ('initiated', 'failed')
    returning id into v_payment_id;

    if v_payment_id is null then
      insert into public.payments (
        tenant_id,
        order_id,
        razorpay_order_id,
        razorpay_payment_id,
        amount_paise,
        status,
        raw_event_id
      ) values (
        p_tenant_id,
        p_order_id,
        p_razorpay_oid,
        p_razorpay_pid,
        p_amount_paise,
        'captured',
        p_raw_event_id
      );
    end if;

    insert into public.order_events (
      tenant_id, order_id, event_type, payload
    ) values (
      p_tenant_id,
      p_order_id,
      'late_payment',
      jsonb_build_object(
        'order_status', v_status,
        'amount_paise', p_amount_paise,
        'razorpay_payment_id', p_razorpay_pid
      )
    );
    return 'late_payment';
  end if;
  if abs(p_amount_paise - v_total_paise) > 1 then
    insert into public.order_events (
      tenant_id, order_id, event_type, payload
    ) values (
      p_tenant_id,
      p_order_id,
      'payment_amount_mismatch',
      jsonb_build_object(
        'expected_paise', v_total_paise,
        'received_paise', p_amount_paise,
        'razorpay_payment_id', p_razorpay_pid,
        'razorpay_order_id', p_razorpay_oid
      )
    );
    return 'amount_mismatch';
  end if;

  update public.payments
  set
    razorpay_payment_id = p_razorpay_pid,
    amount_paise = p_amount_paise,
    status = 'captured',
    raw_event_id = p_raw_event_id
  where tenant_id = p_tenant_id
    and order_id = p_order_id
    and razorpay_order_id = p_razorpay_oid
  returning id into v_payment_id;

  if v_payment_id is null then
    insert into public.payments (
      tenant_id,
      order_id,
      razorpay_order_id,
      razorpay_payment_id,
      amount_paise,
      status,
      raw_event_id
    ) values (
      p_tenant_id,
      p_order_id,
      p_razorpay_oid,
      p_razorpay_pid,
      p_amount_paise,
      'captured',
      p_raw_event_id
    )
    returning id into v_payment_id;
  end if;

  update public.orders
  set
    status = 'placed',
    payment_verified = true
  where id = p_order_id
    and tenant_id = p_tenant_id
    and status = 'pending_payment';

  insert into public.order_events (
    tenant_id, order_id, event_type, payload
  ) values (
    p_tenant_id,
    p_order_id,
    'status_changed',
    jsonb_build_object(
      'from', 'pending_payment',
      'to', 'placed',
      'razorpay_payment_id', p_razorpay_pid,
      'amount_paise', p_amount_paise,
      'source', 'payment_captured'
    )
  );

  insert into public.order_status_logs (
    tenant_id, order_id, from_status, to_status, note
  ) values (
    p_tenant_id,
    p_order_id,
    'pending_payment',
    'placed',
    format(
      'Captured via Razorpay webhook. amount=%s paise. pid=%s',
      p_amount_paise,
      p_razorpay_pid
    )
  );

  return 'captured';
end;
$$;

revoke all on function public.safe_capture_payment(uuid, uuid, text, text, bigint, text)
  from public, anon, authenticated;
grant execute on function public.safe_capture_payment(uuid, uuid, text, text, bigint, text)
  to service_role;

-- The reconcile job looks up late payments every minute.
create index if not exists order_events_late_payment_idx
  on public.order_events (created_at)
  where event_type = 'late_payment';
