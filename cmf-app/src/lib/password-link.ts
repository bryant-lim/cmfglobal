import "server-only";
import { db } from "@/lib/db";
import { queueEmail } from "@/lib/emails";
import type { PasswordLinkPurpose } from "@/lib/password-tokens";

/**
 * Queue a "set your password" email. The token itself is created by the mail worker at
 * send time, so a usable link is never stored in the database.
 */
export async function requestPasswordLink(userId: number, purpose: PasswordLinkPurpose) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { email: true, blocked: true } });
  if (!user || user.blocked) return false;
  // Don't pile up duplicates when someone clicks repeatedly.
  const recent = await db.emailLog.findFirst({
    where: { to: user.email, template: "password-link", status: { not: "failed" }, createdAt: { gt: new Date(Date.now() - 2 * 60_000) } },
    select: { id: true },
  });
  if (!recent)
    await queueEmail({ to: user.email, subject: "Set your CMF Global password", template: "password-link", payload: { userId, purpose } });
  return true;
}

/** Returns an error message, or null when the password is acceptable. */
export function passwordProblem(password: string, confirm: string, email: string) {
  if (password.length < 8) return "Use at least 8 characters.";
  if (Buffer.byteLength(password) > 72) return "Use a shorter password (72 characters at most).";
  if (password !== confirm) return "The two passwords don't match.";
  if (password.toLowerCase() === email.toLowerCase()) return "Don't use your email address as the password.";
  if (process.env.LEGACY_DEFAULT_PASSWORD && password === process.env.LEGACY_DEFAULT_PASSWORD) return "Choose a different password.";
  return null;
}
