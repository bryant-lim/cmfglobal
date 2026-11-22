'use client';

import { X, Check, ArrowRight, Lock } from 'lucide-react';
import { getFullImageUrl } from '@/lib/api';
import Link from 'next/link';

interface MembershipDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  plan: any;
  locale: string;
}

export default function MembershipDrawer({ isOpen, onClose, plan, locale }: MembershipDrawerProps) {
  if (!plan) return null;

  const isCn = locale === 'cn';

  // Check if current date is outside application window
  const isApplicationClosed = (() => {
    const now = new Date();
    if (plan.dateFrom && new Date(plan.dateFrom) > now) return true;
    if (plan.dateTo) {
      const end = new Date(plan.dateTo);
      end.setHours(23, 59, 59, 999);
      if (now > end) return true;
    }
    return false;
  })();

  return (
    <>
      {/* Backdrop */}
      <div 
        className={`fixed inset-0 bg-black/40 backdrop-blur-sm z-[100] transition-opacity duration-500 ${
          isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onClose}
      />

      {/* Drawer */}
      <div 
        className={`fixed top-0 right-0 h-full w-full lg:w-[500px] bg-white z-[101] shadow-2xl transition-transform duration-500 ease-out transform ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        } flex flex-col`}
      >
        {/* Header */}
        <div className="p-8 border-b border-gray-100 flex items-start justify-between gap-4">
          <div className="flex items-start space-x-4">
             {plan.photo && (
               <div className="w-14 h-14 rounded-2xl overflow-hidden bg-gray-50 border border-gray-100 shrink-0">
                 <img src={getFullImageUrl(plan.photo.url) || ''} alt={plan.name} className="w-full h-full object-contain" />
               </div>
             )}
             <div>
               <h3 className="text-xl font-black text-gray-900 leading-tight">
                 {isCn ? (plan.nameZh || plan.name) : plan.name}
               </h3>
               <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mt-0.5">
                 {plan.category?.name || 'General Membership'}
               </span>

               {/* Criteria Highlights */}
               {(plan.minTotalIncome || plan.minFyc || plan.totalReceivedAwards) && (
                 <div className="mt-3 pt-2 border-t border-gray-100 space-y-1 text-xs font-semibold">
                   {plan.minTotalIncome && (
                     <div className="text-[#E63946] font-bold">
                       {isCn ? `最低总收入：USD ${plan.minTotalIncome}` : `Minimum USD ${plan.minTotalIncome} Total Income to apply`}
                     </div>
                   )}
                   {plan.minFyc && (
                     <div className="text-[#E63946] font-bold">
                       {isCn ? `最低首年佣金 (FYC)：USD ${plan.minFyc}` : `Minimum USD ${plan.minFyc} FYC to apply`}
                     </div>
                   )}
                   {plan.totalReceivedAwards && (
                     <div className="text-[#E63946] font-bold">
                       {isCn
                         ? `今年已有 ${plan.totalReceivedAwards} 位会员荣获此奖项`
                         : `${plan.totalReceivedAwards} members received ${plan.name} award this year`}
                     </div>
                   )}
                 </div>
               )}
             </div>
          </div>
          <button 
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-gray-50 flex items-center justify-center text-gray-400 hover:bg-gray-100 hover:text-gray-900 transition-all shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-8 lg:p-10 space-y-8">
            {/* Price Highlight */}
            <div className="p-6 bg-gray-50 rounded-2xl border border-gray-100">
               <div className="flex items-baseline space-x-2">
                  <span className="text-3xl font-black text-gray-900">
                    {isCn ? `CNY ${Number(plan.priceCny).toFixed(2)}` : `USD ${Number(plan.priceUsd).toFixed(2)}`}
                  </span>
                  <span className="text-[11px] font-bold text-gray-400 uppercase">/ YEAR</span>
               </div>
               <div className="text-xs font-bold text-[var(--color-cmf-red)] mt-1.5 uppercase">
                 {isCn ? `USD ${Number(plan.priceUsd).toFixed(2)}` : `CNY ${Number(plan.priceCny).toFixed(2)}`}
               </div>
            </div>

            {/* Description / About */}
            <div className="text-gray-600 leading-relaxed font-medium space-y-3 text-[13px]">
               {(isCn ? (plan.descriptionZh || plan.description) : plan.description)?.split('\n').map((para: string, i: number) => (
                 <p key={i}>{para}</p>
               )) || <p>Elevate your career with the prestigious {isCn ? (plan.nameZh || plan.name) : plan.name} through the CMF Global network.</p>}
            </div>

            {/* Core Benefits */}
            <div className="space-y-4">
               <h4 className="text-xs font-black uppercase tracking-wider text-gray-400">
                 {isCn ? '会员权益' : 'Benefits & Privileges'}
               </h4>
               <ul className="space-y-3">
                {(isCn ? (plan.featuresZh || plan.features) : plan.features)?.split('\n').map((feature: string) => (
                  <li key={feature} className="flex items-start">
                     <div className="w-5 h-5 rounded-full bg-green-50 flex items-center justify-center mr-3 mt-0.5 shrink-0">
                        <Check size={12} className="text-green-600" />
                     </div>
                     <span className="text-gray-700 font-medium text-[13px]">{feature}</span>
                  </li>
                ))}
               </ul>
            </div>

            {/* Gallery Images */}
            {plan.gallery && plan.gallery.length > 0 && (
              <div className="space-y-3 pt-4 border-t border-gray-100">
                <h4 className="text-xs font-black uppercase tracking-wider text-gray-400">
                  {isCn ? '荣誉图库' : 'Award Gallery'}
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  {plan.gallery.map((img: any, idx: number) => (
                    <div
                      key={img.id || idx}
                      className="aspect-video rounded-xl overflow-hidden bg-gray-100 border border-gray-100 shadow-sm group"
                    >
                      <img
                        src={getFullImageUrl(img.url) || ''}
                        alt={img.alternativeText || `Gallery image ${idx + 1}`}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
        </div>

        {/* Footer Action */}
        <div className="p-8 border-t border-gray-100 bg-gray-50/50">
           {isApplicationClosed ? (
             <button 
               disabled
               className="w-full py-4 rounded-xl font-black flex items-center justify-center bg-gray-200 text-gray-400 cursor-not-allowed uppercase tracking-widest text-xs gap-2"
             >
               <Lock size={14} />
               <span>{isCn ? '申请已截止' : 'Application Closed'}</span>
             </button>
           ) : (
             <Link 
                href={`/${locale}/membership/join?plan=${plan.documentId}`}
                className="w-full btn-primary py-4 rounded-xl font-black flex items-center justify-center shadow-xl shadow-red-100 uppercase tracking-widest text-xs gap-2"
             >
                <span>{isCn ? '立即申请' : 'Apply Now'}</span>
                <ArrowRight size={16} />
             </Link>
           )}
           <p className="text-[10px] text-center text-gray-400 mt-3 font-bold uppercase tracking-tight">
             Secure payment via HitPay & Offline Transfer
           </p>
        </div>
      </div>
    </>
  );
}
