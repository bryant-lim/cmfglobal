/**
 * The only route from "HitPay says paid" to fulfilment. Callers (webhook, return page, periodic
 * check) pass just an order id; the status, amount and currency are read from HitPay itself.
 */
import { db } from "@/lib/db";
import { queueEmail } from "@/lib/emails";
import { fulfillOrder } from "@/lib/fulfillment";
import { getPaymentRequest } from "@/lib/hitpay";
import { adminRecipients } from "@/lib/settings";
import type { Prisma } from "@/generated/prisma/client";

const cents = (v: unknown) => Math.round(Number(String(v).replace(/,/g, "")) * 100);

async function alertStaff(orderRef: string, orderId: number, problem: string) {
  for (const to of await adminRecipients())
    await queueEmail({ to, subject: `Action needed: payment for ${orderRef}`, template: "admin-payment-problem", payload: { orderRef, problem, orderId }, orderId });
}

export async function confirmPayment(orderId: number, via: "webhook" | "return" | "sweep"): Promise<"paid" | "pending" | "problem"> {
  const order = await db.order.findUnique({ where: { id: orderId } });
  if (!order) return "problem";
  if (order.fulfilledAt) return "paid";
  if (order.paymentMethod !== "hitpay" || !order.hitpayRequestId) return "pending";

  const pr = await getPaymentRequest(order.hitpayRequestId);
  if (pr.status !== "completed") return "pending";

  const matches =
    pr.reference_number === order.refNo && cents(pr.amount) === cents(order.total) && pr.currency.toUpperCase() === order.currency;
  // One event per payment request, so staff are alerted only the first time.
  let firstTime = true;
  try {
    await db.paymentEvent.create({
      data: { orderId, externalId: pr.id, status: matches ? "completed" : "mismatch", payload: pr as unknown as Prisma.InputJsonValue, signatureOk: true },
    });
  } catch {
    firstTime = false;
  }
  if (!matches) {
    if (firstTime) await alertStaff(order.refNo, orderId, "HitPay reports a payment whose amount, currency or reference doesn't match the order.");
    return "problem";
  }

  const result = await fulfillOrder(orderId, null, via);
  if (result.ok) return "paid";
  if (firstTime) await alertStaff(order.refNo, orderId, `Money was received but the order could not be completed: ${result.error}`);
  return "problem";
}

/** Safety net for a lost webhook when the buyer also closed the tab. */
export async function sweepPendingPayments() {
  const due = await db.order.findMany({
    where: { status: "pending", paymentMethod: "hitpay", hitpayRequestId: { not: null }, createdAt: { gt: new Date(Date.now() - 2 * 86_400_000) } },
    orderBy: { updatedAt: "asc" },
    select: { id: true },
    take: 30, // stays well inside HitPay's rate limit
  });
  for (const { id } of due) {
    try {
      await confirmPayment(id, "sweep");
    } catch (e) {
      console.error(`[payments] check of order #${id} failed:`, e instanceof Error ? e.message : e);
    }
  }
}
