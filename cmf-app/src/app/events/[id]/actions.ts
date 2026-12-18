"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { checkoutAllowed, newRefNo, priceOrder, startPayment } from "@/lib/checkout";
import { currencyFor, toLang, tr } from "@/lib/lang";
import { adminTaxPercent, offlineCountries } from "@/lib/settings";
import { COUNTRIES } from "@/lib/countries";

export type CheckoutState = { error?: string };

const text = (max = 200) => z.string().trim().min(1).max(max);
const email = z.string().trim().toLowerCase().email().max(190);
const attendee = z.object({
  salutation: z.enum(["Mr", "Ms", "Mrs", "Dr"]), gender: z.enum(["Male", "Female"]),
  firstName: text(100), lastName: text(100), email, phone: text(50), passportNo: text(50), companyName: text(),
});
const buyer = z.object({
  eventId: z.coerce.number().int().positive(), tierId: z.coerce.number().int().positive(), quantity: z.coerce.number().int().min(1).max(10),
  firstName: text(100), lastName: text(100), email, phone: text(50), companyName: z.string().trim().max(200),
  billingCountry: z.enum(COUNTRIES.map((c) => c.name) as [string, ...string[]]), billingAddress: text(1000),
});

export async function buyTickets(_: CheckoutState, form: FormData): Promise<CheckoutState> {
  const lang = toLang(form.get("lang"));
  const t = tr(lang);
  const incomplete = { error: t("Please check that every required field is filled in correctly.", "请确认所有必填项均已正确填写。") };

  const parsed = buyer.safeParse(Object.fromEntries(form));
  if (!parsed.success) return incomplete;
  const b = parsed.data;
  const attendees = z.array(attendee).safeParse(
    Array.from({ length: b.quantity }, (_, i) => Object.fromEntries(Object.keys(attendee.shape).map((k) => [k, form.get(`a${i}.${k}`)]))),
  );
  if (!attendees.success) return incomplete;
  if (!(await checkoutAllowed())) return { error: t("Too many orders from your connection. Try again later.", "操作过于频繁，请稍后再试。") };

  const offline = form.get("paymentMethod") === "offline";
  if (offline && !(await offlineCountries()).includes(b.billingCountry))
    return { error: t("Offline payment isn't available for your billing country.", "您的账单地区不支持线下支付。") };

  const tier = await db.ticketTier.findFirst({ where: { id: b.tierId, eventId: b.eventId, event: { isHidden: false } }, include: { event: true } });
  const now = new Date();
  const currency = currencyFor(lang);
  const unit = tier ? Number(currency === "CNY" ? tier.priceCny : tier.priceUsd) : 0;
  if (!tier || unit <= 0 || (tier.opensAt && tier.opensAt > now) || (tier.closesAt && tier.closesAt <= now))
    return { error: t("That ticket type is no longer on sale. Reload the page.", "该票种已停止发售，请刷新页面。") };
  if (tier.capacity != null && (await db.attendee.count({ where: { tierId: tier.id, order: { status: "paid" } } })) + b.quantity > tier.capacity)
    return { error: t("Not enough tickets left.", "余票不足。") };

  const price = priceOrder(unit, b.quantity, await adminTaxPercent(), offline);
  const user = await getCurrentUser();
  // Guests who already have an account see the order in it; nothing on the account is changed.
  const userId = user?.id ?? (await db.user.findUnique({ where: { email: b.email }, select: { id: true } }))?.id ?? null;

  const order = await db.order.create({
    data: {
      refNo: newRefNo("TKT"), type: "ticket", paymentMethod: offline ? "offline" : "hitpay", currency, ...price,
      userId, eventId: tier.eventId, tierId: tier.id, quantity: b.quantity,
      buyerFirstName: b.firstName, buyerLastName: b.lastName, buyerEmail: b.email, buyerPhone: b.phone, buyerCompany: b.companyName || null,
      billingCountry: b.billingCountry, billingAddress: b.billingAddress,
      applicationData: { attendees: attendees.data, tierName: tier.name, unitPrice: unit, lang },
    },
  });
  const title = (lang === "zh" && tier.event.titleZh) || tier.event.title;
  const next = await startPayment(order, `${title}, ${tier.name} × ${b.quantity}`, lang);
  if ("error" in next) return next;
  redirect(next.url);
}
