'use client';

import { useSearchParams } from 'next/navigation';
import { useLocale } from 'next-intl';
import Link from 'next/link';
import { CheckCircle2, Mail, Phone, ArrowLeft, Copy, Check } from 'lucide-react';
import { useState } from 'react';

export default function PaymentSubmittedPage() {
  const searchParams = useSearchParams();
  const locale = useLocale();
  const refNo = searchParams.get('ref') || '';
  const [copied, setCopied] = useState(false);

  const isCn = locale === 'cn';

  const handleCopy = () => {
    if (!refNo) return;
    navigator.clipboard.writeText(refNo);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center py-16 px-4 sm:px-6 lg:px-8">
      <div className="max-w-xl w-full space-y-8 bg-white p-8 sm:p-10 rounded-3xl shadow-xl border border-gray-100 text-center animate-in fade-in zoom-in-95 duration-300">
        
        {/* Status Icon */}
        <div className="mx-auto w-16 h-16 rounded-full bg-red-50 flex items-center justify-center text-[#E63946]">
          <CheckCircle2 className="w-10 h-10" />
        </div>

        {/* Title & Subtitle */}
        <div className="space-y-3">
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
            {isCn ? '订单已成功提交' : 'Order Submitted'}
          </h1>
          <p className="text-sm font-medium text-gray-600 leading-relaxed max-w-md mx-auto">
            {isCn
              ? '您的订单已提交，请联系 CMF 负责人以安排线下支付（支付宝 / 微信支付）。'
              : 'Your purchase has been submitted. Please contact CMF Person-In-Charge for the payment arrangement (Alipay / WeChat Pay).'}
          </p>
        </div>

        {/* Order Reference Card */}
        {refNo && (
          <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200 flex items-center justify-between">
            <div className="text-left">
              <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 block">
                {isCn ? '订单参考编号' : 'Order Reference'}
              </span>
              <span className="text-base font-black text-gray-900 font-mono tracking-wide">{refNo}</span>
            </div>
            <button
              onClick={handleCopy}
              className="p-2.5 rounded-xl hover:bg-white text-gray-500 hover:text-[#E63946] transition-all border border-transparent hover:border-gray-200 flex items-center gap-1.5 text-xs font-bold"
              title="Copy Reference"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? (isCn ? '已复制' : 'Copied') : (isCn ? '复制' : 'Copy')}</span>
            </button>
          </div>
        )}

        {/* Contact Persons */}
        <div className="space-y-4 pt-2">
          <h2 className="text-xs font-black uppercase tracking-widest text-gray-400 text-left">
            {isCn ? 'CMF 负责人联系方式' : 'CMF Persons-In-Charge'}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-left">
            {/* Rita */}
            <div className="p-4 rounded-2xl border border-gray-200 bg-white hover:border-red-200 hover:shadow-sm transition-all space-y-2">
              <span className="text-xs font-black text-gray-900 uppercase tracking-wider block">Rita</span>
              <div className="space-y-1.5 text-xs text-gray-600">
                <a
                  href="mailto:514766848@qq.com"
                  className="flex items-center gap-2 hover:text-[#E63946] transition-colors break-all"
                >
                  <Mail className="w-3.5 h-3.5 shrink-0 text-gray-400" />
                  <span>514766848@qq.com</span>
                </a>
                <a
                  href="tel:+8618311461741"
                  className="flex items-center gap-2 hover:text-[#E63946] transition-colors"
                >
                  <Phone className="w-3.5 h-3.5 shrink-0 text-gray-400" />
                  <span>+86 18311461741</span>
                </a>
              </div>
            </div>

            {/* Grace */}
            <div className="p-4 rounded-2xl border border-gray-200 bg-white hover:border-red-200 hover:shadow-sm transition-all space-y-2">
              <span className="text-xs font-black text-gray-900 uppercase tracking-wider block">Grace</span>
              <div className="space-y-1.5 text-xs text-gray-600">
                <a
                  href="mailto:cmf.internationalmarketing@gmail.com"
                  className="flex items-center gap-2 hover:text-[#E63946] transition-colors break-all"
                >
                  <Mail className="w-3.5 h-3.5 shrink-0 text-gray-400" />
                  <span>cmf.internationalmarketing@gmail.com</span>
                </a>
                <a
                  href="tel:+60129777148"
                  className="flex items-center gap-2 hover:text-[#E63946] transition-colors"
                >
                  <Phone className="w-3.5 h-3.5 shrink-0 text-gray-400" />
                  <span>+6012-9777148</span>
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Back Link */}
        <div className="pt-4 border-t border-gray-100">
          <Link
            href={`/${locale}`}
            className="inline-flex items-center justify-center gap-2 w-full py-3.5 px-6 rounded-xl bg-gray-900 hover:bg-[#E63946] text-white font-bold text-xs uppercase tracking-widest transition-all shadow-md"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{isCn ? '返回首页' : 'Return to Home'}</span>
          </Link>
        </div>

      </div>
    </div>
  );
}
