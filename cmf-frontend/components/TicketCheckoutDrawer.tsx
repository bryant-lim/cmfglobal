'use client';

import { useState, useEffect, useMemo } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { X, CreditCard, User, Loader2, QrCode } from 'lucide-react';
import { COUNTRIES } from '@/lib/country-data';
import SearchableSelect from '@/components/SearchableSelect';
import PhoneInputWithCountry from '@/components/PhoneInputWithCountry';

interface Attendee {
  salutation: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  companyName: string;
  passportNo: string;
  gender?: string;
}

interface TicketCheckoutDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  event: any;
  tier: any;
  quantity: number;
}

const GREATER_CHINA_NAMES = [
  'China',
  'Hong Kong, China',
  'Taiwan, China',
  'Macao, China',
  'Hong Kong',
  'Taiwan',
  'Macao',
  'Macau',
];

export default function TicketCheckoutDrawer({
  isOpen,
  onClose,
  event,
  tier,
  quantity,
}: TicketCheckoutDrawerProps) {
  const t = useTranslations('Forms');
  const locale = useLocale();
  const [loading, setLoading] = useState(false);
  const [taxPercentage, setTaxPercentage] = useState(0);
  const [userProfile, setUserProfile] = useState<any>(null);

  const [buyerInfo, setBuyerInfo] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    companyName: '',
    billingAddress: '',
    billingCountry: 'China',
  });

  const [paymentMethod, setPaymentMethod] = useState<'hitpay' | 'offline'>('hitpay');
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isCn = locale === 'cn';
  const currencyCode = isCn ? 'CNY' : 'USD';
  const unitPrice = isCn ? (tier?.priceCny || 0) : (tier?.priceUsd || 0);
  const subtotal = unitPrice * quantity;

  // Check if buyer country belongs to Greater China
  const isGreaterChina = useMemo(() => {
    return GREATER_CHINA_NAMES.some(
      (c) => c.toLowerCase() === buyerInfo.billingCountry?.trim().toLowerCase()
    );
  }, [buyerInfo.billingCountry]);

  // If country changes to non-Greater China while offline was selected, revert to hitpay
  useEffect(() => {
    if (!isGreaterChina && paymentMethod === 'offline') {
      setPaymentMethod('hitpay');
    }
  }, [isGreaterChina, paymentMethod]);

  // Tax rule: Exclude tax if offline payment is selected
  const taxAmount = paymentMethod === 'offline' ? 0 : (subtotal * taxPercentage) / 100;
  const total = subtotal + taxAmount;

  useEffect(() => {
    if (isOpen && quantity > 0) {
      // Initialize attendees based on quantity
      const initialAttendees: Attendee[] = Array.from({ length: quantity }).map(() => ({
        salutation: 'Mr',
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        companyName: '',
        passportNo: '',
        gender: 'Male',
      }));
      setAttendees(initialAttendees);

      // Fetch Tax
      const fetchTax = async () => {
        try {
          const res = await fetch(`${process.env.NEXT_PUBLIC_STRAPI_URL}/api/payment-setting`);
          const { data } = await res.json();
          if (data?.adminTaxPercentage) {
            setTaxPercentage(data.adminTaxPercentage);
          }
        } catch (e) {}
      };
      fetchTax();

      // Auto-populate buyer info & user profile if logged in
      const token = localStorage.getItem('cmf_token');
      if (token) {
        fetch(`${process.env.NEXT_PUBLIC_STRAPI_URL}/api/profiles/me`, {
          headers: { Authorization: `Bearer ${token}` },
        })
          .then((res) => res.json())
          .then((data) => {
            if (data?.data) {
              const p = data.data;
              setUserProfile(p);
              const bCountry = p.country || p.billingCountry || 'China';
              setBuyerInfo({
                firstName: p.firstName || '',
                lastName: p.lastName || '',
                email: p.email || '',
                phone: p.phone || '',
                companyName: p.companyName || '',
                billingAddress: p.billingAddress || '',
                billingCountry: bCountry,
              });

              // Pre-fill attendee 0 if available
              setAttendees((prev) => {
                if (prev.length === 0) return prev;
                const updated = [...prev];
                const sal = p.salutation || 'Mr';
                const autoGender =
                  sal === 'Mr' ? 'Male' : sal === 'Ms' || sal === 'Mrs' ? 'Female' : p.gender || 'Male';
                updated[0] = {
                  salutation: sal,
                  firstName: p.firstName || '',
                  lastName: p.lastName || '',
                  email: p.email || '',
                  phone: p.phone || '',
                  companyName: p.companyName || '',
                  passportNo: p.passportNo || '',
                  gender: autoGender,
                };
                return updated;
              });
            }
          })
          .catch((e) => console.log('Not logged in or profile not found'));
      }
    }
  }, [isOpen, quantity]);

  // Handle Country selection with synced dial code in buyerInfo.phone
  const handleCountryChange = (countryName: string) => {
    setBuyerInfo((prev) => {
      const updated = { ...prev, billingCountry: countryName };
      const matched = COUNTRIES.find(
        (c) => c.name.toLowerCase() === countryName.toLowerCase()
      );
      if (matched) {
        const sortedCountries = [...COUNTRIES].sort(
          (a, b) => b.dialCode.length - a.dialCode.length
        );
        const oldCountry = sortedCountries.find((c) => prev.phone.startsWith(c.dialCode));
        let rawPhone = prev.phone;
        if (oldCountry) {
          rawPhone = prev.phone.slice(oldCountry.dialCode.length);
        } else if (rawPhone.startsWith('+')) {
          rawPhone = rawPhone.replace(/^\+\d+/, '');
        }
        updated.phone = matched.dialCode + rawPhone;
      }
      return updated;
    });
  };

  const handleAttendeeChange = (index: number, field: keyof Attendee, value: string) => {
    const newAttendees = [...attendees];
    const updated = { ...newAttendees[index], [field]: value };

    // Auto gender mapping based on salutation
    if (field === 'salutation') {
      if (value === 'Mr') updated.gender = 'Male';
      else if (value === 'Ms' || value === 'Mrs') updated.gender = 'Female';
    }

    newAttendees[index] = updated;
    setAttendees(newAttendees);
  };

  const handleImAttending = () => {
    if (attendees.length > 0) {
      const newAttendees = [...attendees];
      const sal = userProfile?.salutation || newAttendees[0]?.salutation || 'Mr';
      const autoGender =
        sal === 'Mr' ? 'Male' : sal === 'Ms' || sal === 'Mrs' ? 'Female' : userProfile?.gender || 'Male';

      newAttendees[0] = {
        salutation: sal,
        firstName: buyerInfo.firstName,
        lastName: buyerInfo.lastName,
        email: buyerInfo.email,
        phone: buyerInfo.phone,
        companyName: buyerInfo.companyName,
        passportNo: userProfile?.passportNo || newAttendees[0]?.passportNo || '',
        gender: autoGender,
      };
      setAttendees(newAttendees);
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    // Validate attendees have passportNo
    for (let i = 0; i < attendees.length; i++) {
      if (!attendees[i].passportNo?.trim()) {
        alert(isCn ? `请填写参会者 ${i + 1} 的护照 / 身份证号码` : `Please enter Passport / ID Number for Attendee ${i + 1}`);
        return;
      }
    }

    setIsSubmitting(true);
    setLoading(true);
    try {
      const token = localStorage.getItem('cmf_token');
      const res = await fetch(`${process.env.NEXT_PUBLIC_STRAPI_URL}/api/orders/ticket-checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          eventId: event.documentId,
          tierId: tier.tierName,
          quantity,
          buyerInfo,
          attendees,
          currency: currencyCode,
          paymentMethod,
        }),
      });

      const data = await res.json();

      if (data.offline || (paymentMethod === 'offline' && data.orderRef)) {
        window.location.href = `/${locale}/payment-submitted?ref=${data.orderRef}`;
        return;
      }

      if (data.paymentUrl) {
        window.location.href = data.paymentUrl;
      } else {
        const errorMsg = data.error?.message || data.message || 'Payment initiation failed';
        alert(`Error: ${errorMsg}`);
        setIsSubmitting(false);
      }
    } catch (err) {
      console.error(err);
      alert('Network error connecting to payment gateway');
      setIsSubmitting(false);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex justify-end">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity" onClick={onClose} />

      <div className="relative w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300">
        {/* Header */}
        <div className="p-8 border-b border-gray-100 flex justify-between items-center bg-white sticky top-0 z-10">
          <div>
            <h2 className="text-xl font-black text-gray-900 uppercase tracking-tight">{t('tickets.checkout')}</h2>
            <p className="text-sm font-bold text-[#E63946] mt-1">
              {isCn ? event.titleZh || event.title : event.title} -{' '}
              {isCn ? tier.tierNameZh || tier.tierName : tier.tierName} x {quantity}
            </p>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-gray-50 transition-colors">
            <X className="w-5 h-5 text-gray-400" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-8 lg:p-12 space-y-12 bg-gray-50/30">
          <form id="checkout-form" onSubmit={handleCheckout} className="space-y-12">
            {/* 1. Billing Details */}
            <section className="space-y-6">
              <div className="flex items-center space-x-3 mb-2">
                <div className="w-8 h-8 rounded-lg bg-red-50 flex items-center justify-center">
                  <CreditCard className="w-4 h-4 text-[#E63946]" />
                </div>
                <h3 className="text-lg font-bold text-gray-900">{t('tickets.billingDetails')}</h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
                    {t('labels.firstName')} *
                  </label>
                  <input
                    required
                    placeholder={t('labels.firstName')}
                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl outline-none focus:border-[#E63946] focus:ring-4 focus:ring-red-50 transition-all font-bold text-sm text-gray-900 placeholder:text-gray-300"
                    value={buyerInfo.firstName}
                    onChange={(e) => setBuyerInfo({ ...buyerInfo, firstName: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
                    {t('labels.lastName')} *
                  </label>
                  <input
                    required
                    placeholder={t('labels.lastName')}
                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl outline-none focus:border-[#E63946] focus:ring-4 focus:ring-red-50 transition-all font-bold text-sm text-gray-900 placeholder:text-gray-300"
                    value={buyerInfo.lastName}
                    onChange={(e) => setBuyerInfo({ ...buyerInfo, lastName: e.target.value })}
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
                    {t('labels.email')} *
                  </label>
                  <input
                    required
                    type="email"
                    placeholder={t('labels.email')}
                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl outline-none focus:border-[#E63946] focus:ring-4 focus:ring-red-50 transition-all font-bold text-sm text-gray-900 placeholder:text-gray-300"
                    value={buyerInfo.email}
                    onChange={(e) => setBuyerInfo({ ...buyerInfo, email: e.target.value })}
                  />
                </div>

                <div className="md:col-span-2">
                  <SearchableSelect
                    label={t('labels.country')}
                    value={buyerInfo.billingCountry}
                    onChange={handleCountryChange}
                    required
                    placeholder={t('labels.country')}
                  />
                </div>

                <div className="md:col-span-2">
                  <PhoneInputWithCountry
                    label={t('labels.phone')}
                    value={buyerInfo.phone}
                    onChange={(val) => setBuyerInfo({ ...buyerInfo, phone: val })}
                    required
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
                    {t('labels.billingAddress')} *
                  </label>
                  <textarea
                    required
                    placeholder={t('labels.billingAddress')}
                    rows={2}
                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl outline-none focus:border-[#E63946] focus:ring-4 focus:ring-red-50 transition-all font-bold text-sm text-gray-900 resize-none placeholder:text-gray-300"
                    value={buyerInfo.billingAddress}
                    onChange={(e) => setBuyerInfo({ ...buyerInfo, billingAddress: e.target.value })}
                  />
                </div>
              </div>
            </section>

            {/* 2. Attendee Details */}
            <section className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-2">
                <div className="flex items-center space-x-3">
                  <div className="w-8 h-8 rounded-lg bg-red-50 flex items-center justify-center">
                    <User className="w-4 h-4 text-[#E63946]" />
                  </div>
                  <h3 className="text-lg font-bold text-gray-900">{t('tickets.attendeeInfo')}</h3>
                </div>

                <button
                  type="button"
                  onClick={handleImAttending}
                  className="text-[10px] font-black uppercase tracking-widest text-[#E63946] bg-red-50 px-4 py-2 rounded-xl hover:bg-[#E63946] hover:text-white transition-all w-fit"
                >
                  {t('tickets.imAttending')}
                </button>
              </div>

              {attendees.map((a, idx) => (
                <div key={idx} className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="px-3 py-1 rounded-full bg-gray-100 text-[11px] font-black uppercase text-gray-700 tracking-widest border border-gray-200">
                      {t('tickets.attendee')} {idx + 1}
                    </span>
                  </div>

                  <div className="space-y-3">
                    <div className="flex flex-col md:flex-row gap-3">
                      <div className="w-full md:w-28 shrink-0">
                        <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
                          {t('labels.salutation')} *
                        </label>
                        <select
                          required
                          aria-label={t('labels.salutation')}
                          className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl outline-none focus:border-[#E63946] focus:ring-4 focus:ring-red-50 transition-all font-bold text-sm text-gray-900 cursor-pointer"
                          value={a.salutation}
                          onChange={(e) => handleAttendeeChange(idx, 'salutation', e.target.value)}
                        >
                          <option value="Mr">Mr</option>
                          <option value="Ms">Ms</option>
                          <option value="Mrs">Mrs</option>
                          <option value="Dr">Dr</option>
                        </select>
                      </div>
                      <div className="flex-1 min-w-0">
                        <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
                          {t('labels.firstName')} *
                        </label>
                        <input
                          required
                          placeholder={t('labels.firstName')}
                          className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl outline-none focus:border-[#E63946] focus:ring-4 focus:ring-red-50 transition-all font-bold text-sm text-gray-900 placeholder:text-gray-400"
                          value={a.firstName}
                          onChange={(e) => handleAttendeeChange(idx, 'firstName', e.target.value)}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
                          {t('labels.lastName')} *
                        </label>
                        <input
                          required
                          placeholder={t('labels.lastName')}
                          className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl outline-none focus:border-[#E63946] focus:ring-4 focus:ring-red-50 transition-all font-bold text-sm text-gray-900 placeholder:text-gray-400"
                          value={a.lastName}
                          onChange={(e) => handleAttendeeChange(idx, 'lastName', e.target.value)}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
                        {t('labels.email')} *
                      </label>
                      <input
                        required
                        type="email"
                        placeholder={t('labels.email')}
                        className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl outline-none focus:border-[#E63946] focus:ring-4 focus:ring-red-50 transition-all font-bold text-sm text-gray-900 placeholder:text-gray-400"
                        value={a.email}
                        onChange={(e) => handleAttendeeChange(idx, 'email', e.target.value)}
                      />
                    </div>

                    <div>
                      <PhoneInputWithCountry
                        label={t('labels.phone')}
                        value={a.phone}
                        onChange={(val) => handleAttendeeChange(idx, 'phone', val)}
                        required
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
                        {isCn ? '护照 / 身份证号码' : 'Passport / ID Number'} *
                      </label>
                      <input
                        required
                        placeholder={isCn ? '请输入护照或身份证号码' : 'Passport / ID Number'}
                        className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl outline-none focus:border-[#E63946] focus:ring-4 focus:ring-red-50 transition-all font-bold text-sm text-gray-900 placeholder:text-gray-400"
                        value={a.passportNo}
                        onChange={(e) => handleAttendeeChange(idx, 'passportNo', e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
                        {t('labels.company')} *
                      </label>
                      <input
                        required
                        placeholder={t('labels.company')}
                        className="w-full px-4 py-3 bg-white border border-gray-300 rounded-xl outline-none focus:border-[#E63946] focus:ring-4 focus:ring-red-50 transition-all font-bold text-sm text-gray-900 placeholder:text-gray-400"
                        value={a.companyName}
                        onChange={(e) => handleAttendeeChange(idx, 'companyName', e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </section>

            {/* Payment Method Selector (Shown for Greater China) */}
            {isGreaterChina && (
              <section className="space-y-3">
                <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
                  {isCn ? '支付方式' : 'Payment Method'} *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('hitpay')}
                    className={`p-4 rounded-2xl border text-left transition-all flex items-start gap-3 ${
                      paymentMethod === 'hitpay'
                        ? 'border-[#E63946] bg-red-50/40 ring-2 ring-red-100 shadow-sm'
                        : 'border-gray-200 bg-white hover:border-gray-300'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                        paymentMethod === 'hitpay' ? 'border-[#E63946]' : 'border-gray-300'
                      }`}
                    >
                      {paymentMethod === 'hitpay' && <div className="w-2.5 h-2.5 rounded-full bg-[#E63946]" />}
                    </div>
                    <div>
                      <div className="text-xs font-black text-gray-900 uppercase tracking-wider">
                        {isCn ? '在线支付 (HitPay)' : 'Online Payment (HitPay)'}
                      </div>
                      <div className="text-[11px] text-gray-500 font-medium mt-0.5">
                        Credit Card / Apple Pay / Google Pay
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('offline')}
                    className={`p-4 rounded-2xl border text-left transition-all flex items-start gap-3 ${
                      paymentMethod === 'offline'
                        ? 'border-[#E63946] bg-red-50/40 ring-2 ring-red-100 shadow-sm'
                        : 'border-gray-200 bg-white hover:border-gray-300'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                        paymentMethod === 'offline' ? 'border-[#E63946]' : 'border-gray-300'
                      }`}
                    >
                      {paymentMethod === 'offline' && <div className="w-2.5 h-2.5 rounded-full bg-[#E63946]" />}
                    </div>
                    <div>
                      <div className="text-xs font-black text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                        <span>{isCn ? '线下支付 (支付宝 / 微信)' : 'Offline Payment (Alipay / WeChat Pay)'}</span>
                      </div>
                      <div className="text-[11px] text-emerald-600 font-bold mt-0.5">
                        {isCn ? '免收管理手续费 (0%)' : '0% Admin Tax'}
                      </div>
                    </div>
                  </button>
                </div>
              </section>
            )}
          </form>
        </div>

        {/* Footer Summary & Action */}
        <div className="p-8 bg-white border-t border-gray-100 shadow-[0_-10px_30px_rgba(0,0,0,0.02)]">
          <div className="space-y-3 mb-6 px-2">
            <div className="flex justify-between text-xs font-bold text-gray-600">
              <span>
                {t('tickets.ticketPrice')} x{quantity}
              </span>
              <span>
                {currencyCode} {subtotal.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between text-xs font-bold text-gray-600">
              <span>
                {t('tickets.adminTax')} ({paymentMethod === 'offline' ? '0' : taxPercentage}%)
              </span>
              <span>
                {currencyCode} {taxAmount.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between items-end pt-2">
              <span className="text-sm font-black uppercase tracking-widest text-gray-900">
                {t('tickets.totalPayable')}
              </span>
              <span className="text-3xl font-black text-gray-900">
                {currencyCode} {total.toFixed(2)}
              </span>
            </div>
          </div>

          <button
            type="submit"
            form="checkout-form"
            disabled={loading}
            className="w-full bg-[#E63946] hover:bg-black text-white font-black py-4 rounded-xl shadow-xl shadow-red-100 transition-all flex items-center justify-center gap-3 disabled:opacity-50 uppercase tracking-widest text-xs"
          >
            {loading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : paymentMethod === 'offline' ? (
              isCn ? '提交订单并联系客服' : 'Submit Order & Contact PIC'
            ) : (
              t('tickets.proceedPayment')
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
