import Link from "next/link";
import PublicShell from "@/components/public-shell";
import { db } from "@/lib/db";
import { fmtDate, toLang, tr, withLang } from "@/lib/lang";

export const dynamic = "force-dynamic";

export default async function Events({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const lang = toLang((await searchParams).lang);
  const t = tr(lang);
  const events = await db.event.findMany({ where: { isHidden: false }, orderBy: { startsAt: "asc" } });
  return (
    <PublicShell lang={lang} path="/events">
      <h1 className="mb-6 text-2xl font-bold">{t("Events", "活动")}</h1>
      {events.length === 0 && <p className="text-neutral-500">{t("No events are open right now.", "目前没有开放的活动。")}</p>}
      <ul className="space-y-4">
        {events.map((e) => (
          <li key={e.id}>
            <Link href={withLang(`/events/${e.id}`, lang)} className="flex gap-4 rounded-xl border border-neutral-200 bg-white p-4 hover:border-[#E63946]">
              {e.photoFileId && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/files/${e.photoFileId}`} alt="" className="h-24 w-32 rounded-lg object-cover" />
              )}
              <div>
                <h2 className="font-semibold">{(lang === "zh" && e.titleZh) || e.title}</h2>
                <p className="text-sm text-neutral-500">{fmtDate(e.startsAt, lang)}</p>
                <p className="text-sm text-neutral-500">{(lang === "zh" && e.locationZh) || e.location}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </PublicShell>
  );
}
