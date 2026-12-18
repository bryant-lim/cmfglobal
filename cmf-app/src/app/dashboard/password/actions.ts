"use server";

import { db } from "@/lib/db";
import { createSession, hashPassword, requireRole, verifyPassword } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { passwordProblem } from "@/lib/password-link";

export type ChangeState = { error?: string; saved?: boolean };

export async function changePassword(_: ChangeState, form: FormData): Promise<ChangeState> {
  const user = await requireRole("member", "staff", "admin");
  if (!rateLimit(`change-password:${user.id}`, 8, 15 * 60_000).ok) return { error: "Too many attempts. Try again later." };

  const current = String(form.get("current") ?? "");
  const password = String(form.get("password") ?? "");
  if (!(await verifyPassword(current, user.passwordHash))) return { error: "Your current password is incorrect." };
  const problem = passwordProblem(password, String(form.get("confirm") ?? ""), user.email);
  if (problem) return { error: problem };

  const passwordHash = await hashPassword(password);
  await db.$transaction([
    db.user.update({ where: { id: user.id }, data: { passwordHash, mustChangePassword: false } }),
    db.session.deleteMany({ where: { userId: user.id } }), // signs out every other device
    db.passwordResetToken.deleteMany({ where: { userId: user.id } }),
    db.auditLog.create({ data: { actorId: user.id, memberId: user.member?.id, entity: "User", entityId: String(user.id), action: "update", field: "password" } }),
  ]);
  await createSession(user.id);
  return { saved: true };
}
