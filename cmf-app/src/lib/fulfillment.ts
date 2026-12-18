import { z } from "zod";
import { db } from "@/lib/db";
import { formatMemberNo, nextCounter } from "@/lib/counters";
import { queueEmail } from "@/lib/emails";
import type { Order, Prisma } from "@/generated/prisma/client";

const attendeeSchema = z.object({
  salutation: z.string().optional().nullable(),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  email: z.string().email(),
  phone: z.string().min(1),
  companyName: z.string().optional().nullable(),
  passportNo: z.string().optional().nullable(),
  gender: z.enum(["Male", "Female"]).optional().nullable(),
  tShirtSize: z.string().optional().nullable(),
});

const paymentReceipt = (order: Order) => ({
  to: order.buyerEmail,
  subject: "Payment received",
  template: "payment-confirmed",
  payload: { name: `${order.buyerFirstName} ${order.buyerLastName}`, orderRef: order.refNo, total: order.total.toString(), currency: order.currency },
  orderId: order.id,
});

/** Profile fields captured by the application form (see awards/[id]/apply). */
export type ApplicantData = {
  firstName: string; lastName: string; chineseName: string | null; phone: string; gender: "Male" | "Female"; tShirtSize: string;
  companyName: string; designation: string; passportNo: string; country: string; pastYearIncome: string;
  billingName: string; billingEmail: string; billingPhone: string; billingCompany: string | null; billingCountry: string; billingAddress: string;
  portraitFileId: number; incomeSlipFileId: number;
};

/**
 * Accounts and profiles are only created or changed once an application is paid.
 * order.userId is set at checkout only when the applicant was signed in, so only then
 * may the form overwrite an existing profile.
 */
async function applicantMember(tx: Prisma.TransactionClient, order: Order) {
  const data = (order.applicationData as { member?: ApplicantData } | null)?.member;
  let userId = order.userId;
  if (!userId) {
    if (!data) return null;
    const existing = await tx.user.findUnique({ where: { email: order.buyerEmail } });
    if (existing) userId = existing.id;
    else {
      // "!" never matches a password; the emailed link is how they set one.
      const user = await tx.user.create({ data: { email: order.buyerEmail, passwordHash: "!", mustChangePassword: true } });
      userId = user.id;
      await queueEmail(
        { to: user.email, subject: "Set your CMF Global password", template: "password-link", payload: { userId: user.id, purpose: "invite" }, orderId: order.id },
        tx,
      );
    }
    await tx.order.update({ where: { id: order.id }, data: { userId } });
  }

  const member = await tx.member.findUnique({ where: { userId } });
  if (member) return order.userId && data ? tx.member.update({ where: { id: member.id }, data }) : member;
  const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
  return tx.member.create({
    data: data
      ? { ...data, userId, email: user.email }
      : { userId, email: user.email, firstName: order.buyerFirstName, lastName: order.buyerLastName, phone: order.buyerPhone },
  });
}

const addMonths = (d: Date, m: number) => {
  const r = new Date(d);
  r.setUTCMonth(r.getUTCMonth() + m);
  return r;
};
const todayUtc = () => {
  const n = new Date();
  return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()));
};

export type FulfilResult =
  | { ok: true; alreadyDone: boolean; summary: string }
  | { ok: false; error: string };

/**
 * Marks an order paid and creates what was bought (tickets / membership), exactly once.
 * Safe to call repeatedly and concurrently (webhook + redirect + admin click):
 * the order row is locked, and fulfilledAt is the idempotency marker.
 * Everything — status change, records, audit, queued emails — commits or rolls back together.
 */
export async function fulfillOrder(orderId: number, actorId: number | null, via: string): Promise<FulfilResult> {
  try {
    return await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM \`Order\` WHERE id = ${orderId} FOR UPDATE`;
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { award: true, event: true, tier: true, membership: true },
      });
      if (!order) return { ok: false as const, error: "Order not found." };
      if (order.status === "cancelled" || order.status === "refunded")
        return { ok: false as const, error: `Order is ${order.status}; it can't be marked paid.` };
      if (order.fulfilledAt) return { ok: true as const, alreadyDone: true, summary: "Already fulfilled." };

      const now = new Date();
      let summary = "";

      if (order.type === "ticket") {
        if (!order.event) return { ok: false as const, error: "Order has no event." };
        const parsed = z.array(attendeeSchema).safeParse((order.applicationData as { attendees?: unknown } | null)?.attendees);
        if (!parsed.success || parsed.data.length === 0)
          return { ok: false as const, error: "Order has no valid attendee details. Fix the order data first." };

        const year = now.getFullYear();
        for (const a of parsed.data) {
          const ref = `CMFEVT-${year}-${String(await nextCounter(tx, `attendee-${year}`)).padStart(5, "0")}`;
          await tx.attendee.create({
            data: {
              orderId: order.id, eventId: order.event.id, tierId: order.tierId, referenceCode: ref,
              salutation: a.salutation ?? null, firstName: a.firstName, lastName: a.lastName, email: a.email.toLowerCase(),
              phone: a.phone, companyName: a.companyName ?? null, passportNo: a.passportNo ?? null,
              gender: a.gender ?? (a.salutation === "Mr" ? "Male" : a.salutation === "Ms" || a.salutation === "Mrs" ? "Female" : null),
              tShirtSize: a.tShirtSize ?? null,
            },
          });
          await queueEmail(
            { to: a.email.toLowerCase(), subject: `Your ticket: ${order.event.title}`, template: "ticket-issued",
              payload: { name: `${a.firstName} ${a.lastName}`, event: order.event.title, referenceCode: ref, orderRef: order.refNo }, orderId: order.id },
            tx,
          );
        }
        await queueEmail(paymentReceipt(order), tx);
        summary = `${parsed.data.length} ticket(s) issued.`;
      } else {
        if (!order.award) return { ok: false as const, error: "Order has no award." };
        const member = await applicantMember(tx, order);
        if (!member) return { ok: false as const, error: "No member profile for this order's user." };

        if (!order.membership) {
          // Returning member (already has a member number) → renewal is auto-activated.
          // First-time applicant → waits in Approvals.
          const isRenewal = !!member.memberNo;
          const validFrom = todayUtc();
          await tx.membership.create({
            data: {
              memberId: member.id, awardId: order.award.id, orderId: order.id,
              title: `${validFrom.getUTCFullYear()} - ${order.award.name}`,
              year: validFrom.getUTCFullYear(),
              status: isRenewal ? "active" : "pending_approval",
              validFrom: isRenewal ? validFrom : null,
              validUntil: isRenewal ? addMonths(validFrom, order.award.validityMonths) : null,
              decidedAt: isRenewal ? now : null,
            },
          });
          if (isRenewal) await tx.order.update({ where: { id: order.id }, data: { isRenewal: true } });
          summary = isRenewal ? "Renewal activated." : "Application sent to Approvals.";
        } else {
          summary = "Membership record already existed.";
        }
        await queueEmail(paymentReceipt(order), tx);
      }

      const before = order.status;
      await tx.order.update({ where: { id: order.id }, data: { status: "paid", paidAt: order.paidAt ?? now, fulfilledAt: now } });
      await tx.auditLog.create({
        data: { actorId, entity: "Order", entityId: String(order.id), action: "mark_paid", field: "status", oldValue: before, newValue: `paid (${via})` },
      });
      return { ok: true as const, alreadyDone: false, summary };
    });
  } catch (e) {
    console.error(`[fulfillOrder ${orderId}]`, e);
    return { ok: false, error: "Fulfilment failed and was rolled back. Nothing was changed." };
  }
}

export { formatMemberNo };
export type { Prisma };
