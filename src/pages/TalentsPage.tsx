import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Users, Search, MapPin, ShieldCheck, MessageSquare,
  Briefcase, Loader2, Clock, UserCheck, AlertCircle, Plus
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

// أيقونات خطية دقيقة (Line Art) مخصصة لكل تخصص مع لمسة لون منصة مِهرة
function getRoleLogoSvg(roleId: string) {
  switch (roleId) {
    case 'باريستا':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" fill="none">
          <path d="M12 15h16l-1.8 18H13.8L12 15z" stroke="#1E293B" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M12.6 20.5h14.8l-.6 6.5H13.2l-.6-6.5z" className="fill-primary-600" />
          <path d="M10 15h20v-2.5a1.5 1.5 0 0 0-1.5-1.5h-17A1.5 1.5 0 0 0 10 12.5V15z" stroke="#1E293B" strokeWidth="1.8" />
          <path d="M17 7.5c0-1.3 1.2-1.8 1.2-3M23 7.5c0-1.3 1.2-1.8 1.2-3" stroke="#1E293B" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'كاشير':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" fill="none">
          <rect x="8" y="18" width="24" height="13" rx="2.5" stroke="#1E293B" strokeWidth="1.8" />
          <rect x="12" y="8" width="16" height="10" rx="2" className="fill-primary-600" stroke="#1E293B" strokeWidth="1.8" />
          <path d="M15 12h10" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="14" cy="23" r="1.2" fill="#1E293B" />
          <circle cx="20" cy="23" r="1.2" fill="#1E293B" />
          <circle cx="26" cy="23" r="1.2" fill="#1E293B" />
          <path d="M13 27.5h14" stroke="#1E293B" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'طباخ':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" fill="none">
          <path
            d="M12 22v8h16v-8c3.3 0 6-2.4 6-5.3S31.3 11.4 28 11.4c-.6 0-1.2.1-1.8.3A6.8 6.8 0 0 0 20 7.5a6.8 6.8 0 0 0-6.2 4.2c-.6-.2-1.2-.3-1.8-.3-3.3 0-6 2.4-6 5.3S8.7 22 12 22z"
            stroke="#1E293B"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <rect x="12" y="26" width="16" height="5" rx="1.2" className="fill-primary-600" stroke="#1E293B" strokeWidth="1.8" />
          <path d="M16.5 17.5v3.5M20 16.5v4.5M23.5 17.5v3.5" stroke="#1E293B" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'نادل':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" fill="none">
          <path d="M9 25a11 11 0 0 1 22 0H9z" stroke="#1E293B" strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="20" cy="11.5" r="2.2" className="fill-primary-600" stroke="#1E293B" strokeWidth="1.6" />
          <rect x="6" y="25" width="28" height="4.2" rx="2" className="fill-primary-600" stroke="#1E293B" strokeWidth="1.8" />
          <path d="M13.5 20.5a6.5 6.5 0 0 1 6.5-5" stroke="#1E293B" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'ضيافة':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" fill="none">
          <rect x="12" y="16" width="11" height="16" rx="2.5" className="fill-primary-600" stroke="#1E293B" strokeWidth="1.8" />
          <path d="M15.5 16v-4h4v4M12 11h10l3 2" stroke="#1E293B" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M28.5 9.5v3M27 11h3M31.5 14v2M30.5 15h2" stroke="#1E293B" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'إشراف':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" fill="none">
          <rect x="8" y="14" width="24" height="17" rx="3" stroke="#1E293B" strokeWidth="1.8" />
          <path d="M15 14v-3a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v3" stroke="#1E293B" strokeWidth="1.8" />
          <path d="M8 20h24v3.5a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V20z" className="fill-primary-600" stroke="#1E293B" strokeWidth="1.6" />
          <rect x="18" y="19" width="4" height="4" rx="1" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.5" />
        </svg>
      );

    case 'الكل':
    default:
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" fill="none">
          <rect x="9" y="9" width="9" height="9" rx="2" className="fill-primary-600" stroke="#1E293B" strokeWidth="1.8" />
          <rect x="22" y="9" width="9" height="9" rx="2" stroke="#1E293B" strokeWidth="1.8" />
          <rect x="9" y="22" width="9" height="9" rx="2" stroke="#1E293B" strokeWidth="1.8" />
          <rect x="22" y="22" width="9" height="9" rx="2" stroke="#1E293B" strokeWidth="1.8" />
        </svg>
      );
  }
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

  // إضافة الخبرة متاحة لحسابات الأفراد فقط (وتُخفى عن حسابات الشركات والمنشآت)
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

  const handleDirectContact = (targetId: string) => {
    if (!profile) {
      navigate('/auth/signin', { state: { from: '/talents' } });
      return;
    }
    if (profile.id === targetId) {
      navigate('/profile');
      return;
    }
    navigate(`/messages?to=${targetId}`);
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

  return (
    <div className="min-h-screen bg-slate-50 pb-24 md:pb-12">
      <div className="mx-auto max-w-5xl px-4 py-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-black text-slate-900">الموظفون المتاحون</h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2.5 py-0.5 text-xs font-bold text-primary-700">
                <MapPin size={12} />
                {DEFAULT_CITY}
              </span>
            </div>
            <p className="text-sm text-slate-500 mt-1">
              استعرض أصحاب الخبرة الجاهزين للشفتات والعمل الجزئي في أحياء {DEFAULT_CITY} وتواصل معهم مباشرة
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
            <Link
              to="/jobs"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-sm font-bold text-slate-700 border border-slate-200/90 shadow-sm hover:bg-slate-50 hover:border-slate-300 transition-all active:scale-[0.98]"
            >
              <Briefcase size={16} className="text-primary-600" />
              <span>الشفتات المتاحة</span>
            </Link>

            {canAddSkill && (
              <Link
                to="/add-skill"
                className="group relative inline-flex items-center justify-center gap-2.5 overflow-hidden rounded-2xl bg-gradient-to-l from-[#414998] via-primary-600 to-[#2d9dcc] px-5 py-2.5 text-sm font-black text-white shadow-lg shadow-primary-600/25 ring-1 ring-white/15 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-primary-600/35 active:scale-[0.98]"
              >
                <span
                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-white/0 via-white/15 to-white/0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                  aria-hidden="true"
                />
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/20 backdrop-blur-sm transition-transform duration-300 group-hover:rotate-90">
                  <Plus size={15} strokeWidth={2.75} />
                </span>
                <span>أضف خبرتك</span>
              </Link>
            )}
          </div>
        </div>

        <div className="rounded-2xl bg-white p-4 border border-slate-200/80 shadow-sm mb-6 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative sm:col-span-2 lg:col-span-2">
              <Search size={18} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`ابحث بالاسم أو الخبرة في ${DEFAULT_CITY}: باريستا، كاشير، طباخ...`}
                className="input-field !pr-11"
              />
            </div>

            <select
              value={selectedDistrict}
              onChange={(e) => setSelectedDistrict(e.target.value)}
              className="input-field"
            >
              <option value="">كل أحياء {DEFAULT_CITY}</option>
              {ALL_SANAA_DISTRICTS.map((dist) => (
                <option key={dist} value={dist}>
                  حي {dist}
                </option>
              ))}
            </select>

            <select
              value={selectedShift}
              onChange={(e) => setSelectedShift(e.target.value)}
              className="input-field"
            >
              <option value="">كل الشفتات</option>
              {SHIFT_OPTIONS.map((shift) => (
                <option key={shift.value} value={shift.value}>
                  {shift.label}
                </option>
              ))}
            </select>
          </div>

          {/* شريط التخصصات للجوال فقط بالأيقونات الخطية والنقاط السفلية */}
          <div className="pt-2 md:hidden">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-black text-slate-900">التخصصات</span>
              {selectedRole !== 'الكل' && (
                <button
                  type="button"
                  onClick={() => setSelectedRole('الكل')}
                  className="text-xs font-bold text-primary-600"
                >
                  عرض الكل
                </button>
              )}
            </div>

            <div
              ref={stripScrollRef}
              onScroll={handleStripScroll}
              className="flex items-start gap-3 overflow-x-auto pb-2 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
            >
              {ROLE_FILTERS.map((role) => {
                const isActive = selectedRole === role.id;
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => setSelectedRole(role.id)}
                    className="flex flex-col items-center shrink-0 w-[76px] focus:outline-none"
                  >
                    <div
                      className={`flex h-[68px] w-[68px] items-center justify-center rounded-2xl bg-white transition-all duration-200 ${
                        isActive
                          ? 'border-2 border-primary-600 shadow-sm'
                          : 'border border-slate-100 shadow-xs'
                      }`}
                    >
                      {getRoleLogoSvg(role.id)}
                    </div>
                    <span
                      className={`mt-2 text-center text-xs leading-tight line-clamp-2 ${
                        isActive ? 'font-black text-primary-700' : 'font-bold text-slate-800'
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
                    activeDot === dotIdx ? 'w-4 bg-primary-600' : 'w-1.5 bg-slate-300'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* أزرار التخصصات للكمبيوتر والشاشات الكبيرة */}
          <div className="hidden md:flex gap-2 overflow-x-auto no-scrollbar pt-1">
            {ROLE_FILTERS.map((role) => (
              <button
                key={role.id}
                type="button"
                onClick={() => setSelectedRole(role.id)}
                className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  selectedRole === role.id
                    ? 'bg-primary-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {role.id === 'الكل' ? 'جميع التخصصات' : role.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyAvailable}
                  onChange={(e) => setOnlyAvailable(e.target.checked)}
                  className="rounded text-primary-600"
                />
                متاحون للشفتات الفورية فقط
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-blue-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyVerified}
                  onChange={(e) => setOnlyVerified(e.target.checked)}
                  className="rounded text-blue-600"
                />
                موثقون بالبطاقة فقط
              </label>
            </div>

            <span className="text-xs font-bold text-slate-400">
              النطاق الجغرافي: {DEFAULT_CITY} فقط
            </span>
          </div>
        </div>

        {fetchError && (
          <div className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-error-200 bg-error-50 p-4 text-xs font-bold text-error-700">
            <div className="flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0" />
              <span>{fetchError}</span>
            </div>
            <button type="button" onClick={fetchTalents} className="underline">
              إعادة المحاولة
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 size={32} className="animate-spin text-primary-600" />
          </div>
        ) : filteredTalents.length === 0 ? (
          <div className="rounded-2xl bg-white p-12 text-center border border-slate-200/80">
            <Users size={40} className="mx-auto text-slate-300 mb-3" />
            <p className="text-slate-500 font-bold">لا توجد نتائج مطابقة لبحثك في {DEFAULT_CITY}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTalents.map((person) => {
              const displayName = person.full_name?.trim() || 'موظف في مِهرة';
              const isSelf = profile?.id === person.id;
              const combinedTags = [
                ...(person.skills || []),
                ...(person.desired_roles || []).filter((r) => !(person.skills || []).includes(r)),
              ];

              return (
                <div key={person.id} className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-3 mb-3">
                      <div className="relative shrink-0">
                        {person.avatar_url ? (
                          <img
                            src={person.avatar_url}
                            alt={displayName}
                            className="h-14 w-14 rounded-2xl object-cover bg-slate-100"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                              e.currentTarget.nextElementSibling?.classList.remove('hidden');
                            }}
                          />
                        ) : null}
                        <div className={`flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-100 text-lg font-black text-primary-700 ${person.avatar_url ? 'hidden' : ''}`}>
                          {displayName.charAt(0)}
                        </div>
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <h3 className="font-black text-slate-800 truncate">{displayName}</h3>
                          {person.is_verified && (
                            <ShieldCheck size={15} className="text-blue-600 shrink-0" />
                          )}
                        </div>
                        <p className="flex items-center gap-1 text-xs text-slate-500 mt-0.5">
                          <MapPin size={12} className="text-primary-500 shrink-0" />
                          <span className="truncate">
                            {DEFAULT_CITY}{person.district ? ` - ${person.district}` : ''}
                          </span>
                        </p>
                      </div>
                    </div>

                    {person.bio && (
                      <p className="text-xs text-slate-600 line-clamp-2 mb-3 leading-relaxed">
                        {person.bio}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-1.5 mb-3">
                      {person.is_available_now !== false && (
                        <span className="badge bg-emerald-50 text-emerald-700 text-[11px]">
                          <Clock size={11} className="ml-1 inline" />
                          متاح للشفتات
                        </span>
                      )}
                      {(person.experience_years ?? 0) > 0 && (
                        <span className="badge bg-slate-100 text-slate-700 text-[11px]">
                          <Briefcase size={11} className="ml-1 inline" />
                          خبرة {person.experience_years} سنوات
                        </span>
                      )}
                      {combinedTags.slice(0, 3).map((tag, idx) => (
                        <span key={idx} className="badge bg-primary-50 text-primary-700 text-[11px]">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  {isSelf ? (
                    <Link
                      to="/profile"
                      className="btn-ghost w-full !bg-slate-100 !text-slate-700 !py-2 !text-xs mt-2 font-bold"
                    >
                      <UserCheck size={14} />
                      ملفك الشخصي
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleDirectContact(person.id)}
                      className="btn-primary w-full !py-2 !text-xs mt-2"
                    >
                      <MessageSquare size={14} />
                      تواصل مباشر
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}