import Link from "next/link";
import PublicShell from "@/components/public-shell";
import { db } from "@/lib/db";
import { currencyFor, toLang, tr, withLang } from "@/lib/lang";
import { applicationWindow } from "@/lib/awards";

export const dynamic = "force-dynamic";

export default async function Awards({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const lang = toLang((await searchParams).lang);
  const t = tr(lang);
  const currency = currencyFor(lang);
  const awards = await db.award.findMany({ where: { isPublished: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }], include: { category: true } });
  return (
    <PublicShell lang={lang} path="/awards">
      <h1 className="mb-6 text-2xl font-bold">{t("Awards and membership", "奖项与会员")}</h1>
      <ul className="grid gap-4 sm:grid-cols-2">
        {awards.map((a) => {
          const open = applicationWindow(a) === "open";
          return (
            <li key={a.id} className="flex flex-col rounded-xl border border-neutral-200 bg-white p-4">
              <p className="text-xs text-neutral-500">{a.category?.name}</p>
              <h2 className="font-semibold">{(lang === "zh" && a.nameZh) || a.name}</h2>
              <p className="mb-3 mt-1 text-sm">{currency} {Number(currency === "CNY" ? a.priceCny : a.priceUsd).toFixed(2)}</p>
              {open ? (
                <Link href={withLang(`/awards/${a.id}/apply`, lang)} className="mt-auto rounded-lg bg-neutral-900 py-2 text-center text-sm font-semibold text-white hover:bg-[#E63946]">
                  {t("Apply or renew", "申请或续期")}
                </Link>
              ) : (
                <p className="mt-auto text-sm text-neutral-500">{t("Applications are closed", "暂未开放申请")}</p>
              )}
            </li>
          );
        })}
      </ul>
    </PublicShell>
  );
}
