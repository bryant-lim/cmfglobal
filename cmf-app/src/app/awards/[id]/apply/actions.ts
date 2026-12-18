"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { applicationWindow } from "@/lib/awards";
import { checkoutAllowed, newRefNo, priceOrder, startPayment } from "@/lib/checkout";
import { COUNTRIES } from "@/lib/countries";
import type { ApplicantData } from "@/lib/fulfillment";
import { currencyFor, toLang, tr } from "@/lib/lang";
import { adminTaxPercent, offlineCountries, tShirtSizes } from "@/lib/settings";
import { checkUpload, storePrivateFile } from "@/lib/uploads";

const text = (max = 200) => z.string().trim().min(1).max(max);
const optional = z.string().trim().max(200).transform((v) => v || null);
const email = z.string().trim().toLowerCase().email().max(190);
const country = z.enum(COUNTRIES.map((c) => c.name) as [string, ...string[]]);
const schema = z.object({
  awardId: z.coerce.number().int().positive(),
  firstName: text(100), lastName: text(100), chineseName: optional, email, phone: text(50), country,
  gender: z.enum(["Male", "Female"]), tShirtSize: text(10), companyName: text(), designation: text(), passportNo: text(50),
  pastYearIncome: z.string().regex(/^\d{1,12}(\.\d{1,2})?$/),
  billingName: text(), billingEmail: email, billingPhone: text(50), billingCompany: optional, billingCountry: country, billingAddress: text(1000),
});

export async function apply(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const lang = toLang(form.get("lang"));
  const t = tr(lang);
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: t("Please check that every required field is filled in correctly.", "请确认所有必填项均已正确填写。") };
  const { awardId, email: typedEmail, ...fields } = parsed.data;
  if (!(await checkoutAllowed())) return { error: t("Too many orders from your connection. Try again later.", "操作过于频繁，请稍后再试。") };

  const award = await db.award.findUnique({ where: { id: awardId } });
  const currency = currencyFor(lang);
  const unit = award ? Number(currency === "CNY" ? award.priceCny : award.priceUsd) : 0;
  if (!award || !award.isPublished || unit <= 0 || applicationWindow(award) !== "open")
    return { error: t("Applications for this award are closed.", "该奖项暂未开放申请。") };
  if (!(await tShirtSizes()).includes(fields.tShirtSize)) return { error: t("Choose a T-shirt size from the list.", "请从列表中选择 T 恤尺码。") };
  const offline = form.get("paymentMethod") === "offline";
  if (offline && !(await offlineCountries()).includes(fields.billingCountry))
    return { error: t("Offline payment isn't available for your billing country.", "您的账单地区不支持线下支付。") };

  const user = await getCurrentUser();
  const applicantEmail = user?.email ?? typedEmail;
  // Without signing in, nobody may apply in the name of an existing account.
  if (!user && (await db.user.findUnique({ where: { email: applicantEmail }, select: { id: true } })))
    return { error: t("An account already uses this email. Please sign in first (use “Forgot your password?” if needed).", "该邮箱已注册，请先登录（如忘记密码，请使用“忘记密码”）。") };

  const member = user ? await db.member.findUnique({ where: { userId: user.id } }) : null;
  if (member && (await db.membership.findFirst({ where: { memberId: member.id, awardId, status: "pending_approval" }, select: { id: true } })))
    return { error: t("You already have an application for this award waiting for approval.", "您已提交过该奖项的申请，正在审核中。") };

  const portrait = await checkUpload(form.get("portrait"), 5, false);
  const slip = await checkUpload(form.get("incomeSlip"), 10, true);
  if (portrait === "invalid" || slip === "invalid")
    return { error: t("Check your files: photo as JPG/PNG up to 5 MB, income proof as JPG/PNG/PDF up to 10 MB.", "请检查文件：照片为 JPG/PNG（最大 5 MB），收入证明为 JPG/PNG/PDF（最大 10 MB）。") };
  if ((!portrait && !member?.portraitFileId) || (!slip && !member?.incomeSlipFileId))
    return { error: t("Upload both a portrait photo and proof of income.", "请上传半身照和收入证明。") };

  const applicant: ApplicantData = {
    ...fields,
    portraitFileId: portrait ? await storePrivateFile(portrait) : member!.portraitFileId!,
    incomeSlipFileId: slip ? await storePrivateFile(slip) : member!.incomeSlipFileId!,
  };
  const order = await db.order.create({
    data: {
      refNo: newRefNo("ENR"), type: "membership", paymentMethod: offline ? "offline" : "hitpay", currency,
      ...priceOrder(unit, 1, await adminTaxPercent(), offline),
      userId: user?.id ?? null, awardId, isRenewal: !!member?.memberNo,
      buyerFirstName: fields.firstName, buyerLastName: fields.lastName, buyerChineseName: fields.chineseName,
      buyerEmail: applicantEmail, buyerPhone: fields.phone, buyerCompany: fields.companyName,
      billingName: fields.billingName, billingEmail: fields.billingEmail, billingPhone: fields.billingPhone,
      billingCountry: fields.billingCountry, billingAddress: fields.billingAddress,
      applicationData: { member: applicant, lang },
    },
  });
  const next = await startPayment(order, (lang === "zh" && award.nameZh) || award.name, lang);
  if ("error" in next) return next;
  redirect(next.url);
}
