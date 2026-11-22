'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { 
  Home, User, Mail, Phone, MapPin, Building, 
  Save, Lock, CheckCircle2, AlertCircle, Eye, EyeOff, Camera
} from 'lucide-react';
import { getFullImageUrl } from '@/lib/api';
import ImageCropper from '@/components/ImageCropper';

export default function ProfilePage() {
  const t = useTranslations('Forms');
  const commonT = useTranslations('Common');
  const homepageT = useTranslations('Homepage');
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  const [portraitPhoto, setPortraitPhoto] = useState<Blob | null>(null);
  const [portraitPhotoPreview, setPortraitPhotoPreview] = useState<string>('');

  // Clean up object URLs on unmount to prevent memory leaks
  useEffect(() => {
    return () => {
      if (portraitPhotoPreview && portraitPhotoPreview.startsWith('blob:')) {
        URL.revokeObjectURL(portraitPhotoPreview);
      }
    };
  }, [portraitPhotoPreview]);
  const searchParams = useSearchParams();
  const isForcedChange = searchParams.get('forceChange') === 'true';
  
  // Password Change State
  const [pwData, setPwData] = useState({ currentPassword: '', password: '', passwordConfirmation: '' });
  const [pwLoading, setPwLoading] = useState(false);
  const [showPw, setShowPw] = useState({ current: false, new: false, confirm: false });
  const [availableSizes, setAvailableSizes] = useState<string[]>(['S', 'M', 'L', 'XL', 'XXL']);
  const [globalSettings, setGlobalSettings] = useState<any>(null);

  const router = useRouter();
  const params = useParams();
  const locale = params.locale || 'en';
  const strapiUrl = process.env.NEXT_PUBLIC_STRAPI_URL || 'http://localhost:1339';

  const isProfileEditOpen = (() => {
    if (!globalSettings) return true;
    const now = new Date();
    if (globalSettings.profileEditStartDate) {
      const start = new Date(globalSettings.profileEditStartDate);
      start.setHours(0, 0, 0, 0);
      if (now < start) return false;
    }
    if (globalSettings.profileEditEndDate) {
      const end = new Date(globalSettings.profileEditEndDate);
      end.setHours(23, 59, 59, 999);
      if (now > end) return false;
    }
    return true;
  })();

  useEffect(() => {
    fetchProfile();
    fetch(`${strapiUrl}/api/global-setting?populate=*`)
      .then((res) => res.json())
      .then((json) => {
        if (json?.data) {
          setGlobalSettings(json.data);
        }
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
          if (sizes.length > 0) setAvailableSizes(sizes);
        }
      })
      .catch(() => {});
  }, []);

  const fetchProfile = async () => {
    const token = localStorage.getItem('cmf_token');
    if (!token) {
      router.push(`/${locale}/login`);
      return;
    }

    try {
      const res = await fetch(`${strapiUrl}/api/profiles/me`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const result = await res.json();
      if (result.data) {
        setProfile(result.data);
        if (result.data.portraitPhoto) {
          setPortraitPhotoPreview(getFullImageUrl(result.data.portraitPhoto.url) || '');
        }
      }
    } catch (err) {
      console.error('Profile fetch failed');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isProfileEditOpen) {
      setMessage({ 
        type: 'error', 
        text: locale === 'cn' 
          ? '会员资料修改窗口已截止，如需修改请联系负责人。' 
          : 'Profile editing is closed. Please contact Person-In-Charge (PIC) to update your details.' 
      });
      return;
    }
    setSaving(true);
    setMessage(null);

    const token = localStorage.getItem('cmf_token');
    try {
      let photoId = null;

      if (portraitPhoto) {
        const formData = new FormData();
        formData.append('files', portraitPhoto, `${profile.firstName}_portrait.jpg`);
        
        const uploadRes = await fetch(`${strapiUrl}/api/upload`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: formData
        });
        
        if (uploadRes.ok) {
          const uploadData = await uploadRes.json();
          photoId = uploadData[0]?.id;
        } else {
          throw new Error('Photo upload failed');
        }
      }

      const res = await fetch(`${strapiUrl}/api/profiles/update-me`, {
        method: 'PUT',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}` 
        },
        body: JSON.stringify({
          data: {
            firstName: profile.firstName,
            lastName: profile.lastName,
            chineseName: profile.chineseName,
            phone: profile.phone,
            companyName: profile.companyName,
            designation: profile.designation,
            country: profile.country,
            gender: profile.gender,
            tShirtSize: profile.tShirtSize,
            pastYearIncome: profile.pastYearIncome,
            ...(photoId ? { portraitPhoto: photoId } : {})
          }
        })
      });

      if (res.ok) {
        setMessage({ type: 'success', text: t('profile.updateSuccess') });
        setPortraitPhoto(null);
        fetchProfile();
      } else {
        throw new Error('Update failed');
      }
    } catch (err) {
      setMessage({ type: 'error', text: t('profile.updateError') });
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwData.password !== pwData.passwordConfirmation) {
      setMessage({ type: 'error', text: t('auth.passwordMismatch') });
      return;
    }

    if (pwData.password === pwData.currentPassword) {
      setMessage({ type: 'error', text: "New password cannot be the same as current password" });
      return;
    }

    setPwLoading(true);
    const token = localStorage.getItem('cmf_token');
    
    try {
      const res = await fetch(`${strapiUrl}/api/auth/change-password`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}` 
        },
        body: JSON.stringify(pwData)
      });

      if (res.ok) {
        setMessage({ type: 'success', text: t('auth.passwordSuccess') });
        setPwData({ currentPassword: '', password: '', passwordConfirmation: '' });
        
        // 🔐 Clear the "mustChangePassword" flag if this was a forced change
        if (isForcedChange) {
           await fetch(`${strapiUrl}/api/orders/clear-password-flag`, {
             method: 'POST',
             headers: { Authorization: `Bearer ${token}` }
           });
           // Refresh to standard dashboard after a short delay
           setTimeout(() => router.push(`/${locale}/dashboard`), 2000);
        }
      } else {
        const error = await res.json();
        throw new Error(error.error?.message || 'Password change failed');
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setPwLoading(false);
    }
  };

  if (loading) return <div className="p-20 text-center animate-pulse font-black uppercase tracking-widest text-gray-400">{commonT('loading')}</div>;

  if (!profile) {
    return (
      <div className="max-w-md mx-auto p-12 bg-white rounded-[2.5rem] border border-gray-100 shadow-sm text-center space-y-6 mt-12 animate-in fade-in duration-500">
        <div className="w-16 h-16 bg-red-50 text-[#E63946] rounded-full flex items-center justify-center mx-auto mb-4">
          <AlertCircle size={28} />
        </div>
        <h2 className="text-xl font-black text-gray-900 uppercase tracking-tight">Profile Not Found</h2>
        <p className="text-gray-500 text-xs font-bold leading-relaxed">
          We could not retrieve a member profile linked to your user account. Please log in again or contact an administrator.
        </p>
        <div className="pt-4">
          <button 
            onClick={() => {
              localStorage.removeItem('cmf_token');
              router.push(`/${locale}/login`);
            }}
            className="w-full py-4 bg-black text-white rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-[#E63946] transition-all"
          >
            Back to Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-10 pb-20 px-4 animate-in fade-in duration-700">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-black text-gray-900 tracking-tight">{t('profile.editProfile')}<span className="text-[#E63946]">.</span></h1>
        </div>
        <Link href={`/${locale}`} className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-100 rounded-xl text-[10px] font-black uppercase tracking-widest text-gray-500 hover:text-[#E63946] transition-all shadow-sm">
          <Home size={14} /> {t('profile.goHome')}
        </Link>
      </div>

      {message && (
        <div className={`p-4 rounded-2xl flex items-center gap-3 animate-in slide-in-from-top duration-300 ${
          message.type === 'success' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-red-50 text-red-700 border border-red-100'
        }`}>
          {message.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <p className="text-xs font-bold uppercase tracking-tight">{message.text}</p>
        </div>
      )}

      {!isProfileEditOpen && (
        <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 flex items-start gap-4 shadow-sm animate-in fade-in duration-300">
          <AlertCircle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1.5 text-xs">
            <h4 className="font-black text-sm uppercase tracking-tight text-amber-900">
              {locale === 'cn' ? '会员资料修改窗口已截止' : 'Profile Editing Window is Closed'}
            </h4>
            <p className="text-amber-800 leading-relaxed">
              {locale === 'cn'
                ? '如需修改或更新您的会员资料与照片，请联系负责人员进行办理：'
                : 'To update your personal details or portrait photo, please contact the Person-In-Charge (PIC):'}
            </p>
            <div className="pt-2 flex flex-col sm:flex-row gap-3 font-semibold text-amber-900">
              <div className="bg-amber-100/70 px-3 py-1.5 rounded-lg">
                <strong>Rita:</strong> <a href="mailto:514766848@qq.com" className="underline hover:text-black">514766848@qq.com</a> | +86 18311461741
              </div>
              <div className="bg-amber-100/70 px-3 py-1.5 rounded-lg">
                <strong>Grace:</strong> <a href="mailto:cmf.internationalmarketing@gmail.com" className="underline hover:text-black">cmf.internationalmarketing@gmail.com</a> | +6012-9777148
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-6">
           <div className={`bg-white p-6 sm:p-7 rounded-[2.5rem] border border-gray-100 shadow-sm space-y-5 ${!isProfileEditOpen ? 'opacity-80' : ''}`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <Camera size={18} className="text-[#E63946]" />
                  <h4 className="text-sm font-black uppercase tracking-tight text-gray-900">
                    {t('labels.uploadPortrait')}
                  </h4>
                </div>
                <div className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                  3:4 Ratio Required
                </div>
              </div>

              {/* Instruction text requested */}
              <p className="text-xs font-medium text-gray-500 leading-relaxed text-left">
                {locale === 'cn'
                  ? '请上传高清半身照。照片将用于得奖者个人海报制作。仅限 JPG 及 PNG 格式，最大 10MB。'
                  : "Kindly upload the HD half body. Photo will be used for achiever's poster. Limit it to JPG and PNG, max 10MB."}
              </p>

              {/* Sample Reference Image */}
              <div className="p-4 bg-gray-50 border border-gray-100 rounded-2xl flex items-center gap-4 text-left">
                <div className="w-16 h-20 rounded-xl overflow-hidden bg-gray-200 shrink-0 border border-gray-200">
                  <img
                    src="/images/sample-portrait.jpg"
                    alt="Sample Portrait"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="text-left space-y-1">
                  <span className="text-xs font-black uppercase tracking-wider text-gray-800 block">
                    {locale === 'cn' ? '标准半身照参考示例' : 'Sample Portrait Reference'}
                  </span>
                  <p className="text-[11px] text-gray-500 font-medium leading-normal">
                    {locale === 'cn'
                      ? '请穿着正装，正面向前，五官清晰，背景简洁。'
                      : 'Professional business attire, front facing, clear facial features, plain background.'}
                  </p>
                </div>
              </div>

              {/* Interactive 3:4 Cropper & Preview */}
              <div className={`relative ${!isProfileEditOpen ? 'pointer-events-none opacity-60' : ''}`}>
                <ImageCropper 
                  onCropComplete={(blob) => {
                    setPortraitPhoto(blob);
                    if (portraitPhotoPreview && portraitPhotoPreview.startsWith('blob:')) {
                      URL.revokeObjectURL(portraitPhotoPreview);
                    }
                    setPortraitPhotoPreview(URL.createObjectURL(blob));
                  }} 
                  onClear={() => {
                    setPortraitPhoto(null);
                    if (portraitPhotoPreview && portraitPhotoPreview.startsWith('blob:')) {
                      URL.revokeObjectURL(portraitPhotoPreview);
                    }
                    setPortraitPhotoPreview('');
                  }}
                  initialImage={portraitPhotoPreview}
                />
              </div>
           </div>
        </div>

        <div className="lg:col-span-7 space-y-8">
           <form onSubmit={handleUpdateProfile} className={`bg-white p-8 rounded-[2.5rem] border border-gray-100 shadow-sm space-y-6 ${!isProfileEditOpen ? 'opacity-90' : ''}`}>
              <div className="flex items-center gap-3 pb-4 border-b border-gray-50 mb-4">
                 <User size={18} className="text-[#E63946]" />
                 <h2 className="text-sm font-black uppercase tracking-tight text-gray-900">{t('profile.personalId')}</h2>
              </div>

              <div className="grid grid-cols-2 gap-4">
                 <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase text-gray-400 ml-1">{t('labels.firstName')}</label>
                    <input 
                      disabled={!isProfileEditOpen}
                      value={profile.firstName || ''} 
                      onChange={(e) => setProfile({...profile, firstName: e.target.value})}
                      className={`w-full px-5 py-3.5 border-none rounded-2xl focus:ring-2 focus:ring-red-100 outline-none transition-all font-bold text-sm ${!isProfileEditOpen ? 'bg-gray-100/70 text-gray-500 cursor-not-allowed' : 'bg-gray-50'}`}
                    />
                 </div>
                 <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase text-gray-400 ml-1">{t('labels.lastName')}</label>
                    <input 
                      disabled={!isProfileEditOpen}
                      value={profile.lastName || ''} 
                      onChange={(e) => setProfile({...profile, lastName: e.target.value})}
                      className={`w-full px-5 py-3.5 border-none rounded-2xl focus:ring-2 focus:ring-red-100 outline-none transition-all font-bold text-sm ${!isProfileEditOpen ? 'bg-gray-100/70 text-gray-500 cursor-not-allowed' : 'bg-gray-50'}`}
                    />
                 </div>
              </div>

              <div className="space-y-2">
                 <label className="text-[10px] font-black uppercase text-gray-400 ml-1">{t('labels.chineseName')}</label>
                 <input 
                   disabled={!isProfileEditOpen}
                   value={profile.chineseName || ''} 
                   onChange={(e) => setProfile({...profile, chineseName: e.target.value})}
                   className={`w-full px-5 py-3.5 border-none rounded-2xl focus:ring-2 focus:ring-red-100 outline-none transition-all font-bold text-sm ${!isProfileEditOpen ? 'bg-gray-100/70 text-gray-500 cursor-not-allowed' : 'bg-gray-50'}`}
                   placeholder={t('placeholders.chineseName')}
                 />
              </div>

              <div className="space-y-2">
                 <label className="text-[10px] font-black uppercase text-gray-400 ml-1">{t('labels.email')} <span className="text-[8px] opacity-40">({t('profile.verified')})</span></label>
                 <div className="relative">
                    <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-300" />
                    <input readOnly value={profile.email || ''} className="w-full pl-12 pr-4 py-3.5 bg-gray-100/50 border-none rounded-2xl text-gray-400 font-bold text-sm cursor-not-allowed" />
                 </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                 <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase text-gray-400 ml-1">{t('labels.phone')}</label>
                    <div className="relative">
                       <Phone size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-300" />
                       <input 
                         disabled={!isProfileEditOpen}
                         value={profile.phone || ''} 
                         onChange={(e) => setProfile({...profile, phone: e.target.value})}
                         className={`w-full pl-10 pr-4 py-3.5 border-none rounded-2xl focus:ring-2 focus:ring-red-100 outline-none transition-all font-bold text-sm ${!isProfileEditOpen ? 'bg-gray-100/70 text-gray-500 cursor-not-allowed' : 'bg-gray-50'}`}
                       />
                    </div>
                 </div>
                 <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase text-gray-400 ml-1">{t('labels.country')}</label>
                    <div className="relative">
                       <MapPin size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-300" />
                       <input 
                         disabled={!isProfileEditOpen}
                         value={profile.country || ''} 
                         onChange={(e) => setProfile({...profile, country: e.target.value})}
                         className={`w-full pl-10 pr-4 py-3.5 border-none rounded-2xl focus:ring-2 focus:ring-red-100 outline-none transition-all font-bold text-sm ${!isProfileEditOpen ? 'bg-gray-100/70 text-gray-500 cursor-not-allowed' : 'bg-gray-50'}`}
                       />
                    </div>
                 </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                 <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase text-gray-400 ml-1">{t('labels.company')}</label>
                    <div className="relative">
                       <Building size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-300" />
                       <input 
                         disabled={!isProfileEditOpen}
                         value={profile.companyName || ''} 
                         onChange={(e) => setProfile({...profile, companyName: e.target.value})}
                         className={`w-full pl-10 pr-4 py-3.5 border-none rounded-2xl focus:ring-2 focus:ring-red-100 outline-none transition-all font-bold text-sm ${!isProfileEditOpen ? 'bg-gray-100/70 text-gray-500 cursor-not-allowed' : 'bg-gray-50'}`}
                       />
                    </div>
                 </div>
                 <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase text-gray-400 ml-1">{t('labels.designation')}</label>
                    <input 
                      disabled={!isProfileEditOpen}
                      value={profile.designation || ''} 
                      onChange={(e) => setProfile({...profile, designation: e.target.value})}
                      className={`w-full px-5 py-3.5 border-none rounded-2xl focus:ring-2 focus:ring-red-100 outline-none transition-all font-bold text-sm ${!isProfileEditOpen ? 'bg-gray-100/70 text-gray-500 cursor-not-allowed' : 'bg-gray-50'}`}
                    />
                 </div>
              </div>

               <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase text-gray-400 ml-1">{t('labels.pastYearIncome')}</label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-sm">USD</span>
                    <input 
                      disabled={!isProfileEditOpen}
                      type="number"
                      value={profile.pastYearIncome || ''} 
                      onChange={(e) => setProfile({...profile, pastYearIncome: e.target.value})}
                      className={`w-full pl-14 pr-4 py-3.5 border-none rounded-2xl focus:ring-2 focus:ring-red-100 outline-none transition-all font-bold text-sm ${!isProfileEditOpen ? 'bg-gray-100/70 text-gray-500 cursor-not-allowed' : 'bg-gray-50'}`}
                      placeholder="0.00"
                    />
                  </div>
               </div>

              <div className="grid grid-cols-2 gap-4">
                 <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase text-gray-400 ml-1">{t('labels.gender')}</label>
                    <select 
                      disabled={!isProfileEditOpen}
                      value={profile.gender || ''} 
                      onChange={(e) => setProfile({...profile, gender: e.target.value})}
                      className={`w-full px-5 py-3.5 border-none rounded-2xl focus:ring-2 focus:ring-red-100 outline-none transition-all font-bold text-sm ${!isProfileEditOpen ? 'bg-gray-100/70 text-gray-500 cursor-not-allowed' : 'bg-gray-50'}`}
                    >
                      <option value="">{t('labels.gender')}</option>
                      <option value="Male">{t('labels.male')}</option>
                      <option value="Female">{t('labels.female')}</option>
                    </select>
                 </div>
                 <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase text-gray-400 ml-1">{t('labels.tShirtSize')}</label>
                    <select 
                      disabled={!isProfileEditOpen}
                      value={profile.tShirtSize || ''} 
                      onChange={(e) => setProfile({...profile, tShirtSize: e.target.value})}
                      className={`w-full px-5 py-3.5 border-none rounded-2xl focus:ring-2 focus:ring-red-100 outline-none transition-all font-bold text-sm ${!isProfileEditOpen ? 'bg-gray-100/70 text-gray-500 cursor-not-allowed' : 'bg-gray-50'}`}
                    >
                       <option value="">{t('labels.tShirtSize')}</option>
                       {availableSizes.map((size) => (
                         <option key={size} value={size}>
                           {size}
                         </option>
                       ))}
                    </select>
                 </div>
              </div>

              <div className="pt-4">
                 {!isProfileEditOpen ? (
                   <button 
                     type="button"
                     disabled
                     className="w-full py-4 bg-gray-200 text-gray-400 rounded-2xl text-[11px] font-black uppercase tracking-[0.2em] flex items-center justify-center gap-3 cursor-not-allowed shadow-none"
                   >
                     <Lock size={16} /> {locale === 'cn' ? '资料修改已截止' : 'Profile Editing Closed'}
                   </button>
                 ) : (
                   <button 
                    disabled={saving}
                    className="w-full py-4 bg-black text-white rounded-2xl text-[11px] font-black uppercase tracking-[0.2em] flex items-center justify-center gap-3 hover:bg-[#E63946] transition-all shadow-xl shadow-gray-200"
                   >
                     {saving ? commonT('loading') : <><Save size={16} /> {t('profile.saveChanges')}</>}
                   </button>
                 )}
              </div>
           </form>

           <form onSubmit={handleChangePassword} className="bg-white p-8 rounded-[2.5rem] border border-gray-100 shadow-sm space-y-6">
              <div className="flex items-center gap-3 pb-4 border-b border-gray-50 mb-4">
                 <Lock size={18} className="text-[#E63946]" />
                 <h2 className="text-sm font-black uppercase tracking-tight text-gray-900">{t('profile.passwordDetails')}</h2>
              </div>

              <div className="space-y-2">
                 <label className="text-[10px] font-black uppercase text-gray-400 ml-1">{t('labels.currentPassword')}</label>
                 <div className="relative">
                    <input 
                      type={showPw.current ? "text" : "password"}
                      value={pwData.currentPassword}
                      onChange={(e) => setPwData({...pwData, currentPassword: e.target.value})}
                      required
                      className="w-full px-5 py-3.5 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-red-100 outline-none transition-all font-bold text-sm pr-12"
                    />
                    <button 
                      type="button" 
                      onClick={() => setShowPw({...showPw, current: !showPw.current})}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                       {showPw.current ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                 </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                 <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase text-gray-400 ml-1">{t('labels.newPassword')}</label>
                    <div className="relative">
                       <input 
                         type={showPw.new ? "text" : "password"}
                         value={pwData.password}
                         onChange={(e) => setPwData({...pwData, password: e.target.value})}
                         required
                         className="w-full px-5 py-3.5 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-red-100 outline-none transition-all font-bold text-sm pr-12"
                       />
                       <button 
                         type="button" 
                         onClick={() => setShowPw({...showPw, new: !showPw.new})}
                         className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                       >
                          {showPw.new ? <EyeOff size={16} /> : <Eye size={16} />}
                       </button>
                    </div>
                 </div>
                 <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase text-gray-400 ml-1">{t('labels.confirmPassword')}</label>
                    <div className="relative">
                       <input 
                         type={showPw.confirm ? "text" : "password"}
                         value={pwData.passwordConfirmation}
                         onChange={(e) => setPwData({...pwData, passwordConfirmation: e.target.value})}
                         required
                         className="w-full px-5 py-3.5 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-red-100 outline-none transition-all font-bold text-sm pr-12"
                       />
                       <button 
                         type="button" 
                         onClick={() => setShowPw({...showPw, confirm: !showPw.confirm})}
                         className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                       >
                          {showPw.confirm ? <EyeOff size={16} /> : <Eye size={16} />}
                       </button>
                    </div>
                 </div>
              </div>

              <div className="pt-4">
                 <button 
                  disabled={pwLoading}
                  className="w-full py-4 bg-gray-100 text-gray-900 rounded-2xl text-[11px] font-black uppercase tracking-[0.2em] flex items-center justify-center gap-3 hover:bg-gray-900 hover:text-white transition-all"
                 >
                   {pwLoading ? commonT('loading') : t('profile.changePassword')}
                 </button>
              </div>
           </form>
        </div>
      </div>
      {isForcedChange && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 backdrop-blur-xl bg-white/40">
           <div className="w-full max-w-lg bg-white rounded-[3rem] shadow-[0_50px_100px_rgba(0,0,0,0.15)] border border-gray-100 overflow-hidden animate-in zoom-in-95 duration-500">
              <div className="bg-gray-900 p-10 text-center space-y-4">
                 <div className="inline-flex p-4 bg-[#E63946] rounded-[1.5rem] text-white shadow-lg">
                    <Lock size={32} />
                 </div>
                 <h2 className="text-2xl font-black text-white tracking-tight uppercase">{t('auth.securityUpdateTitle')}</h2>
                 <p className="text-gray-400 text-xs font-medium leading-relaxed">
                   {t('auth.securityUpdateSub')}
                 </p>
              </div>

              <div className="p-10 space-y-6">
                 {message && (
                    <div className={`p-4 rounded-2xl flex items-center gap-3 ${
                      message.type === 'success' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-red-50 text-red-700 border border-red-100'
                    }`}>
                      {message.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
                      <p className="text-[10px] font-black uppercase tracking-tight">{message.text}</p>
                    </div>
                 )}

                 <form onSubmit={handleChangePassword} className="space-y-6">
                    <div className="space-y-2">
                       <label className="text-[12px] font-black uppercase text-gray-400 ml-1">{t('labels.currentPassword')}</label>
                       <div className="relative">
                          <input 
                            type={showPw.current ? "text" : "password"}
                            value={pwData.currentPassword}
                            onChange={(e) => setPwData({...pwData, currentPassword: e.target.value})}
                            required
                            className="w-full px-6 py-4 bg-gray-50 border-none rounded-2xl focus:ring-4 focus:ring-red-50 outline-none transition-all font-bold text-sm pr-12"
                          />
                          <button 
                            type="button" 
                            onClick={() => setShowPw({...showPw, current: !showPw.current})}
                            className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                          >
                             {showPw.current ? <EyeOff size={18} /> : <Eye size={18} />}
                          </button>
                       </div>
                    </div>

                    <div className="space-y-2">
                       <label className="text-[12px] font-black uppercase text-gray-400 ml-1">{t('labels.newPassword')}</label>
                       <div className="relative">
                          <input 
                            type={showPw.new ? "text" : "password"}
                            value={pwData.password}
                            onChange={(e) => setPwData({...pwData, password: e.target.value})}
                            required
                            className="w-full px-6 py-4 bg-gray-50 border-none rounded-2xl focus:ring-4 focus:ring-red-50 outline-none transition-all font-bold text-sm pr-12"
                          />
                          <button 
                            type="button" 
                            onClick={() => setShowPw({...showPw, new: !showPw.new})}
                            className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                          >
                             {showPw.new ? <EyeOff size={18} /> : <Eye size={18} />}
                          </button>
                       </div>
                    </div>

                    <div className="space-y-2">
                       <label className="text-[12px] font-black uppercase text-gray-400 ml-1">{t('labels.confirmPassword')}</label>
                       <div className="relative">
                          <input 
                            type={showPw.confirm ? "text" : "password"}
                            value={pwData.passwordConfirmation}
                            onChange={(e) => setPwData({...pwData, passwordConfirmation: e.target.value})}
                            required
                            className="w-full px-6 py-4 bg-gray-50 border-none rounded-2xl focus:ring-4 focus:ring-red-50 outline-none transition-all font-bold text-sm pr-12"
                          />
                          <button 
                            type="button" 
                            onClick={() => setShowPw({...showPw, confirm: !showPw.confirm})}
                            className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                          >
                             {showPw.confirm ? <EyeOff size={18} /> : <Eye size={18} />}
                          </button>
                       </div>
                    </div>

                    <button 
                      disabled={pwLoading}
                      className="w-full py-5 bg-gray-900 text-white rounded-2xl text-[11px] font-black uppercase tracking-[0.3em] flex items-center justify-center gap-3 hover:bg-[#E63946] transition-all shadow-2xl shadow-red-100 mt-4"
                    >
                      {pwLoading ? commonT('loading') : t('profile.changePassword')}
                    </button>
                 </form>
              </div>
           </div>
        </div>
      )}
    </div>
  );
}
