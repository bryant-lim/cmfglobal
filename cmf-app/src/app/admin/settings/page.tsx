import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { adminRecipients, adminTaxPercent, offlineCountries, picContacts, tShirtSizes } from "@/lib/settings";
import SettingsForm from "./settings-form";

export const dynamic = "force-dynamic";

export default async function Settings() {
  await requireAdmin();
  const [tax, emails, contacts, sizes, countries, dates, history] = await Promise.all([
    adminTaxPercent(), adminRecipients(), picContacts(), tShirtSizes(), offlineCountries(),
    db.setting.findMany({ where: { key: { in: ["profileEditStart", "profileEditEnd"] } } }),
    db.auditLog.findMany({ where: { entity: "Setting" }, orderBy: { id: "desc" }, take: 20, include: { actor: { select: { email: true } } } }),
  ]);
  const date = (key: string) => (dates.find((d) => d.key === key)?.value as string | null) ?? "";
  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold">Settings</h1>
      <SettingsForm
        values={{
          adminTaxPercent: String(tax), profileEditStart: date("profileEditStart"), profileEditEnd: date("profileEditEnd"),
          orderNotificationEmails: emails.join("\n"), tShirtSizes: sizes.join(", "), offlinePaymentCountries: countries.join("\n"),
        }}
        contacts={contacts}
      />
      <section className="rounded-xl border border-neutral-200 bg-white p-5">
        <h2 className="mb-2 font-semibold">Recent changes</h2>
        {history.length === 0 ? <p className="text-sm text-neutral-500">None yet.</p> : (
          <ul className="space-y-2 text-xs">
            {history.map((h) => (
              <li key={h.id} className="border-l-2 border-neutral-200 pl-3">
                <div className="text-neutral-400">{h.createdAt.toLocaleString("en-GB")} · {h.actor?.email ?? "system"}</div>
                <div className="break-words"><b>{h.field}</b>: <span className="text-neutral-500">{h.oldValue ?? "—"}</span> → {h.newValue ?? "—"}</div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
