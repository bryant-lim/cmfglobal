'use client';

import { useState, useEffect, useMemo } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { useRouter, useSearchParams } from 'next/navigation';
import { 
  Check, User, Mail, Building, Camera, FileText, Upload, Copy, 
  ShieldCheck, ChevronLeft, ChevronRight, CreditCard, AlertCircle
} from 'lucide-react';
import { getMembershipByDocumentId, getPaymentSettings, getFullImageUrl } from '@/lib/api';
import ImageCropper from './ImageCropper';
import PhoneInputWithCountry from './PhoneInputWithCountry';
import SearchableSelect from './SearchableSelect';
import { COUNTRIES as COUNTRY_LIST } from '@/lib/country-data';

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

export default function MembershipEnrollmentForm() {
  const t = useTranslations('Forms');
  const commonT = useTranslations('Common');
  const router = useRouter();
  const searchParams = useSearchParams();
  const locale = useLocale();
  const planId = searchParams.get('plan');

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Field validation tracking
  const [fieldErrors, setFieldErrors] = useState<Record<string, boolean>>({});
  const [missingFieldsList, setMissingFieldsList] = useState<string[]>([]);

  // Pricing State
  const [planDetails, setPlanDetails] = useState<any>(null);
  const [settings, setSettings] = useState<any>(null);

  // Dynamic T-Shirt Sizes from global-setting
  const [availableTShirtSizes, setAvailableTShirtSizes] = useState<string[]>([
    'S', 'M', 'L', 'XL', 'XXL'
  ]);

  // Payment Method: 'hitpay' | 'offline'
  const [paymentMethod, setPaymentMethod] = useState<'hitpay' | 'offline'>('hitpay');

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    chineseName: '',
    email: '',
    phone: '',
    country: 'China',
    companyName: '',
    designation: '',
    passportNo: '',
    pastYearIncome: '',
    tShirtSize: '',
    gender: '',
    billingName: '',
    billingEmail: '',
    billingPhone: '',
    billingCompanyName: '',
    billingAddress: '',
    billingCountry: 'China',
  });

  const [portraitPhoto, setPortraitPhoto] = useState<Blob | null>(null);
  const [portraitPhotoPreview, setPortraitPhotoPreview] = useState<string>('');
  const [existingPortraitPhotoId, setExistingPortraitPhotoId] = useState<number | null>(null);

  const [incomeSlip, setIncomeSlip] = useState<File | null>(null);
  const [existingIncomeSlipName, setExistingIncomeSlipName] = useState<string>('');
  const [existingIncomeSlipId, setExistingIncomeSlipId] = useState<number | null>(null);

  const isCn = locale === 'cn';
  const currencyCode = isCn ? 'CNY' : 'USD';

  // Fetch plan details, payment settings, and dynamic t-shirt sizes
  useEffect(() => {
    async function fetchPricingAndSettings() {
      if (planId) {
        const [planData, settingsData] = await Promise.all([
          getMembershipByDocumentId(planId),
          getPaymentSettings(),
        ]);
        setPlanDetails(planData);
        setSettings(settingsData);
      }

      // Fetch dynamic t-shirt sizes from global-setting
      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_STRAPI_URL}/api/global-setting?populate=*`);
        const json = await res.json();
        const rawSizes = json?.data?.tShirtSizes;
        if (rawSizes) {
          let sizes: string[] = [];
          if (Array.isArray(rawSizes)) {
            sizes = rawSizes
              .map((item: any) => (typeof item === 'string' ? item : item.size || item.name || ''))
              .map((s: string) => s.trim())
              .filter(Boolean);
          } else if (typeof rawSizes === 'string') {
            sizes = rawSizes
              .split(',')
              .map((s: string) => s.trim())
              .filter(Boolean);
          }
          if (sizes.length > 0) {
            setAvailableTShirtSizes(sizes);
          }
        }
      } catch (e) {
        console.error('Failed to load global-setting t-shirt sizes:', e);
      }
    }
    fetchPricingAndSettings();
  }, [planId]);

  // Auto-populate logged-in user profile
  useEffect(() => {
    async function autopopulateProfile() {
      const token = localStorage.getItem('cmf_token');
      const strapiUrl = process.env.NEXT_PUBLIC_STRAPI_URL || 'http://localhost:1339';

      if (token) {
        try {
          const res = await fetch(`${strapiUrl}/api/profiles/me`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          const result = await res.json();

          if (result.data) {
            const p = result.data;
            setFormData((prev) => ({
              ...prev,
              firstName: p.firstName || '',
              lastName: p.lastName || '',
              chineseName: p.chineseName || '',
              email: p.email || '',
              phone: p.phone || '',
              country: p.country || 'China',
              companyName: p.companyName || '',
              designation: p.designation || '',
              passportNo: p.passportNo || '',
              pastYearIncome: p.pastYearIncome ? String(p.pastYearIncome) : '',
              gender: p.gender || '',
              tShirtSize: p.tShirtSize || '',
              billingName: p.billingName || `${p.firstName || ''} ${p.lastName || ''}`.trim(),
              billingEmail: p.billingEmail || p.email || '',
              billingPhone: p.billingPhone || p.phone || '',
              billingCompanyName: p.billingCompanyName || p.companyName || '',
              billingAddress: p.billingAddress || '',
              billingCountry: p.billingCountry || p.country || 'China',
            }));

            // Auto-load existing portrait preview
            if (p.portraitPhoto?.url) {
              setExistingPortraitPhotoId(p.portraitPhoto.id);
              setPortraitPhotoPreview(getFullImageUrl(p.portraitPhoto.url) || '');
            }

            // Auto-load existing income slip reference
            if (p.incomeSlip?.url) {
              setExistingIncomeSlipId(p.incomeSlip.id);
              setExistingIncomeSlipName(p.incomeSlip.name || 'Verified Income Document');
            }
          }
        } catch (err) {
          console.error('❌ Autopopulate profile failed', err);
        }
      }
    }
    autopopulateProfile();
  }, []);

  // Greater China check based on billing country
  const isGreaterChina = useMemo(() => {
    return GREATER_CHINA_NAMES.some(
      (c) => c.toLowerCase() === formData.billingCountry?.trim().toLowerCase()
    );
  }, [formData.billingCountry]);

  // If user switches away from Greater China while offline was chosen, revert to hitpay
  useEffect(() => {
    if (!isGreaterChina && paymentMethod === 'offline') {
      setPaymentMethod('hitpay');
    }
  }, [isGreaterChina, paymentMethod]);

  const pricing = useMemo(() => {
    if (!planDetails || !settings) return null;
    const subtotal = isCn ? planDetails.priceCny || 0 : planDetails.priceUsd || 0;
    const taxPercentage = settings.adminTaxPercentage || 0;
    // Offline payment rule: Tax is 0%
    const tax = paymentMethod === 'offline' ? 0 : subtotal * (taxPercentage / 100);
    return {
      subtotal,
      tax,
      total: subtotal + tax,
      taxPercentage: paymentMethod === 'offline' ? 0 : taxPercentage,
    };
  }, [planDetails, settings, isCn, paymentMethod]);

  // Clean up object URLs on unmount to prevent memory leaks
  useEffect(() => {
    return () => {
      if (portraitPhotoPreview && portraitPhotoPreview.startsWith('blob:')) {
        URL.revokeObjectURL(portraitPhotoPreview);
      }
    };
  }, [portraitPhotoPreview]);

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));

    // Clear error for this field
    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const handleCountryChange = (val: string, field: 'country' | 'billingCountry') => {
    setFormData((p) => {
      const updated = { ...p, [field]: val };
      const matchedCountry = COUNTRY_LIST.find((c) => c.name.toLowerCase() === val.toLowerCase());
      if (matchedCountry) {
        const sortedCountries = [...COUNTRY_LIST].sort((a, b) => b.dialCode.length - a.dialCode.length);
        const phoneField = field === 'country' ? 'phone' : 'billingPhone';
        const oldCountry = sortedCountries.find((c) => p[phoneField].startsWith(c.dialCode));
        let rawPhone = p[phoneField];
        if (oldCountry) {
          rawPhone = p[phoneField].slice(oldCountry.dialCode.length);
        } else if (rawPhone.startsWith('+')) {
          rawPhone = rawPhone.replace(/^\+\d+/, '');
        }
        updated[phoneField] = matchedCountry.dialCode + rawPhone;
      }
      return updated;
    });

    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const copyPersonalInfoToBilling = () => {
    setFormData((prev) => ({
      ...prev,
      billingName: `${prev.firstName} ${prev.lastName}`.trim(),
      billingEmail: prev.email,
      billingPhone: prev.phone,
      billingCompanyName: prev.companyName,
      billingCountry: prev.country,
    }));
  };

  // Rigorous validation with field-level itemized errors
  const validateStep = (s: number) => {
    const errors: Record<string, boolean> = {};
    const missing: string[] = [];

    if (s === 1) {
      if (!formData.firstName.trim()) {
        errors.firstName = true;
        missing.push(isCn ? '名 (First Name)' : 'First Name');
      }
      if (!formData.lastName.trim()) {
        errors.lastName = true;
        missing.push(isCn ? '姓 (Last Name)' : 'Last Name');
      }
      if (!formData.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
        errors.email = true;
        missing.push(isCn ? '有效电子邮箱 (Valid Email)' : 'Valid Email Address');
      }
      if (!formData.country.trim()) {
        errors.country = true;
        missing.push(isCn ? '国家 / 地区 (Country)' : 'Country');
      }
      if (!formData.phone.trim() || !/\d{5,}/.test(formData.phone)) {
        errors.phone = true;
        missing.push(isCn ? '联系电话 (Phone Number)' : 'Phone Number');
      }
      if (!formData.gender) {
        errors.gender = true;
        missing.push(isCn ? '性别 (Gender)' : 'Gender');
      }
      if (!formData.tShirtSize) {
        errors.tShirtSize = true;
        missing.push(isCn ? 'T恤尺码 (T-Shirt Size)' : 'T-Shirt Size');
      }
    }

    if (s === 2) {
      if (!formData.companyName.trim()) {
        errors.companyName = true;
        missing.push(isCn ? '所属公司 (Company Name)' : 'Company Name');
      }
      if (!formData.designation.trim()) {
        errors.designation = true;
        missing.push(isCn ? '职级 / 职务 (Designation)' : 'Designation');
      }
      if (!formData.passportNo.trim()) {
        errors.passportNo = true;
        missing.push(isCn ? '护照 / 身份证号码 (Passport / ID Number)' : 'Passport / ID Number');
      }
      if (!formData.pastYearIncome.trim()) {
        errors.pastYearIncome = true;
        missing.push(isCn ? '上一年度总收入 (Past Year Total Income)' : 'Past Year Total Income');
      }
      if (!portraitPhoto && !portraitPhotoPreview && !existingPortraitPhotoId) {
        errors.portraitPhoto = true;
        missing.push(isCn ? '高清半身照 (HD Portrait Photo)' : 'HD Portrait Photo');
      }
      if (!incomeSlip && !existingIncomeSlipId) {
        errors.incomeSlip = true;
        missing.push(isCn ? '收入证明文件 (Income Proof Slip)' : 'Income Proof Document');
      }
    }

    if (s === 3) {
      if (!formData.billingName.trim()) {
        errors.billingName = true;
        missing.push(isCn ? '账单姓名 (Billing Name)' : 'Billing Name');
      }
      if (!formData.billingEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.billingEmail)) {
        errors.billingEmail = true;
        missing.push(isCn ? '账单邮箱 (Billing Email)' : 'Valid Billing Email');
      }
      if (!formData.billingPhone.trim() || !/\d{5,}/.test(formData.billingPhone)) {
        errors.billingPhone = true;
        missing.push(isCn ? '账单电话 (Billing Phone)' : 'Billing Phone');
      }
      if (!formData.billingCountry.trim()) {
        errors.billingCountry = true;
        missing.push(isCn ? '账单国家 / 地区 (Billing Country)' : 'Billing Country');
      }
      if (!formData.billingAddress.trim()) {
        errors.billingAddress = true;
        missing.push(isCn ? '账单地址 (Billing Address)' : 'Billing Address');
      }
    }

    setFieldErrors(errors);
    setMissingFieldsList(missing);

    return missing.length === 0;
  };

  const handleNext = async () => {
    if (!validateStep(step)) {
      window.scrollTo({ top: 120, behavior: 'smooth' });
      return;
    }
    setFieldErrors({});
    setMissingFieldsList([]);
    setError(null);

    if (step < 3) {
      setStep(step + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      handleSubmit();
    }
  };

  const handleSubmit = async () => {
    setLoading(true);
    setError(null);
    try {
      const uploadPromises: Promise<any>[] = [];
      let photoIdToUse = existingPortraitPhotoId;
      let slipIdToUse = existingIncomeSlipId;

      if (portraitPhoto) {
        const photoFormData = new FormData();
        photoFormData.append('files', portraitPhoto, `${formData.firstName}_portrait.jpg`);
        const pReq = fetch(`${process.env.NEXT_PUBLIC_STRAPI_URL}/api/upload`, {
          method: 'POST',
          body: photoFormData,
        })
          .then((r) => r.json())
          .then((res) => {
            if (res?.[0]?.id) photoIdToUse = res[0].id;
          });
        uploadPromises.push(pReq);
      }

      if (incomeSlip) {
        const slipFormData = new FormData();
        slipFormData.append('files', incomeSlip);
        const sReq = fetch(`${process.env.NEXT_PUBLIC_STRAPI_URL}/api/upload`, {
          method: 'POST',
          body: slipFormData,
        })
          .then((r) => r.json())
          .then((res) => {
            if (res?.[0]?.id) slipIdToUse = res[0].id;
          });
        uploadPromises.push(sReq);
      }

      if (uploadPromises.length > 0) {
        await Promise.all(uploadPromises);
      }

      const files = {
        portraitPhotoId: photoIdToUse,
        incomeSlipId: slipIdToUse,
      };

      const token = localStorage.getItem('cmf_token');
      const res = await fetch(`${process.env.NEXT_PUBLIC_STRAPI_URL}/api/orders/enroll`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          planId,
          formData,
          files,
          currency: currencyCode,
          paymentMethod,
        }),
      });

      const data = await res.json();

      // Handle Offline redirect
      if (data.offline || (paymentMethod === 'offline' && data.orderRef)) {
        window.location.href = `/${locale}/payment-submitted?ref=${data.orderRef}`;
        return;
      }

      if (data.paymentUrl) {
        window.location.href = data.paymentUrl;
      } else {
        throw new Error(data.error?.message || data.message || 'Failed to initiate payment');
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'An unexpected error occurred during enrollment.');
      setLoading(false);
      window.scrollTo({ top: 120, behavior: 'smooth' });
    }
  };

  return (
    <div className="max-w-xl mx-auto space-y-8 pb-32">
      {/* Steps Progress */}
      <div className="flex items-center justify-between mb-8 px-2">
        {[1, 2, 3].map((s) => (
          <div key={s} className="flex flex-col items-center space-y-2 relative flex-1">
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center font-black transition-all ${
                step >= s
                  ? 'bg-[var(--color-cmf-red)] text-white shadow-lg shadow-red-100'
                  : 'bg-gray-100 text-gray-400'
              }`}
            >
              {step > s ? <Check size={18} strokeWidth={3} /> : s}
            </div>
            <span
              className={`text-[10px] font-black uppercase tracking-widest ${
                step >= s ? 'text-gray-900' : 'text-gray-400'
              }`}
            >
              {s === 1 ? t('profile.personalId') : s === 2 ? t('profile.professional') : t('profile.billing')}
            </span>
          </div>
        ))}
      </div>

      {/* Validation Error Banner */}
      {missingFieldsList.length > 0 && (
        <div className="p-5 bg-red-50 border border-red-200 rounded-2xl space-y-2 text-red-800 animate-in fade-in duration-300 shadow-sm">
          <div className="flex items-center gap-2 font-black text-sm">
            <AlertCircle size={18} className="text-[#E63946] shrink-0" />
            <span>{isCn ? '请填写以下必填项：' : 'Please complete the following required fields:'}</span>
          </div>
          <ul className="list-disc list-inside space-y-1 pl-1 text-xs font-bold text-red-700">
            {missingFieldsList.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start space-x-3 text-red-700 text-sm font-bold animate-in fade-in duration-300">
          <FileText size={18} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* STEP 1: Personal Identification */}
      {step === 1 && (
        <div className="space-y-6 animate-in fade-in duration-500">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
                {t('labels.firstName')} *
              </label>
              <div className="relative">
                <User size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  name="firstName"
                  value={formData.firstName}
                  onChange={handleInputChange}
                  className={`w-full pl-12 pr-4 py-4 bg-white border rounded-2xl outline-none transition-all font-bold shadow-sm placeholder:text-gray-300 ${
                    fieldErrors.firstName
                      ? 'border-red-500 ring-2 ring-red-100 bg-red-50/10'
                      : 'border-gray-300 focus:ring-2 focus:ring-red-100'
                  }`}
                  placeholder={t('placeholders.firstName')}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
                {t('labels.lastName')} *
              </label>
              <input
                name="lastName"
                value={formData.lastName}
                onChange={handleInputChange}
                className={`w-full px-5 py-4 bg-white border rounded-2xl outline-none transition-all font-bold shadow-sm placeholder:text-gray-300 ${
                  fieldErrors.lastName
                    ? 'border-red-500 ring-2 ring-red-100 bg-red-50/10'
                    : 'border-gray-300 focus:ring-2 focus:ring-red-100'
                }`}
                placeholder={t('placeholders.lastName')}
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
              {t('labels.chineseName')}
            </label>
            <input
              name="chineseName"
              value={formData.chineseName}
              onChange={handleInputChange}
              className="w-full px-6 py-4 bg-white border border-gray-300 rounded-2xl focus:ring-2 focus:ring-red-100 outline-none transition-all font-bold shadow-sm placeholder:text-gray-300"
              placeholder={t('placeholders.chineseName')}
            />
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
              {t('labels.email')} *
            </label>
            <div className="relative">
              <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                name="email"
                value={formData.email}
                onChange={handleInputChange}
                type="email"
                className={`w-full pl-12 pr-4 py-4 bg-white border rounded-2xl outline-none transition-all font-bold shadow-sm placeholder:text-gray-300 ${
                  fieldErrors.email
                    ? 'border-red-500 ring-2 ring-red-100 bg-red-50/10'
                    : 'border-gray-300 focus:ring-2 focus:ring-red-100'
                }`}
                placeholder={t('placeholders.email')}
              />
            </div>
          </div>

          <SearchableSelect
            label={t('labels.country')}
            value={formData.country}
            onChange={(val: string) => handleCountryChange(val, 'country')}
            required
            hasError={fieldErrors.country}
            placeholder={t('labels.country')}
          />

          <PhoneInputWithCountry
            label={t('labels.phone')}
            value={formData.phone}
            onChange={(val) => {
              setFormData((p) => ({ ...p, phone: val }));
              if (fieldErrors.phone) {
                setFieldErrors((prev) => {
                  const next = { ...prev };
                  delete next.phone;
                  return next;
                });
              }
            }}
            required
          />

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
                {t('labels.gender')} *
              </label>
              <select
                name="gender"
                value={formData.gender}
                onChange={handleInputChange}
                className={`w-full px-5 py-4 bg-white border rounded-2xl outline-none transition-all font-bold shadow-sm appearance-none cursor-pointer ${
                  fieldErrors.gender
                    ? 'border-red-500 ring-2 ring-red-100 bg-red-50/10'
                    : 'border-gray-300 focus:ring-2 focus:ring-red-100'
                }`}
              >
                <option value="">{t('labels.gender')}</option>
                <option value="Male">{t('labels.male')}</option>
                <option value="Female">{t('labels.female')}</option>
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
                {t('labels.tShirtSize')} *
              </label>
              <select
                name="tShirtSize"
                value={formData.tShirtSize}
                onChange={handleInputChange}
                className={`w-full px-5 py-4 bg-white border rounded-2xl outline-none transition-all font-bold shadow-sm appearance-none cursor-pointer ${
                  fieldErrors.tShirtSize
                    ? 'border-red-500 ring-2 ring-red-100 bg-red-50/10'
                    : 'border-gray-300 focus:ring-2 focus:ring-red-100'
                }`}
              >
                <option value="">{t('labels.tShirtSize')}</option>
                {availableTShirtSizes.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: Professional Verification & Media */}
      {step === 2 && (
        <div className="space-y-6 animate-in slide-in-from-right duration-500">
          <div className="space-y-2">
            <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
              {t('labels.company')} *
            </label>
            <div className="relative">
              <Building size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                name="companyName"
                value={formData.companyName}
                onChange={handleInputChange}
                className={`w-full pl-12 pr-4 py-4 bg-white border rounded-2xl outline-none transition-all font-bold shadow-sm placeholder:text-gray-300 ${
                  fieldErrors.companyName
                    ? 'border-red-500 ring-2 ring-red-100 bg-red-50/10'
                    : 'border-gray-300 focus:ring-2 focus:ring-red-100'
                }`}
                placeholder={t('placeholders.company')}
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
              {t('labels.designation')} *
            </label>
            <input
              name="designation"
              value={formData.designation}
              onChange={handleInputChange}
              className={`w-full px-5 py-4 bg-white border rounded-2xl outline-none transition-all font-bold shadow-sm placeholder:text-gray-300 ${
                fieldErrors.designation
                  ? 'border-red-500 ring-2 ring-red-100 bg-red-50/10'
                  : 'border-gray-300 focus:ring-2 focus:ring-red-100'
              }`}
              placeholder={t('placeholders.designation')}
            />
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
              {isCn ? '护照 / 身份证号码' : 'Passport / ID Number'} *
            </label>
            <input
              name="passportNo"
              value={formData.passportNo}
              onChange={handleInputChange}
              className={`w-full px-5 py-4 bg-white border rounded-2xl outline-none transition-all font-bold shadow-sm placeholder:text-gray-300 ${
                fieldErrors.passportNo
                  ? 'border-red-500 ring-2 ring-red-100 bg-red-50/10'
                  : 'border-gray-300 focus:ring-2 focus:ring-red-100'
              }`}
              placeholder={t('placeholders.idNo')}
            />
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
              {t('labels.pastYearIncome')} (USD) *
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-sm">
                USD
              </span>
              <input
                type="number"
                name="pastYearIncome"
                value={formData.pastYearIncome}
                onChange={handleInputChange}
                className={`w-full pl-14 pr-4 py-4 bg-white border rounded-2xl outline-none transition-all font-bold shadow-sm placeholder:text-gray-300 ${
                  fieldErrors.pastYearIncome
                    ? 'border-red-500 ring-2 ring-red-100 bg-red-50/10'
                    : 'border-gray-300 focus:ring-2 focus:ring-red-100'
                }`}
                placeholder="0.00"
              />
            </div>
          </div>

          {/* Portrait Photo Upload Card */}
          <div
            className={`p-6 bg-white border rounded-[2.5rem] space-y-4 shadow-sm ${
              fieldErrors.portraitPhoto ? 'border-red-500 ring-2 ring-red-100' : 'border-gray-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <Camera size={18} className="text-[var(--color-cmf-red)]" />
                <h4 className="text-sm font-black uppercase tracking-tight text-gray-900">
                  {t('labels.uploadPortrait')} *
                </h4>
              </div>
              <div className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                3:4 Ratio Required
              </div>
            </div>

            {/* Instruction text requested */}
            <p className="text-xs font-medium text-gray-500 leading-relaxed">
              {isCn
                ? '请上传高清半身照。照片将用于得奖者个人海报制作。仅限 JPG 及 PNG 格式，最大 10MB。'
                : "Kindly upload the HD half body. Photo will be used for achiever's poster. Limit it to JPG and PNG, max 10MB."}
            </p>

            {/* Sample Reference Image */}
            <div className="p-4 bg-gray-50 border border-gray-100 rounded-2xl flex items-center gap-4">
              <div className="w-16 h-20 rounded-xl overflow-hidden bg-gray-200 shrink-0 border border-gray-200">
                <img
                  src="/images/sample-portrait.jpg"
                  alt="Sample Portrait"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="text-left space-y-1">
                <span className="text-xs font-black uppercase tracking-wider text-gray-800 block">
                  {isCn ? '标准半身照参考示例' : 'Sample Portrait Reference'}
                </span>
                <p className="text-[11px] text-gray-500 font-medium leading-normal">
                  {isCn
                    ? '请穿着正装，正面向前，五官清晰，背景简洁。'
                    : 'Professional business attire, front facing, clear facial features, plain background.'}
                </p>
              </div>
            </div>

            <div className="relative">
              <ImageCropper
                onCropComplete={(blob) => {
                  setPortraitPhoto(blob);
                  if (portraitPhotoPreview && portraitPhotoPreview.startsWith('blob:')) {
                    URL.revokeObjectURL(portraitPhotoPreview);
                  }
                  setPortraitPhotoPreview(URL.createObjectURL(blob));
                  if (fieldErrors.portraitPhoto) {
                    setFieldErrors((prev) => {
                      const next = { ...prev };
                      delete next.portraitPhoto;
                      return next;
                    });
                  }
                }}
                onClear={() => {
                  setPortraitPhoto(null);
                  if (portraitPhotoPreview && portraitPhotoPreview.startsWith('blob:')) {
                    URL.revokeObjectURL(portraitPhotoPreview);
                  }
                  setPortraitPhotoPreview('');
                  setExistingPortraitPhotoId(null);
                }}
                initialImage={portraitPhotoPreview}
              />
            </div>
          </div>

          {/* Income Slip Upload Card */}
          <div
            className={`p-6 bg-white border rounded-[2.5rem] space-y-4 shadow-sm ${
              fieldErrors.incomeSlip ? 'border-red-500 ring-2 ring-red-100' : 'border-gray-300'
            }`}
          >
            <div className="flex items-center space-x-3 mb-2">
              <FileText size={18} className="text-[var(--color-cmf-red)]" />
              <h4 className="text-sm font-black uppercase tracking-tight text-gray-900">
                {t('labels.uploadIncomeSlip')} *
              </h4>
            </div>

            <label
              className={`relative border-2 border-dashed rounded-[2rem] p-8 text-center transition-all cursor-pointer block ${
                incomeSlip || existingIncomeSlipName
                  ? 'border-green-400 bg-green-50/20'
                  : 'border-gray-200 bg-gray-50/30 hover:border-red-300'
              }`}
            >
              <input
                type="file"
                className="hidden"
                accept=".pdf,image/jpeg,image/png,image/jpg"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  setIncomeSlip(file);
                  if (file && fieldErrors.incomeSlip) {
                    setFieldErrors((prev) => {
                      const next = { ...prev };
                      delete next.incomeSlip;
                      return next;
                    });
                  }
                }}
              />
              <div className="space-y-2">
                {incomeSlip ? (
                  <>
                    <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mx-auto text-green-600 mb-2">
                      <Check size={24} strokeWidth={3} />
                    </div>
                    <div className="text-sm font-black text-green-800">{incomeSlip.name}</div>
                    <div className="text-[10px] text-gray-400 font-bold uppercase tracking-tight">
                      Click to replace
                    </div>
                  </>
                ) : existingIncomeSlipName ? (
                  <>
                    <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mx-auto text-green-600 mb-2">
                      <Check size={24} strokeWidth={3} />
                    </div>
                    <div className="text-sm font-black text-green-800">{existingIncomeSlipName}</div>
                    <div className="text-[10px] text-gray-400 font-bold uppercase tracking-tight">
                      Existing File Loaded (Click to replace)
                    </div>
                  </>
                ) : (
                  <>
                    <Upload size={24} className="mx-auto text-gray-400 mb-2" />
                    <div className="text-sm font-black text-gray-900">{t('labels.uploadIncomeSlip')}</div>
                    <div className="text-[10px] text-gray-400 font-bold uppercase tracking-tight">
                      PDF, JPEG, or PNG (Max 10MB)
                    </div>
                  </>
                )}
              </div>
            </label>
          </div>
        </div>
      )}

      {/* STEP 3: Billing & Payment Method */}
      {step === 3 && (
        <div className="space-y-8 animate-in slide-in-from-right duration-500">
          <div className="p-8 bg-white border border-gray-300 rounded-[2.5rem] shadow-sm space-y-8">
            <div className="flex items-center justify-between border-b border-gray-100 pb-6">
              <h4 className="text-sm font-black uppercase tracking-tight text-gray-900">
                {t('profile.billing')}
              </h4>
              <button
                type="button"
                onClick={copyPersonalInfoToBilling}
                className="flex items-center space-x-2 text-[10px] font-black text-[var(--color-cmf-red)] uppercase tracking-widest hover:opacity-70"
              >
                <Copy size={12} />
                <span>Same as Personal</span>
              </button>
            </div>

            <div className="space-y-6">
              <div className="space-y-2">
                <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
                  Billing Name *
                </label>
                <input
                  name="billingName"
                  value={formData.billingName}
                  onChange={handleInputChange}
                  className={`w-full px-5 py-4 bg-white border rounded-2xl outline-none transition-all font-bold shadow-sm placeholder:text-gray-300 ${
                    fieldErrors.billingName
                      ? 'border-red-500 ring-2 ring-red-100 bg-red-50/10'
                      : 'border-gray-300 focus:ring-2 focus:ring-red-100'
                  }`}
                  placeholder="Full Name"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
                  Billing Email *
                </label>
                <input
                  name="billingEmail"
                  value={formData.billingEmail}
                  onChange={handleInputChange}
                  type="email"
                  className={`w-full px-5 py-4 bg-white border rounded-2xl outline-none transition-all font-bold shadow-sm placeholder:text-gray-300 ${
                    fieldErrors.billingEmail
                      ? 'border-red-500 ring-2 ring-red-100 bg-red-50/10'
                      : 'border-gray-300 focus:ring-2 focus:ring-red-100'
                  }`}
                  placeholder={t('placeholders.email')}
                />
              </div>

              <SearchableSelect
                label={t('labels.country')}
                value={formData.billingCountry}
                onChange={(val: string) => handleCountryChange(val, 'billingCountry')}
                required
                hasError={fieldErrors.billingCountry}
                placeholder={t('labels.country')}
              />

              <PhoneInputWithCountry
                label="Billing Phone"
                value={formData.billingPhone}
                onChange={(val) => {
                  setFormData((p) => ({ ...p, billingPhone: val }));
                  if (fieldErrors.billingPhone) {
                    setFieldErrors((prev) => {
                      const next = { ...prev };
                      delete next.billingPhone;
                      return next;
                    });
                  }
                }}
                required
              />

              <div className="space-y-2">
                <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
                  {t('labels.billingCompanyName')}
                </label>
                <input
                  name="billingCompanyName"
                  value={formData.billingCompanyName}
                  onChange={handleInputChange}
                  className="w-full px-5 py-4 bg-white border border-gray-300 rounded-2xl focus:ring-2 focus:ring-red-100 outline-none transition-all font-bold shadow-sm placeholder:text-gray-300"
                  placeholder={t('labels.company')}
                />
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
                  {t('labels.billingAddress')} *
                </label>
                <textarea
                  name="billingAddress"
                  value={formData.billingAddress}
                  onChange={handleInputChange}
                  className={`w-full px-6 py-4 bg-white border rounded-2xl outline-none transition-all font-bold h-28 resize-none shadow-sm placeholder:text-gray-300 ${
                    fieldErrors.billingAddress
                      ? 'border-red-500 ring-2 ring-red-100 bg-red-50/10'
                      : 'border-gray-300 focus:ring-2 focus:ring-red-100'
                  }`}
                  placeholder={t('placeholders.billing')}
                />
              </div>
            </div>
          </div>

          {/* Payment Method Selector (Shown for Greater China) */}
          {isGreaterChina && (
            <div className="space-y-3">
              <label className="text-[11px] font-black uppercase text-gray-600 ml-1">
                {isCn ? '选择支付方式' : 'Payment Method'} *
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
                    <div className="text-xs font-black text-gray-900 uppercase tracking-wider">
                      {isCn ? '线下支付 (支付宝 / 微信)' : 'Offline Payment (Alipay / WeChat Pay)'}
                    </div>
                    <div className="text-[11px] text-emerald-600 font-bold mt-0.5">
                      {isCn ? '免收管理手续费 (0%)' : '0% Admin Tax'}
                    </div>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Pricing Summary Card */}
          {!pricing ? (
            <div className="p-8 bg-gray-100 rounded-[2.5rem] animate-pulse flex flex-col items-center justify-center space-y-2">
              <div className="text-gray-400 font-black text-[10px] uppercase tracking-widest">
                {commonT('loading')}
              </div>
            </div>
          ) : (
            <div className="p-8 bg-gradient-to-br from-[#0f172a] to-[#1e3a8a] text-white rounded-[2.5rem] shadow-2xl relative overflow-hidden border border-white/10">
              <div className="absolute top-0 right-0 p-8 opacity-10">
                <CreditCard size={120} />
              </div>
              <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-blue-200/50 mb-6">
                {t('membership.payment')}
              </h4>
              <div className="space-y-4 relative z-10">
                <div className="flex justify-between items-center text-blue-50/70 text-sm">
                  <span className="font-medium">
                    {locale === 'cn' ? planDetails.nameZh || planDetails.name : planDetails.name}
                  </span>
                  <span className="font-bold">
                    {currencyCode} {pricing.subtotal.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between items-center text-blue-50/70 text-sm">
                  <span className="font-medium">
                    {t('tickets.adminTax')} ({paymentMethod === 'offline' ? '0' : pricing.taxPercentage}%)
                  </span>
                  <span className="font-bold">
                    + {currencyCode} {pricing.tax.toFixed(2)}
                  </span>
                </div>
                <div className="h-[1px] bg-white/10 my-6"></div>
                <div className="flex justify-between items-end">
                  <span className="text-blue-200 text-[10px] font-black uppercase tracking-widest pb-1">
                    {t('tickets.totalPayable')}
                  </span>
                  <span className="text-4xl font-black text-white">
                    {currencyCode} {pricing.total.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-center space-x-3 p-5 bg-green-50/30 rounded-3xl border border-green-100/50">
            <ShieldCheck size={20} className="text-green-600" />
            <div className="text-[10px] font-black text-green-700 uppercase tracking-widest text-center">
              Secure 256-bit SSL encrypted payment
            </div>
          </div>
        </div>
      )}

      {/* Form Navigation Controls */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 p-6 z-[90] lg:relative lg:bg-transparent lg:border-t-0 lg:p-0">
        <div className="max-w-xl mx-auto flex items-center space-x-4">
          {step > 1 && (
            <button
              type="button"
              onClick={() => {
                setStep(step - 1);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="flex-1 lg:flex-none border border-gray-300 bg-white py-4 px-8 rounded-2xl text-gray-600 font-black flex items-center justify-center hover:bg-gray-50 transition-all uppercase tracking-widest text-[11px] shadow-sm"
            >
              <ChevronLeft size={18} className="mr-1" />
              {commonT('back')}
            </button>
          )}
          <button
            type="button"
            onClick={handleNext}
            disabled={loading}
            className="flex-[2] bg-[var(--color-cmf-red)] text-white py-4 px-10 rounded-2xl font-black flex items-center justify-center shadow-2xl shadow-red-200 hover:bg-black transition-all uppercase tracking-widest text-[11px] disabled:opacity-50"
          >
            {loading ? (
              commonT('loading')
            ) : step === 3 ? (
              paymentMethod === 'offline' ? (
                isCn ? '提交申请并联系客服' : 'Submit Application & Contact PIC'
              ) : (
                t('tickets.proceedPayment')
              )
            ) : (
              commonT('next')
            )}
            <ChevronRight size={18} className="ml-1" />
          </button>
        </div>
      </div>
    </div>
  );
}
