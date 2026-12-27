// @ts-nocheck — the query double models only the Supabase methods used here
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rows: {} as Record<string, unknown[]>,
  inserts: [] as string[],
  rpc: vi.fn(),
  refund: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@upstash/qstash", () => ({
  Receiver: class {
    verify() {
      return true;
    }
  },
}));
vi.mock("@/lib/env", () => ({
  env: {
    RAZORPAY_WEBHOOK_SECRET: "secret",
    SUPABASE_SERVICE_ROLE_KEY: "service",
    QSTASH_CURRENT_SIGNING_KEY: "current",
    QSTASH_NEXT_SIGNING_KEY: "next",
  },
}));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: async () => ({ success: true }) }));
vi.mock("@/lib/payments/razorpay", () => ({
  verifyWebhookSignature: () => true,
  fetchRazorpayOrderStatus: vi.fn(),
}));
vi.mock("@/lib/notifications/sms", () => ({ notifyAdminNewOrder: vi.fn() }));
vi.mock("@/app/(student)/_actions", () => ({ initiateRefundForOrder: mocks.refund }));
vi.mock("@/lib/logging", () => {
  const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), withContext: () => log };
  return { logger: log };
});
vi.mock("@/lib/supabase/admin", () => ({
  getAdminClient: () => ({
    rpc: mocks.rpc,
    from(table: string) {
      const result = { data: mocks.rows[table] ?? [], error: null, count: 0 };
      const query: any = new Proxy(
        {},
        {
          get(_, method) {
            if (method === "then") return (resolve: (v: unknown) => unknown) => resolve(result);
            if (method === "maybeSingle") {
              return async () => ({ data: result.data[0] ?? null, error: null });
            }
            if (method === "insert") mocks.inserts.push(table);
            return () => query;
          },
        }
      );
      return query;
    },
  }),
}));

import { POST as reconcile } from "@/app/api/cron/reconcile-payments/route";
import { POST as webhook } from "@/app/api/webhooks/razorpay/route";

describe("payments that arrive after the order closed", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rows = {};
    mocks.inserts = [];
  });

  it("acknowledges the webhook without queueing it for retry", async () => {
    mocks.rows.orders = [{ id: "order-a", tenant_id: "tenant-a", status: "expired" }];
    mocks.rpc.mockResolvedValue({ data: "late_payment", error: null });

    const res = await webhook(
      new Request("http://localhost", {
        method: "POST",
        headers: { "x-razorpay-signature": "sig" },
        body: JSON.stringify({
          event: "payment.captured",
          payload: {
            payment: {
              entity: {
                id: "pay_1",
                order_id: "order_1",
                status: "captured",
                amount: 5000,
                notes: { tenant: "stall", order: "order-a" },
              },
            },
          },
        }),
      }) as any
    );

    expect(await res.json()).toEqual({ ok: true });
    expect(mocks.inserts).not.toContain("webhook_dlq");
  });

  it("refunds them even when no order is waiting for payment", async () => {
    mocks.rows.order_events = [{ order_id: "order-a", tenant_id: "tenant-a" }];
    mocks.refund.mockResolvedValue({ ok: true });

    const res = await reconcile(
      new Request("http://localhost", {
        method: "POST",
        headers: { "upstash-signature": "sig" },
        body: "{}",
      }) as any
    );

    expect(mocks.refund).toHaveBeenCalledExactlyOnceWith("order-a", "tenant-a");
    expect((await res.json()).refunded).toBe(1);
  });
});
