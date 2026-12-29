"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { settleUpiRefund } from "@/app/(admin)/admin/_actions";
import { formatRupees } from "@/lib/utils";

export type RefundOwed = {
  orderId: string;
  shortCode: string;
  customerName: string | null;
  amountPaise: number;
  /** False when staff never confirmed that the payment arrived. */
  confirmed: boolean;
};

export function RefundsOwed({ refunds }: { refunds: RefundOwed[] }) {
  if (refunds.length === 0) return null;
  return (
    <section
      aria-labelledby="refunds-owed"
      className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-5 py-4"
    >
      <h2 id="refunds-owed" className="font-display text-[18px] font-semibold text-graphite-200">
        Refunds to send
      </h2>
      <p className="mt-0.5 text-[13px] text-graphite-300">
        These customers paid your UPI directly, so only you can return the money. Send it from your UPI app, then mark
        it here.
      </p>
      <ul className="mt-3 divide-y divide-graphite-200/10">
        {refunds.map((refund) => (
          <Row key={refund.orderId} refund={refund} />
        ))}
      </ul>
    </section>
  );
}

function Row({ refund }: { refund: RefundOwed }) {
  const [pending, start] = useTransition();
  const settle = (outcome: "sent" | "not_received") =>
    start(async () => {
      const result = await settleUpiRefund(refund.orderId, outcome);
      if (result.ok) toast.success(`#${refund.shortCode} closed`);
      else toast.error(result.error ?? "That didn't save. Try again.");
    });
  const button =
    "min-h-[44px] rounded-md border px-3 text-[13px] font-semibold transition-colors disabled:opacity-50";
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
      <div className="min-w-[180px] flex-1">
        <p className="text-[15px] font-semibold text-graphite-200">
          {formatRupees(refund.amountPaise)} to {refund.customerName ?? "customer"}
        </p>
        <p className="text-[13px] text-graphite-300">
          Order #{refund.shortCode}
          {!refund.confirmed && ". You never confirmed this payment, so check that it arrived first."}
        </p>
      </div>
      {!refund.confirmed && (
        <button
          type="button"
          disabled={pending}
          onClick={() => settle("not_received")}
          className={`${button} border-graphite-200/25 text-graphite-300 hover:text-graphite-200`}
        >
          It never arrived
        </button>
      )}
      <button
        type="button"
        disabled={pending}
        onClick={() => settle("sent")}
        className={`${button} border-amber-500/50 text-graphite-200 hover:bg-amber-500/20`}
      >
        I sent the money
      </button>
    </li>
  );
}
