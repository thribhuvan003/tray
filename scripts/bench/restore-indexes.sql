create index if not exists orders_kitchen_board_idx
  on public.orders (tenant_id, status, placed_at asc);
create index if not exists orders_dashboard_timeline_idx
  on public.orders (tenant_id, placed_at desc);
create index if not exists orders_student_portal_idx
  on public.orders (user_id, tenant_id, placed_at desc);
create index if not exists order_events_order_tenant_idx
  on public.order_events (order_id, tenant_id, created_at desc);
create index if not exists order_items_menu_item_idx
  on public.order_items (menu_item_id, tenant_id);
create index if not exists payments_rzp_order_idx
  on public.payments (razorpay_order_id) where razorpay_order_id is not null;
create index if not exists menu_items_live_sort_idx
  on public.menu_items (tenant_id, status, sort_order asc);
create index if not exists idempotency_keys_tenant_expiry_idx
  on public.idempotency_keys (tenant_id, created_at asc);
create index if not exists orders_kitchen_active_placed_idx
  on public.orders (tenant_id, placed_at asc)
  where status in ('placed', 'preparing', 'ready', 'collected');
create index if not exists orders_pending_expiry_idx
  on public.orders (tenant_id, payment_expires_at)
  where status = 'pending_payment';
create index if not exists order_items_tenant_order_idx
  on public.order_items (tenant_id, order_id);
analyze public.orders;
analyze public.order_items;
analyze public.menu_items;
