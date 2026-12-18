"use client";

import { useState, useTransition } from "react";
import { cancelOrder, markOrderPaid, markOrderRefunded, saveOrderNote } from "../actions";

type Props = { orderId: number; status: string; method: string; note: string };
type R = { ok: boolean; message?: string; error?: string };

export default function OrderActions({ orderId, status, method, note }: Props) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [text, setText] = useState(note);
  const [reason, setReason] = useState("");

  const run = (fn: () => Promise<R>) =>
    start(async () => {
      const r = await fn();
      setMsg({ ok: r.ok, text: (r.ok ? r.message : r.error) ?? "" });
    });

  const markPaidWarning =
    method === "hitpay"
      ? "This is an ONLINE (HitPay) order. It is normally marked paid automatically. Only continue if you have verified the payment in the HitPay dashboard.\n\nMark as paid and issue tickets/membership?"
      : "Confirm you have received the offline payment.\n\nThis will mark the order paid, issue tickets / start the membership, and email the customer.";

  return (
    <div className="space-y-4 rounded-xl border border-neutral-200 bg-white p-5">
      <h2 className="font-semibold">Actions</h2>

      {status === "pending" && (
        <div className="space-y-3">
          <button
            disabled={pending}
            onClick={() => confirm(markPaidWarning) && run(() => markOrderPaid(orderId))}
            className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            Mark as paid
          </button>
          <div className="space-y-2 rounded-lg border border-neutral-200 p-3">
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason (optional)"
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            />
            <button
              disabled={pending}
              onClick={() => confirm("Cancel this order? This can't be undone.") && run(() => cancelOrder(orderId, reason))}
              className="w-full rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 disabled:opacity-50"
            >
              Cancel order
            </button>
          </div>
        </div>
      )}

      {status === "paid" && (
        <div className="space-y-2 rounded-lg border border-neutral-200 p-3">
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Refund note (e.g. refunded via HitPay on …)"
            className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          />
          <button
            disabled={pending}
            onClick={() => confirm("Record this order as refunded? (Money must already be refunded in HitPay/bank.)") && run(() => markOrderRefunded(orderId, reason))}
            className="w-full rounded-lg border border-purple-300 px-4 py-2 text-sm font-semibold text-purple-700 disabled:opacity-50"
          >
            Mark as refunded
          </button>
        </div>
      )}

      {(status === "cancelled" || status === "refunded") && <p className="text-sm text-neutral-500">This order is {status}. No further actions.</p>}

      <div className="space-y-2">
        <label className="text-sm font-medium text-neutral-700">Internal note</label>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} className="w-full rounded-lg border border-neutral-300 p-2 text-sm" />
        <button disabled={pending || text === note} onClick={() => run(() => saveOrderNote(orderId, text))} className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-semibold disabled:opacity-40">
          Save note
        </button>
      </div>

      {msg && (
        <p role="status" className={`rounded-lg p-3 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>
          {msg.text}
        </p>
      )}
    </div>
  );
}
