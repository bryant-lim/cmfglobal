import Link from "next/link";
import DashboardShell from "@/components/dashboard-shell";
import { db } from "@/lib/db";
import { fmtDate, tr, withLang } from "@/lib/lang";
import { memberPage } from "@/lib/member-area";

export const dynamic = "force-dynamic";

export default async function Tickets({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { user, lang } = await memberPage(searchParams);
  const t = tr(lang);
  const tickets = await db.attendee.findMany({
    where: { order: { status: "paid" }, OR: [{ email: user.email }, { order: { userId: user.id } }, { order: { userId: null, buyerEmail: user.email } }] },
    include: { event: true, tier: true },
    orderBy: [{ event: { startsAt: "desc" } }, { id: "asc" }],
  });
  return (
    <DashboardShell lang={lang} path="/dashboard/tickets">
      <h1 className="mb-5 text-2xl font-bold">{t("My tickets", "我的门票")}</h1>
      {tickets.length === 0 ? (
        <p className="text-neutral-500">{t("No tickets yet.", "暂无门票。")} <Link className="underline" href={withLang("/events", lang)}>{t("See events", "查看活动")}</Link></p>
      ) : (
        <ul className="space-y-3">
          {tickets.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white p-4">
              <div>
                <h2 className="font-semibold">{(lang === "zh" && a.event.titleZh) || a.event.title}</h2>
                <p className="text-sm text-neutral-500">{fmtDate(a.event.startsAt, lang)} · {(lang === "zh" && a.event.locationZh) || a.event.location}</p>
                <p className="text-sm">{a.firstName} {a.lastName}{a.tier && ` · ${(lang === "zh" && a.tier.nameZh) || a.tier.name}`}</p>
                <p className="font-mono text-xs text-neutral-500">{a.referenceCode}</p>
              </div>
              <a href={`/tickets/${a.referenceCode}`} target="_blank" className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm font-semibold hover:bg-neutral-50">{t("Ticket PDF", "门票 PDF")}</a>
            </li>
          ))}
        </ul>
      )}
    </DashboardShell>
  );
}
