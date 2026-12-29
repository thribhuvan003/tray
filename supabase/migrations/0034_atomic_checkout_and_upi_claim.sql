-- Atomic checkout and UPI credit claim.
--
-- place_order_checkout commits the idempotency key, stock reservation, order,
-- items, and payment ledger in one transaction. A crash or timeout rolls the
-- whole unit back, so a retry cannot leave a kitchen order without stock or
-- decrement stock twice.
--
-- process_upi_credit claims the listener dedup hash before matching, then
-- locks the pending order with FOR UPDATE so duplicate callbacks capture once.

create index if not exists orders_kitchen_active_placed_idx
  on public.orders (tenant_id, placed_at asc)
  where status in ('placed', 'preparing', 'ready', 'collected');

create index if not exists orders_pending_expiry_idx
  on public.orders (tenant_id, payment_expires_at)
  where status = 'pending_payment';

create index if not exists order_items_tenant_order_idx
  on public.order_items (tenant_id, order_id);

do $$
begin
  if not exists (
    select 1
    from public.orders
    where status = 'pending_payment'
    group by tenant_id, (total_paise + coalesce(upi_verify_paise, 0))
    having count(*) > 1
  ) then
    create unique index if not exists orders_pending_final_amount_uidx
      on public.orders (tenant_id, (total_paise + coalesce(upi_verify_paise, 0)))
      where status = 'pending_payment';
  end if;
end
$$;

create or replace function public.place_order_checkout(
  p_tenant_id uuid,
  p_user_id uuid,
  p_idempotency_key text,
  p_items jsonb,
  p_notes text,
  p_order_type public.order_type,
  p_table_label text,
  p_customer_name text,
  p_payment_mode text
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_inserted text;
  v_response jsonb;
  v_short_code text;
  v_order_id uuid;
  v_total integer := 0;
  v_verify smallint;
  v_tag integer;
  v_stock text;
  v_line record;
  v_expires timestamptz := now() + interval '15 minutes';
  v_result jsonb;
begin
  if p_tenant_id is null
     or p_user_id is null
     or p_idempotency_key is null
     or btrim(p_idempotency_key) = ''
     or p_items is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0
     or jsonb_array_length(p_items) > 20
     or p_payment_mode is null
     or p_payment_mode not in ('direct_upi', 'razorpay')
  then
    return jsonb_build_object('status', 'invalid', 'error', 'Checkout identifiers and cart are required');
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as item(menu_item_id uuid, qty integer)
    where item.menu_item_id is null
       or item.qty is null
       or item.qty <= 0
       or item.qty > 20
  ) then
    return jsonb_build_object('status', 'invalid', 'error', 'Bad quantity');
  end if;

  insert into public.idempotency_keys (key, tenant_id, action, response, metadata)
  values (
    p_idempotency_key,
    p_tenant_id,
    'place_order',
    null,
    jsonb_build_object('user_id', p_user_id)
  )
  on conflict (key) do nothing
  returning key into v_inserted;

  if v_inserted is null then
    select response
      into v_response
    from public.idempotency_keys
    where key = p_idempotency_key
      and tenant_id = p_tenant_id
    for update;

    if not found then
      -- The winner released the key (sold out or rolled back). Claim it again.
      insert into public.idempotency_keys (key, tenant_id, action, response, metadata)
      values (
        p_idempotency_key,
        p_tenant_id,
        'place_order',
        null,
        jsonb_build_object('user_id', p_user_id)
      )
      on conflict (key) do nothing
      returning key into v_inserted;

      if v_inserted is null then
        select response
          into v_response
        from public.idempotency_keys
        where key = p_idempotency_key
          and tenant_id = p_tenant_id
        for update;
      end if;
    end if;

    if v_inserted is null then
      if v_response is not null then
        return v_response || jsonb_build_object('replayed', true);
      end if;
      return jsonb_build_object(
        'status', 'in_flight',
        'error', 'Order creation already in progress — please wait a moment'
      );
    end if;
  end if;

  -- Reserve finite stock under row locks before any order row is visible.
  v_stock := public.atomic_decrement_stock(p_tenant_id, p_items);
  if v_stock is distinct from 'ok' then
    delete from public.idempotency_keys
    where key = p_idempotency_key
      and tenant_id = p_tenant_id;
    return jsonb_build_object(
      'status', 'out_of_stock',
      'error', coalesce(v_stock, 'out_of_stock')
    );
  end if;

  for v_line in
    select
      requested.menu_item_id,
      sum(requested.qty)::integer as qty,
      menu.name,
      menu.price_paise,
      menu.diet
    from jsonb_to_recordset(p_items) as requested(menu_item_id uuid, qty integer)
    join public.menu_items menu
      on menu.id = requested.menu_item_id
     and menu.tenant_id = p_tenant_id
    group by requested.menu_item_id, menu.name, menu.price_paise, menu.diet
  loop
    v_total := v_total + (v_line.price_paise * v_line.qty);
  end loop;

  -- Serialize UPI amount tags per tenant. Concurrent checkouts otherwise pick
  -- the same free tag and one insert loses the unique pending-amount index.
  if p_payment_mode = 'direct_upi' then
    perform pg_advisory_xact_lock(hashtextextended(p_tenant_id::text, 0));
    for v_tag in 1..999 loop
      if not exists (
        select 1
        from public.orders
        where tenant_id = p_tenant_id
          and status = 'pending_payment'
          and payment_expires_at > now()
          and (total_paise + coalesce(upi_verify_paise, 0)) = (v_total + v_tag)
      ) then
        v_verify := v_tag;
        exit;
      end if;
    end loop;
    if v_verify is null then
      raise exception 'upi verify slots exhausted'
        using errcode = '54000';
    end if;
  end if;

  v_short_code := public.next_order_short_code(p_tenant_id);

  insert into public.orders (
    tenant_id,
    user_id,
    short_code,
    status,
    total_paise,
    upi_verify_paise,
    order_type,
    table_label,
    customer_name,
    notes,
    payment_expires_at,
    payment_verified
  ) values (
    p_tenant_id,
    p_user_id,
    v_short_code,
    'pending_payment',
    v_total,
    v_verify,
    coalesce(p_order_type, 'takeaway'),
    p_table_label,
    coalesce(nullif(btrim(p_customer_name), ''), 'Student'),
    case when p_notes is null then null else left(p_notes, 120) end,
    v_expires,
    true
  )
  returning id into v_order_id;

  insert into public.order_items (
    tenant_id,
    order_id,
    menu_item_id,
    name_snapshot,
    price_paise_snapshot,
    diet_snapshot,
    qty
  )
  select
    p_tenant_id,
    v_order_id,
    requested.menu_item_id,
    menu.name,
    menu.price_paise,
    menu.diet,
    sum(requested.qty)::integer
  from jsonb_to_recordset(p_items) as requested(menu_item_id uuid, qty integer)
  join public.menu_items menu
    on menu.id = requested.menu_item_id
   and menu.tenant_id = p_tenant_id
  group by requested.menu_item_id, menu.name, menu.price_paise, menu.diet;

  insert into public.payments (
    tenant_id,
    order_id,
    razorpay_order_id,
    amount_paise,
    status
  ) values (
    p_tenant_id,
    v_order_id,
    null,
    v_total,
    'initiated'
  );

  insert into public.order_status_logs (
    tenant_id, order_id, from_status, to_status, actor_user_id, note
  ) values (
    p_tenant_id, v_order_id, null, 'pending_payment', p_user_id, 'Order placed'
  );

  insert into public.audit_logs (
    tenant_id, actor_user_id, action, target_type, target_id, meta
  ) values (
    p_tenant_id,
    p_user_id,
    'order.placed',
    'order',
    v_order_id,
    jsonb_build_object('total_paise', v_total, 'payment_mode', p_payment_mode)
  );

  v_result := jsonb_build_object(
    'status', 'created',
    'order_id', v_order_id,
    'short_code', v_short_code,
    'total_paise', v_total,
    'replayed', false
  );

  update public.idempotency_keys
  set response = v_result
  where key = p_idempotency_key
    and tenant_id = p_tenant_id;

  return v_result;
