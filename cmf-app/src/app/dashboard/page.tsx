import Link from "next/link";
import DashboardShell from "@/components/dashboard-shell";
import { applicationWindow } from "@/lib/awards";
import { db } from "@/lib/db";
import { fmtDate, tr, withLang } from "@/lib/lang";
import { memberPage, todayLocal } from "@/lib/member-area";

export const dynamic = "force-dynamic";

export default async function Memberships({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { user, member, lang } = await memberPage(searchParams);
  const t = tr(lang);
  const memberships = member
    ? await db.membership.findMany({ where: { memberId: member.id }, include: { award: true }, orderBy: [{ year: "desc" }, { id: "desc" }] })
    : [];

  const today = todayLocal();
  const soon = todayLocal(30);
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const rows = memberships.map((m) => ({
    ...m,
    state: m.status === "active" && m.validUntil && day(m.validUntil) < today ? ("expired" as const) : m.status,
    // Offer renewal in the last 30 days.
    endingSoon: m.status === "active" && !!m.validUntil && day(m.validUntil) >= today && day(m.validUntil) <= soon,
  }));
  const current = rows.filter((m) => m.state !== "expired");
  const past = rows.filter((m) => m.state === "expired");
  const label = { active: t("Active", "有效"), pending_approval: t("Awaiting approval", "审核中"), rejected: t("Not approved", "未通过"), expired: t("Expired", "已过期") };
  const tone = { active: "bg-green-50 text-green-700", pending_approval: "bg-amber-50 text-amber-800", rejected: "bg-red-50 text-red-700", expired: "bg-neutral-100 text-neutral-500" };
  const name = (m: (typeof rows)[number]) => (lang === "zh" && m.award.nameZh) || m.award.name;
  const renew = (m: (typeof rows)[number]) =>
    m.award.isPublished && applicationWindow(m.award) === "open" ? withLang(`/awards/${m.awardId}/apply`, lang) : null;

  return (
    <DashboardShell lang={lang} path="/dashboard">
      <h1 className="text-2xl font-bold">{t("Welcome", "欢迎")}{member ? `, ${member.firstName}` : ""}</h1>
      {!member && <p className="mt-2 text-sm text-neutral-500">{t("This account has no member profile.", "此账户没有会员资料。")} ({user.email})</p>}

      <div className="mt-5 space-y-4">
        {member && current.length === 0 && (
          <p className="rounded-xl border border-dashed border-neutral-300 p-6 text-center text-neutral-500">
            {t("No current membership.", "目前没有有效的会员资格。")}{" "}
            <Link className="underline" href={withLang("/awards", lang)}>{t("See awards", "查看奖项")}</Link>
          </p>
        )}
        {member && current.map((m) => (
          <article key={m.id} className="flex gap-4 rounded-xl border border-neutral-200 bg-white p-5">
            {member.portraitFileId && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/files/${member.portraitFileId}`} alt="" className="h-28 w-20 rounded-lg object-cover" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-bold text-[#E63946]">{name(m)}</h2>
                <span className={`rounded px-2 py-0.5 text-xs font-semibold ${tone[m.state]}`}>{label[m.state]}</span>
              </div>
              <p className="mt-1 text-lg font-bold">{member.firstName} {member.lastName} {member.chineseName}</p>
              <p className="font-mono text-sm">{member.memberNo ?? t("Member number issued on approval", "审核通过后发放会员编号")}</p>
              {m.validFrom && m.validUntil && (
                <p className="text-sm text-neutral-500">{fmtDate(m.validFrom, lang)} – {fmtDate(m.validUntil, lang)}</p>
              )}
              {m.state === "rejected" && m.rejectReason && <p className="mt-1 text-sm text-red-700">{m.rejectReason}</p>}
              {m.endingSoon && renew(m) && <Link href={renew(m)!} className="mt-2 inline-block text-sm font-semibold underline">{t("Renew now", "立即续期")}</Link>}
            </div>
          </article>
        ))}
      </div>

      {past.length > 0 && (
        <details className="mt-8">
          <summary className="cursor-pointer text-sm font-semibold text-neutral-600">{t("Expired memberships", "已过期的会员资格")} ({past.length})</summary>
          <ul className="mt-3 divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-white">
            {past.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                <span>{m.year} · {name(m)}</span>
                <span className="text-neutral-500">{m.validUntil ? `${t("Expired", "过期于")} ${fmtDate(m.validUntil, lang)}` : label.expired}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </DashboardShell>
  );
}
