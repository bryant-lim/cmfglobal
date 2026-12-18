"use client";

import { startTransition, useActionState } from "react";
import { buttonClass, inputClass, labelClass } from "@/components/auth-card";
import { saveSettings, type SettingsState } from "./actions";

type Contact = { name: string; phone: string; email: string };

const Card = ({ title, help, children }: { title: string; help: string; children: React.ReactNode }) => (
  <section className="rounded-xl border border-neutral-200 bg-white p-5">
    <h2 className="font-semibold">{title}</h2>
    <p className="mb-3 text-sm text-neutral-500">{help}</p>
    {children}
  </section>
);

export default function SettingsForm({ values: v, contacts }: { values: Record<string, string>; contacts: Contact[] }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveSettings, {});
  const rows = [...contacts, { name: "", phone: "", email: "" }, { name: "", phone: "", email: "" }];
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => action(data)); }}>
      <Card title="Profile editing" help="Members can edit their profile between these dates, both included. Leave both empty to always allow it.">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>From<input type="date" name="profileEditStart" defaultValue={v.profileEditStart} className={inputClass} /></label>
          <label className={labelClass}>Until<input type="date" name="profileEditEnd" defaultValue={v.profileEditEnd} className={inputClass} /></label>
        </div>
      </Card>

      <Card title="Admin tax" help="Added to online payments only. Offline payments have none. Existing orders are not changed.">
        <label className={labelClass}>Percent<input type="number" name="adminTaxPercent" min="0" max="30" step="0.01" required defaultValue={v.adminTaxPercent} className={`${inputClass} max-w-40`} /></label>
      </Card>

      <Card title="Order notification emails" help="Told about every new order and any payment problem. One address per line.">
        <textarea name="orderNotificationEmails" rows={4} required defaultValue={v.orderNotificationEmails} aria-label="Order notification emails" className={inputClass} />
      </Card>

      <Card title="Offline payment contacts" help="Shown and emailed to buyers who choose Alipay or WeChat Pay. To remove a contact, clear all three boxes.">
        <div className="space-y-2">
          {rows.map((c, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-3">
              <input name="contactName" defaultValue={c.name} placeholder="Name" aria-label={`Contact ${i + 1} name`} className={inputClass} />
              <input name="contactPhone" defaultValue={c.phone} placeholder="Phone" aria-label={`Contact ${i + 1} phone`} className={inputClass} />
              <input name="contactEmail" type="email" defaultValue={c.email} placeholder="Email" aria-label={`Contact ${i + 1} email`} className={inputClass} />
            </div>
          ))}
        </div>
      </Card>

      <Card title="Offline payment countries" help="Billing countries that may pay offline. One per line, spelled as in the checkout list. Empty turns offline payment off.">
        <textarea name="offlinePaymentCountries" rows={5} defaultValue={v.offlinePaymentCountries} aria-label="Offline payment countries" className={inputClass} />
      </Card>

      <Card title="T-shirt sizes" help="Offered on applications and profiles. Separate with commas.">
        <input name="tShirtSizes" required defaultValue={v.tShirtSizes} aria-label="T-shirt sizes" className={inputClass} />
      </Card>

      {state.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      {state.saved && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{state.saved}</p>}
      <button disabled={pending} className={buttonClass}>{pending ? "Saving…" : "Save settings"}</button>
    </form>
  );
}
