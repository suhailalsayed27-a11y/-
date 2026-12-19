import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search, MapPin, Plus, ArrowLeft, TrendingUp, Users,
  Briefcase, Award, Sparkles, Clock, ChevronLeft,
  BadgeCheck, X
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useStaticData } from '@/hooks/useStaticData';
import { useAuth } from '@/contexts/AuthContext';
import { getCategoryColor, DEFAULT_CITY } from '@/types';
import { formatYER } from '@/lib/commission';
import type { Listing } from '@/types';
import ListingCard from '@/components/ListingCard';

const FALLBACK_CATEGORIES = [
  { name: 'باريستا ومشروبات', icon_name: 'Coffee' },
  { name: 'المطبخ والطهي', icon_name: 'ChefHat' },
  { name: 'الضيافة وخدمة الصالة', icon_name: 'UtensilsCrossed' },
  { name: 'الكاشير والاستقبال', icon_name: 'Calculator' },
];

interface RecentJob {
  id: string;
  title: string;
  job_type: string;
  city: string;
  district?: string | null;
  address?: string | null;
  shift_dates?: string[] | null;
  business_id?: string;
  salary_min?: number | null;
  salary_max?: number | null;
  business?: {
    business_name?: string | null;
    full_name: string;
    business_type?: string | null;
    is_verified?: boolean | null;
    provider_verified?: boolean | null;
  };
}

const JOB_TYPE_LABELS: Record<string, string> = {
  shift: 'نظام ورديات / شفت',
  part_time: 'دوام جزئي (Part-Time)',
  temporary: 'تغطية طارئة / مؤقت',
  full_time: 'دوام كامل',
};

const JOB_TYPE_BADGES: Record<string, string> = {
  shift: 'bg-sky-50 text-sky-700 border-sky-200/80',
  temporary: 'bg-amber-50 text-amber-800 border-amber-200/80',
  part_time: 'bg-[#EEF2FF] text-[#312E81] border-indigo-200/80',
  full_time: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
};

function getCategoryEmoji(name: string): string {
  if (name === 'باريستا ومشروبات') return '☕';
  if (name === 'المطبخ والطهي') return '👨‍🍳';
  if (name === 'الضيافة وخدمة الصالة' || name === 'المطاعم والضيافة') return '🍽️';
  if (name === 'الكاشير والاستقبال') return '🧾';
  if (name === 'التجهيز والنظافة') return '✨';
  if (name === 'الأعمال والإدارة') return '💼';
  if (name === 'التقنية والرقمية') return '💻';
  if (name === 'الجمال والعناية') return '✨';
  return '☕';
}

