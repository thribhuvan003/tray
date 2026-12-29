import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";

const databaseUrl = process.env.TRAY_TEST_DATABASE_URL;
const describeDb = databaseUrl ? describe : describe.skip;

const TENANT = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const USER = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const ITEM = "cccccccc-cccc-cccc-cccc-cccccccccccc";

describeDb("checkout and UPI failure paths against Postgres", () => {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 8 });

  beforeAll(async () => {
    await pool.query("insert into auth.users (id, email) values ($1, $2) on conflict do nothing", [
      USER,
      "student@example.com",
    ]);
    await pool.query(
      `insert into public.tenants (id, slug, name, college_name, payment_mode, is_open)
       values ($1, 'proof-stall', 'Proof Stall', 'Proof College', 'direct_upi', true)
       on conflict (id) do update set is_open = true`,
      [TENANT]
    );
    await pool.query(
      `insert into public.menu_items (id, tenant_id, name, price_paise, stock_qty, in_stock, status)
       values ($1, $2, 'Proof Samosa', 2000, 8, true, 'live')
       on conflict (id) do update set stock_qty = 8, in_stock = true, status = 'live'`,
      [ITEM, TENANT]
    );
  });

  afterAll(async () => {
    await pool.end();
  });

  async function resetStock(qty: number) {
    await pool.query("delete from public.orders where tenant_id = $1", [TENANT]);
    await pool.query("delete from public.idempotency_keys where tenant_id = $1", [TENANT]);
    await pool.query("delete from public.upi_credit_events where tenant_id = $1", [TENANT]);
    await pool.query(
      "update public.menu_items set stock_qty = $2, in_stock = true where id = $1",
      [ITEM, qty]
    );
  }

  function checkout(key: string, qty = 1) {
    return pool.query<{ place_order_checkout: { status: string; order_id?: string; replayed?: boolean } }>(
      `select public.place_order_checkout($1, $2, $3, $4::jsonb, null, 'takeaway', null, 'Student', 'direct_upi') as place_order_checkout`,
      [TENANT, USER, key, JSON.stringify([{ menu_item_id: ITEM, qty }])]
    );
  }

  it("replays one kitchen order when the same idempotency key is retried", async () => {
    await resetStock(8);
    const first = await checkout("retry-key-1");
    const second = await checkout("retry-key-1");
    expect(first.rows[0].place_order_checkout.status).toBe("created");
    expect(second.rows[0].place_order_checkout.order_id).toBe(first.rows[0].place_order_checkout.order_id);
    expect(second.rows[0].place_order_checkout.replayed).toBe(true);

    const orders = await pool.query("select count(*)::int as n from public.orders where tenant_id = $1", [TENANT]);
    const stock = await pool.query("select stock_qty from public.menu_items where id = $1", [ITEM]);
    expect(orders.rows[0].n).toBe(1);
    expect(stock.rows[0].stock_qty).toBe(7);
  });

  it("creates one order when concurrent retries share an idempotency key", async () => {
    await resetStock(8);
    const results = await Promise.all(Array.from({ length: 12 }, () => checkout("storm-key-1")));
    const ids = new Set(results.map((row) => row.rows[0].place_order_checkout.order_id));
    expect(ids.size).toBe(1);
    const orders = await pool.query("select count(*)::int as n from public.orders where tenant_id = $1", [TENANT]);
    const stock = await pool.query("select stock_qty from public.menu_items where id = $1", [ITEM]);
    expect(orders.rows[0].n).toBe(1);
    expect(stock.rows[0].stock_qty).toBe(7);
  });

  it("does not oversell or double-deduct when concurrent checkouts race the last units", async () => {
    await resetStock(5);
    const results = await Promise.all(
      Array.from({ length: 12 }, (_, i) => checkout(`race-key-${i}`))
    );
    const created = results.filter((row) => row.rows[0].place_order_checkout.status === "created");
    const soldOut = results.filter((row) => row.rows[0].place_order_checkout.status === "out_of_stock");
    expect(created).toHaveLength(5);
    expect(soldOut).toHaveLength(7);
    const stock = await pool.query("select stock_qty from public.menu_items where id = $1", [ITEM]);
    expect(stock.rows[0].stock_qty).toBe(0);
  });

  it("rolls back a checkout cancelled while it waits on the stock lock", async () => {
    await resetStock(4);
    const holder = new pg.Client({ connectionString: databaseUrl });
    const waiter = new pg.Client({ connectionString: databaseUrl });
    await holder.connect();
    await waiter.connect();
    waiter.on("error", () => undefined);
    try {
      await holder.query("begin");
      await holder.query("select id from public.menu_items where id = $1 for update", [ITEM]);

      const pending = waiter.query(
        `select public.place_order_checkout($1, $2, $3, $4::jsonb, null, 'takeaway', null, 'Student', 'direct_upi')`,
        [TENANT, USER, "crash-key-1", JSON.stringify([{ menu_item_id: ITEM, qty: 1 }])]
      );

      let waiting = false;
      for (let i = 0; i < 20; i++) {
        const activity = await pool.query<{ wait_event_type: string | null }>(
          "select wait_event_type from pg_stat_activity where pid = $1",
          [(waiter as unknown as { processID: number }).processID]
        );
        if (activity.rows[0]?.wait_event_type === "Lock") {
          waiting = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      expect(waiting).toBe(true);

      await pool.query("select pg_terminate_backend($1)", [
        (waiter as unknown as { processID: number }).processID,
      ]);
      await expect(pending).rejects.toThrow();
      await holder.query("rollback");
    } finally {
      await holder.end().catch(() => undefined);
      await waiter.end().catch(() => undefined);
    }

    const orders = await pool.query("select count(*)::int as n from public.orders where tenant_id = $1", [TENANT]);
    const stock = await pool.query("select stock_qty from public.menu_items where id = $1", [ITEM]);
    const keys = await pool.query("select count(*)::int as n from public.idempotency_keys where key = $1", [
      "crash-key-1",
    ]);
    expect(orders.rows[0].n).toBe(0);
    expect(stock.rows[0].stock_qty).toBe(4);
    expect(keys.rows[0].n).toBe(0);

    const retry = await checkout("crash-key-1");
    expect(retry.rows[0].place_order_checkout.status).toBe("created");
    const after = await pool.query("select stock_qty from public.menu_items where id = $1", [ITEM]);
    expect(after.rows[0].stock_qty).toBe(3);
  });

  it("captures a UPI credit once when the same callback is delivered twice", async () => {
    await resetStock(4);
    const created = await checkout("upi-order-1");
    const orderId = created.rows[0].place_order_checkout.order_id;
    const amount = await pool.query<{ final: number }>(
      "select (total_paise + coalesce(upi_verify_paise, 0))::int as final from public.orders where id = $1",
      [orderId]
    );
    const paid = amount.rows[0].final;
    const text = `Rs ${Math.floor(paid / 100)}.${String(paid % 100).padStart(2, "0")} received`;

    const call = () =>
      pool.query<{ process_upi_credit: { status: string; matched: boolean; order_id?: string } }>(
        `select public.process_upi_credit($1, $2, 'sms', now(), $3, 'dedup-upi-1') as process_upi_credit`,
        [TENANT, text, paid]
      );

    const [first, second] = await Promise.all([call(), call()]);
    const statuses = [first.rows[0].process_upi_credit.status, second.rows[0].process_upi_credit.status].sort();
    expect(statuses).toContain("captured");
    expect(statuses.some((status) => status === "duplicate" || status === "captured" || status === "already_captured")).toBe(true);

    const order = await pool.query("select status, payment_verified from public.orders where id = $1", [orderId]);
    const events = await pool.query(
      "select count(*)::int as n from public.upi_credit_events where tenant_id = $1 and dedup_hash = 'dedup-upi-1'",
      [TENANT]
    );
    const payments = await pool.query(
      "select count(*)::int as n from public.payments where order_id = $1 and status = 'captured'",
      [orderId]
    );
    expect(order.rows[0].status).toBe("placed");
    expect(order.rows[0].payment_verified).toBe(true);
    expect(events.rows[0].n).toBe(1);
    expect(payments.rows[0].n).toBe(1);
  });
});
