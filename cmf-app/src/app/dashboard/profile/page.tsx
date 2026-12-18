import Link from "next/link";
import DashboardShell from "@/components/dashboard-shell";
import { fmtDate, tr } from "@/lib/lang";
import { memberPage, profileEditWindow } from "@/lib/member-area";
import { tShirtSizes } from "@/lib/settings";
import ProfileForm from "./profile-form";

export const dynamic = "force-dynamic";

export default async function Profile({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { user, member, lang } = await memberPage(searchParams);
  const t = tr(lang);
  const window = await profileEditWindow();
  const date = (s: string) => fmtDate(new Date(`${s}T00:00:00Z`), lang);
  return (
    <DashboardShell lang={lang} path="/dashboard/profile">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
        <h1 className="text-2xl font-bold">{t("My profile", "我的资料")}</h1>
        <Link href="/dashboard/password" className="text-sm underline">{t("Change password", "修改密码")}</Link>
      </div>
      {!member ? (
        <p className="text-neutral-500">{t("This account has no member profile.", "此账户没有会员资料。")}</p>
      ) : (
        <>
          <p className={`mb-4 rounded-lg p-3 text-sm ${window.open ? "bg-neutral-100" : "bg-amber-50 text-amber-900"}`}>
            {window.open
              ? window.end
                ? `${t("You can edit your profile until", "资料可修改至")} ${date(window.end)}.`
                : t("Keep your details up to date.", "请保持资料为最新。")
              : t("Profile editing is closed. Contact your contact person to update your details.", "资料修改已关闭。如需更新，请联系负责人。")}
          </p>
          <ProfileForm
            lang={lang} editable={window.open} email={user.email} sizes={await tShirtSizes()} portraitId={member.portraitFileId}
            values={{
              firstName: member.firstName, lastName: member.lastName, chineseName: member.chineseName ?? "", phone: member.phone ?? "",
              country: member.country ?? "", companyName: member.companyName ?? "", designation: member.designation ?? "",
              pastYearIncome: member.pastYearIncome?.toString() ?? "", gender: member.gender ?? "", tShirtSize: member.tShirtSize ?? "",
            }}
          />
        </>
      )}
    </DashboardShell>
  );
}
