"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { fulfillOrder } from "@/lib/fulfillment";

type Result = { ok: true; message: string } | { ok: false; error: string };
const id = z.coerce.number().int().positive();

function refresh(orderId: number) {
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/admin/approvals");
  revalidatePath("/admin");
}

export async function markOrderPaid(orderId: number): Promise<Result> {
  const staff = await requireStaff();
  const oid = id.parse(orderId);
  const r = await fulfillOrder(oid, staff.id, "admin");
  if (!r.ok) return r;
  refresh(oid);
  return { ok: true, message: r.alreadyDone ? r.summary : `Marked paid. ${r.summary}` };
}

export async function cancelOrder(orderId: number, reason: string): Promise<Result> {
  const staff = await requireStaff();
  const oid = id.parse(orderId);
  const ok = await db.$transaction(async (tx) => {
    const o = await tx.order.findUnique({ where: { id: oid } });
    // paid orders must be refunded, not cancelled
    if (!o || o.status !== "pending") return false;
    await tx.order.update({
      where: { id: oid },
      data: { status: "cancelled", adminNote: reason.trim() ? `Cancelled: ${reason.trim()}` : o.adminNote },
    });
    await tx.auditLog.create({
      data: { actorId: staff.id, entity: "Order", entityId: String(oid), action: "cancel", field: "status", oldValue: "pending", newValue: "cancelled" },
    });
    return true;
  });
  if (!ok) return { ok: false, error: "Only pending orders can be cancelled." };
  refresh(oid);
  return { ok: true, message: "Order cancelled." };
}

/** Records that money was refunded (done in HitPay / bank). Does not call the provider. */
export async function markOrderRefunded(orderId: number, note: string): Promise<Result> {
  const staff = await requireStaff();
  const oid = id.parse(orderId);
  const ok = await db.$transaction(async (tx) => {
    const o = await tx.order.findUnique({ where: { id: oid } });
    if (!o || o.status !== "paid") return false;
    await tx.order.update({
      where: { id: oid },
      data: { status: "refunded", adminNote: note.trim() ? `Refunded: ${note.trim()}` : o.adminNote },
    });
    await tx.auditLog.create({
      data: { actorId: staff.id, entity: "Order", entityId: String(oid), action: "refund", field: "status", oldValue: "paid", newValue: "refunded" },
    });
    return true;
  });
  if (!ok) return { ok: false, error: "Only paid orders can be marked refunded." };
  refresh(oid);
  return { ok: true, message: "Marked as refunded. Tickets and memberships are unchanged; revoke them separately if needed." };
}

export async function saveOrderNote(orderId: number, note: string): Promise<Result> {
  const staff = await requireStaff();
  const oid = id.parse(orderId);
  const o = await db.order.findUnique({ where: { id: oid }, select: { adminNote: true } });
  if (!o) return { ok: false, error: "Order not found." };
  const clean = note.trim().slice(0, 2000);
  await db.$transaction([
    db.order.update({ where: { id: oid }, data: { adminNote: clean || null } }),
    db.auditLog.create({
      data: { actorId: staff.id, entity: "Order", entityId: String(oid), action: "update", field: "adminNote", oldValue: o.adminNote, newValue: clean },
    }),
  ]);
  refresh(oid);
  return { ok: true, message: "Note saved." };
}
