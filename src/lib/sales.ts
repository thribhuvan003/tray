const SALE_STATUSES = new Set(["placed", "preparing", "ready", "collected"]);

/** Money the stall has and keeps: confirmed payments on orders that were not cancelled or refunded. */
export function countsAsSale(order: { status: string; payment_verified: boolean }) {
  return order.payment_verified && SALE_STATUSES.has(order.status);
}
