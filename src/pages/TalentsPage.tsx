import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Users, Search, MapPin, ShieldCheck, MessageSquare,
  Briefcase, Clock, UserCheck, AlertCircle, Plus,
  X, ChevronsUpDown, Send
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { DEFAULT_CITY, SANAA_DISTRICTS, SHIFT_OPTIONS } from '@/types';

interface TalentProfile {
  id: string;
  full_name: string | null;
  city?: string | null;
  district?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
  skills?: string[] | null;
  desired_roles?: string[] | null;
  available_shifts?: string[] | null;
  experience_years?: number | null;
  is_available_now?: boolean;
  is_verified?: boolean;
}

const ROLE_FILTERS = [
  { id: 'الكل', label: 'الكل' },
  { id: 'باريستا', label: 'باريستا' },
  { id: 'كاشير', label: 'كاشير' },
  { id: 'طباخ', label: 'طباخ' },
  { id: 'نادل', label: 'نادل صالة' },
  { id: 'ضيافة', label: 'ضيافة وتجهيز' },
  { id: 'إشراف', label: 'إشراف وإدارة' },
];

const ALL_SANAA_DISTRICTS = Array.from(
  new Set([
    ...SANAA_DISTRICTS,
    'شارع تعز',
    'الستين الجنوبي',
    'الستين الشمالي',
    'الحصبة',
    'بيت بوس',
    'دار سلم',
    'مذبح',
    'شملان',
    'التلفزيون',
    'الجراف',
    'باب اليمن',
  ])
);

const SHIFT_LABELS: Record<string, string> = Object.fromEntries(
  SHIFT_OPTIONS.map((s) => [s.value, s.label])
);

