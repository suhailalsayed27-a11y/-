import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Briefcase, Search, MapPin, Building2, Clock, Plus,
  CheckCircle2, Loader2, AlertCircle, ChevronDown, ChevronUp
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useStaticData } from '@/hooks/useStaticData';
import { useAuth } from '@/contexts/AuthContext';

interface JobItem {
  id: string;
  title: string;
  description: string;
  job_type: string;
  city: string;
  business_id?: string;
  salary_min?: number | null;
  salary_max?: number | null;
  created_at: string;
  business?: {
    business_name?: string | null;
    full_name: string;
  };
}

const JOB_TYPES: Record<string, string> = {
  all: 'الكل',
  part_time: 'دوام جزئي (Part-Time)',
  full_time: 'دوام كامل',
  shift: 'نظام ورديات',
  temporary: 'عمل مؤقت',
};

export default function JobsPage() {
  const navigate = useNavigate();
  const { cities } = useStaticData();
  const { profile } = useAuth();
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const [jobType, setJobType] = useState('all');
  const [appliedIds, setAppliedIds] = useState<string[]>([]);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);

  const isBusiness = (profile?.account_type as string) === 'business';

  const fetchJobs = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('jobs')
      .select('*')
      .eq('status', 'published')
      .order('created_at', { ascending: false });

    const rawJobs = (data as unknown as JobItem[]) || [];

    // جلب بيانات المنشآت العامة من public_profiles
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
      setApplyError('التقديم على الوظائف متاح لحسابات الأفراد فقط.');
    } else {
      setApplyError('تعذر إرسال طلب التقديم: ' + error.message);
    }
  };

  const toggleExpand = (jobId: string) => {
    setExpandedIds((prev) =>
      prev.includes(jobId) ? prev.filter((id) => id !== jobId) : [...prev, jobId]
    );
  };

  const filtered = jobs.filter((j) => {
    const matchCity = !city || j.city === city;
    const matchType = jobType === 'all' || j.job_type === jobType;
    const q = search.trim().toLowerCase();
    const companyName = (j.business?.business_name || j.business?.full_name || '').toLowerCase();
    const matchQ =
      !q ||
      j.title.toLowerCase().includes(q) ||
      (j.description || '').toLowerCase().includes(q) ||
      companyName.includes(q);
    return matchCity && matchType && matchQ;
  });

  return (
    <div className="min-h-screen bg-slate-50 pb-24 md:pb-12">
      <div className="mx-auto max-w-5xl px-4 py-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-black text-slate-900">سوق فرص العمل</h1>
            <p className="text-sm text-slate-500 mt-1">
              وظائف دوام كامل وجزئي لدى المطاعم، الكافيهات، والشركات
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/talents" className="btn-ghost !bg-white border border-slate-200 !text-slate-700 !px-4 !py-2.5 !text-sm font-bold">
              دليل الكفاءات
            </Link>
            {isBusiness && (
              <Link to="/post-job" className="btn-accent !px-4 !py-2.5 !text-sm">
                <Plus size={17} />
                نشر وظيفة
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
                placeholder="ابحث عن وظيفة أو منشأة: باريستا، كاشير، طباخ..."
                className="input-field !pr-11"
              />
            </div>
            <select value={city} onChange={(e) => setCity(e.target.value)} className="input-field">
              <option value="">كل المدن</option>
              {cities.map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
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
            <p className="font-bold text-slate-600">لا توجد وظائف مطابقة حالياً</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((job) => {
              const applied = appliedIds.includes(job.id);
              const isExpanded = expandedIds.includes(job.id);
              const hasLongDescription = (job.description || '').length > 110;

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
                            {job.business?.business_name || job.business?.full_name || 'منشأة تجارية'}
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
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 text-xs text-slate-500">
                      <span className="flex items-center gap-1 font-medium">
                        <MapPin size={14} className="text-primary-500" />
                        {job.city}
                      </span>
                      {job.salary_min && (
                        <span className="font-black text-emerald-700">
                          {job.salary_min.toLocaleString()} ر.ي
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