export default function HomePage() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { categories, loading } = useStaticData();

  const [searchTarget, setSearchTarget] = useState<'jobs' | 'services'>('jobs');
  const [search, setSearch] = useState('');
  const [featured, setFeatured] = useState<Listing[]>([]);
  const [recentJobs, setRecentJobs] = useState<RecentJob[]>([]);
  const [stats, setStats] = useState({ providers: 0, listings: 0, jobs: 0 });

  const isBusiness = (profile?.account_type as string) === 'business';
  const isAdmin = Boolean(profile?.is_admin);
  const canPostJob = isBusiness || isAdmin;
  const individualActionPath = profile ? '/create' : '/auth/signup';

  useEffect(() => {
    (async () => {
      const [featRes, jobsRes, provRes, listRes, jobsCountRes] = await Promise.all([
        supabase
          .from('listings')
          .select('*, category:categories(*), images:listing_images(*)')
          .eq('status', 'published')
          .eq('city', DEFAULT_CITY)
          .eq('featured', true)
          .order('rating', { ascending: false })
          .limit(8),
        supabase
          .from('jobs')
          .select('id, title, job_type, city, district, address, shift_dates, salary_min, salary_max, business_id')
          .eq('status', 'published')
          .eq('city', DEFAULT_CITY)
          .order('created_at', { ascending: false })
          .limit(4),
        supabase
          .from('public_profiles')
          .select('id', { count: 'exact', head: true })
          .in('account_type', ['individual', 'provider'])
          .eq('city', DEFAULT_CITY),
        supabase
          .from('listings')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'published')
          .eq('city', DEFAULT_CITY),
        supabase
          .from('jobs')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'published')
          .eq('city', DEFAULT_CITY),
      ]);

      const rawFeatured = (featRes.data as Listing[]) || [];
      const rawJobs = (jobsRes.data as RecentJob[]) || [];

      const profileIds = Array.from(
        new Set(
          [
            ...rawFeatured.map((item) => item.provider_id),
            ...rawJobs.map((job) => job.business_id),
          ].filter((v): v is string => Boolean(v))
        )
      );

      let profilesMap = new Map<string, Record<string, unknown>>();
      if (profileIds.length > 0) {
        const { data: publicProfilesData } = await supabase
          .from('public_profiles')
          .select('*')
          .in('id', profileIds);

        profilesMap = new Map(
          (publicProfilesData || []).map((p) => {
            const rec = p as unknown as Record<string, unknown>;
            return [String(rec.id || ''), rec];
          })
        );
      }

      setFeatured(
        rawFeatured.map((item) => ({
          ...item,
          provider: profilesMap.get(item.provider_id) as unknown as Listing['provider'],
        }))
      );

      setRecentJobs(
        rawJobs.map((job) => ({
          ...job,
          business: job.business_id
            ? (profilesMap.get(job.business_id) as unknown as RecentJob['business'])
            : undefined,
        }))
      );

      setStats({
        providers: provRes.count || 0,
        listings: listRes.count || 0,
        jobs: jobsCountRes.count || 0,
      });
    })();
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    const trimmedQuery = search.trim();
    if (trimmedQuery) params.set('q', trimmedQuery);
    const queryString = params.toString();
    navigate(queryString ? `/${searchTarget}?${queryString}` : `/${searchTarget}`);
  };

  const cats = loading || categories.length === 0 ? FALLBACK_CATEGORIES : categories;

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24 md:pb-12 overflow-x-hidden">
      <div className="mx-auto max-w-6xl px-4 pt-5 space-y-6">
        {/* =================================================================
            1. بطاقة الترويسة الملفتة والبحث الموحد (Hero & Search)
           ================================================================= */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-bl from-[#312E81] via-[#3730A3] to-[#0D9488] p-5 sm:p-7 text-white shadow-xl shadow-indigo-950/20 space-y-5">
          {/* إضاءات ناعمة بالخلفية تعطي عمقاً للبطاقة */}
          <div className="pointer-events-none absolute -top-14 -left-14 h-44 w-44 rounded-full bg-teal-300/25 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-16 -right-12 h-48 w-48 rounded-full bg-indigo-300/25 blur-3xl" />

          <div className="relative z-10 flex items-start justify-between gap-3">
            <div className="space-y-1.5 max-w-2xl">
              <h1 className="text-lg sm:text-2xl md:text-3xl font-black text-white tracking-tight leading-snug">
                منصة الشفتات والأعمال الجزئية للمطاعم والكافيهات
              </h1>
              <p className="text-xs sm:text-sm text-indigo-100/95 leading-relaxed">
                نربط المطاعم والكافيهات في {DEFAULT_CITY} بأفضل الكوادر الجاهزة للعمل بنظام الشفتات والدوام الجزئي الفوري بكل سرعة وموثوقية.
              </p>
            </div>

            {/* شارة المدينة */}
            <span className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/15 text-white border border-white/25 backdrop-blur-md text-xs font-extrabold">
              <MapPin size={13} className="text-teal-200" />
              <span>{DEFAULT_CITY}</span>
            </span>
          </div>

          {/* أزرار التبديل بين الشفتات والكوادر + حقل البحث الموحد */}
          <div className="relative z-10 space-y-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSearchTarget('jobs')}
                className={`px-3.5 py-1.5 rounded-full text-xs transition-all active:scale-95 ${
                  searchTarget === 'jobs'
                    ? 'font-bold bg-white text-[#312E81] shadow-md'
                    : 'font-semibold bg-white/15 text-white border border-white/25 hover:bg-white/25 backdrop-blur-xs'
                }`}
              >
                البحث في الشفتات
              </button>
              <button
                type="button"
                onClick={() => setSearchTarget('services')}
                className={`px-3.5 py-1.5 rounded-full text-xs transition-all active:scale-95 ${
                  searchTarget === 'services'
                    ? 'font-bold bg-white text-[#312E81] shadow-md'
                    : 'font-semibold bg-white/15 text-white border border-white/25 hover:bg-white/25 backdrop-blur-xs'
                }`}
              >
                البحث في الكوادر والخدمات
              </button>
            </div>

            <form onSubmit={handleSearch} className="relative">
              <Search size={18} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="search"
                enterKeyHint="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  searchTarget === 'jobs'
                    ? `ابحث عن شفت، مطعم، أو كافيه في ${DEFAULT_CITY}: باريستا، كاشير، طباخ...`
                    : `ابحث عن كادر أو خدمة في ${DEFAULT_CITY}...`
                }
                className="w-full bg-white border border-white/40 rounded-2xl pr-10 pl-9 py-3 sm:py-3.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 shadow-lg shadow-indigo-950/15 focus:outline-none focus:ring-2 focus:ring-teal-300 transition-all"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="مسح البحث"
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X size={16} />
                </button>
              )}
            </form>
          </div>
        </section>

        {/* =================================================================
            2. بطاقات الوصول السريع والإحصائيات الحية
           ================================================================= */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Link
            to="/jobs"
            className="bg-white rounded-3xl border border-slate-200/85 p-4 sm:p-5 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all flex items-center justify-between gap-3 group"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#EEF2FF] to-indigo-100/70 border border-indigo-200/60 text-[#312E81] flex items-center justify-center shrink-0">
                <Briefcase size={22} />
              </div>
              <div className="min-w-0 space-y-0.5">
                <span className="inline-block rounded-full bg-amber-50 border border-amber-200/80 text-amber-800 px-2.5 py-0.5 text-[10px] font-bold">
                  شفتات ودوام جزئي • {DEFAULT_CITY}
                </span>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 group-hover:text-[#312E81] transition-colors truncate">
                  شفتات المطاعم والكافيهات
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-500 line-clamp-1">
                  تصفح الشفتات اليومية المتاحة وقدّم بضغطة زر
                </p>
              </div>
            </div>
            <div className="w-8 h-8 rounded-full bg-slate-100 group-hover:bg-[#EEF2FF] text-slate-600 group-hover:text-[#312E81] flex items-center justify-center shrink-0 transition-colors">
              <ChevronLeft size={16} />
            </div>
          </Link>

          <Link
            to="/services"
            className="bg-white rounded-3xl border border-slate-200/85 p-4 sm:p-5 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all flex items-center justify-between gap-3 group"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-50 to-emerald-50 border border-teal-200/60 text-[#0D9488] flex items-center justify-center shrink-0">
                <Sparkles size={22} />
              </div>
              <div className="min-w-0 space-y-0.5">
                <span className="inline-block rounded-full bg-teal-50 border border-teal-200/80 text-[#0D9488] px-2.5 py-0.5 text-[10px] font-bold">
                  للكوادر وأصحاب الخبرة
                </span>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 group-hover:text-[#0D9488] transition-colors truncate">
                  ملفات الكوادر والخدمات
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-500 line-clamp-1">
                  استعرض خبرات العاملين في الضيافة والتشغيل في {DEFAULT_CITY}
                </p>
              </div>
            </div>
            <div className="w-8 h-8 rounded-full bg-slate-100 group-hover:bg-teal-50 text-slate-600 group-hover:text-[#0D9488] flex items-center justify-center shrink-0 transition-colors">
              <ChevronLeft size={16} />
            </div>
          </Link>
        </section>

        {/* شريط الإحصائيات المدمج */}
        <section className="grid grid-cols-3 gap-2.5 sm:gap-4">
          {[
            { icon: Users, label: `كادر في ${DEFAULT_CITY}`, desktopLabel: `كادر مؤهل في ${DEFAULT_CITY}`, value: stats.providers, color: 'text-[#312E81]', bg: 'bg-[#EEF2FF]' },
            { icon: Sparkles, label: 'خبرة مسجلة', desktopLabel: 'خدمة وخبرة مسجلة', value: stats.listings, color: 'text-[#0D9488]', bg: 'bg-teal-50' },
            { icon: Briefcase, label: 'شفت متاح', desktopLabel: 'شفت وفرصة عمل', value: stats.jobs, color: 'text-amber-600', bg: 'bg-amber-50' },
          ].map((s, i) => {
            const Icon = s.icon;
            return (
              <div key={i} className="bg-white rounded-3xl border border-slate-200/80 p-3.5 sm:p-5 shadow-xs flex flex-col items-center justify-center text-center">
                <div className={`w-9 h-9 sm:w-11 sm:h-11 rounded-2xl ${s.bg} flex items-center justify-center mb-1.5`}>
                  <Icon size={18} className={s.color} />
                </div>
                <span className="text-lg sm:text-2xl font-black text-slate-900">{s.value}</span>
                <span className="text-[11px] sm:hidden text-slate-500 font-medium">{s.label}</span>
                <span className="hidden sm:inline text-xs font-semibold text-slate-500">{s.desktopLabel}</span>
              </div>
            );
          })}
        </section>

        {/* =================================================================
            3. تصنيفات الكوادر والضيافة
           ================================================================= */}
        <section className="space-y-3.5 pt-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="h-4 w-1 rounded-full bg-[#312E81]" />
              <h2 className="text-base sm:text-xl font-black text-slate-900">تصنيفات الكوادر والضيافة</h2>
            </div>
            <Link to="/services" className="inline-flex items-center gap-1 text-xs font-bold text-[#312E81] hover:underline">
              <span>عرض الكل</span>
              <ArrowLeft size={14} />
            </Link>
          </div>

          <div className="grid grid-cols-4 gap-2.5 sm:gap-4">
            {cats.slice(0, 4).map((cat) => {
              const color = getCategoryColor(cat.name);
              return (
                <Link
                  key={cat.name}
                  to={`/services?category=${encodeURIComponent(cat.name)}`}
                  className="bg-white rounded-3xl border border-slate-200/85 p-3 sm:p-6 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all group flex flex-col items-center justify-center text-center"
                >
                  <div className={`w-11 h-11 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br ${color.gradient} flex items-center justify-center mb-2 shadow-xs group-hover:scale-105 transition-transform`}>
                    <span className="text-xl sm:text-2xl">{getCategoryEmoji(cat.name)}</span>
                  </div>
                  <h3 className="text-[11px] sm:text-sm font-extrabold text-slate-800 group-hover:text-[#312E81] transition-colors line-clamp-1">
                    {cat.name}
                  </h3>
                </Link>
              );
            })}
          </div>
        </section>

        {/* =================================================================
            4. أحدث الشفتات والوظائف في صنعاء (بنفس بطاقات JobsPage)
           ================================================================= */}
        {recentJobs.length > 0 && (
          <section className="space-y-3.5 pt-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="h-4 w-1 rounded-full bg-[#0D9488]" />
                <h2 className="text-base sm:text-xl font-black text-slate-900">
                  أحدث الشفتات والوظائف في {DEFAULT_CITY}
                </h2>
              </div>
              <Link to="/jobs" className="inline-flex items-center gap-1 text-xs font-bold text-[#312E81] hover:underline">
                <span>جميع الشفتات</span>
                <ArrowLeft size={14} />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {recentJobs.map((job) => {
                const venueName = job.business?.business_name || job.business?.full_name || 'مطعم / كافيه';
                const venueInitial = venueName.trim().charAt(0) || 'م';
                const isVerified = Boolean(job.business?.is_verified || job.business?.provider_verified);
                const badgeClass = JOB_TYPE_BADGES[job.job_type] || 'bg-slate-100 text-slate-700 border-slate-200';

                return (
                  <Link
                    key={job.id}
                    to="/jobs"
                    className="bg-white rounded-3xl border border-slate-200/85 p-4 sm:p-5 shadow-xs hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300 group flex flex-col justify-between space-y-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#EEF2FF] to-teal-50 border border-indigo-200/60 text-[#312E81] font-extrabold text-base flex items-center justify-center shrink-0">
                          {venueInitial}
                        </div>
                        <div className="space-y-0.5">
                          <h3 className="text-sm sm:text-base font-extrabold text-slate-900 group-hover:text-[#312E81] transition-colors line-clamp-1">
                            {job.title}
                          </h3>
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-slate-600 line-clamp-1">{venueName}</span>
                            {isVerified && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200/70 text-[10px] font-bold shrink-0">
                                <BadgeCheck size={11} className="text-sky-500" />
                                <span>موثّق</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <span className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold border ${badgeClass}`}>
                        {JOB_TYPE_LABELS[job.job_type] || job.job_type}
                      </span>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-1 font-semibold text-slate-600 truncate">
                        <MapPin size={14} className="text-[#3730A3] shrink-0" />
                        <span className="truncate">
                          {job.city || DEFAULT_CITY}
                          {job.district ? ` - حي ${job.district}` : ''}
                        </span>
                      </span>

                      {job.salary_min ? (
                        <span className="text-sm sm:text-base font-extrabold text-emerald-600 shrink-0">
                          {formatYER(job.salary_min)} ر.ي
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-bold text-[#312E81] shrink-0">
                          <Clock size={13} />
                          تقديم سريع
                        </span>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* =================================================================
            5. الكوادر والخدمات المميزة في صنعاء
           ================================================================= */}
        {featured.length > 0 && (
          <section className="space-y-3.5 pt-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="h-4 w-1 rounded-full bg-amber-500" />
                <TrendingUp size={18} className="hidden sm:block text-amber-500" />
                <h2 className="text-base sm:text-xl font-black text-slate-900">
                  كوادر وخدمات مميزة في {DEFAULT_CITY}
                </h2>
              </div>
              <Link to="/services" className="inline-flex items-center gap-1 text-xs font-bold text-[#312E81] hover:underline">
                <span>عرض الكل</span>
                <ArrowLeft size={14} />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {featured.map((listing) => (
                <ListingCard key={listing.id} listing={listing} />
              ))}
            </div>
          </section>
        )}

        {/* =================================================================
            6. بطاقة الدعوة للانضمام (CTA Card)
           ================================================================= */}
        <section className="pt-2">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-l from-[#312E81] via-[#3730A3] to-[#0D9488] p-6 sm:p-10 text-center shadow-md">
            <div className="relative space-y-3 max-w-xl mx-auto">
              <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur-xs text-white mx-auto flex items-center justify-center">
                <Award size={26} />
              </div>
              <h2 className="text-lg sm:text-2xl font-black text-white leading-snug">
                {canPostJob
                  ? `هل يحتاج مطعمك أو الكافيه إلى موظف شفت في ${DEFAULT_CITY}؟`
                  : `تبحث عن شفت أو عمل جزئي في مطاعم وكافيهات ${DEFAULT_CITY}؟`}
              </h2>
              <p className="text-indigo-100 text-xs sm:text-sm leading-relaxed">
                {canPostJob
                  ? `انشر طلب الشفت الآن وحدد الحي والتاريخ واستقبل طلبات المتقدمين في ${DEFAULT_CITY} فوراً.`
                  : `انضم إلى مِهرة اليوم، تصفح الشفتات المتاحة في أحياء ${DEFAULT_CITY} وقدّم مباشرة.`}
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
                {canPostJob ? (
                  <Link
                    to="/post-job"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-white text-[#312E81] hover:bg-indigo-50 text-xs sm:text-sm font-extrabold shadow-sm transition-all"
                  >
                    <Plus size={18} />
                    <span>انشر شفت أو وظيفة الآن</span>
                  </Link>
                ) : (
                  <>
                    <Link
                      to="/jobs"
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-white text-[#312E81] hover:bg-indigo-50 text-xs sm:text-sm font-extrabold shadow-sm transition-all"
                    >
                      <Briefcase size={18} />
                      <span>تصفح الشفتات المتاحة</span>
                    </Link>
                    <Link
                      to={individualActionPath}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs sm:text-sm font-bold transition-all"
                    >
                      <Plus size={18} />
                      <span>أضف خبرتك أو خدمتك</span>
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}