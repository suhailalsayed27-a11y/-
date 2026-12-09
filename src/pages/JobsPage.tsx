import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Briefcase, Search, MapPin, Building2, Clock, Plus,
  CheckCircle2, Loader2, AlertCircle, ChevronDown, ChevronUp, Calendar, Users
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
  part_time: 'دوام جزئي (Part-Time)',
  temporary: 'تغطية طارئة / مؤقت',
  full_time: 'دوام كامل',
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

export default function JobsPage() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [district, setDistrict] = useState('');
  const [jobType, setJobType] = useState('all');
  const [appliedIds, setAppliedIds] = useState<string[]>([]);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);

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
        .select('id, business_name, full_name')
        .in('id', businessIds);

      const businessMap = new Map(
        (businessesData || []).map((b: Record<string, any>) => [b.id, b])
      );

      const enrichedJobs = rawJobs.map((job) => ({
        ...job,
        business: job.business_id
          ? (businessMap.get(job.business_id) as JobItem['business'])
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
      setAppliedIds([]);
      return;
    }
    const { data } = await supabase
      .from('job_applications')
      .select('job_id')
      .eq('applicant_id', profile.id);

    if (data) {
      setAppliedIds(data.map((row) => row.job_id));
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
    if (appliedIds.includes(jobId)) return;

    setApplyingId(jobId);
    const { error } = await supabase.from('job_applications').insert({
      job_id: jobId,
      applicant_id: profile.id,
      status: 'pending',
    });
    setApplyingId(null);

    if (!error) {
      setAppliedIds((prev) => (prev.includes(jobId) ? prev : [...prev, jobId]));
    } else if (error.code === '23505') {
      setAppliedIds((prev) => (prev.includes(jobId) ? prev : [...prev, jobId]));
    } else if (error.code === '42501') {
      setApplyError('التقديم على الشفتات متاح لحسابات الأفراد فقط.');
    } else {
      setApplyError('تعذر إرسال طلب التقديم: ' + error.message);
    }
  };

  const toggleExpand = (jobId: string) => {
    setExpandedIds((prev) =>
      prev.includes(jobId) ? prev.filter((id) => id !== jobId) : [...prev, jobId]
    );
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
    <div className="min-h-screen bg-slate-50 pb-24 md:pb-12">
      <div className="mx-auto max-w-5xl px-4 py-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-black text-slate-900">سوق الشفتات والعمل الجزئي</h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2.5 py-0.5 text-xs font-bold text-primary-700">
                <MapPin size={12} />
                {DEFAULT_CITY}
              </span>
            </div>
            <p className="text-sm text-slate-500 mt-1">
              شفتات وفرص عمل مرنة لدى المطاعم والكافيهات في أحياء {DEFAULT_CITY}
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
            <Link
              to="/talents"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-sm font-bold text-slate-700 border border-slate-200/90 shadow-sm hover:bg-slate-50 hover:border-slate-300 transition-all active:scale-[0.98]"
            >
              <Users size={16} className="text-primary-600" />
              <span>الموظفون المتاحون</span>
            </Link>

            {canPostJob && (
              <Link
                to="/post-job"
                className="group relative inline-flex items-center justify-center gap-2.5 overflow-hidden rounded-2xl bg-gradient-to-l from-[#414998] via-primary-600 to-[#2d9dcc] px-5 py-2.5 text-sm font-black text-white shadow-lg shadow-primary-600/25 ring-1 ring-white/15 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-primary-600/35 active:scale-[0.98]"
              >
                <span
                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-white/0 via-white/15 to-white/0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                  aria-hidden="true"
                />
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/20 backdrop-blur-sm transition-transform duration-300 group-hover:rotate-90">
                  <Plus size={15} strokeWidth={2.75} />
                </span>
                <span>طلب شفت جديد</span>
              </Link>
            )}
          </div>
        </div>

        {applyError && (
          <div className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-error-200 bg-error-50 px-4 py-3 text-xs font-bold text-error-700">
            <div className="flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0" />
              <span>{applyError}</span>
            </div>
            <button type="button" onClick={() => setApplyError(null)} className="underline">
              إغلاق
            </button>
          </div>
        )}

        <div className="rounded-2xl bg-white p-4 border border-slate-200/80 shadow-sm mb-6 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative sm:col-span-2">
              <Search size={18} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`ابحث عن شفت، حي، أو مطعم/كافيه في ${DEFAULT_CITY}: باريستا، حدة، كاشير، طباخ...`}
                className="input-field !pr-11"
              />
            </div>
            <select value={district} onChange={(e) => setDistrict(e.target.value)} className="input-field">
              <option value="">كل أحياء {DEFAULT_CITY}</option>
              {ALL_SANAA_DISTRICTS.map((d) => (
                <option key={d} value={d}>حي {d}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-2">
            {Object.entries(JOB_TYPES).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setJobType(key)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  jobType === key
                    ? 'bg-primary-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 size={32} className="animate-spin text-primary-600" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl bg-white p-12 text-center border border-slate-200/80">
            <Briefcase size={40} className="mx-auto text-slate-300 mb-3" />
            <p className="font-bold text-slate-600">لا توجد شفتات مطابقة في {DEFAULT_CITY} حالياً</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((job) => {
              const applied = appliedIds.includes(job.id);
              const isExpanded = expandedIds.includes(job.id);
              const hasLongDescription = (job.description || '').length > 110;
              const shiftDates = Array.isArray(job.shift_dates) ? job.shift_dates.filter(Boolean) : [];

              return (
                <div key={job.id} className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-50 text-primary-600 shrink-0">
                          <Building2 size={22} />
                        </div>
                        <div>
                          <h3 className="font-black text-slate-900">{job.title}</h3>
                          <p className="text-xs font-bold text-slate-500">
                            {job.business?.business_name || job.business?.full_name || 'مطعم / كافيه'}
                          </p>
                        </div>
                      </div>
                      <span className="rounded-lg bg-accent-50 px-2.5 py-1 text-xs font-bold text-accent-700 shrink-0">
                        {JOB_TYPES[job.job_type] || job.job_type}
                      </span>
                    </div>

                    <p className={`text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line ${isExpanded ? 'mb-2' : 'line-clamp-2 mb-2'}`}>
                      {job.description}
                    </p>

                    {hasLongDescription && (
                      <button
                        type="button"
                        onClick={() => toggleExpand(job.id)}
                        className="mb-3 inline-flex items-center gap-1 text-xs font-bold text-primary-600 hover:underline"
                      >
                        {isExpanded ? (
                          <>
                            إخفاء التفاصيل <ChevronUp size={14} />
                          </>
                        ) : (
                          <>
                            قراءة كامل التفاصيل <ChevronDown size={14} />
                          </>
                        )}
                      </button>
                    )}

                    {(job.district || job.address) && (
                      <div className="mb-2.5 flex items-start gap-1.5 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                        <MapPin size={14} className="text-primary-600 shrink-0 mt-0.5" />
                        <span>
                          <span className="font-bold text-slate-800">{job.city || DEFAULT_CITY}</span>
                          {job.district ? ` - حي ${job.district}` : ''}
                          {job.address ? ` (${job.address})` : ''}
                        </span>
                      </div>
                    )}

                    {shiftDates.length > 0 && (
                      <div className="mb-3 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500">
                          <Calendar size={13} className="text-amber-600" />
                          أيام الشفت:
                        </span>
                        {shiftDates.map((d) => (
                          <span
                            key={d}
                            className="rounded-lg bg-amber-50 border border-amber-200/70 px-2 py-0.5 text-[11px] font-bold text-amber-800"
                          >
                            {formatShiftDate(d)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 text-xs text-slate-500">
                      <span className="flex items-center gap-1 font-medium">
                        <MapPin size={14} className="text-primary-500" />
                        {job.city || DEFAULT_CITY}{job.district ? ` - ${job.district}` : ''}
                      </span>
                      {job.salary_min && (
                        <span className="font-black text-emerald-700">
                          {formatYER(job.salary_min)} ر.ي
                        </span>
                      )}
                    </div>

                    {!isBusiness && (
                      <button
                        type="button"
                        disabled={applied || applyingId === job.id}
                        onClick={() => handleApply(job.id)}
                        className={`rounded-xl px-4 py-2 text-xs font-bold transition-all flex items-center gap-1.5 ${
                          applied
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'btn-primary !py-2 !px-4 !text-xs'
                        }`}
                      >
                        {applied ? (
                          <>
                            <CheckCircle2 size={15} />
                            تم التقديم
                          </>
                        ) : applyingId === job.id ? (
                          <Loader2 size={15} className="animate-spin" />
                        ) : (
                          <>
                            <Clock size={14} />
                            تقديم سريع
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}