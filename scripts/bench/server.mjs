import http from "node:http";
import pg from "pg";
import Redis from "ioredis";

const mode = process.env.BENCH_MODE === "after" ? "after" : "before";
const databaseUrl = process.env.TRAY_TEST_DATABASE_URL ?? "postgresql://tray:tray@127.0.0.1:5432/tray";
const tenantId = "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee";
const userId = "dddddddd-dddd-dddd-dddd-dddddddddddd";

const pool = mode === "after" ? new pg.Pool({ connectionString: databaseUrl, max: 10 }) : null;
const redis = mode === "after" ? new Redis(process.env.REDIS_URL ?? "redis://127.0.0.1:6379") : null;

async function withDb(fn) {
  if (pool) return fn(pool);
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

async function cached(key, ttlMs, load) {
  if (!redis) return load();
  const hit = await redis.get(key);
  if (hit) return JSON.parse(hit);
  const value = await load();
  await redis.set(key, JSON.stringify(value), "PX", ttlMs);
  return value;
}

async function menu() {
  return cached(`bench:menu:${tenantId}`, 5000, () =>
    withDb(async (db) => {
      const result = await db.query(
        `select id, name, price_paise, diet, in_stock, sort_order
         from public.menu_items
         where tenant_id = $1 and status = 'live'
         order by sort_order`,
        [tenantId]
      );
      return result.rows;
    })
  );
}

async function kitchen() {
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  return cached(`bench:kitchen:${tenantId}:${day.toISOString()}`, 2000, () =>
    withDb(async (db) => {
      const orders = await db.query(
        `select id, short_code, status, total_paise, placed_at, customer_name
         from public.orders
         where tenant_id = $1
           and status in ('placed', 'preparing', 'ready', 'collected')
           and placed_at >= $2
         order by placed_at asc
         limit 300`,
        [tenantId, day.toISOString()]
      );
      const ids = orders.rows.map((row) => row.id);
      const lines = ids.length
        ? await db.query(
            `select id, order_id, name_snapshot, qty
             from public.order_items
             where tenant_id = $1 and order_id = any($2::uuid[])`,
            [tenantId, ids]
          )
        : { rows: [] };
      return { orders: orders.rows, lines: lines.rows };
    })
  );
}

async function checkout(body) {
  const item = await withDb((db) =>
    db.query(
      `select id from public.menu_items where tenant_id = $1 and status = 'live' order by sort_order limit 1`,
      [tenantId]
    )
  );
  const result = await withDb(async (db) => {
    const created = await db.query(
      `select public.place_order_checkout($1, $2, $3, $4::jsonb, null, 'takeaway', null, 'Bench', 'direct_upi') as result`,
      [
        tenantId,
        userId,
        body.key,
        JSON.stringify([{ menu_item_id: item.rows[0].id, qty: 1 }]),
      ]
    );
    const payload = created.rows[0].result;
    // Latency runs create more unpaid orders than the 999 UPI amount tags.
    // Move the bench order out of pending_payment so the run measures checkout
    // writes rather than tag exhaustion. Idempotent replays stay a no-op.
    if (payload?.status === "created" && payload.order_id && payload.replayed !== true) {
      await db.query(
        `update public.orders
         set status = 'placed', payment_verified = true
         where id = $1 and tenant_id = $2 and status = 'pending_payment'`,
        [payload.order_id, tenantId]
      );
    }
    return payload;
  });
  return result;
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "GET" && req.url === "/menu") {
      const body = await menu();
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
      return;
    }
    if (req.method === "GET" && req.url === "/kitchen") {
      const body = await kitchen();
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
      return;
    }
    if (req.method === "POST" && req.url === "/checkout") {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
      const result = await checkout(body);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(result));
      return;
    }
    res.writeHead(404);
    res.end("not found");
  } catch (error) {
    res.writeHead(500, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }));
  }
});

const port = Number(process.env.BENCH_PORT ?? 4055);
server.listen(port, "127.0.0.1", () => {
  console.log(`bench server ${mode} on ${port}`);
});
