"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { requestPasswordLink } from "@/lib/password-link";

export type ForgotState = { error?: string; sent?: boolean };

export async function forgotPassword(_: ForgotState, form: FormData): Promise<ForgotState> {
  const parsed = z.string().trim().toLowerCase().email().safeParse(form.get("email"));
  if (!parsed.success) return { error: "Enter a valid email address." };
  const email = parsed.data;

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!rateLimit(`forgot-ip:${ip}`, 20, 60 * 60_000).ok) return { error: "Too many requests. Try again later." };

  // The answer is the same whether or not the account exists (or was throttled).
  if (rateLimit(`forgot:${email}`, 3, 60 * 60_000).ok) {
    const user = await db.user.findUnique({ where: { email }, select: { id: true } });
    if (user) await requestPasswordLink(user.id, "reset");
  }
  return { sent: true };
}
