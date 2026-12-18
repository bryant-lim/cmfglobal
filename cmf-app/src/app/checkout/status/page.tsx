import Link from "next/link";
import PublicShell from "@/components/public-shell";
import { db } from "@/lib/db";
import { toLang, tr, withLang } from "@/lib/lang";
import { confirmPayment } from "@/lib/payments";
import { rateLimit } from "@/lib/rate-limit";
import { picContacts } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** Shows no personal data: anyone holding the reference can open it. */
export default async function Status({ searchParams }: { searchParams: Promise<{ ref?: string | string[]; lang?: string }> }) {
  const sp = await searchParams;
  const lang = toLang(sp.lang);
  const t = tr(lang);
  const ref = typeof sp.ref === "string" ? sp.ref : "";
  const select = { id: true, refNo: true, type: true, status: true, paymentMethod: true, total: true, currency: true } as const;
  let order = ref ? await db.order.findUnique({ where: { refNo: ref }, select }) : null;

  // Back from HitPay: ask HitPay directly instead of trusting anything in the URL.
  if (order?.status === "pending" && order.paymentMethod === "hitpay" && rateLimit(`status:${order.id}`, 10, 10 * 60_000).ok) {
    try {
      if ((await confirmPayment(order.id, "return")) === "paid") order = await db.order.findUnique({ where: { refNo: ref }, select });
    } catch (e) {
      console.error("[status]", e instanceof Error ? e.message : e);
    }
  }
  const contacts = order?.paymentMethod === "offline" && order.status === "pending" ? await picContacts() : [];
  const path = `/checkout/status?ref=${encodeURIComponent(ref)}`;

  return (
    <PublicShell lang={lang} path={path}>
      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        {!order ? (
          <p>{t("We couldn't find that order.", "未找到该订单。")}</p>
        ) : (
          <>
            <h1 className="text-xl font-bold">
              {order.status === "paid" ? t("Payment received", "付款成功")
                : order.status !== "pending" ? t("This order is closed", "订单已关闭")
                : order.paymentMethod === "offline" ? t("Order received, awaiting your payment", "订单已收到，等待付款")
                : t("Payment not confirmed yet", "尚未确认付款")}
            </h1>
            <p className="mt-2 text-sm">{t("Order reference", "订单编号")}: <b className="font-mono">{order.refNo}</b></p>
            <p className="text-sm">{order.currency} {order.total.toFixed(2)}</p>
            {order.status === "paid" && (
              <p className="mt-3 text-sm">{order.type === "ticket" ? t("Your tickets are on their way by email.", "门票将通过电子邮件发送。") : t("We've emailed your receipt.", "收据已发送至您的邮箱。")}</p>
            )}
            {order.status === "pending" && order.paymentMethod === "hitpay" && (
              <p className="mt-3 text-sm">
                {t("If you've just paid, wait a moment and ", "如您刚完成付款，请稍候并")}
                <a className="underline" href={withLang(path, lang)}>{t("check again", "再次查询")}</a>
                {t(". We'll email you once it's confirmed.", "。确认后我们会发邮件通知您。")}
              </p>
            )}
            {contacts.length > 0 && (
              <div className="mt-4 rounded-lg bg-amber-50 p-4 text-sm">
                <p className="font-semibold">{t("Contact one of these people to pay by Alipay or WeChat Pay, and quote your order reference:", "请联系以下负责人以支付宝或微信支付，并注明订单编号：")}</p>
                <ul className="mt-2 space-y-1">{contacts.map((c) => <li key={c.email}>{c.name}: {c.phone} · {c.email}</li>)}</ul>
              </div>
            )}
          </>
        )}
        <Link href={withLang("/events", lang)} className="mt-5 inline-block text-sm underline">{t("Back to events", "返回活动")}</Link>
      </div>
    </PublicShell>
  );
}
