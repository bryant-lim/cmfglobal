import Link from "next/link";
import { logout } from "@/app/logout";
import { tr, withLang, type Lang } from "@/lib/lang";

export default function DashboardShell({ lang, path, children }: { lang: Lang; path: string; children: React.ReactNode }) {
  const t = tr(lang);
  const nav = [
    ["/dashboard", t("Memberships", "会员资格")],
    ["/dashboard/profile", t("Profile", "个人资料")],
    ["/dashboard/tickets", t("Tickets", "门票")],
    ["/dashboard/orders", t("Orders", "订单")],
  ];
  const other: Lang = lang === "en" ? "zh" : "en";
  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900" lang={lang}>
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-sm font-medium">
          <Link href={withLang("/events", lang)} className="mr-auto text-lg font-bold">CMF Global<span className="text-[#E63946]">.</span></Link>
          <Link href={withLang("/events", lang)}>{t("Events", "活动")}</Link>
          <Link href={withLang("/awards", lang)}>{t("Awards", "奖项")}</Link>
          <Link href={withLang(path, other)} className="rounded border border-neutral-300 px-2 py-0.5">{other === "zh" ? "中文" : "EN"}</Link>
          <form action={logout}><button className="underline">{t("Sign out", "退出")}</button></form>
        </div>
        <nav className="mx-auto flex max-w-3xl gap-1 overflow-x-auto px-4 pb-2 text-sm">
          {nav.map(([href, label]) => (
            <Link key={href} href={withLang(href, lang)} aria-current={href === path ? "page" : undefined}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 font-medium ${href === path ? "bg-neutral-900 text-white" : "text-neutral-600 hover:bg-neutral-100"}`}>
              {label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6">{children}</main>
    </div>
  );
}
