import Link from "next/link";
import { notFound } from "next/navigation";
import PublicShell from "@/components/public-shell";
import { getCurrentUser } from "@/lib/auth";
import { applicationWindow } from "@/lib/awards";
import { db } from "@/lib/db";
import { currencyFor, toLang, tr, withLang } from "@/lib/lang";
import { adminTaxPercent, offlineCountries, tShirtSizes } from "@/lib/settings";
import ApplyForm from "./apply-form";

export const dynamic = "force-dynamic";

export default async function Apply({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ lang?: string }> }) {
  const id = Number((await params).id);
  const lang = toLang((await searchParams).lang);
  const t = tr(lang);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const award = await db.award.findUnique({ where: { id } });
  if (!award || !award.isPublished) notFound();

  const currency = currencyFor(lang);
  const price = Number(currency === "CNY" ? award.priceCny : award.priceUsd);
  const user = await getCurrentUser();
  const m = user ? await db.member.findUnique({ where: { userId: user.id } }) : null;
  const [taxPercent, countries, sizes] = await Promise.all([adminTaxPercent(), offlineCountries(), tShirtSizes()]);
  const path = `/awards/${id}/apply`;

  const defaults: Record<string, string> = {};
  for (const [k, v] of Object.entries(m ?? {})) if (typeof v === "string") defaults[k] = v;
  if (m?.pastYearIncome) defaults.pastYearIncome = m.pastYearIncome.toString();
  if (user) defaults.email = user.email;

  return (
    <PublicShell lang={lang} path={path}>
      <h1 className="text-2xl font-bold">{(lang === "zh" && award.nameZh) || award.name}</h1>
      <p className="mt-1 text-neutral-500">{currency} {price.toFixed(2)}</p>
      {award.description && <p className="mt-4 whitespace-pre-line text-sm leading-relaxed">{(lang === "zh" && award.descriptionZh) || award.description}</p>}
      {applicationWindow(award) !== "open" || price <= 0 ? (
        <p className="mt-6 text-neutral-500">{t("Applications are closed.", "暂未开放申请。")}</p>
      ) : (
        <>
          {!user && (
            <p className="mt-6 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              {t("Already a member or have an account? ", "已是会员或已有账户？")}
              <Link className="font-semibold underline" href={`/login?next=${encodeURIComponent(withLang(path, lang))}`}>{t("Sign in first", "请先登录")}</Link>
            </p>
          )}
          <div className="mt-6">
            <ApplyForm lang={lang} awardId={award.id} price={price} currency={currency} taxPercent={taxPercent} offlineCountries={countries}
              sizes={sizes} defaults={defaults} signedIn={!!user} hasPortrait={!!m?.portraitFileId} hasSlip={!!m?.incomeSlipFileId} />
          </div>
        </>
      )}
    </PublicShell>
  );
}
