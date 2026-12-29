import { describe, expect, it } from "vitest";
import { countsAsSale } from "@/lib/sales";
import { startOfDayIST } from "@/lib/utils";

describe("startOfDayIST", () => {
  it("starts the day at midnight in India, whatever the server's time zone", () => {
    // 1:30 AM on 30 December in India is still 29 December in UTC.
    const now = new Date("2026-12-29T20:00:00.000Z");
    expect(startOfDayIST(0, now).toISOString()).toBe("2026-12-29T18:30:00.000Z");
  });

  it("goes back whole days", () => {
    const now = new Date("2026-12-29T09:00:00.000Z");
    expect(startOfDayIST(6, now).toISOString()).toBe("2026-12-22T18:30:00.000Z");
  });
});

describe("countsAsSale", () => {
  it("counts a paid order", () => {
    expect(countsAsSale({ status: "collected", payment_verified: true })).toBe(true);
  });

  it.each(["cancelled_by_kitchen", "refunded", "payment_failed", "rejected", "expired", "pending_payment"])(
    "leaves out %s orders",
    (status) => expect(countsAsSale({ status, payment_verified: true })).toBe(false),
  );

  it("leaves out payments the stall has not confirmed", () => {
    expect(countsAsSale({ status: "placed", payment_verified: false })).toBe(false);
  });
});
