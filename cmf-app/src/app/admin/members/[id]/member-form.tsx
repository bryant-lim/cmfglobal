"use client";

import { useState, useTransition } from "react";
import { updateMember } from "../actions";

export type MemberFormValues = {
  firstName: string; lastName: string; chineseName: string; email: string; phone: string; gender: string; tShirtSize: string;
  companyName: string; designation: string; passportNo: string; country: string; pastYearIncome: string;
  billingName: string; billingEmail: string; billingPhone: string; billingCompany: string; billingCountry: string; billingAddress: string;
  hideFromDirectory: boolean;
};

const FIELDS: { key: keyof MemberFormValues; label: string; type?: string; wide?: boolean; section: "Personal" | "Professional" | "Billing" }[] = [
  { key: "firstName", label: "First name", section: "Personal" },
  { key: "lastName", label: "Last name", section: "Personal" },
  { key: "chineseName", label: "Chinese name", section: "Personal" },
  { key: "email", label: "Email (also the login)", type: "email", section: "Personal" },
  { key: "phone", label: "Phone", section: "Personal" },
  { key: "gender", label: "Gender", section: "Personal" },
  { key: "tShirtSize", label: "T-shirt size", section: "Personal" },
  { key: "country", label: "Country", section: "Personal" },
  { key: "companyName", label: "Company", section: "Professional" },
  { key: "designation", label: "Designation", section: "Professional" },
  { key: "passportNo", label: "Passport no.", section: "Professional" },
  { key: "pastYearIncome", label: "Past-year income", type: "number", section: "Professional" },
  { key: "billingName", label: "Billing name", section: "Billing" },
  { key: "billingEmail", label: "Billing email", type: "email", section: "Billing" },
  { key: "billingPhone", label: "Billing phone", section: "Billing" },
  { key: "billingCompany", label: "Billing company", section: "Billing" },
  { key: "billingCountry", label: "Billing country", section: "Billing" },
  { key: "billingAddress", label: "Billing address", wide: true, section: "Billing" },
];

export default function MemberForm({ memberId, initial, tShirtSizes }: { memberId: number; initial: MemberFormValues; tShirtSizes: string[] }) {
  const [v, setV] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const dirty = JSON.stringify(v) !== JSON.stringify(initial);
  const input = "mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm";

  const save = () =>
    start(async () => {
      const r = await updateMember(memberId, v);
      setMsg({ ok: r.ok, text: r.ok ? r.message : r.error });
    });

  return (
    <div className="space-y-5 rounded-xl border border-neutral-200 bg-white p-5">
      {(["Personal", "Professional", "Billing"] as const).map((section) => (
        <fieldset key={section}>
          <legend className="mb-2 text-sm font-semibold text-neutral-900">{section}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {FIELDS.filter((f) => f.section === section).map((f) => (
              <label key={f.key} className={`block text-xs font-medium text-neutral-600 ${f.wide ? "sm:col-span-2" : ""}`}>
                {f.label}
                {f.key === "gender" ? (
                  <select className={input} value={v.gender} onChange={(e) => setV({ ...v, gender: e.target.value })}>
                    <option value="">—</option><option>Male</option><option>Female</option>
                  </select>
                ) : f.key === "tShirtSize" ? (
                  <select className={input} value={v.tShirtSize} onChange={(e) => setV({ ...v, tShirtSize: e.target.value })}>
                    <option value="">—</option>
                    {[...new Set([...tShirtSizes, ...(v.tShirtSize ? [v.tShirtSize] : [])])].map((s) => <option key={s}>{s}</option>)}
                  </select>
                ) : f.wide ? (
                  <textarea className={input} rows={2} value={v[f.key] as string} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />
                ) : (
                  <input className={input} type={f.type ?? "text"} value={v[f.key] as string} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />
                )}
              </label>
            ))}
          </div>
        </fieldset>
      ))}

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={v.hideFromDirectory} onChange={(e) => setV({ ...v, hideFromDirectory: e.target.checked })} />
        Hide from the public Honorary Members directory
      </label>

      <div className="flex items-center gap-3">
        <button disabled={!dirty || pending} onClick={save} className="rounded-lg bg-neutral-900 px-5 py-2 text-sm font-semibold text-white hover:bg-[#E63946] disabled:opacity-40">
          {pending ? "Saving…" : "Save changes"}
        </button>
        {dirty && !pending && <button onClick={() => { setV(initial); setMsg(null); }} className="text-sm text-neutral-500 underline">Discard</button>}
        {msg && <span role="status" className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-700"}`}>{msg.text}</span>}
      </div>
    </div>
  );
}
