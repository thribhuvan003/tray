// @ts-nocheck: focused Server Action mocks leave out SDK internals
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getAdminClient: vi.fn(), initiateRefundForOrder: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("@/lib/tenant", () => ({
  requireTenantContext: async () => ({ tenant: { id: "stall-a", slug: "guru-meals", name: "Guru Meals" } }),
}));
vi.mock("@/lib/auth/get-user", () => ({ requireRole: async () => ({ id: "owner-a", role: "canteen_admin" }) }));
vi.mock("@/lib/rate-limit/tenant", () => ({ tenantRateLimit: async () => ({ success: true }) }));
vi.mock("@/lib/email/resend", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/env", () => ({ env: {} }));
vi.mock("@/lib/logging", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/supabase/admin", () => ({ getAdminClient: mocks.getAdminClient }));
vi.mock("@/app/(student)/_actions", () => ({ initiateRefundForOrder: mocks.initiateRefundForOrder }));

import { refundOrderAsAdmin, settleUpiRefund } from "@/app/(admin)/admin/_actions";

/** A tiny in-memory table store, so the tests check rows and not calls. */
function database(tables) {
  const from = (name) => {
    const rows = (tables[name] ??= []);
    const filters = [];
    let patch = null;
    const run = () => {
      const hit = rows.filter((row) => filters.every(([key, value]) => row[key] === value));
      if (patch) hit.forEach((row) => Object.assign(row, patch));
      return hit;
    };
    const query = {
      select: () => query,
      update: (values) => ((patch = values), query),
      insert: async (row) => (rows.push(row), { error: null }),
      eq: (key, value) => (filters.push([key, value]), query),
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
    };
    return query;
  };
  return { from };
}

let tables;
beforeEach(() => {
  tables = {
    orders: [{ id: "order-1", tenant_id: "stall-a", status: "cancelled_by_kitchen" }],
    payments: [
      { id: "pay-1", order_id: "order-1", tenant_id: "stall-a", status: "captured", refund_id: "manual_upi_refund_owed" },
    ],
  };
  mocks.getAdminClient.mockReturnValue(database(tables));
});

describe("settleUpiRefund", () => {
  it("closes the refund once the owner has sent the money back", async () => {
    expect(await settleUpiRefund("order-1", "sent")).toEqual({ ok: true });
    expect(tables.payments[0].status).toBe("refunded");
    expect(tables.orders[0].status).toBe("refunded");
  });

  it("does not close the same refund twice", async () => {
    await settleUpiRefund("order-1", "sent");
    expect((await settleUpiRefund("order-1", "sent")).ok).toBe(false);
  });

  it("leaves another stall's refund alone", async () => {
    tables.payments[0].tenant_id = "stall-b";
    expect((await settleUpiRefund("order-1", "sent")).ok).toBe(false);
    expect(tables.payments[0].status).toBe("captured");
  });

  it("closes an unconfirmed payment that never arrived, without calling it refunded", async () => {
    tables.payments[0].status = "initiated";
    expect(await settleUpiRefund("order-1", "not_received")).toEqual({ ok: true });
    expect(tables.payments[0].status).toBe("failed");
    expect(tables.orders[0].status).toBe("cancelled_by_kitchen");
  });

  it("will not say a confirmed payment never arrived", async () => {
    expect((await settleUpiRefund("order-1", "not_received")).ok).toBe(false);
    expect(tables.payments[0].status).toBe("captured");
  });
});

describe("refundOrderAsAdmin", () => {
  it("tells the owner to send a direct UPI refund themselves, not that it failed", async () => {
    mocks.initiateRefundForOrder.mockResolvedValue({ ok: false, state: "manual_required", error: "manual" });
    expect(await refundOrderAsAdmin("order-1", "Wrong item")).toEqual({ ok: true, manual: true });
  });
});