function getRoleLogoSvg(roleId: string) {
  switch (roleId) {
    case 'باريستا':
      return (
        <svg viewBox="0 0 40 40" className="w-8 h-8" fill="none">
          <path d="M12 15h16l-1.8 18H13.8L12 15z" stroke="#1E293B" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M12.6 20.5h14.8l-.6 6.5H13.2l-.6-6.5z" fill="#312E81" />
          <path d="M10 15h20v-2.5a1.5 1.5 0 0 0-1.5-1.5h-17A1.5 1.5 0 0 0 10 12.5V15z" stroke="#1E293B" strokeWidth="1.8" />
          <path d="M17 7.5c0-1.3 1.2-1.8 1.2-3M23 7.5c0-1.3 1.2-1.8 1.2-3" stroke="#0D9488" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'كاشير':
      return (
        <svg viewBox="0 0 40 40" className="w-8 h-8" fill="none">
          <rect x="8" y="18" width="24" height="13" rx="2.5" stroke="#1E293B" strokeWidth="1.8" />
          <rect x="12" y="8" width="16" height="10" rx="2" fill="#312E81" stroke="#1E293B" strokeWidth="1.8" />
          <path d="M15 12h10" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="14" cy="23" r="1.2" fill="#0D9488" />
          <circle cx="20" cy="23" r="1.2" fill="#0D9488" />
          <circle cx="26" cy="23" r="1.2" fill="#0D9488" />
          <path d="M13 27.5h14" stroke="#1E293B" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'طباخ':
      return (
        <svg viewBox="0 0 40 40" className="w-8 h-8" fill="none">
          <path
            d="M12 22v8h16v-8c3.3 0 6-2.4 6-5.3S31.3 11.4 28 11.4c-.6 0-1.2.1-1.8.3A6.8 6.8 0 0 0 20 7.5a6.8 6.8 0 0 0-6.2 4.2c-.6-.2-1.2-.3-1.8-.3-3.3 0-6 2.4-6 5.3S8.7 22 12 22z"
            stroke="#1E293B"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <rect x="12" y="26" width="16" height="5" rx="1.2" fill="#312E81" stroke="#1E293B" strokeWidth="1.8" />
          <path d="M16.5 17.5v3.5M20 16.5v4.5M23.5 17.5v3.5" stroke="#0D9488" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'نادل':
      return (
        <svg viewBox="0 0 40 40" className="w-8 h-8" fill="none">
          <path d="M9 25a11 11 0 0 1 22 0H9z" stroke="#1E293B" strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="20" cy="11.5" r="2.2" fill="#0D9488" stroke="#1E293B" strokeWidth="1.6" />
          <rect x="6" y="25" width="28" height="4.2" rx="2" fill="#312E81" stroke="#1E293B" strokeWidth="1.8" />
          <path d="M13.5 20.5a6.5 6.5 0 0 1 6.5-5" stroke="#1E293B" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'ضيافة':
      return (
        <svg viewBox="0 0 40 40" className="w-8 h-8" fill="none">
          <rect x="12" y="16" width="11" height="16" rx="2.5" fill="#312E81" stroke="#1E293B" strokeWidth="1.8" />
          <path d="M15.5 16v-4h4v4M12 11h10l3 2" stroke="#1E293B" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M28.5 9.5v3M27 11h3M31.5 14v2M30.5 15h2" stroke="#0D9488" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'إشراف':
      return (
        <svg viewBox="0 0 40 40" className="w-8 h-8" fill="none">
          <rect x="8" y="14" width="24" height="17" rx="3" stroke="#1E293B" strokeWidth="1.8" />
          <path d="M15 14v-3a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v3" stroke="#1E293B" strokeWidth="1.8" />
          <path d="M8 20h24v3.5a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V20z" fill="#312E81" stroke="#1E293B" strokeWidth="1.6" />
          <rect x="18" y="19" width="4" height="4" rx="1" fill="#0D9488" stroke="#1E293B" strokeWidth="1.5" />
        </svg>
      );

    case 'الكل':
    default:
      return (
        <svg viewBox="0 0 40 40" className="w-8 h-8" fill="none">
          <rect x="9" y="9" width="9" height="9" rx="2" fill="#312E81" stroke="#1E293B" strokeWidth="1.8" />
          <rect x="22" y="9" width="9" height="9" rx="2" stroke="#1E293B" strokeWidth="1.8" />
          <rect x="9" y="22" width="9" height="9" rx="2" stroke="#1E293B" strokeWidth="1.8" />
          <rect x="22" y="22" width="9" height="9" rx="2" fill="#0D9488" stroke="#1E293B" strokeWidth="1.8" />
        </svg>
      );
  }
}

function TalentAvatar({
  avatarUrl,
  displayName,
  size = 48,
}: {
  avatarUrl?: string | null;
  displayName: string;
  size?: number;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const showImg = Boolean(avatarUrl && avatarUrl.trim() && !imgFailed);

  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        minWidth: `${size}px`,
        minHeight: `${size}px`,
        maxWidth: `${size}px`,
        maxHeight: `${size}px`,
      }}
      className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-gradient-to-br from-[#312E81] to-[#0D9488] flex items-center justify-center text-white font-extrabold text-base shadow-2xs shrink-0 select-none"
    >
      {showImg ? (
        <img
          src={avatarUrl!}
          alt={displayName}
          style={{
            width: `${size}px`,
            height: `${size}px`,
            objectFit: 'cover',
            display: 'block',
          }}
          className="w-full h-full object-cover"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <span>{displayName.charAt(0)}</span>
      )}
    </div>
  );
}

export default function TalentsPage() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const [talents, setTalents] = useState<TalentProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRole, setSelectedRole] = useState('الكل');
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [selectedShift, setSelectedShift] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [onlyVerified, setOnlyVerified] = useState(false);
  const [detailPerson, setDetailPerson] = useState<TalentProfile | null>(null);

  const isBusiness = (profile?.account_type as string) === 'business';
  const canAddSkill = !isBusiness;

  const stripScrollRef = useRef<HTMLDivElement | null>(null);
  const [activeDot, setActiveDot] = useState(0);

  const handleStripScroll = () => {
    const el = stripScrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0) {
      setActiveDot(0);
      return;
    }
    const progress = Math.abs(el.scrollLeft) / maxScroll;
    const index = Math.min(2, Math.max(0, Math.round(progress * 2)));
    setActiveDot(index);
  };

  const fetchTalents = useCallback(async () => {
    setLoading(true);
    setFetchError(null);

    const { data, error } = await supabase
      .from('public_profiles')
      .select('id, full_name, city, district, bio, avatar_url, skills, desired_roles, available_shifts, experience_years, is_available_now, is_verified')
      .in('account_type', ['individual', 'provider'])
      .eq('city', DEFAULT_CITY)
      .order('is_verified', { ascending: false });

    if (error) {
      setFetchError('تعذر تحميل قائمة الموظفين المتاحين حالياً، يرجى المحاولة مرة أخرى.');
      setTalents([]);
    } else {
      setTalents((data as TalentProfile[]) || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchTalents();
  }, [fetchTalents]);

  const notifyTalentOfRequest = async (targetPerson: TalentProfile) => {
    if (!profile || !isBusiness) return;

    const senderName =
      (profile as { business_name?: string | null }).business_name?.trim() ||
      profile.full_name?.trim() ||
      'منشأة في مِهرة';

    const title = `طلب عمل جديد من ${senderName}`;
    const body = `ترغب منشأة "${senderName}" في التواصل معك بخصوص فرصة عمل / شفت في ${DEFAULT_CITY}.`;
    const link = `/messages?to=${profile.id}`;

    try {
      await supabase.from('notifications').insert({
        user_id: targetPerson.id,
        type: 'order',
        title,
        body,
        link,
        is_read: false,
      });

      await supabase.functions.invoke('send-push', {
        body: {
          user_id: targetPerson.id,
          title,
          body,
          link,
        },
      });
    } catch {
      // عدم تعطيل الانتقال للمحادثة إذا تعذر إرسال الإشعار الخارجي
    }
  };

  const handleDirectContact = async (targetPerson: TalentProfile) => {
    if (!profile) {
      navigate('/auth/signin', { state: { from: '/talents' } });
      return;
    }
    if (profile.id === targetPerson.id) {
      navigate('/profile');
      return;
    }

    if (isBusiness) {
      void notifyTalentOfRequest(targetPerson);
    }

    navigate(`/messages?to=${targetPerson.id}`);
  };

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedRole('الكل');
    setSelectedDistrict('');
    setSelectedShift('');
    setOnlyAvailable(false);
    setOnlyVerified(false);
  };

  const filteredTalents = useMemo(() => {
    return talents.filter((t) => {
      if (onlyAvailable && t.is_available_now === false) return false;
      if (onlyVerified && !t.is_verified) return false;

      if (selectedDistrict) {
        const personDistrict = String(t.district || '').trim();
        if (!personDistrict.includes(selectedDistrict.trim())) return false;
      }

      if (selectedShift) {
        const shifts = Array.isArray(t.available_shifts) ? t.available_shifts : [];
        if (!shifts.includes(selectedShift)) return false;
      }

      const displayName = (t.full_name || '').toLowerCase();
      const districtText = (t.district || '').toLowerCase();
      const skillsText = [...(t.skills || []), ...(t.desired_roles || [])].join(' ').toLowerCase();
      const fullText = `${displayName} ${districtText} ${(t.bio || '').toLowerCase()} ${skillsText}`;

      const matchesRole =
        selectedRole === 'الكل' || fullText.includes(selectedRole.toLowerCase());

      const q = searchQuery.trim().toLowerCase();
      const matchesQuery = !q || fullText.includes(q);

      return matchesRole && matchesQuery;
    });
  }, [talents, onlyAvailable, onlyVerified, selectedDistrict, selectedShift, selectedRole, searchQuery]);

  const hasActiveFilters = Boolean(
    searchQuery || selectedRole !== 'الكل' || selectedDistrict || selectedShift || onlyAvailable || onlyVerified
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24 md:pb-12">
      <div className="mx-auto max-w-6xl px-4 pt-5 space-y-5">
        {/* 1. بطاقة الترويسة المدمجة */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-4 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-start justify-between gap-2.5">
            <div className="space-y-1">
              <h1 className="text-lg sm:text-2xl font-black text-slate-900 tracking-tight leading-snug">
                الموظفون المتاحون للشفتات
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                كفاءات وخبرات جاهزة للتغطية الفورية والعمل الجزئي في أحياء {DEFAULT_CITY}
              </p>
            </div>

            <span className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#EEF2FF] text-[#312E81] border border-indigo-200/70 text-xs font-extrabold">
              <MapPin size={13} className="text-[#0D9488]" />
              <span>{selectedDistrict ? `${DEFAULT_CITY} - ${selectedDistrict}` : DEFAULT_CITY}</span>
            </span>
          </div>

          <div className={`grid gap-2.5 pt-0.5 ${canAddSkill ? 'grid-cols-2' : 'grid-cols-1 sm:max-w-xs'}`}>
            {canAddSkill && (
              <Link
                to="/add-skill"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-gradient-to-l from-[#3730A3] to-[#0D9488] hover:opacity-95 text-white text-xs sm:text-sm font-bold shadow-sm transition-all active:scale-[0.98]"
              >
                <Plus size={16} strokeWidth={2.5} className="shrink-0" />
                <span>أضف خبرتك</span>
              </Link>
            )}

            <Link
              to="/jobs"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-slate-50 hover:bg-[#EEF2FF]/70 text-slate-800 hover:text-[#312E81] border border-slate-200/90 text-xs sm:text-sm font-bold transition-all active:scale-[0.98]"
            >
              <Briefcase size={16} className="text-[#3730A3] shrink-0" />
              <span>الشفتات المتاحة</span>
            </Link>
          </div>
        </section>

        {/* 2. شريط البحث والفلاتر وشرائح التخصصات */}
        <section className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="relative sm:col-span-2">
              <Search size={18} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`ابحث بالاسم أو الخبرة في ${DEFAULT_CITY}: باريستا، كاشير، طباخ...`}
                className="w-full bg-white border border-slate-200/90 rounded-2xl pr-10 pl-9 py-2.5 sm:py-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#312E81]/15 focus:border-[#312E81] transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="مسح البحث"
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            <div className="relative">
              <select
                value={selectedDistrict}
                onChange={(e) => setSelectedDistrict(e.target.value)}
                aria-label={`اختر الحي في ${DEFAULT_CITY}`}
                className="w-full appearance-none bg-white border border-slate-200/90 rounded-2xl pr-3.5 pl-9 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-slate-700 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#312E81]/15 focus:border-[#312E81] transition-all cursor-pointer"
              >
                <option value="">كل أحياء {DEFAULT_CITY}</option>
                {ALL_SANAA_DISTRICTS.map((dist) => (
                  <option key={dist} value={dist}>
                    حي {dist}
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                <ChevronsUpDown size={15} />
              </span>
            </div>

            <div className="relative">
              <select
                value={selectedShift}
                onChange={(e) => setSelectedShift(e.target.value)}
                aria-label="اختر الشفت المتاح"
                className="w-full appearance-none bg-white border border-slate-200/90 rounded-2xl pr-3.5 pl-9 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-slate-700 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#312E81]/15 focus:border-[#312E81] transition-all cursor-pointer"
              >
                <option value="">كل أوقات الشفت</option>
                {SHIFT_OPTIONS.map((shift) => (
                  <option key={shift.value} value={shift.value}>
                    {shift.label}
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                <ChevronsUpDown size={15} />
              </span>
            </div>
          </div>

          <div className="pt-1 md:hidden">
            <div
              ref={stripScrollRef}
              onScroll={handleStripScroll}
              className="flex items-start gap-3 overflow-x-auto pb-1.5 no-scrollbar"
            >
              {ROLE_FILTERS.map((role) => {
                const isActive = selectedRole === role.id;
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => setSelectedRole(role.id)}
                    className="flex flex-col items-center shrink-0 w-[74px] focus:outline-none"
                  >
                    <div
                      className={`flex h-[64px] w-[64px] items-center justify-center rounded-2xl bg-white transition-all duration-200 ${
                        isActive
                          ? 'border-2 border-[#312E81] shadow-sm bg-[#EEF2FF]/40'
                          : 'border border-slate-200/80 shadow-2xs'
                      }`}
                    >
                      {getRoleLogoSvg(role.id)}
                    </div>
                    <span
                      className={`mt-1.5 text-center text-[11px] leading-tight line-clamp-2 ${
                        isActive ? 'font-extrabold text-[#312E81]' : 'font-semibold text-slate-700'
                      }`}
                    >
                      {role.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-center gap-1.5 mt-1">
              {[0, 1, 2].map((dotIdx) => (
                <span
                  key={dotIdx}
                  className={`h-1.5 rounded-full transition-all duration-200 ${
                    activeDot === dotIdx ? 'w-4 bg-[#312E81]' : 'w-1.5 bg-slate-300'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {ROLE_FILTERS.map((role) => {
              const isSelected = selectedRole === role.id;
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => setSelectedRole(role.id)}
                  className={`shrink-0 px-3.5 py-2 rounded-full text-xs transition-all ${
                    isSelected
                      ? 'font-bold bg-[#312E81] text-white shadow-xs'
                      : 'font-semibold bg-white text-slate-700 border border-slate-200/90 hover:border-[#312E81]/40'
                  }`}
                >
                  {role.id === 'الكل' ? 'جميع التخصصات' : role.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => setOnlyAvailable((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                onlyAvailable
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                  : 'bg-white text-slate-700 border-slate-200/90 hover:border-emerald-300'
              }`}
            >
              <Clock size={13} />
              <span>متاحون للشفتات الفورية</span>
            </button>

            <button
              type="button"
              onClick={() => setOnlyVerified((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                onlyVerified
                  ? 'bg-sky-600 text-white border-sky-600 shadow-2xs'
                  : 'bg-white text-slate-700 border-slate-200/90 hover:border-sky-300'
              }`}
            >
              <ShieldCheck size={13} />
              <span>موثقون بالبطاقة</span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 transition-colors"
              >
                <X size={13} />
                <span>مسح الفلاتر</span>
              </button>
            )}
          </div>
        </section>

        <div className="flex items-center justify-between pt-0.5">
          <p className="text-xs font-medium text-slate-500">
            {loading ? (
              'جاري تحميل الموظفين المتاحين...'
            ) : (
              <>
                عرض <span className="font-extrabold text-slate-900">{filteredTalents.length}</span> موظف متاح في {DEFAULT_CITY}
              </>
            )}
          </p>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0D9488]">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
            تحديث مباشر
          </span>
        </div>

        {fetchError && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-error-200 bg-error-50 p-4 text-xs font-bold text-error-700">
            <div className="flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0" />
              <span>{fetchError}</span>
            </div>
            <button type="button" onClick={fetchTalents} className="underline">
              إعادة المحاولة
            </button>
          </div>
        )}

        {/* 3. شبكة بطاقات الموظفين المتاحين */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-4 animate-pulse">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-slate-200 shrink-0" />
                  <div className="space-y-2 flex-1">
                    <div className="h-4 w-2/3 rounded bg-slate-200" />
                    <div className="h-3 w-1/3 rounded bg-slate-200" />
                  </div>
                </div>
                <div className="h-16 rounded-2xl bg-slate-100" />
                <div className="h-9 rounded-xl bg-slate-200" />
              </div>
            ))}
          </div>
        ) : filteredTalents.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200/80 p-10 text-center max-w-md mx-auto my-6 space-y-3 shadow-xs">
            <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
              <Users size={28} />
            </div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
              لا توجد نتائج مطابقة في {DEFAULT_CITY} حالياً
            </h3>
            <p className="text-xs text-slate-500">
              جرّب اختيار تخصص آخر أو إزالة بعض الفلاتر لعرض جميع الموظفين المتاحين.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2.5 rounded-xl bg-[#312E81] text-white text-xs font-bold shadow-xs"
              >
                عرض كل الموظفين
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTalents.map((person) => {
              const displayName = person.full_name?.trim() || 'موظف في مِهرة';
              const isSelf = profile?.id === person.id;
              const isAvailable = person.is_available_now !== false;
              const combinedTags = [
                ...(person.skills || []),
                ...(person.desired_roles || []).filter((r) => !(person.skills || []).includes(r)),
              ];

              return (
                <article
                  key={person.id}
                  className="overflow-hidden bg-white rounded-3xl border border-slate-200/85 p-4 sm:p-5 shadow-xs hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300 group flex flex-col justify-between space-y-4"
                >
                  {/* الصف العلوي: الصورة الشخصية + الاسم + شارة التوفر */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative shrink-0">
                        <TalentAvatar
                          avatarUrl={person.avatar_url}
                          displayName={displayName}
                          size={48}
                        />
                        {isAvailable && (
                          <span
                            title="متاح الآن"
                            className="absolute -bottom-0.5 -left-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-white"
                          />
                        )}
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-sm sm:text-base font-extrabold text-slate-900 group-hover:text-[#312E81] transition-colors truncate">
                            {displayName}
                          </h3>
                          {person.is_verified && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200/70 text-[10px] font-bold shrink-0">
                              <ShieldCheck size={11} className="text-sky-500" />
                              <span>موثق</span>
                            </span>
                          )}
                        </div>

                        <p className="flex items-center gap-1 text-xs font-semibold text-slate-500">
                          <MapPin size={13} className="text-[#3730A3] shrink-0" />
                          <span className="truncate">
                            {DEFAULT_CITY}{person.district ? ` - حي ${person.district}` : ''}
                          </span>
                        </p>
                      </div>
                    </div>

                    {isAvailable && (
                      <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[10px] font-bold">
                        <Clock size={11} />
                        <span>متاح الآن</span>
                      </span>
                    )}
                  </div>

                  {/* بطاقة البيانات الوسطى: الخبرة والمهارات */}
                  <div className="space-y-2.5 bg-slate-50/80 rounded-2xl p-3 border border-slate-100">
                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {person.bio?.trim() || 'كادر جاهز للعمل الجزئي وتغطية الشفتات الفورية في مطاعم وكافيهات صنعاء.'}
                    </p>

                    <div className="flex flex-wrap gap-1.5">
                      {(person.experience_years ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-50/90 border border-amber-200/80 text-amber-800 text-[11px] font-bold">
                          <Briefcase size={11} className="text-amber-600" />
                          <span>خبرة {person.experience_years} سنوات</span>
                        </span>
                      )}

                      {combinedTags.length > 0 ? (
                        combinedTags.slice(0, 3).map((tag, idx) => (
                          <span
                            key={idx}
                            className="px-2.5 py-1 rounded-xl bg-[#EEF2FF] text-[#312E81] border border-indigo-200/60 text-[11px] font-bold"
                          >
                            {tag}
                          </span>
                        ))
                      ) : (
                        <span className="px-2.5 py-1 rounded-xl bg-[#EEF2FF] text-[#312E81] border border-indigo-200/60 text-[11px] font-bold">
                          تغطية شفتات فورية
                        </span>
                      )}

                      {combinedTags.length > 3 && (
                        <span className="px-2 py-1 text-[11px] font-bold text-slate-400">
                          +{combinedTags.length - 3}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* ذيل البطاقة: أزرار المعاينة والتواصل المباشر */}
                  <div className="pt-1 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDetailPerson(person)}
                      className="px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/70 text-slate-700 text-xs font-bold transition-colors"
                    >
                      التفاصيل
                    </button>

                    {isSelf ? (
                      <Link
                        to="/profile"
                        className="flex-1 py-2.5 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200/70 text-slate-800 text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
                      >
                        <UserCheck size={14} className="text-[#312E81]" />
                        <span>ملفك الشخصي</span>
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleDirectContact(person)}
                        className="flex-1 py-2.5 px-3.5 rounded-xl bg-[#312E81] hover:bg-[#3730A3] text-white text-xs font-bold shadow-2xs transition-all flex items-center justify-center gap-1.5"
                      >
                        {isBusiness ? <Send size={14} /> : <MessageSquare size={14} />}
                        <span>{isBusiness ? 'طلب للعمل' : 'تواصل مباشر'}</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. نافذة التفاصيل السريعة للموظف */}
      {detailPerson && (() => {
        const displayName = detailPerson.full_name?.trim() || 'موظف في مِهرة';
        const isSelf = profile?.id === detailPerson.id;
        const combinedTags = [
          ...(detailPerson.skills || []),
          ...(detailPerson.desired_roles || []).filter((r) => !(detailPerson.skills || []).includes(r)),
        ];
        const availableShifts = Array.isArray(detailPerson.available_shifts)
          ? detailPerson.available_shifts
          : [];

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setDetailPerson(null)}
          >
            <div
              className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 max-h-[88vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto sm:hidden" />

              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <TalentAvatar
                    avatarUrl={detailPerson.avatar_url}
                    displayName={displayName}
                    size={48}
                  />
                  <div className="min-w-0">
                    <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-1.5 truncate">
                      <span className="truncate">{displayName}</span>
                      {detailPerson.is_verified && (
                        <span className="text-sky-600 text-xs font-bold shrink-0">• موثق ✓</span>
                      )}
                    </h3>
                    <p className="text-xs font-semibold text-slate-500 mt-0.5">
                      {DEFAULT_CITY}{detailPerson.district ? ` - حي ${detailPerson.district}` : ''}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setDetailPerson(null)}
                  className="w-8 h-8 rounded-xl bg-slate-100 text-slate-500 hover:text-slate-800 flex items-center justify-center shrink-0"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-100 space-y-2.5 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">الحالة:</span>
                  <span className={`font-bold ${detailPerson.is_available_now !== false ? 'text-emerald-600' : 'text-slate-600'}`}>
                    {detailPerson.is_available_now !== false ? 'متاح للشفتات الفورية ✓' : 'غير متاح حالياً'}
                  </span>
                </div>
                {(detailPerson.experience_years ?? 0) > 0 && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">سنوات الخبرة:</span>
                    <span className="font-bold text-slate-800">{detailPerson.experience_years} سنوات</span>
                  </div>
                )}
                {availableShifts.length > 0 && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 shrink-0">الأوقات المناسبة:</span>
                    <span className="font-bold text-[#312E81] text-left">
                      {availableShifts.map((s) => SHIFT_LABELS[s] || s).join('، ')}
                    </span>
                  </div>
                )}
              </div>

              {detailPerson.bio && (
                <div>
                  <h4 className="text-xs font-extrabold text-slate-800 mb-1.5">نبذة والخبرات العملية:</h4>
                  <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line bg-slate-50/60 p-3 rounded-2xl border border-slate-100">
                    {detailPerson.bio}
                  </p>
                </div>
              )}

              {combinedTags.length > 0 && (
                <div>
                  <h4 className="text-xs font-extrabold text-slate-800 mb-1.5">المهارات والأدوار المطلوبة:</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {combinedTags.map((tag, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 rounded-xl bg-[#EEF2FF] text-[#312E81] border border-indigo-200/60 text-[11px] font-bold"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2.5 pt-1">
                {!isSelf && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailPerson;
                      setDetailPerson(null);
                      handleDirectContact(target);
                    }}
                    className="flex-1 py-3 rounded-2xl bg-[#312E81] hover:bg-[#3730A3] text-white text-xs font-bold shadow-sm transition-colors flex items-center justify-center gap-1.5"
                  >
                    {isBusiness ? <Send size={15} /> : <MessageSquare size={15} />}
                    <span>{isBusiness ? 'إرسال طلب عمل الآن' : 'تواصل مباشر الآن'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setDetailPerson(null)}
                  className={`${isSelf ? 'w-full' : ''} py-3 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200/70 text-slate-700 text-xs font-bold transition-colors`}
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}