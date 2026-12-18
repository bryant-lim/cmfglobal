"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { toLang, tr } from "@/lib/lang";
import { profileEditWindow } from "@/lib/member-area";
import { rateLimit } from "@/lib/rate-limit";
import { checkUpload, storePrivateFile } from "@/lib/uploads";

export type ProfileState = { error?: string; saved?: string };

const optional = z.string().trim().max(200).transform((v) => v || null);
// Only these fields are the member's to change: not email, member number or passport.
const schema = z.object({
  firstName: z.string().trim().min(1).max(100), lastName: z.string().trim().min(1).max(100),
  chineseName: optional, phone: optional, country: optional, companyName: optional, designation: optional, tShirtSize: optional,
  gender: z.enum(["", "Male", "Female"]).transform((v) => v || null),
  pastYearIncome: z.string().regex(/^(\d{1,12}(\.\d{1,2})?)?$/).transform((v) => v || null),
});

export async function saveProfile(_: ProfileState, form: FormData): Promise<ProfileState> {
  const user = await requireRole("member", "staff", "admin");
  const t = tr(toLang(form.get("lang")));
  if (!(await profileEditWindow()).open) return { error: t("Profile editing is closed.", "资料修改已关闭。") };
  if (!rateLimit(`profile:${user.id}`, 20, 60 * 60_000).ok) return { error: t("Too many changes. Try again later.", "修改过于频繁，请稍后再试。") };
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: t("Please check the details you entered.", "请检查所填内容。") };
  const member = await db.member.findUnique({ where: { userId: user.id } });
  if (!member) return { error: t("This account has no member profile.", "此账户没有会员资料。") };

  const portrait = await checkUpload(form.get("portrait"), 5, false);
  if (portrait === "invalid") return { error: t("The photo must be a JPG or PNG of 5 MB or less.", "照片须为 5 MB 以内的 JPG 或 PNG。") };

  const data = { ...parsed.data, ...(portrait ? { portraitFileId: await storePrivateFile(portrait) } : {}) };
  const text = (v: unknown) => (v == null ? "" : String(v));
  const changes = Object.entries(data)
    .map(([field, value]) => ({ field, oldValue: text(member[field as keyof typeof member]), newValue: text(value) }))
    // "50000" and 50000.00 are the same income.
    .filter((c) => (c.field === "pastYearIncome" && c.oldValue && c.newValue ? Number(c.oldValue) !== Number(c.newValue) : c.oldValue !== c.newValue));
  if (!changes.length) return { saved: t("Nothing to change.", "没有任何改动。") };

  await db.$transaction([
    db.member.update({ where: { id: member.id }, data }),
    db.auditLog.createMany({
      data: changes.map((c) => ({
        actorId: user.id, memberId: member.id, entity: "Member", entityId: String(member.id), action: "update",
        field: c.field, oldValue: c.oldValue || null, newValue: c.newValue || null,
      })),
    }),
  ]);
  revalidatePath("/dashboard/profile");
  return { saved: t("Saved.", "已保存。") };
}
