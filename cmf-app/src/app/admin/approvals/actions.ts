"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { formatMemberNo, nextCounter } from "@/lib/counters";
import { queueEmail } from "@/lib/emails";

const idsSchema = z.array(z.coerce.number().int().positive()).min(1).max(200);

function addMonths(d: Date, months: number) {
  const r = new Date(d);
  r.setMonth(r.getMonth() + months);
  return r;
}

export async function approveMemberships(ids: number[]) {
  const staff = await requireStaff();
  const parsed = idsSchema.safeParse(ids);
  if (!parsed.success) return { ok: false as const, error: "Select at least one application." };

  let approved = 0;
  for (const id of parsed.data) {
    await db.$transaction(async (tx) => {
      const m = await tx.membership.findUnique({ where: { id }, include: { member: true, award: true } });
      // Re-check status inside the transaction: double clicks / two admins can't approve twice.
      if (!m || m.status !== "pending_approval") return;

      const today = new Date();
      const validFrom = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
      const validUntil = addMonths(validFrom, m.award.validityMonths);

      let memberNo = m.member.memberNo;
      if (!memberNo) {
        memberNo = formatMemberNo(await nextCounter(tx, "member"));
        await tx.member.update({ where: { id: m.memberId }, data: { memberNo } });
      }

      await tx.membership.update({
        where: { id },
        data: { status: "active", validFrom, validUntil, year: validFrom.getUTCFullYear(), decidedAt: new Date(), decidedById: staff.id },
      });
      await tx.auditLog.create({
        data: { actorId: staff.id, memberId: m.memberId, entity: "Membership", entityId: String(id), action: "approve", field: "status", oldValue: "pending_approval", newValue: "active" },
      });
      await queueEmail(
        {
          to: m.member.email,
          subject: `Your ${m.award.name} application has been approved`,
          template: "membership-approved",
          payload: { name: `${m.member.firstName} ${m.member.lastName}`, award: m.award.name, memberNo, validFrom: validFrom.toISOString(), validUntil: validUntil.toISOString() },
          orderId: m.orderId ?? undefined,
        },
        tx,
      );
      approved++;
    });
  }
  revalidatePath("/admin/approvals");
  revalidatePath("/admin");
  return { ok: true as const, approved };
}

export async function rejectMemberships(ids: number[], reason: string) {
  const staff = await requireStaff();
  const parsed = idsSchema.safeParse(ids);
  if (!parsed.success) return { ok: false as const, error: "Select at least one application." };
  const cleanReason = reason.trim().slice(0, 1000);

  let rejected = 0;
  for (const id of parsed.data) {
    await db.$transaction(async (tx) => {
      const m = await tx.membership.findUnique({ where: { id }, include: { member: true, award: true } });
      if (!m || m.status !== "pending_approval") return;
      await tx.membership.update({
        where: { id },
        data: { status: "rejected", rejectReason: cleanReason || null, decidedAt: new Date(), decidedById: staff.id },
      });
      await tx.auditLog.create({
        data: { actorId: staff.id, memberId: m.memberId, entity: "Membership", entityId: String(id), action: "reject", field: "status", oldValue: "pending_approval", newValue: "rejected" },
      });
      await queueEmail(
        {
          to: m.member.email,
          subject: `Update on your ${m.award.name} application`,
          template: "membership-rejected",
          payload: { name: `${m.member.firstName} ${m.member.lastName}`, award: m.award.name, reason: cleanReason },
          orderId: m.orderId ?? undefined,
        },
        tx,
      );
      rejected++;
    });
  }
  revalidatePath("/admin/approvals");
  revalidatePath("/admin");
  return { ok: true as const, rejected };
}
