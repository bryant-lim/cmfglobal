"use client";

import { startTransition, useActionState, useState } from "react";
import { buttonClass } from "@/components/auth-card";
import { countryOptions, Field, Section, Select } from "@/components/fields";
import PaymentChoice from "@/components/payment-choice";
import { tr, type Lang } from "@/lib/lang";
import { buyTickets, type CheckoutState } from "./actions";

type Tier = { id: number; name: string; price: number; closes: string | null };
type Defaults = { firstName: string; lastName: string; email: string; phone: string; companyName: string; passportNo: string; billingCountry: string; billingAddress: string };

export default function TicketForm({ lang, eventId, tiers, currency, taxPercent, offlineCountries, defaults }: {
  lang: Lang; eventId: number; tiers: Tier[]; currency: string; taxPercent: number; offlineCountries: string[]; defaults: Defaults | null;
}) {
  const t = tr(lang);
  const [state, action, pending] = useActionState<CheckoutState, FormData>(buyTickets, {});
  const [tierId, setTierId] = useState(tiers[0].id);
  const [quantity, setQuantity] = useState(1);
  const [country, setCountry] = useState(defaults?.billingCountry ?? "");
  const [method, setMethod] = useState("hitpay");
  const tier = tiers.find((x) => x.id === tierId) ?? tiers[0];
  const phoneHint = t("+60123456789", "+8613800000000");

  return (
    // onSubmit rather than action=: React would otherwise clear the form after an error.
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => action(data)); }}>
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="lang" value={lang} />
      <Section title={t("Ticket", "门票")}>
        <Select label={t("Ticket type", "票种")} name="tierId" value={tierId} onChange={(e) => setTierId(Number(e.target.value))}
          options={tiers.map((x) => [String(x.id), `${x.name}: ${currency} ${x.price.toFixed(2)}${x.closes ? ` (${t("until", "截至")} ${x.closes})` : ""}`])} />
        <Select label={t("Quantity", "数量")} name="quantity" value={quantity} onChange={(e) => setQuantity(Number(e.target.value) || 1)}
          options={Array.from({ length: 10 }, (_, i) => [String(i + 1), String(i + 1)])} />
      </Section>

      <Section title={t("Buyer and billing", "购买人与账单")}>
        <Field label={t("First name", "名")} name="firstName" defaultValue={defaults?.firstName} />
        <Field label={t("Last name", "姓")} name="lastName" defaultValue={defaults?.lastName} />
        <Field label={t("Email", "电子邮箱")} name="email" type="email" defaultValue={defaults?.email} />
        <Field label={t("Phone", "联系电话")} name="phone" type="tel" placeholder={phoneHint} defaultValue={defaults?.phone} />
        <Field label={t("Company", "公司")} name="companyName" required={false} defaultValue={defaults?.companyName} />
        <Select label={t("Billing country / region", "账单国家 / 地区")} name="billingCountry" value={country} onChange={(e) => setCountry(e.target.value)} options={countryOptions} />
        <Field label={t("Billing address", "账单地址")} name="billingAddress" className="sm:col-span-2" defaultValue={defaults?.billingAddress} />
      </Section>

      {Array.from({ length: quantity }, (_, i) => (
        <Section key={i} title={`${t("Attendee", "参会者")} ${i + 1}`}>
          <Select label={t("Salutation", "称谓")} name={`a${i}.salutation`} options={[["Mr", "Mr"], ["Ms", "Ms"], ["Mrs", "Mrs"], ["Dr", "Dr"]]} />
          <Select label={t("Gender", "性别")} name={`a${i}.gender`} options={[["Male", t("Male", "男")], ["Female", t("Female", "女")]]} />
          <Field label={t("First name", "名")} name={`a${i}.firstName`} defaultValue={i === 0 ? defaults?.firstName : ""} />
          <Field label={t("Last name", "姓")} name={`a${i}.lastName`} defaultValue={i === 0 ? defaults?.lastName : ""} />
          <Field label={t("Email", "电子邮箱")} name={`a${i}.email`} type="email" defaultValue={i === 0 ? defaults?.email : ""} />
          <Field label={t("Phone", "联系电话")} name={`a${i}.phone`} type="tel" placeholder={phoneHint} defaultValue={i === 0 ? defaults?.phone : ""} />
          <Field label={t("Passport / ID number", "护照 / 身份证号码")} name={`a${i}.passportNo`} defaultValue={i === 0 ? defaults?.passportNo : ""} />
          <Field label={t("Company", "公司")} name={`a${i}.companyName`} defaultValue={i === 0 ? defaults?.companyName : ""} />
        </Section>
      ))}

      <PaymentChoice lang={lang} pricing={{ currency, unit: tier.price, taxPercent, offlineCountries }} quantity={quantity} country={country} method={method} onMethod={setMethod} />
      {state.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      <button disabled={pending} className={buttonClass}>{pending ? t("Please wait…", "请稍候…") : t("Place order", "提交订单")}</button>
    </form>
  );
}
