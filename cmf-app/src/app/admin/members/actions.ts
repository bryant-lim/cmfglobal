"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { requestPasswordLink } from "@/lib/password-link";

type Result = { ok: true; message: string } | { ok: false; error: string };
const posInt = z.coerce.number().int().positive();

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
const optStr = (max = 200) => z.preprocess(blank, z.string().trim().max(max).nullable().optional());

const memberSchema = z.object({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  chineseName: optStr(100),
  email: z.string().trim().toLowerCase().email(),
  phone: optStr(50),
  gender: z.preprocess(blank, z.enum(["Male", "Female"]).nullable().optional()),
  tShirtSize: optStr(10),
  companyName: optStr(200),
  designation: optStr(200),
  passportNo: optStr(50),
  country: optStr(100),
  pastYearIncome: z.preprocess(blank, z.coerce.number().min(0).max(999_999_999_999).nullable().optional()),
  billingName: optStr(200),
  billingEmail: z.preprocess(blank, z.string().trim().email().nullable().optional()),
  billingPhone: optStr(50),
  billingCompany: optStr(200),
  billingCountry: optStr(100),
  billingAddress: optStr(1000),
  hideFromDirectory: z.coerce.boolean(),
});

const refresh = (memberId: number) => {
  revalidatePath("/admin/members");
  revalidatePath(`/admin/members/${memberId}`);
  revalidatePath("/admin");
};

const str = (v: unknown) => (v == null ? "" : String(v));

export async function updateMember(memberId: number, input: Record<string, unknown>): Promise<Result> {
  const staff = await requireStaff();
  const mid = posInt.parse(memberId);
  const parsed = memberSchema.safeParse(input);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { ok: false, error: `${first.path.join(".") || "Form"}: ${first.message}` };
  }
  const data = parsed.data;

  return db.$transaction(async (tx): Promise<Result> => {
    const before = await tx.member.findUnique({ where: { id: mid } });
    if (!before) return { ok: false, error: "Member not found." };

    if (data.email !== before.email) {
      const clash = await tx.user.findFirst({ where: { email: data.email, NOT: { id: before.userId } }, select: { id: true } });
      if (clash) return { ok: false, error: "Another account already uses that email." };
      await tx.user.update({ where: { id: before.userId }, data: { email: data.email } }); // login email follows
      await tx.passwordResetToken.deleteMany({ where: { userId: before.userId } }); // links sent to the old address stop working
    }

    const clean = { ...data, pastYearIncome: data.pastYearIncome ?? null };
    await tx.member.update({ where: { id: mid }, data: clean });

    // One audit row per changed field (same granularity the old profile audit log had).
    const changes = (Object.keys(clean) as (keyof typeof clean)[])
      .filter((k) => str(clean[k]) !== str((before as Record<string, unknown>)[k]))
      .map((k) => ({ field: k, oldValue: str((before as Record<string, unknown>)[k]) || null, newValue: str(clean[k]) || null }));
    if (changes.length)
      await tx.auditLog.createMany({
        data: changes.map((c) => ({ actorId: staff.id, memberId: mid, entity: "Member", entityId: String(mid), action: "update", ...c })),
      });
    refresh(mid);
    return { ok: true, message: changes.length ? `Saved ${changes.length} change${changes.length > 1 ? "s" : ""}.` : "No changes." };
  });
}

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const toDate = (s: string) => new Date(`${s}T00:00:00.000Z`);

export async function setMembershipStatus(membershipId: number, status: "active" | "expired"): Promise<Result> {
  const staff = await requireStaff();
  const id = posInt.parse(membershipId);
  if (status !== "active" && status !== "expired") return { ok: false, error: "Invalid status." };
  return db.$transaction(async (tx): Promise<Result> => {
    const m = await tx.membership.findUnique({ where: { id } });
    if (!m) return { ok: false, error: "Membership not found." };
    if (m.status === "pending_approval" || m.status === "rejected") return { ok: false, error: "Use Approvals to decide pending applications." };
    if (m.status === status) return { ok: true, message: "Already " + status + "." };
    await tx.membership.update({ where: { id }, data: { status } });
    await tx.auditLog.create({
      data: { actorId: staff.id, memberId: m.memberId, entity: "Membership", entityId: String(id), action: status === "active" ? "reactivate" : "expire", field: "status", oldValue: m.status, newValue: status },
    });
    refresh(m.memberId);
    return { ok: true, message: status === "active" ? "Membership reactivated." : "Membership marked expired." };
  });
}

