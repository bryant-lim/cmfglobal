"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { COUNTRIES } from "@/lib/countries";

export type SettingsState = { error?: string; saved?: string };

const list = (text: string, separator: RegExp) => [...new Set(text.split(separator).map((s) => s.trim()).filter(Boolean))];
const date = z.union([z.literal(""), z.iso.date()]);
const contact = z.object({ name: z.string().min(1).max(60), phone: z.string().min(1).max(40), email: z.email().max(190) });

const schema = z.object({
  adminTaxPercent: z.string().regex(/^\d{1,2}(\.\d{1,2})?$/, "Enter the tax as a number from 0 to 30.").transform(Number).pipe(z.number().max(30, "Admin tax can be 30% at most.")),
  profileEditStart: date,
  profileEditEnd: date,
  orderNotificationEmails: z.string().transform((s) => list(s.toLowerCase(), /[\s,;]+/))
    .pipe(z.array(z.email("One of the notification emails isn't a valid address.")).min(1, "Add at least one notification email.").max(20)),
  picContacts: z.array(contact, "Each contact needs a name, phone and email.").min(1, "Keep at least one offline payment contact.").max(10),
  offlinePaymentCountries: z.string().transform((s) => list(s, /\n/)).pipe(z.array(z.string()).max(20)),
  tShirtSizes: z.string().transform((s) => list(s, /[,\n]+/))
    .pipe(z.array(z.string().max(10, "A T-shirt size can be 10 characters at most.")).min(1, "Add at least one T-shirt size.").max(20)),
});

export async function saveSettings(_: SettingsState, form: FormData): Promise<SettingsState> {
  const admin = await requireAdmin();
  const column = (name: string) => form.getAll(name).map((v) => String(v).trim());
  const [names, phones, emails] = [column("contactName"), column("contactPhone"), column("contactEmail")];
  const picContacts = names.map((name, i) => ({ name, phone: phones[i] ?? "", email: emails[i] ?? "" })).filter((c) => c.name || c.phone || c.email);

  const parsed = schema.safeParse({ ...Object.fromEntries(form), picContacts });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { error: issue.path[0] === "picContacts" && issue.path.length > 1 ? "Each contact needs a name, phone and a valid email." : issue.message };
  }
  const next = parsed.data;
  if (next.profileEditStart && next.profileEditEnd && next.profileEditEnd < next.profileEditStart)
    return { error: "Profile editing can't end before it starts." };
  const unknown = next.offlinePaymentCountries.filter((c) => !COUNTRIES.some((k) => k.name === c));
  if (unknown.length) return { error: `Not in the checkout's country list: ${unknown.join(", ")}` };

  const before = new Map((await db.setting.findMany()).map((r) => [r.key, r.value]));
  // MySQL reorders object keys inside JSON, so compare with keys sorted.
  const show = (v: unknown) =>
    v === undefined || v === null || v === ""
      ? null
      : JSON.stringify(v, (_key, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x));
  const changes = Object.entries(next).filter(([key, value]) => show(value) !== show(before.get(key)));
  if (!changes.length) return { saved: "Nothing to change." };

  await db.$transaction(async (tx) => {
    for (const [key, value] of changes) {
      if (value === "") await tx.setting.deleteMany({ where: { key } }); // no date = no limit
      else await tx.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
      await tx.auditLog.create({
        data: { actorId: admin.id, entity: "Setting", entityId: key, action: "update", field: key, oldValue: show(before.get(key)), newValue: show(value) },
      });
    }
  });
  revalidatePath("/admin/settings");
  return { saved: `Saved ${changes.length} change${changes.length > 1 ? "s" : ""}.` };
}
