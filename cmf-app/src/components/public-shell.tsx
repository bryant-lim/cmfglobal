import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { tr, withLang, type Lang } from "@/lib/lang";

export default async function PublicShell({ lang, path, children }: { lang: Lang; path: string; children: React.ReactNode }) {
  const t = tr(lang);
  const user = await getCurrentUser();
  const other: Lang = lang === "en" ? "zh" : "en";
  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900" lang={lang}>
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-sm font-medium">
          <Link href={withLang("/events", lang)} className="mr-auto text-lg font-bold">CMF Global<span className="text-[#E63946]">.</span></Link>
          <Link href={withLang("/events", lang)}>{t("Events", "活动")}</Link>
          <Link href={withLang("/awards", lang)}>{t("Awards", "奖项")}</Link>
          <Link href={user ? (user.role === "member" ? "/dashboard" : "/admin") : "/login"}>{user ? t("My account", "我的账户") : t("Sign in", "登录")}</Link>
          <Link href={withLang(path, other)} className="rounded border border-neutral-300 px-2 py-0.5">{other === "zh" ? "中文" : "EN"}</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8">{children}</main>
    </div>
  );
}
