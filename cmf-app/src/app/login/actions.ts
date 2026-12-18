"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { createSession, verifyPassword } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { requestPasswordLink } from "@/lib/password-link";

const schema = z.object({ email: z.string().email(), password: z.string().min(1), next: z.string().optional() });

export type LoginState = { error?: string; notice?: string };

export async function login(_: LoginState, form: FormData): Promise<LoginState> {
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Enter a valid email and password." };
  const { password, next } = parsed.data;
  const email = parsed.data.email.toLowerCase().trim();

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const limited = rateLimit(`login:${ip}:${email}`, 8, 15 * 60_000);
  if (!limited.ok) return { error: `Too many attempts. Try again in ${Math.ceil(limited.retryAfterSec / 60)} min.` };

  const user = await db.user.findUnique({ where: { email } });
  // Same message for unknown user / wrong password / blocked → no account enumeration.
  const ok = user && !user.blocked && (await verifyPassword(password, user.passwordHash));
  if (!user || !ok) return { error: "Incorrect email or password." };

  // Imported accounts may share a password that others know, so knowing it isn't enough:
  // the owner has to set their own through a link sent to their email.
  if (user.mustChangePassword) {
    await requestPasswordLink(user.id, "reset");
    return { notice: "For your security, you need to set a new password first. We've emailed you a link." };
  }

  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession(user.id, { ip, userAgent: h.get("user-agent") ?? undefined });

  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
  redirect(safeNext ?? (user.role === "member" ? "/dashboard" : "/admin"));
}
