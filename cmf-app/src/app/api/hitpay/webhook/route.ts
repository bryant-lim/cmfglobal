import { db } from "@/lib/db";
import { validSignature } from "@/lib/hitpay";
import { confirmPayment } from "@/lib/payments";

/**
 * Register this URL in HitPay (Developers → Webhook Endpoints, event payment_request.completed).
 * The body is only used to find the order; confirmPayment re-reads the payment from HitPay.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > 100_000 || !validSignature(raw, request.headers.get("hitpay-signature")))
    return new Response("Invalid signature", { status: 401 });

  let body: { id?: unknown; reference_number?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const or = [
    ...(typeof body.id === "string" ? [{ hitpayRequestId: body.id }] : []),
    ...(typeof body.reference_number === "string" ? [{ refNo: body.reference_number }] : []),
  ];
  const order = or.length ? await db.order.findFirst({ where: { OR: or }, select: { id: true } }) : null;
  if (!order) return Response.json({ received: true, matched: false });

  try {
    await confirmPayment(order.id, "webhook");
  } catch (e) {
    console.error("[hitpay webhook]", e instanceof Error ? e.message : e);
    return new Response("Try again", { status: 500 }); // HitPay retries
  }
  return Response.json({ received: true });
}
