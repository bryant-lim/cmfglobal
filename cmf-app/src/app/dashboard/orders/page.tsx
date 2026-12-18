import Link from "next/link";
import DashboardShell from "@/components/dashboard-shell";
import { db } from "@/lib/db";
import { fmtDate, tr, withLang } from "@/lib/lang";
import { memberPage, ownOrders } from "@/lib/member-area";

export const dynamic = "force-dynamic";

export default async function Orders({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { user, lang } = await memberPage(searchParams);
  const t = tr(lang);
  const orders = await db.order.findMany({ where: ownOrders(user), include: { award: true, event: true }, orderBy: { createdAt: "desc" } });
  const status = { paid: t("Paid", "已付款"), pending: t("Awaiting payment", "待付款"), cancelled: t("Cancelled", "已取消"), refunded: t("Refunded", "已退款") };
  return (
    <DashboardShell lang={lang} path="/dashboard/orders">
      <h1 className="mb-5 text-2xl font-bold">{t("My orders", "我的订单")}</h1>
      {orders.length === 0 ? (
        <p className="text-neutral-500">{t("No orders yet.", "暂无订单。")}</p>
      ) : (
        <ul className="space-y-3">
          {orders.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white p-4 text-sm">
              <div>
                <h2 className="font-semibold">
                  {o.type === "ticket" ? (lang === "zh" && o.event?.titleZh) || o.event?.title : (lang === "zh" && o.award?.nameZh) || o.award?.name}
                </h2>
                <p className="font-mono text-xs text-neutral-500">{o.refNo}</p>
                <p className="text-neutral-500">{fmtDate(o.createdAt, lang)} · {o.currency} {o.total.toFixed(2)} · {status[o.status]}</p>
              </div>
              {o.status === "paid" && (
                <a href={`/orders/${o.id}/invoice`} target="_blank" className="rounded-lg border border-neutral-300 px-3 py-1.5 font-semibold hover:bg-neutral-50">{t("Invoice PDF", "发票 PDF")}</a>
              )}
              {o.status === "pending" && o.paymentMethod === "offline" && (
                <Link href={withLang(`/checkout/status?ref=${o.refNo}`, lang)} className="underline">{t("How to pay", "付款方式")}</Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </DashboardShell>
  );
}
