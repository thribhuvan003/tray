-- Performance indexes toggled for the before/after benchmark.
-- Correctness indexes and unique constraints stay in place.
drop index if exists public.orders_kitchen_board_idx;
drop index if exists public.orders_dashboard_timeline_idx;
drop index if exists public.orders_student_portal_idx;
drop index if exists public.order_events_order_tenant_idx;
drop index if exists public.order_items_menu_item_idx;
drop index if exists public.payments_rzp_order_idx;
drop index if exists public.menu_items_live_sort_idx;
drop index if exists public.idempotency_keys_tenant_expiry_idx;
drop index if exists public.orders_kitchen_active_placed_idx;
drop index if exists public.orders_pending_expiry_idx;
drop index if exists public.order_items_tenant_order_idx;
