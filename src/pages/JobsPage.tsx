import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Briefcase, Search, MapPin, Plus, CheckCircle2, Loader2,
  AlertCircle, Calendar, Users, X, BadgeCheck, ChevronsUpDown, ArrowUpLeft
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { DEFAULT_CITY, SANAA_DISTRICTS } from '@/types';
import { formatYER } from '@/lib/commission';

interface JobItem {
  id: string;
  title: string;
  description: string;
  job_type: string;
  city: string;
  district?: string | null;
  address?: string | null;
  shift_dates?: string[] | null;
  business_id?: string;
  salary_min?: number | null;
  salary_max?: number | null;
  created_at: string;
  business?: {
    business_name?: string | null;
    full_name: string;
    is_verified?: boolean | null;
    provider_verified?: boolean | null;
  };
}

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

const JOB_TYPES: Record<string, string> = {
  all: 'الكل',
  shift: 'نظام ورديات / شفت',
  temporary: 'تغطية طارئة / مؤقت',
  part_time: 'دوام جزئي (Part-Time)',
  full_time: 'دوام كامل',
};

const JOB_TYPE_BADGES: Record<string, string> = {
  shift: 'bg-sky-50 text-sky-700 border-sky-200/80',
  temporary: 'bg-amber-50 text-amber-800 border-amber-200/80',
  part_time: 'bg-[#EEF2FF] text-[#312E81] border-indigo-200/80',
  full_time: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
};