export async function updateMembershipDates(membershipId: number, validFrom: string, validUntil: string): Promise<Result> {
  const staff = await requireStaff();
  const id = posInt.parse(membershipId);
  const a = dateStr.safeParse(validFrom);
  const b = dateStr.safeParse(validUntil);
  if (!a.success || !b.success) return { ok: false, error: "Enter both dates." };
  if (b.data < a.data) return { ok: false, error: "Valid until must be after valid from." };
  return db.$transaction(async (tx): Promise<Result> => {
    const m = await tx.membership.findUnique({ where: { id } });
    if (!m) return { ok: false, error: "Membership not found." };
    const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");
    await tx.membership.update({ where: { id }, data: { validFrom: toDate(a.data), validUntil: toDate(b.data), year: toDate(a.data).getUTCFullYear() } });
    await tx.auditLog.create({
      data: { actorId: staff.id, memberId: m.memberId, entity: "Membership", entityId: String(id), action: "update", field: "validity", oldValue: `${day(m.validFrom)} → ${day(m.validUntil)}`, newValue: `${a.data} → ${b.data}` },
    });
    refresh(m.memberId);
    return { ok: true, message: "Dates updated." };
  });
}

/** Grant a membership without an order (honorary award, correction, legacy record). */
export async function grantMembership(memberId: number, awardId: number, validFrom: string, validUntil: string): Promise<Result> {
  const staff = await requireStaff();
  const mid = posInt.parse(memberId);
  const aid = posInt.parse(awardId);
  const a = dateStr.safeParse(validFrom);
  const b = dateStr.safeParse(validUntil);
  if (!a.success || !b.success) return { ok: false, error: "Enter both dates." };
  if (b.data < a.data) return { ok: false, error: "Valid until must be after valid from." };

  return db.$transaction(async (tx): Promise<Result> => {
    const [member, award] = await Promise.all([tx.member.findUnique({ where: { id: mid } }), tx.award.findUnique({ where: { id: aid } })]);
    if (!member || !award) return { ok: false, error: "Member or award not found." };
    const year = toDate(a.data).getUTCFullYear();
    const dup = await tx.membership.findFirst({ where: { memberId: mid, awardId: aid, year, status: { in: ["active", "pending_approval"] } } });
    if (dup) return { ok: false, error: `This member already has ${award.name} for ${year}.` };

    let memberNo = member.memberNo;
    if (!memberNo) {
      const { nextCounter, formatMemberNo } = await import("@/lib/counters");
      memberNo = formatMemberNo(await nextCounter(tx, "member"));
      await tx.member.update({ where: { id: mid }, data: { memberNo } });
    }
    const created = await tx.membership.create({
      data: { memberId: mid, awardId: aid, title: `${year} - ${award.name}`, year, status: "active", validFrom: toDate(a.data), validUntil: toDate(b.data), decidedAt: new Date(), decidedById: staff.id },
    });
    await tx.auditLog.create({
      data: { actorId: staff.id, memberId: mid, entity: "Membership", entityId: String(created.id), action: "grant", field: "status", oldValue: null, newValue: `active: ${award.name} ${year} (manual)` },
    });
    refresh(mid);
    return { ok: true, message: `Granted ${award.name} ${year}.` };
  });
}

/** Email the member a link to set their password (valid 7 days). */
export async function sendPasswordLink(memberId: number): Promise<Result> {
  const staff = await requireStaff();
  const mid = posInt.parse(memberId);
  const member = await db.member.findUnique({ where: { id: mid }, select: { userId: true, user: { select: { email: true, role: true } } } });
  if (!member) return { ok: false, error: "Member not found." };
  // Staff can't trigger links for other staff or admin accounts.
  if (member.user.role !== "member" && staff.role !== "admin") return { ok: false, error: "Only an admin can do that for this account." };
  if (!(await requestPasswordLink(member.userId, "invite"))) return { ok: false, error: "This account is blocked." };
  await db.auditLog.create({
    data: { actorId: staff.id, memberId: mid, entity: "User", entityId: String(member.userId), action: "send", field: "password link", newValue: member.user.email },
  });
  refresh(mid);
  return { ok: true, message: `Password link queued for ${member.user.email}.` };
}
