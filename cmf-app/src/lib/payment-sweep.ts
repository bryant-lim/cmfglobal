import { sweepPendingPayments } from "@/lib/payments";

const state = globalThis as unknown as { paymentSweep?: NodeJS.Timeout };

export function startPaymentSweep() {
  if (state.paymentSweep || !process.env.HITPAY_API_KEY) return;
  let busy = false;
  const run = async () => {
    if (busy) return;
    busy = true;
    try {
      await sweepPendingPayments();
    } catch (e) {
      console.error("[payments] sweep failed:", e instanceof Error ? e.message : e);
    } finally {
      busy = false;
    }
  };
  state.paymentSweep = setInterval(run, 5 * 60_000);
  setTimeout(run, 20_000);
}
