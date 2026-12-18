"use client";

import { startTransition, useActionState } from "react";
import { buttonClass, inputClass, labelClass } from "@/components/auth-card";
import { countryOptions, Field, Section } from "@/components/fields";
import { tr, type Lang } from "@/lib/lang";
import { saveProfile, type ProfileState } from "./actions";

export default function ProfileForm({ lang, editable, email, sizes, portraitId, values: v }: {
  lang: Lang; editable: boolean; email: string; sizes: string[]; portraitId: number | null; values: Record<string, string>;
}) {
  const t = tr(lang);
  const [state, action, pending] = useActionState<ProfileState, FormData>(saveProfile, {});

  // A saved value that isn't in the list (imported data) stays selectable, so saving doesn't wipe it.
  const select = (name: string, label: string, options: [string, string][]) => (
    <label className={labelClass}>
      {label}
      <select name={name} defaultValue={v[name]} className={`${inputClass} bg-white disabled:bg-neutral-100`}>
        <option value="">—</option>
        {v[name] && !options.some(([o]) => o === v[name]) && <option value={v[name]}>{v[name]}</option>}
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>
  );

  return (
    <form onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => action(data)); }}>
      <input type="hidden" name="lang" value={lang} />
      <fieldset disabled={!editable} className="space-y-5">
        <Section title={t("Personal details", "个人资料")}>
          <Field label={t("First name", "名")} name="firstName" defaultValue={v.firstName} />
          <Field label={t("Last name", "姓")} name="lastName" defaultValue={v.lastName} />
          <Field label={t("Chinese name", "中文姓名")} name="chineseName" required={false} defaultValue={v.chineseName} />
          <label className={labelClass}>
            {t("Email (also your sign-in)", "电子邮箱（登录账号）")}
            <input value={email} readOnly className={`${inputClass} bg-neutral-100`} />
          </label>
          <Field label={t("Phone", "联系电话")} name="phone" type="tel" required={false} defaultValue={v.phone} />
          {select("country", t("Country / region", "国家 / 地区"), countryOptions)}
          {select("gender", t("Gender", "性别"), [["Male", t("Male", "男")], ["Female", t("Female", "女")]])}
          {select("tShirtSize", t("T-shirt size", "T恤尺码"), sizes.map((s) => [s, s]))}
        </Section>
        <Section title={t("Professional details", "职业资料")}>
          <Field label={t("Company", "所属公司")} name="companyName" required={false} defaultValue={v.companyName} />
          <Field label={t("Designation", "职级 / 职务")} name="designation" required={false} defaultValue={v.designation} />
          <Field label={t("Total income last year", "上一年度总收入")} name="pastYearIncome" type="number" min="0" step="0.01" required={false} defaultValue={v.pastYearIncome} />
          <div className="flex items-start gap-3">
            {portraitId && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/files/${portraitId}`} alt="" className="h-20 w-16 rounded object-cover" />
            )}
            <label className={labelClass}>
              {t("Portrait photo", "半身照")}
              <input type="file" name="portrait" accept="image/jpeg,image/png" className={`${inputClass} text-sm`} />
              <span className="mt-1 block text-xs font-normal text-neutral-500">{t("JPG or PNG, up to 5 MB.", "JPG 或 PNG，最大 5 MB。")}</span>
            </label>
          </div>
        </Section>
        {state.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
        {state.saved && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{state.saved}</p>}
        {editable && <button disabled={pending} className={buttonClass}>{pending ? t("Saving…", "保存中…") : t("Save changes", "保存")}</button>}
      </fieldset>
    </form>
  );
}
