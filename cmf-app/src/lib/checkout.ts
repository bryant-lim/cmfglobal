import "server-only";
import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { queueEmail } from "@/lib/emails";
import { createPaymentRequest } from "@/lib/hitpay";
import { adminRecipients, picContacts } from "@/lib/settings";
import { rateLimit } from "@/lib/rate-limit";
import { tr, withLang, type Lang } from "@/lib/lang";
import type { Order } from "@/generated/prisma/client";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Random, so one buyer can't guess another's order reference. */
export function newRefNo(prefix: "ENR" | "TKT") {
  const code = [...randomBytes(8)].map((b) => ALPHABET[b % ALPHABET.length]).join("");
  return `${prefix}-${new Date().toISOString().slice(2, 10).replace(/-/g, "")}-${code}`;
}

/** Server-side pricing; nothing about money is taken from the browser. */
export function priceOrder(unitPrice: unknown, quantity: number, taxPercent: number, offline: boolean) {
  const subtotal = Math.round(Number(unitPrice) * 100) * quantity;
  const tax = offline ? 0 : Math.round((subtotal * taxPercent) / 100);
  return { subtotal: (subtotal / 100).toFixed(2), adminTax: (tax / 100).toFixed(2), total: ((subtotal + tax) / 100).toFixed(2) };
}

export async function checkoutAllowed() {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  return rateLimit(`checkout:${ip}`, 20, 60 * 60_000).ok;
}

/**
 * After the order row exists: tell staff, then either email offline payment instructions
 * or open a HitPay payment. Returns where to send the buyer.
 */
export async function startPayment(order: Order, item: string, lang: Lang): Promise<{ url: string } | { error: string }> {
  const t = tr(lang);
  const buyer = `${order.buyerFirstName} ${order.buyerLastName}`.trim();
  const appUrl = (process.env.APP_URL ?? "").replace(/\/+$/, "");
  const statusPath = withLang(`/checkout/status?ref=${order.refNo}`, lang);
  const failed = { error: t("We couldn't start the payment. Please try again in a few minutes.", "无法发起支付，请几分钟后再试。") };

  if (order.paymentMethod === "hitpay") {
    try {
      if (!appUrl) throw new Error("APP_URL is not set");
      const pr = await createPaymentRequest({
        amount: order.total.toFixed(2), currency: order.currency, reference: order.refNo,
        name: buyer, email: order.buyerEmail, phone: order.buyerPhone, redirectUrl: `${appUrl}${statusPath}`,
      });
      await db.order.update({ where: { id: order.id }, data: { hitpayRequestId: pr.id } });
      await notifyStaff(order, item, buyer);
      return { url: pr.url };
    } catch (e) {
      console.error(`[checkout ${order.refNo}]`, e instanceof Error ? e.message : e);
      await db.order.update({ where: { id: order.id }, data: { status: "cancelled", adminNote: "Payment could not be started." } });
      return failed;
    }
  }

  await notifyStaff(order, item, buyer);
  await queueEmail({
    to: order.buyerEmail,
    subject: t(`Order received, payment needed (${order.refNo})`, `订单已收到，请安排付款（${order.refNo}）`),
    template: "offline-instructions",
    payload: { lang, name: buyer, item, orderRef: order.refNo, total: order.total.toFixed(2), currency: order.currency, contacts: await picContacts() },
    orderId: order.id,
  });
  return { url: statusPath };
}

async function notifyStaff(order: Order, item: string, buyer: string) {
  for (const to of await adminRecipients())
    await queueEmail({
      to,
      subject: `New order ${order.refNo} (${order.paymentMethod === "offline" ? "offline payment" : "online payment"})`,
      template: "admin-new-order",
      payload: {
        orderId: order.id, orderRef: order.refNo, item, buyer, email: order.buyerEmail, phone: order.buyerPhone,
        total: order.total.toFixed(2), currency: order.currency, method: order.paymentMethod,
      },
      orderId: order.id,
    });
}
