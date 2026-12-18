"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { tokenId } from "@/lib/password-tokens";
import { passwordProblem } from "@/lib/password-link";

export type ResetState = { error?: string };

const EXPIRED = "This link has expired or was already used. Request a new one.";

export async function resetPassword(_: ResetState, form: FormData): Promise<ResetState> {
  const token = String(form.get("token") ?? "");
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("confirm") ?? "");

  const row = await db.passwordResetToken.findUnique({
    where: { id: tokenId(token) },
    include: { user: { select: { email: true, member: { select: { id: true } } } } },
  });
  if (!row) return { error: EXPIRED };
  const problem = passwordProblem(password, confirm, row.user.email);
  if (problem) return { error: problem };
  const passwordHash = await hashPassword(password);

  const done = await db.$transaction(async (tx) => {
    const claim = await tx.passwordResetToken.updateMany({
      where: { id: row.id, usedAt: null, expiresAt: { gt: new Date() }, user: { blocked: false } },
      data: { usedAt: new Date() },
    });
    if (claim.count !== 1) return false;
    await tx.user.update({ where: { id: row.userId }, data: { passwordHash, mustChangePassword: false } });
    await tx.session.deleteMany({ where: { userId: row.userId } });
    await tx.passwordResetToken.updateMany({ where: { userId: row.userId, usedAt: null }, data: { usedAt: new Date() } });
    await tx.auditLog.create({
      data: { actorId: row.userId, memberId: row.user.member?.id, entity: "User", entityId: String(row.userId), action: "reset", field: "password" },
    });
    return true;
  });
  if (!done) return { error: EXPIRED };
  redirect("/login?reset=1");
}
