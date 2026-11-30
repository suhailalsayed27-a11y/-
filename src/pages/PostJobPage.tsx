import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Briefcase, Loader2, ArrowRight, AlertCircle, Building2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useStaticData } from '@/hooks/useStaticData';

export default function PostJobPage() {
  const navigate = useNavigate();
  const { profile, session, loading: authLoading } = useAuth();
  const { cities } = useStaticData();

  const [title, setTitle] = useState('');
  const [jobType, setJobType] = useState('part_time');
  const [city, setCity] = useState('');
  const [salaryMin, setSalaryMin] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !session) {
      navigate('/auth/signin', { state: { from: '/post-job' } });
    }
  }, [authLoading, session, navigate]);

  const isBusiness = (profile?.account_type as string) === 'business';
  const isAdmin = Boolean(profile?.is_admin);
  const canPostJob = isBusiness || isAdmin;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!session?.user && !profile) {
      setError('يجب تسجيل الدخول أولاً');
      return;
    }

    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();
    const parsedSalary = salaryMin.trim() ? Number(salaryMin) : null;

    if (!trimmedTitle || !city || !trimmedDescription) {
      setError('يرجى تعبئة جميع الحقول المطلوبة.');
      return;
    }

    if (parsedSalary !== null && (!Number.isFinite(parsedSalary) || parsedSalary < 0)) {
      setError('يرجى إدخال قيمة راتب صحيحة.');
      return;
    }

    setSaving(true);

    // التحقق من الصلاحيات وحالة الحساب مباشرة من قاعدة البيانات
    const userId = session?.user?.id || profile?.id;
    const { data: userProfile, error: profileError } = await supabase
      .from('profiles')
      .select('id, account_type, is_admin, status, is_disabled')
      .or(`id.eq.${userId},auth_user_id.eq.${userId}`)
      .maybeSingle();

    if (profileError || !userProfile) {
      console.error('Profile check error:', profileError);
      setError(
        `حدث خطأ أثناء التحقق من صلاحيات الحساب: ${profileError?.message || 'لم يتم العثور على الملف الشخصي'}`
      );
      setSaving(false);
      return;
    }

    const dbIsAdmin = userProfile.is_admin === true;
    const isBlocked =
      !dbIsAdmin &&
      (userProfile.is_disabled === true ||
        userProfile.status === 'suspended' ||
        userProfile.status === 'banned');

    if (isBlocked) {
      setError('تم إيقاف حسابك من قِبل الإدارة، لا يمكنك نشر فرص عمل حالياً.');
      setSaving(false);
      return;
    }

    if (!dbIsAdmin && userProfile.account_type !== 'business') {
      setError('نشر الوظائف متاح لحسابات المنشآت وأصحاب العمل فقط.');
      setSaving(false);
      return;
    }

    const { error: insertError } = await supabase.from('jobs').insert({
      business_id: userProfile.id,
      title: trimmedTitle,
      job_type: jobType,
      city,
      salary_min: parsedSalary,
      description: trimmedDescription,
      status: 'published',
    });
    setSaving(false);

    if (!insertError) {
      navigate('/jobs');
    } else {
      setError('حدث خطأ أثناء نشر الوظيفة: ' + insertError.message);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 size={32} className="animate-spin text-primary-600" />
      </div>
    );
  }

  if (!session) return null;

  const publisherName =
    (profile as unknown as { business_name?: string | null })?.business_name || profile?.full_name;

  return (
    <div className="min-h-screen bg-slate-50 pb-24 md:pb-12">
      <div className="mx-auto max-w-2xl px-4 py-6">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 hover:text-primary-600 mb-4"
        >
          <ArrowRight size={16} />
          رجوع
        </button>

        {!canPostJob ? (
          <div className="rounded-3xl bg-white p-8 border border-slate-200/80 shadow-sm text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-accent-50 text-accent-600 mb-4">
              <Building2 size={32} />
            </div>
            <h1 className="text-xl font-black text-slate-900 mb-2">هذه الصفحة مخصصة للمنشآت</h1>
            <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed mb-6">
              حسابك الحالي مسجل كـ{' '}
              <span className="font-bold text-slate-700">
                {profile?.account_type === 'provider' ? 'مقدم خدمة فردي' : 'عميل'}
              </span>
              . نشر الشواغر الوظيفية متاح لحسابات المنشآت والشركات فقط.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link to="/jobs" className="btn-primary">
                تصفح الوظائف المتاحة
              </Link>
              <Link to="/profile" className="btn-ghost !bg-slate-100">
                الذهاب للملف الشخصي
              </Link>
            </div>
          </div>
        ) : (
          <div className="rounded-3xl bg-white p-6 sm:p-8 border border-slate-200/80 shadow-sm">
            <div className="flex items-center gap-3 mb-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-50 text-accent-600 shrink-0">
                <Briefcase size={24} />
              </div>
              <div>
                <h1 className="text-xl font-black text-slate-900">نشر فرصة عمل جديدة</h1>
                <p className="text-xs text-slate-500">
                  النشر باسم: <span className="font-bold text-slate-700">{publisherName}</span>
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">المسمى الوظيفي *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثال: باريستا محترف، كاشير، طباخ..."
                  className="input-field"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">نوع الدوام *</label>
                  <select value={jobType} onChange={(e) => setJobType(e.target.value)} className="input-field">
                    <option value="part_time">دوام جزئي (Part-Time)</option>
                    <option value="full_time">دوام كامل</option>
                    <option value="shift">نظام ورديات</option>
                    <option value="temporary">عمل مؤقت</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">المدينة *</label>
                  <select required value={city} onChange={(e) => setCity(e.target.value)} className="input-field">
                    <option value="">اختر المدينة</option>
                    {cities.map((c) => (
                      <option key={c.id} value={c.name}>{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">الراتب المتوقع (ر.ي - اختياري)</label>
                <input
                  type="number"
                  min="0"
                  value={salaryMin}
                  onChange={(e) => setSalaryMin(e.target.value)}
                  placeholder="مثال: 80000"
                  className="input-field"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">تفاصيل الوظيفة والمتطلبات *</label>
                <textarea
                  required
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="اكتب ساعات العمل، المهام المطلوبة، والخبرة إن وجدت..."
                  className="input-field resize-none"
                />
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl bg-error-50 px-4 py-3 text-xs font-bold text-error-700">
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button type="submit" disabled={saving} className="btn-accent w-full !py-3.5 !text-base">
                {saving ? <Loader2 size={20} className="animate-spin" /> : 'نشر الوظيفة الآن'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}