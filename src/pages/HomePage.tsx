import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search, MapPin, Plus, ArrowLeft, TrendingUp, Users,
  Briefcase, Award, Sparkles, Building2, Clock, ChevronLeft
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useStaticData } from '@/hooks/useStaticData';
import { useAuth } from '@/contexts/AuthContext';
import { getCategoryColor, SANAA_DISTRICTS, DEFAULT_CITY } from '@/types';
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
  };
}

const JOB_TYPE_BADGES: Record<string, string> = {
  shift: 'نظام ورديات / شفت',
  part_time: 'دوام جزئي (Part-Time)',
  temporary: 'تغطية طارئة / مؤقت',
  full_time: 'دوام كامل',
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
  const [selectedDistrict, setSelectedDistrict] = useState('');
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

      let profilesMap = new Map<string, Record<string, any>>();
      if (profileIds.length > 0) {
        const { data: publicProfilesData } = await supabase
          .from('public_profiles')
          .select('*')
          .in('id', profileIds);

        profilesMap = new Map(
          (publicProfilesData || []).map((p: Record<string, any>) => [p.id, p])
        );
      }

      setFeatured(
        rawFeatured.map((item) => ({
          ...item,
          provider: profilesMap.get(item.provider_id) as Listing['provider'],
        }))
      );

      setRecentJobs(
        rawJobs.map((job) => ({
          ...job,
          business: job.business_id
            ? (profilesMap.get(job.business_id) as RecentJob['business'])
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
    const combinedQuery = [search.trim(), selectedDistrict.trim()].filter(Boolean).join(' ');
    if (combinedQuery) params.set('q', combinedQuery);
    const queryString = params.toString();
    navigate(queryString ? `/${searchTarget}?${queryString}` : `/${searchTarget}`);
  };

  const cats = loading || categories.length === 0 ? FALLBACK_CATEGORIES : categories;

  return (
    <div className="pb-24 md:pb-8 overflow-x-hidden">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-primary-700 via-primary-600 to-primary-800 text-white">
        <div className="absolute inset-0 opacity-10 pointer-events-none">
          <div className="absolute top-10 right-10 h-64 w-64 rounded-full bg-white blur-3xl" />
          <div className="absolute bottom-0 left-10 h-48 w-48 rounded-full bg-accent-400 blur-3xl" />
        </div>

        <div className="relative mx-auto max-w-6xl px-4 pt-6 pb-12 md:pt-16 md:pb-24">
          <div className="text-center max-w-3xl mx-auto mb-5 md:mb-8">
            <p className="mb-2.5 md:mb-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1 text-xs sm:text-sm font-bold tracking-wide text-primary-100">
              <MapPin size={13} />
              منصة مِهرة • {DEFAULT_CITY}
            </p>
            <h1 className="text-2xl sm:text-3xl md:text-5xl font-black mb-2.5 md:mb-3 leading-snug md:leading-tight">
              منصة الشفتات والأعمال الجزئية للمطاعم والكافيهات في {DEFAULT_CITY}
            </h1>
            <p className="text-xs sm:text-sm md:text-lg text-primary-100 leading-relaxed max-w-xl md:max-w-none mx-auto">
              نربط المطاعم والكافيهات في {DEFAULT_CITY} بأفضل الكوادر الجاهزة للعمل بنظام الشفتات والدوام الجزئي الفوري (باريستا، كاشير، طباخ، نادل) بكل سرعة وموثوقية.
            </p>
          </div>

          {/* البطاقتان الرئيسيتان (تظهر في الكمبيوتر فقط داخل الهيرو) */}
          <div className="hidden md:grid md:grid-cols-2 gap-4 max-w-4xl mx-auto mb-8">
            {/* بطاقة 1: شفتات ووظائف المطاعم والكافيهات */}
            <div className="rounded-3xl bg-white/10 backdrop-blur-md border border-white/20 p-6 flex flex-col justify-between hover:bg-white/15 transition-all">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500 text-white shadow-lg">
                    <Briefcase size={24} />
                  </div>
                  <span className="rounded-full bg-amber-400/20 text-amber-200 px-3 py-1 text-xs font-bold">
                    شفتات ودوام جزئي • {DEFAULT_CITY}
                  </span>
                </div>
                <h2 className="text-2xl font-black text-white mb-2">شفتات المطاعم والكافيهات</h2>
                <p className="text-sm text-primary-100 leading-relaxed mb-5">
                  تصفح الشفتات اليومية والأعمال الجزئية المتاحة في مطاعم وكافيهات {DEFAULT_CITY} (باريستا، كاشير، طباخ، ضيافة) وقدّم بضغطة زر.
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <Link to="/jobs" className="btn-secondary flex-1 !py-3 !text-sm !text-primary-800">
                  <Briefcase size={18} />
                  تصفح الشفتات المتاحة
                </Link>
                {canPostJob ? (
                  <Link
                    to="/post-job"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 px-4 py-3 text-sm font-bold text-white transition-colors"
                  >
                    <Plus size={18} />
                    اطلب شفت
                  </Link>
                ) : (
                  <Link
                    to="/talents"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-4 py-3 text-sm font-bold text-white transition-colors"
                  >
                    <Users size={18} />
                    الكوادر
                  </Link>
                )}
              </div>
            </div>

            {/* بطاقة 2: كوادر وخدمات الضيافة والتشغيل */}
            <div className="rounded-3xl bg-white/10 backdrop-blur-md border border-white/20 p-6 flex flex-col justify-between hover:bg-white/15 transition-all">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-500 text-white shadow-lg">
                    <Sparkles size={24} />
                  </div>
                  <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white">
                    للكوادر وأصحاب الخبرة
                  </span>
                </div>
                <h2 className="text-2xl font-black text-white mb-2">ملفات الكوادر والخدمات</h2>
                <p className="text-sm text-primary-100 leading-relaxed mb-5">
                  استعرض خبرات العاملين في الضيافة وتشغيل المطاعم والكافيهات في {DEFAULT_CITY}، أو أضف خبرتك وخدماتك لتصلك العروض مباشرة.
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <Link to="/services" className="btn-accent flex-1 !py-3 !text-sm">
                  <Search size={18} />
                  تصفح الخدمات
                </Link>
                {!isBusiness && (
                  <Link
                    to={individualActionPath}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-4 py-3 text-sm font-bold text-white transition-colors"
                  >
                    <Plus size={18} />
                    أضف خبرتك
                  </Link>
                )}
              </div>
            </div>
          </div>

          {/* شريط البحث الموحد في صنعاء */}
          <div className="max-w-3xl mx-auto">
            <div className="flex justify-center gap-2 mb-2.5">
              <button
                type="button"
                onClick={() => setSearchTarget('jobs')}
                className={`rounded-full px-3.5 md:px-4 py-1.5 text-xs font-bold transition-colors ${
                  searchTarget === 'jobs'
                    ? 'bg-white text-primary-700 shadow'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                البحث في الشفتات
              </button>
              <button
                type="button"
                onClick={() => setSearchTarget('services')}
                className={`rounded-full px-3.5 md:px-4 py-1.5 text-xs font-bold transition-colors ${
                  searchTarget === 'services'
                    ? 'bg-white text-primary-700 shadow'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                البحث في الكوادر
              </button>
            </div>

            <form onSubmit={handleSearch} className="rounded-2xl bg-white p-1.5 md:p-2 shadow-2xl shadow-primary-900/20">
              {/* Mobile Compact Search Bar */}
              <div className="flex md:hidden items-center gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={
                      searchTarget === 'jobs'
                        ? 'ابحث عن شفت أو كادر...'
                        : 'ابحث عن كادر أو خدمة...'
                    }
                    className="w-full rounded-xl border-0 bg-slate-50 pr-3.5 pl-2 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-primary-500/30 outline-none"
                  />
                </div>
                <select
                  value={selectedDistrict}
                  onChange={(e) => setSelectedDistrict(e.target.value)}
                  aria-label="الحي"
                  className="max-w-[105px] truncate rounded-xl border-0 bg-slate-100 px-2 py-2.5 text-xs font-bold text-slate-700 outline-none"
                >
                  <option value="">كل الأحياء</option>
                  {SANAA_DISTRICTS.map((dist) => (
                    <option key={dist} value={dist}>
                      {dist}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  aria-label="بحث"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-600 text-white active:scale-95 transition-transform"
                >
                  <Search size={18} />
                </button>
              </div>

              {/* Desktop Search Bar */}
              <div className="hidden md:flex flex-row gap-2">
                <div className="relative flex-1">
                  <Search size={20} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={
                      searchTarget === 'jobs'
                        ? `ابحث عن شفت أو مطعم/كافيه في ${DEFAULT_CITY}: باريستا، كاشير، طباخ...`
                        : `ابحث عن كادر أو خدمة في ${DEFAULT_CITY}...`
                    }
                    className="w-full rounded-xl border-0 bg-slate-50 pr-11 pl-4 py-3.5 text-base text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-primary-500/30 outline-none"
                  />
                </div>
                <select
                  value={selectedDistrict}
                  onChange={(e) => setSelectedDistrict(e.target.value)}
                  className="rounded-xl border-0 bg-slate-50 px-4 py-3.5 text-base font-bold text-slate-700 focus:ring-2 focus:ring-primary-500/30 outline-none cursor-pointer"
                >
                  <option value="">كل أحياء {DEFAULT_CITY}</option>
                  {SANAA_DISTRICTS.map((dist) => (
                    <option key={dist} value={dist}>
                      حي {dist}
                    </option>
                  ))}
                </select>
                <button type="submit" className="btn-primary !h-auto !px-8">
                  <Search size={20} />
                  بحث
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Wave separator */}
        <svg className="absolute bottom-0 left-0 right-0 w-full h-5 md:h-auto" viewBox="0 0 1440 80" fill="none" preserveAspectRatio="none">
          <path d="M0 80L60 70C120 60 240 40 360 35C480 30 600 40 720 45C840 50 960 50 1080 45C1200 40 1320 30 1380 25L1440 20V80H0Z" fill="#f8fafc"/>
        </svg>
      </section>

      {/* بطاقات الوصول السريع المدمجة للجوال فقط */}
      <section className="md:hidden mx-auto max-w-6xl px-4 -mt-3 relative z-10 space-y-2.5">
        <Link
          to="/jobs"
          className="card p-3.5 flex items-center justify-between gap-3 active:scale-[0.99] transition-transform border border-slate-100 shadow-sm"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-50 text-primary-600">
              <Briefcase size={22} />
            </div>
            <div className="min-w-0">
              <span className="inline-block rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 text-[10px] font-bold mb-1">
                شفتات ودوام جزئي • {DEFAULT_CITY}
              </span>
              <h2 className="text-sm font-black text-slate-800 truncate">شفتات المطاعم والكافيهات</h2>
              <p className="text-[11px] text-slate-500 line-clamp-1">
                تصفح الشفتات اليومية المتاحة وقدّم بضغطة زر
              </p>
            </div>
          </div>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600">
            <ChevronLeft size={16} />
          </div>
        </Link>

        <Link
          to="/services"
          className="card p-3.5 flex items-center justify-between gap-3 active:scale-[0.99] transition-transform border border-slate-100 shadow-sm"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent-50 text-accent-600">
              <Sparkles size={22} />
            </div>
            <div className="min-w-0">
              <span className="inline-block rounded-full bg-accent-100 text-accent-800 px-2 py-0.5 text-[10px] font-bold mb-1">
                للكوادر وأصحاب الخبرة
              </span>
              <h2 className="text-sm font-black text-slate-800 truncate">ملفات الكوادر والخدمات</h2>
              <p className="text-[11px] text-slate-500 line-clamp-1">
                استعرض خبرات العاملين في الضيافة والتشغيل في {DEFAULT_CITY}
              </p>
            </div>
          </div>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600">
            <ChevronLeft size={16} />
          </div>
        </Link>
      </section>

      {/* Stats */}
      <section className="mx-auto max-w-6xl px-4 mt-4 md:-mt-4 relative z-10">
        <div className="grid grid-cols-3 gap-2.5 md:gap-6">
          {[
            { icon: Users, label: `كادر في ${DEFAULT_CITY}`, desktopLabel: `كادر مؤهل في ${DEFAULT_CITY}`, value: stats.providers, color: 'text-primary-600', bg: 'bg-primary-50' },
            { icon: Sparkles, label: 'خبرة مسجلة', desktopLabel: 'خدمة وخبرة مسجلة', value: stats.listings, color: 'text-accent-600', bg: 'bg-accent-50' },
            { icon: Briefcase, label: 'شفت متاح', desktopLabel: 'شفت وفرصة عمل', value: stats.jobs, color: 'text-amber-600', bg: 'bg-amber-50' },
          ].map((s, i) => {
            const Icon = s.icon;
            return (
              <div key={i} className="card flex flex-col items-center justify-center p-3 md:p-6 text-center">
                <div className={`flex h-9 w-9 md:h-12 md:w-12 items-center justify-center rounded-xl ${s.bg} mb-1.5 md:mb-2`}>
                  <Icon size={18} className={s.color} />
                </div>
                <span className="text-lg md:text-2xl font-black text-slate-800">{s.value}</span>
                <span className="text-[11px] md:hidden text-slate-500">{s.label}</span>
                <span className="hidden md:inline text-sm text-slate-500">{s.desktopLabel}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-6xl px-4 pt-6 pb-2 md:py-14">
        <div className="flex items-center justify-between mb-3.5 md:mb-6">
          <div className="flex items-center gap-2">
            <span className="md:hidden h-4 w-1 rounded-full bg-primary-600" />
            <h2 className="text-base md:text-2xl font-black text-slate-800">تصنيفات الكوادر والضيافة</h2>
          </div>
          <Link to="/services" className="flex items-center gap-1 text-xs md:text-sm font-bold text-primary-600 hover:text-primary-700">
            عرض الكل
            <ArrowLeft size={15} className="rotate-180" />
          </Link>
        </div>

        {/* Mobile Compact Horizontal Category Tiles */}
        <div className="grid grid-cols-4 gap-2 md:hidden">
          {cats.slice(0, 4).map((cat) => (
            <Link
              key={cat.name}
              to={`/services?category=${encodeURIComponent(cat.name)}`}
              className="flex flex-col items-center justify-center rounded-2xl bg-primary-50/70 border border-primary-100/80 p-2.5 text-center active:scale-95 transition-transform"
            >
              <span className="text-xl mb-1">{getCategoryEmoji(cat.name)}</span>
              <span className="text-[11px] font-bold text-slate-700 line-clamp-1">
                {cat.name.split(' ')[0]}
              </span>
            </Link>
          ))}
        </div>

        {/* Desktop Full Category Cards */}
        <div className="hidden md:grid md:grid-cols-4 gap-5">
          {cats.map((cat) => {
            const color = getCategoryColor(cat.name);
            return (
              <Link
                key={cat.name}
                to={`/services?category=${encodeURIComponent(cat.name)}`}
                className="card card-hover group flex flex-col items-center p-8 text-center"
              >
                <div className={`flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br ${color.gradient} mb-3 shadow-lg group-hover:scale-110 transition-transform`}>
                  <span className="text-3xl">
                    {getCategoryEmoji(cat.name)}
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-800 group-hover:text-primary-600 transition-colors">
                  {cat.name}
                </h3>
              </Link>
            );
          })}
        </div>
      </section>

      {/* أحدث الشفتات وفرص العمل في صنعاء */}
      {recentJobs.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-6 md:pt-8">
          <div className="flex items-center justify-between mb-3.5 md:mb-6">
            <div className="flex items-center gap-2">
              <span className="md:hidden h-4 w-1 rounded-full bg-amber-500" />
              <Briefcase size={20} className="hidden md:block text-amber-500" />
              <h2 className="text-base md:text-2xl font-black text-slate-800">أحدث الشفتات والوظائف في {DEFAULT_CITY}</h2>
            </div>
            <Link to="/jobs" className="flex items-center gap-1 text-xs md:text-sm font-bold text-primary-600 hover:text-primary-700">
              جميع الشفتات
              <ArrowLeft size={15} className="rotate-180" />
            </Link>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 md:gap-4">
            {recentJobs.map((job) => (
              <Link
                key={job.id}
                to="/jobs"
                className="card card-hover p-3.5 md:p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-1.5 mb-2.5 md:mb-3">
                    <div className="flex h-8 w-8 md:h-10 md:w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                      <Building2 size={17} />
                    </div>
                    <span className="badge bg-amber-50 text-amber-700 !text-[10px] md:!text-xs truncate">
                      {JOB_TYPE_BADGES[job.job_type] || job.job_type}
                    </span>
                  </div>
                  <h3 className="text-sm md:text-base font-black text-slate-800 mb-1 line-clamp-1">{job.title}</h3>
                  <p className="text-[11px] md:text-xs font-bold text-slate-500 mb-2.5 md:mb-3 line-clamp-1">
                    {job.business?.business_name || job.business?.full_name || 'مطعم / كافيه'}
                  </p>
                </div>
                <div className="pt-2.5 md:pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] md:text-xs text-slate-500">
                  <span className="flex items-center gap-1 truncate">
                    <MapPin size={12} className="text-primary-500 shrink-0" />
                    <span className="truncate">
                      {job.district || job.city || DEFAULT_CITY}
                    </span>
                  </span>
                  {job.salary_min ? (
                    <span className="font-bold text-emerald-700">
                      {job.salary_min.toLocaleString('ar-YE')} ر.ي
                    </span>
                  ) : (
                    <span className="flex items-center gap-1">
                      <Clock size={11} />
                      تقديم سريع
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Featured listings */}
      {featured.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-6 pb-4 md:py-10">
          <div className="flex items-center justify-between mb-3.5 md:mb-6">
            <div className="flex items-center gap-2">
              <span className="md:hidden h-4 w-1 rounded-full bg-accent-500" />
              <TrendingUp size={20} className="hidden md:block text-accent-500" />
              <h2 className="text-base md:text-2xl font-black text-slate-800">كوادر وخدمات مميزة في {DEFAULT_CITY}</h2>
            </div>
            <Link to="/services" className="flex items-center gap-1 text-xs md:text-sm font-bold text-primary-600 hover:text-primary-700">
              عرض الكل
              <ArrowLeft size={15} className="rotate-180" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
            {featured.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        </section>
      )}

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-4 pt-6 pb-6 md:py-16">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-800 to-slate-900 p-6 md:p-12 text-center">
          <div className="absolute top-0 right-0 h-40 w-40 rounded-full bg-primary-500/20 blur-3xl" />
          <div className="absolute bottom-0 left-0 h-40 w-40 rounded-full bg-accent-500/20 blur-3xl" />
          <div className="relative">
            <Award size={34} className="mx-auto text-accent-400 mb-3 md:mb-4" />
            <h2 className="text-xl md:text-3xl font-black text-white mb-2.5 md:mb-3">
              {canPostJob
                ? `هل يحتاج مطعمك أو الكافيه إلى موظف شفت في ${DEFAULT_CITY}؟`
                : `تبحث عن شفت أو عمل جزئي في مطاعم وكافيهات ${DEFAULT_CITY}؟`}
            </h2>
            <p className="text-slate-300 text-sm md:text-lg mb-5 md:mb-6 max-w-lg mx-auto">
              {canPostJob
                ? `انشر طلب الشفت الآن وحدد الحي والتاريخ واستقبل طلبات المتقدمين في ${DEFAULT_CITY} فوراً.`
                : `انضم إلى مِهرة اليوم، تصفح الشفتات المتاحة في أحياء ${DEFAULT_CITY} وقدّم مباشرة.`}
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 md:gap-3">
              {canPostJob ? (
                <Link to="/post-job" className="btn-accent w-full sm:w-auto !h-12 md:!h-14 !text-base md:!text-lg inline-flex">
                  <Plus size={20} />
                  انشر شفت أو وظيفة الآن
                </Link>
              ) : (
                <>
                  <Link to="/jobs" className="btn-accent w-full sm:w-auto !h-12 md:!h-14 !text-base md:!text-lg inline-flex">
                    <Briefcase size={20} />
                    تصفح الشفتات المتاحة
                  </Link>
                  <Link to={individualActionPath} className="btn-secondary w-full sm:w-auto !h-12 md:!h-14 !text-base md:!text-lg inline-flex">
                    <Plus size={20} />
                    أضف خبرتك أو خدمتك
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}