function formatShiftDate(dateStr: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const parsed = new Date(`${dateStr}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('ar-YE', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      });
    }
  }
  return dateStr;
}

function getPayUnitLabel(jobType: string): string {
  switch (jobType) {
    case 'shift':
      return '/ شفت';
    case 'temporary':
      return '/ شفت فوري';
    case 'part_time':
      return '/ دوام جزئي';
    case 'full_time':
      return '/ راتب شهري';
    default:
      return '/ شفت أو عقد';
  }
}

export default function JobsPage() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [district, setDistrict] = useState('');
  const [jobType, setJobType] = useState('all');
  // ربط معرّف الوظيفة بمعرّف طلب التقديم (job_id -> application.id)
  const [appliedMap, setAppliedMap] = useState<Record<string, string>>({});
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [detailJob, setDetailJob] = useState<JobItem | null>(null);

  // النشر في صفحة الوظائف متاح لحسابات الشركات والمنشآت فقط
  const isBusiness = (profile?.account_type as string) === 'business';
  const canPostJob = isBusiness;

  const fetchJobs = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('jobs')
      .select('*')
      .eq('status', 'published')
      .eq('city', DEFAULT_CITY)
      .order('created_at', { ascending: false });

    const rawJobs = (data as unknown as JobItem[]) || [];

    const businessIds = Array.from(
      new Set(rawJobs.map((j) => j.business_id).filter((v): v is string => Boolean(v)))
    );

    if (businessIds.length > 0) {
      const { data: businessesData } = await supabase
        .from('public_profiles')
        .select('*')
        .in('id', businessIds);

      const businessMap = new Map(
        (businessesData || []).map((b) => {
          const rec = b as unknown as Record<string, unknown>;
          return [String(rec.id || ''), rec];
        })
      );

      const enrichedJobs = rawJobs.map((job) => ({
        ...job,
        business: job.business_id
          ? (businessMap.get(job.business_id) as unknown as JobItem['business'])
          : undefined,
      }));

      setJobs(enrichedJobs);
    } else {
      setJobs(rawJobs);
    }

    setLoading(false);
  }, []);

  const fetchMyApplications = useCallback(async () => {
    if (!profile?.id || isBusiness) {
      setAppliedMap({});
      return;
    }
    const { data } = await supabase
      .from('job_applications')
      .select('id, job_id')
      .eq('applicant_id', profile.id);

    if (data) {
      const nextMap: Record<string, string> = {};
      for (const row of data) {
        if (row.job_id && row.id) {
          nextMap[row.job_id] = row.id;
        }
      }
      setAppliedMap(nextMap);
    }
  }, [profile?.id, isBusiness]);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  useEffect(() => {
    fetchMyApplications();
  }, [fetchMyApplications]);

  const handleApply = async (jobId: string) => {
    setApplyError(null);
    if (!profile) {
      navigate('/auth/signin', { state: { from: '/jobs' } });
      return;
    }
    if (isBusiness) {
      setApplyError('التقديم على الشفتات متاح لحسابات الأفراد فقط.');
      return;
    }

    // منع التقديم على الشفت إلا بعد توثيق الهوية وتحويله لصفحة التوضيح والتوثيق
    if (!profile.is_verified) {
      const selectedJob = jobs.find((j) => j.id === jobId);
      setDetailJob(null);
      navigate('/verification-required', {
        state: {
          jobTitle: selectedJob?.title,
          returnTo: '/jobs',
        },
      });
      return;
    }

    // إذا كان قد قدّم مسبقاً، نقله مباشرة لصفحة تتبع الطلب
    const existingAppId = appliedMap[jobId];
    if (existingAppId) {
      setDetailJob(null);
      navigate(`/job-orders/${existingAppId}`);
      return;
    }

    setApplyingId(jobId);
    const { data, error } = await supabase
      .from('job_applications')
      .insert({
        job_id: jobId,
        applicant_id: profile.id,
        status: 'pending',
      })
      .select('id')
      .single();
    setApplyingId(null);

    if (!error && data?.id) {
      setAppliedMap((prev) => ({ ...prev, [jobId]: data.id }));
      setDetailJob(null);
      navigate(`/job-orders/${data.id}`);
    } else if (error?.code === '23505') {
      // في حال وجود تقديم سابق لم يُحدّث محلياً بعد
      const { data: existingRow } = await supabase
        .from('job_applications')
        .select('id')
        .eq('job_id', jobId)
        .eq('applicant_id', profile.id)
        .maybeSingle();

      setDetailJob(null);
      if (existingRow?.id) {
        setAppliedMap((prev) => ({ ...prev, [jobId]: existingRow.id }));
        navigate(`/job-orders/${existingRow.id}`);
      } else {
        navigate('/orders?tab=jobs');
      }
    } else if (error?.code === '42501') {
      const selectedJob = jobs.find((j) => j.id === jobId);
      setDetailJob(null);
      navigate('/verification-required', {
        state: {
          jobTitle: selectedJob?.title,
          returnTo: '/jobs',
        },
      });
    } else if (error) {
      setApplyError('تعذر إرسال طلب التقديم: ' + error.message);
    }
  };

  const resetFilters = () => {
    setSearch('');
    setDistrict('');
    setJobType('all');
  };

  const filtered = useMemo(() => {
    return jobs.filter((j) => {
      const matchDistrict = !district || (j.district || '').includes(district);
      const matchType = jobType === 'all' || j.job_type === jobType;
      const q = search.trim().toLowerCase();
      const companyName = (j.business?.business_name || j.business?.full_name || '').toLowerCase();
      const locationText = `${j.district || ''} ${j.address || ''}`.toLowerCase();
      const matchQ =
        !q ||
        j.title.toLowerCase().includes(q) ||
        (j.description || '').toLowerCase().includes(q) ||
        companyName.includes(q) ||
        locationText.includes(q);
      return matchDistrict && matchType && matchQ;
    });
  }, [jobs, district, jobType, search]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24 md:pb-12">
      <div className="mx-auto max-w-6xl px-4 pt-5 space-y-5">
        {/* =================================================================
            1. بطاقة الترويسة المدمجة (Compact Hero Header)
           ================================================================= */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-4 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-start justify-between gap-2.5">
            <div className="space-y-1">
              <h1 className="text-lg sm:text-2xl font-black text-slate-900 tracking-tight leading-snug">
                سوق الشفتات والعمل الجزئي
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                فرص عمل مرنة وتغطية شفتات فورية للمطاعم والكافيهات في {DEFAULT_CITY}
              </p>
            </div>

            {/* شارة المدينة */}
            <span className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#EEF2FF] text-[#312E81] border border-indigo-200/70 text-xs font-extrabold">
              <MapPin size={13} className="text-[#0D9488]" />
              <span>{district ? `${DEFAULT_CITY} - ${district}` : DEFAULT_CITY}</span>
            </span>
          </div>

          {/* أزرار الإجراءات السريعة */}
          <div className={`grid gap-2.5 pt-0.5 ${canPostJob ? 'grid-cols-2' : 'grid-cols-1 sm:max-w-xs'}`}>
            {canPostJob && (
              <Link
                to="/post-job"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-gradient-to-l from-[#3730A3] to-[#0D9488] hover:opacity-95 text-white text-xs sm:text-sm font-bold shadow-sm transition-all active:scale-[0.98]"
              >
                <Plus size={16} strokeWidth={2.5} className="shrink-0" />
                <span>طلب شفت جديد</span>
              </Link>
            )}

            <Link
              to="/talents"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-slate-50 hover:bg-[#EEF2FF]/70 text-slate-800 hover:text-[#312E81] border border-slate-200/90 text-xs sm:text-sm font-bold transition-all active:scale-[0.98]"
            >
              <Users size={16} className="text-[#3730A3] shrink-0" />
              <span>الموظفون المتاحون</span>
            </Link>
          </div>
        </section>

        {/* رسالة تنبيه التقديم */}
        {applyError && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-error-200 bg-error-50 px-4 py-3 text-xs font-bold text-error-700">
            <div className="flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0" />
              <span>{applyError}</span>
            </div>
            <button type="button" onClick={() => setApplyError(null)} className="underline">
              إغلاق
            </button>
          </div>
        )}

        {/* =================================================================
            2. شريط البحث واختيار الحي وشرائح نوع الدوام
           ================================================================= */}
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {/* حقل البحث الموحد */}
            <div className="relative flex-1">
              <Search size={18} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`ابحث عن باريستا، كاشير، مطعم، أو حي في ${DEFAULT_CITY}...`}
                className="w-full bg-white border border-slate-200/90 rounded-2xl pr-10 pl-9 py-2.5 sm:py-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#312E81]/15 focus:border-[#312E81] transition-all"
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
            </div>

            {/* القائمة المنسدلة للأحياء */}
            <div className="relative sm:w-52 shrink-0">
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                aria-label={`اختر الحي في ${DEFAULT_CITY}`}
                className="w-full appearance-none bg-white border border-slate-200/90 rounded-2xl pr-3.5 pl-9 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-slate-700 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#312E81]/15 focus:border-[#312E81] transition-all cursor-pointer"
              >
                <option value="">كل أحياء {DEFAULT_CITY}</option>
                {ALL_SANAA_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    حي {d}
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                <ChevronsUpDown size={15} />
              </span>
            </div>
          </div>

          {/* شرائح تصفية نوع الدوام الأفقية */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {Object.entries(JOB_TYPES).map(([key, label]) => {
              const isSelected = jobType === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setJobType(key)}
                  className={`shrink-0 px-3.5 py-2 rounded-full text-xs transition-all ${
                    isSelected
                      ? 'font-bold bg-[#312E81] text-white shadow-xs'
                      : 'font-semibold bg-white text-slate-700 border border-slate-200/90 hover:border-[#312E81]/40'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </section>

        {/* شريط العداد والتحديث المباشر */}
        <div className="flex items-center justify-between pt-0.5">
          <p className="text-xs font-medium text-slate-500">
            {loading ? (
              'جاري تحميل الشفتات...'
            ) : (
              <>
                عرض <span className="font-extrabold text-slate-900">{filtered.length}</span> فرص شفت وعمل متاحة
              </>
            )}
          </p>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0D9488]">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
            تحديث مباشر
          </span>
        </div>

        {/* =================================================================
            3. قائمة بطاقات الشفتات الحديثة
           ================================================================= */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-4 animate-pulse">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-slate-200" />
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
        ) : filtered.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200/80 p-10 text-center max-w-md mx-auto my-6 space-y-3 shadow-xs">
            <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
              <Briefcase size={28} />
            </div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
              لا توجد شفتات مطابقة في {DEFAULT_CITY} حالياً
            </h3>
            <p className="text-xs text-slate-500">
              جرّب اختيار حي آخر أو عرض جميع أنواع الدوام المتاحة.
            </p>
            {(search || district || jobType !== 'all') && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2.5 rounded-xl bg-[#312E81] text-white text-xs font-bold shadow-xs"
              >
                عرض كل الشفتات
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((job) => {
              const applicationId = appliedMap[job.id];
              const applied = Boolean(applicationId);
              const isApplying = applyingId === job.id;
              const venueName = job.business?.business_name || job.business?.full_name || 'مطعم / كافيه';
              const venueInitial = venueName.trim().charAt(0) || 'م';
              const isVerified = Boolean(job.business?.is_verified || job.business?.provider_verified);
              const shiftDates = Array.isArray(job.shift_dates) ? job.shift_dates.filter(Boolean) : [];
              const badgeClass = JOB_TYPE_BADGES[job.job_type] || 'bg-slate-100 text-slate-700 border-slate-200';

              return (
                <article
                  key={job.id}
                  className="bg-white rounded-3xl border border-slate-200/85 p-4 sm:p-5 shadow-xs hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300 group flex flex-col justify-between space-y-4"
                >
                  {/* الصف العلوي: أيقونة المنشأة + المسمى + شارة نوع الدوام */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#EEF2FF] to-teal-50 border border-indigo-200/60 text-[#312E81] font-extrabold text-base flex items-center justify-center shrink-0">
                        {venueInitial}
                      </div>

                      <div className="space-y-1">
                        <h3 className="text-sm sm:text-base font-extrabold text-slate-900 group-hover:text-[#312E81] transition-colors leading-snug">
                          {job.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-600">{venueName}</span>
                          {isVerified && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200/70 text-[10px] font-bold">
                              <BadgeCheck size={12} className="text-sky-500" />
                              <span>موثّق</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <span className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold border ${badgeClass}`}>
                      {JOB_TYPES[job.job_type] || job.job_type}
                    </span>
                  </div>

                  {/* بطاقة البيانات الوسطى: الموقع + أيام الشفت */}
                  <div className="space-y-2.5 bg-slate-50/80 rounded-2xl p-3 border border-slate-100">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                      <MapPin size={15} className="text-[#3730A3] shrink-0" />
                      <span>
                        {job.city || DEFAULT_CITY}
                        {job.district ? ` - حي ${job.district}` : ''}
                        {job.address ? ` (${job.address})` : ''}
                      </span>
                    </div>

                    {shiftDates.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {shiftDates.slice(0, 3).map((d) => (
                          <span
                            key={d}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-50/90 border border-amber-200/80 text-amber-800 text-[11px] font-bold"
                          >
                            <Calendar size={12} className="text-amber-600 shrink-0" />
                            <span>{formatShiftDate(d)}</span>
                          </span>
                        ))}
                        {shiftDates.length > 3 && (
                          <span className="text-[11px] font-bold text-slate-500 px-1">
                            +{shiftDates.length - 3} أيام أخرى
                          </span>
                        )}
                      </div>
                    ) : (
                      job.description && (
                        <p className="text-xs text-slate-500 line-clamp-1">{job.description}</p>
                      )
                    )}
                  </div>

                  {/* ذيل البطاقة: المقابل المالي + أزرار التفاصيل والتقديم السريع */}
                  <div className="pt-1 flex items-center justify-between gap-2">
                    <div>
                      {job.salary_min ? (
                        <>
                          <span className="text-base sm:text-lg font-extrabold text-emerald-600 tracking-tight">
                            {formatYER(job.salary_min)} ر.ي
                            {job.salary_max && job.salary_max > job.salary_min
                              ? ` - ${formatYER(job.salary_max)}`
                              : ''}
                          </span>
                          <span className="block text-[10px] font-semibold text-slate-400">
                            {getPayUnitLabel(job.job_type)}
                          </span>
                        </>
                      ) : (
                        <span className="text-xs sm:text-sm font-extrabold text-[#312E81]">
                          حسب الاتفاق
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDetailJob(job)}
                        className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/70 text-slate-700 text-xs font-bold transition-colors"
                      >
                        التفاصيل
                      </button>

                      {!isBusiness && (
                        <button
                          type="button"
                          disabled={isApplying}
                          onClick={() =>
                            applied
                              ? navigate(`/job-orders/${applicationId}`)
                              : handleApply(job.id)
                          }
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold shadow-2xs transition-all inline-flex items-center gap-1.5 ${
                            applied
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              : 'bg-[#312E81] hover:bg-[#3730A3] text-white'
                          }`}
                        >
                          {applied ? (
                            <>
                              <CheckCircle2 size={14} />
                              <span>تتبّع الطلب</span>
                              <ArrowUpLeft size={13} />
                            </>
                          ) : isApplying ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <span>تقديم سريع</span>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* =================================================================
          4. نافذة التفاصيل السريعة للشفت (Shift Details Quick-View Modal)
         ================================================================= */}
      {detailJob && (() => {
        const venueName = detailJob.business?.business_name || detailJob.business?.full_name || 'مطعم / كافيه';
        const venueInitial = venueName.trim().charAt(0) || 'م';
        const isVerified = Boolean(detailJob.business?.is_verified || detailJob.business?.provider_verified);
        const applicationId = appliedMap[detailJob.id];
        const applied = Boolean(applicationId);
        const isApplying = applyingId === detailJob.id;
        const shiftDates = Array.isArray(detailJob.shift_dates) ? detailJob.shift_dates.filter(Boolean) : [];

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setDetailJob(null)}
          >
            <div
              className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 animate-slide-up max-h-[88vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto sm:hidden" />

              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#EEF2FF] text-[#312E81] font-extrabold text-base flex items-center justify-center border border-indigo-200/70 shrink-0">
                    {venueInitial}
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900">{detailJob.title}</h3>
                    <p className="text-xs font-semibold text-slate-600 mt-0.5 flex items-center gap-1">
                      <span>{venueName}</span>
                      {isVerified && (
                        <span className="text-sky-600 font-bold">• موثّق ✓</span>
                      )}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setDetailJob(null)}
                  className="w-8 h-8 rounded-xl bg-slate-100 text-slate-500 hover:text-slate-800 flex items-center justify-center"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-100 space-y-2.5 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 shrink-0">نوع الدوام:</span>
                  <span className="font-bold text-[#312E81]">
                    {JOB_TYPES[detailJob.job_type] || detailJob.job_type}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 shrink-0">الموقع:</span>
                  <span className="font-bold text-slate-800 text-left">
                    {detailJob.city || DEFAULT_CITY}
                    {detailJob.district ? ` - حي ${detailJob.district}` : ''}
                    {detailJob.address ? ` (${detailJob.address})` : ''}
                  </span>
                </div>
                {shiftDates.length > 0 && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 shrink-0">أيام الشفت:</span>
                    <span className="font-bold text-amber-700 text-left">
                      {shiftDates.map(formatShiftDate).join('، ')}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 shrink-0">المقابل المالي:</span>
                  <span className="font-extrabold text-emerald-600">
                    {detailJob.salary_min
                      ? `${formatYER(detailJob.salary_min)} ر.ي ${getPayUnitLabel(detailJob.job_type)}`
                      : 'حسب الاتفاق'}
                  </span>
                </div>
              </div>

              {detailJob.description && (
                <div>
                  <h4 className="text-xs font-extrabold text-slate-800 mb-1.5">
                    متطلبات الشفت والمهام:
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line bg-slate-50/60 p-3 rounded-2xl border border-slate-100">
                    {detailJob.description}
                  </p>
                </div>
              )}

              <div className="flex items-center gap-2.5 pt-1">
                {!isBusiness && (
                  <button
                    type="button"
                    disabled={isApplying}
                    onClick={() => {
                      if (applied) {
                        setDetailJob(null);
                        navigate(`/job-orders/${applicationId}`);
                      } else {
                        handleApply(detailJob.id);
                      }
                    }}
                    className={`flex-1 py-3 rounded-2xl text-xs font-bold shadow-sm transition-colors flex items-center justify-center gap-1.5 ${
                      applied
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bg-[#312E81] hover:bg-[#3730A3] text-white'
                    }`}
                  >
                    {applied ? (
                      <>
                        <CheckCircle2 size={15} />
                        <span>تتبّع حالة الطلب</span>
                        <ArrowUpLeft size={14} />
                      </>
                    ) : isApplying ? (
                      <Loader2 size={15} className="animate-spin" />
                    ) : (
                      <span>تقديم سريع الآن</span>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setDetailJob(null)}
                  className={`${isBusiness ? 'w-full' : ''} py-3 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200/70 text-slate-700 text-xs font-bold transition-colors`}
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