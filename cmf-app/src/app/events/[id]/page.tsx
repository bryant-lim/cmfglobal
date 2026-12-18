import { notFound } from "next/navigation";
import PublicShell from "@/components/public-shell";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { currencyFor, fmtDate, toLang, tr } from "@/lib/lang";
import { adminTaxPercent, offlineCountries } from "@/lib/settings";
import TicketForm from "./ticket-form";

export const dynamic = "force-dynamic";

export default async function EventPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ lang?: string }> }) {
  const id = Number((await params).id);
  const lang = toLang((await searchParams).lang);
  const t = tr(lang);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const event = await db.event.findUnique({ where: { id }, include: { tiers: { orderBy: { sortOrder: "asc" } } } });
  if (!event || event.isHidden) notFound();

  const now = new Date();
  const currency = currencyFor(lang);
  const open = event.tiers
    .filter((x) => (!x.opensAt || x.opensAt <= now) && (!x.closesAt || x.closesAt > now))
    .map((x) => ({
      id: x.id, name: (lang === "zh" && x.nameZh) || x.name,
      price: Number(currency === "CNY" ? x.priceCny : x.priceUsd),
      closes: x.closesAt ? fmtDate(x.closesAt, lang) : null,
    }))
    .filter((x) => x.price > 0);

  const user = await getCurrentUser();
  const member = user ? await db.member.findUnique({ where: { userId: user.id } }) : null;
  const [taxPercent, countries] = await Promise.all([adminTaxPercent(), offlineCountries()]);

  return (
    <PublicShell lang={lang} path={`/events/${id}`}>
      <h1 className="text-2xl font-bold">{(lang === "zh" && event.titleZh) || event.title}</h1>
      <p className="mt-1 text-neutral-500">{fmtDate(event.startsAt, lang)} · {(lang === "zh" && event.locationZh) || event.location}</p>
      {event.description && <p className="mt-4 whitespace-pre-line text-sm leading-relaxed">{(lang === "zh" && event.descriptionZh) || event.description}</p>}
      <h2 className="mb-3 mt-8 text-lg font-bold">{t("Buy tickets", "购票")}</h2>
      {open.length === 0 ? (
        <p className="text-neutral-500">{t("Ticket sales are not open right now.", "目前未开放售票。")}</p>
      ) : (
        <TicketForm
          lang={lang} eventId={event.id} tiers={open} currency={currency} taxPercent={taxPercent} offlineCountries={countries}
          defaults={member ? {
            firstName: member.firstName, lastName: member.lastName, email: member.email, phone: member.phone ?? "",
            companyName: member.companyName ?? "", passportNo: member.passportNo ?? "",
            billingCountry: member.billingCountry ?? member.country ?? "", billingAddress: member.billingAddress ?? "",
          } : null}
        />
      )}
    </PublicShell>
  );
}