end;
$$;

revoke all on function public.place_order_checkout(uuid, uuid, text, jsonb, text, public.order_type, text, text, text)
  from public, anon, authenticated;
grant execute on function public.place_order_checkout(uuid, uuid, text, jsonb, text, public.order_type, text, text, text)
  to service_role;

create or replace function public.process_upi_credit(
  p_tenant_id uuid,
  p_raw_text text,
  p_package text,
  p_received_at timestamptz,
  p_parsed_paise integer,
  p_dedup_hash text
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event_id uuid;
  v_existing public.upi_credit_events%rowtype;
  v_order_id uuid;
  v_capture text;
  v_raw_event_id text;
begin
  if p_tenant_id is null or p_dedup_hash is null or btrim(p_dedup_hash) = '' then
    return jsonb_build_object('status', 'invalid');
  end if;

  insert into public.upi_credit_events (
    tenant_id, raw_text, package, parsed_paise, received_at, matched_order_id, status, dedup_hash
  ) values (
    p_tenant_id,
    left(coalesce(p_raw_text, ''), 500),
    p_package,
    p_parsed_paise,
    p_received_at,
    null,
    case when p_parsed_paise is null then 'unparsed' else 'unmatched' end,
    p_dedup_hash
  )
  on conflict (tenant_id, dedup_hash) do nothing
  returning id into v_event_id;

  if v_event_id is null then
    select *
      into v_existing
    from public.upi_credit_events
    where tenant_id = p_tenant_id
      and dedup_hash = p_dedup_hash
    for update;

    return jsonb_build_object(
      'status', 'duplicate',
      'matched', v_existing.status = 'matched',
      'order_id', v_existing.matched_order_id,
      'event_status', v_existing.status
    );
  end if;

  if p_parsed_paise is null then
    return jsonb_build_object('status', 'unparsed', 'matched', false);
  end if;

  select o.id
    into v_order_id
  from public.orders o
  where o.tenant_id = p_tenant_id
    and o.status = 'pending_payment'
    and o.payment_expires_at > now()
    and (o.total_paise + coalesce(o.upi_verify_paise, 0)) = p_parsed_paise
  order by o.placed_at asc, o.id asc
  limit 1
  for update of o;

  if v_order_id is null then
    return jsonb_build_object('status', 'unmatched', 'matched', false);
  end if;

  v_raw_event_id := 'upi_listener_' || p_dedup_hash;
  v_capture := public.safe_capture_upi_credit(
    v_order_id,
    p_tenant_id,
    p_parsed_paise,
    v_raw_event_id
  );

  if v_capture in ('captured', 'already_captured') then
    update public.orders
    set payment_verified = true
    where id = v_order_id
      and tenant_id = p_tenant_id;

    update public.upi_credit_events
    set status = 'matched',
        matched_order_id = v_order_id
    where id = v_event_id;

    return jsonb_build_object(
      'status', v_capture,
      'matched', true,
      'order_id', v_order_id
    );
  end if;

  return jsonb_build_object(
    'status', coalesce(v_capture, 'unmatched'),
    'matched', false,
    'order_id', v_order_id
  );
end;
$$;

revoke all on function public.process_upi_credit(uuid, text, text, timestamptz, integer, text)
  from public, anon, authenticated;
grant execute on function public.process_upi_credit(uuid, text, text, timestamptz, integer, text)
  to service_role;
