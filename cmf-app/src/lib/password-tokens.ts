import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db";

export type PasswordLinkPurpose = "reset" | "invite";

export const LINK_LIFETIME_MS: Record<PasswordLinkPurpose, number> = {
  reset: 60 * 60_000, // self-service: 1 hour
  invite: 7 * 86_400_000, // sent by staff: 7 days
};

export const tokenId = (token: string) => createHash("sha256").update(token).digest("hex");

/** Returns the raw token for the email. Only its hash is stored. */
export async function createPasswordToken(userId: number, purpose: PasswordLinkPurpose) {
  const token = randomBytes(32).toString("base64url");
  await db.passwordResetToken.create({
    data: { id: tokenId(token), userId, expiresAt: new Date(Date.now() + LINK_LIFETIME_MS[purpose]) },
  });
  return token;
}

export async function isTokenUsable(token: string) {
  const row = await db.passwordResetToken.findUnique({ where: { id: tokenId(token) }, include: { user: { select: { blocked: true } } } });
  return !!row && !row.usedAt && row.expiresAt > new Date() && !row.user.blocked;
}
