import { tr, type Lang } from "@/lib/lang";

export type Pricing = { currency: string; unit: number; taxPercent: number; offlineCountries: string[] };

/** Display only. The server recalculates every amount. */
export default function PaymentChoice({ lang, pricing, quantity, country, method, onMethod }: {
  lang: Lang; pricing: Pricing; quantity: number; country: string; method: string; onMethod: (m: string) => void;
}) {
  const t = tr(lang);
  const offlineOk = pricing.offlineCountries.includes(country);
  const chosen = offlineOk ? method : "hitpay";
  const subtotal = pricing.unit * quantity;
  const tax = chosen === "offline" ? 0 : Math.round(subtotal * pricing.taxPercent) / 100;
  const money = (n: number) => `${pricing.currency} ${n.toFixed(2)}`;
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-5 text-sm">
      {offlineOk && (
        <div className="mb-4 space-y-2">
          {[["hitpay", t("Pay online now", "立即在线支付")], ["offline", t("Alipay / WeChat Pay via our contact person", "通过负责人以支付宝 / 微信支付")]].map(([value, label]) => (
            <label key={value} className="flex items-center gap-2 font-medium">
              <input type="radio" name="paymentMethod" value={value} checked={chosen === value} onChange={() => onMethod(value)} />
              {label}
            </label>
          ))}
        </div>
      )}
      <dl className="space-y-1">
        <div className="flex justify-between"><dt>{t("Subtotal", "小计")}</dt><dd>{money(subtotal)}</dd></div>
        <div className="flex justify-between"><dt>{t("Admin fee", "手续费")} ({chosen === "offline" ? 0 : pricing.taxPercent}%)</dt><dd>{money(tax)}</dd></div>
        <div className="flex justify-between text-base font-bold"><dt>{t("Total", "合计")}</dt><dd>{money(subtotal + tax)}</dd></div>
      </dl>
    </div>
  );
}
