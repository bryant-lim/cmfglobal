"use client";

import { startTransition, useActionState, useState } from "react";
import { buttonClass, inputClass, labelClass } from "@/components/auth-card";
import { countryOptions, Field, Section, Select } from "@/components/fields";
import PaymentChoice from "@/components/payment-choice";
import { tr, type Lang } from "@/lib/lang";
import { apply } from "./actions";

export default function ApplyForm({ lang, awardId, price, currency, taxPercent, offlineCountries, sizes, defaults: d, signedIn, hasPortrait, hasSlip }: {
  lang: Lang; awardId: number; price: number; currency: string; taxPercent: number; offlineCountries: string[]; sizes: string[];
  defaults: Record<string, string>; signedIn: boolean; hasPortrait: boolean; hasSlip: boolean;
}) {
  const t = tr(lang);
  const [state, action, pending] = useActionState<{ error?: string }, FormData>(apply, {});
  const [country, setCountry] = useState(d.billingCountry ?? "");
  const [method, setMethod] = useState("hitpay");
  const known = (v?: string) => (countryOptions.some(([c]) => c === v) ? v : "");

  const file = (name: string, label: string, accept: string, onFile: boolean, hint: string) => (
    <label className={labelClass}>
      {label}{!onFile && " *"}
      <input type="file" name={name} accept={accept} required={!onFile} className={`${inputClass} bg-white text-sm`} />
      <span className="mt-1 block text-xs font-normal text-neutral-500">
        {hint}{onFile && ` ${t("We already have one; choose a file only to replace it.", "已有存档，如需更换请选择文件。")}`}
      </span>
    </label>
  );

  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => action(data)); }}>
      <input type="hidden" name="awardId" value={awardId} />
      <input type="hidden" name="lang" value={lang} />
      <Section title={t("Personal details", "个人资料")}>
        <Field label={t("First name", "名")} name="firstName" defaultValue={d.firstName} />
        <Field label={t("Last name", "姓")} name="lastName" defaultValue={d.lastName} />
        <Field label={t("Chinese name", "中文姓名")} name="chineseName" required={false} defaultValue={d.chineseName} />
        <Field label={t("Email", "电子邮箱")} name="email" type="email" defaultValue={d.email} readOnly={signedIn} />
        <Select label={t("Country / region", "国家 / 地区")} name="country" defaultValue={known(d.country)} options={countryOptions} />
        <Field label={t("Phone", "联系电话")} name="phone" type="tel" placeholder={t("+60123456789", "+8613800000000")} defaultValue={d.phone} />
        <Select label={t("Gender", "性别")} name="gender" defaultValue={d.gender ?? ""} options={[["Male", t("Male", "男")], ["Female", t("Female", "女")]]} />
        <Select label={t("T-shirt size", "T恤尺码")} name="tShirtSize" defaultValue={sizes.includes(d.tShirtSize) ? d.tShirtSize : ""} options={sizes.map((s) => [s, s])} />
      </Section>
      <Section title={t("Professional details", "职业资料")}>
        <Field label={t("Company", "所属公司")} name="companyName" defaultValue={d.companyName} />
        <Field label={t("Designation", "职级 / 职务")} name="designation" defaultValue={d.designation} />
        <Field label={t("Passport / ID number", "护照 / 身份证号码")} name="passportNo" defaultValue={d.passportNo} />
        <Field label={t("Total income last year", "上一年度总收入")} name="pastYearIncome" type="number" min="0" step="0.01" defaultValue={d.pastYearIncome} />
        {file("portrait", t("Portrait photo", "半身照"), "image/jpeg,image/png", hasPortrait, t("JPG or PNG, up to 5 MB.", "JPG 或 PNG，最大 5 MB。"))}
        {file("incomeSlip", t("Proof of income", "收入证明"), "image/jpeg,image/png,application/pdf", hasSlip, t("JPG, PNG or PDF, up to 10 MB.", "JPG、PNG 或 PDF，最大 10 MB。"))}
      </Section>
      <Section title={t("Billing", "账单资料")}>
        <Field label={t("Billing name", "账单姓名")} name="billingName" defaultValue={d.billingName} />
        <Field label={t("Billing email", "账单邮箱")} name="billingEmail" type="email" defaultValue={d.billingEmail} />
        <Field label={t("Billing phone", "账单电话")} name="billingPhone" type="tel" defaultValue={d.billingPhone} />
        <Field label={t("Billing company", "账单公司")} name="billingCompany" required={false} defaultValue={d.billingCompany} />
        <Select label={t("Billing country / region", "账单国家 / 地区")} name="billingCountry" value={known(country)} onChange={(e) => setCountry(e.target.value)} options={countryOptions} />
        <Field label={t("Billing address", "账单地址")} name="billingAddress" defaultValue={d.billingAddress} />
      </Section>
      <PaymentChoice lang={lang} pricing={{ currency, unit: price, taxPercent, offlineCountries }} quantity={1} country={country} method={method} onMethod={setMethod} />
      {state.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      <button disabled={pending} className={buttonClass}>{pending ? t("Please wait…", "请稍候…") : t("Submit application", "提交申请")}</button>
    </form>
  );
}
