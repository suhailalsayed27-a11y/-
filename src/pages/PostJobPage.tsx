import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Briefcase, Loader2, ArrowRight, AlertCircle, Building2,
  Calendar, MapPin, Plus, X, CheckCircle2
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { DEFAULT_CITY, SANAA_DISTRICTS, HOSPITALITY_ROLES } from '@/types';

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

function formatArabicDate(dateStr: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const parsed = new Date(`${dateStr}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('ar-YE', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    }
  }
  return dateStr;
}

export default function PostJobPage() {
  const navigate = useNavigate();
  const { profile, session, loading: authLoading } = useAuth();

  const [roleCategory, setRoleCategory] = useState('');
  const [title, setTitle] = useState('');
  const [jobType, setJobType] = useState('shift');

  // حقل تاريخ الشفت (يوم واحد أو عدة أيام)
  const [shiftDateInput, setShiftDateInput] = useState('');
  const [shiftDates, setShiftDates] = useState<string[]>([]);

  // حقل المدينة (صنعاء حصراً) والحي والعنوان
  const [city, setCity] = useState(DEFAULT_CITY);
  const [district, setDistrict] = useState('');
  const [customDistrict, setCustomDistrict] = useState('');
  const [address, setAddress] = useState('');

  const [salaryMin, setSalaryMin] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !session) {
      navigate('/auth/signin', { state: { from: '/post-job' } });
    }
  }, [authLoading, session, navigate]);

  // تعبئة الحي افتراضياً من ملف المنشأة في صنعاء إن وُجد
  useEffect(() => {
    if (profile?.district && !district) {
      const savedDistrict = profile.district.trim();
      if (ALL_SANAA_DISTRICTS.includes(savedDistrict)) {
        setDistrict(savedDistrict);
      } else if (savedDistrict) {
        setDistrict('أخرى');
        setCustomDistrict(savedDistrict);
      }
    }
  }, [profile?.district, district]);

  // النشر متاح لحسابات الشركات والمنشآت فقط
  const isBusiness = (profile?.account_type as string) === 'business';
  const canPostJob = isBusiness;
  const todayIso = new Date().toISOString().split('T')[0];

  const handleAddShiftDate = (value?: string) => {
    const target = (value || shiftDateInput).trim();
    if (!target) return;
    if (!shiftDates.includes(target)) {
      setShiftDates((prev) => [...prev, target].sort());
    }
    setShiftDateInput('');
  };

  const handleQuickAddOffset = (daysOffset: number) => {
    const d = new Date();
    d.setDate(d.getDate() + daysOffset);
    handleAddShiftDate(d.toISOString().split('T')[0]);
  };

  const handleRemoveShiftDate = (target: string) => {
    setShiftDates((prev) => prev.filter((d) => d !== target));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!session?.user && !profile) {
      setError('يجب تسجيل الدخول أولاً');
      return;
    }

    const trimmedRoleCategory = roleCategory.trim();
    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();
    const trimmedAddress = address.trim();
    const finalDistrict =
      district === 'أخرى' ? customDistrict.trim() : district.trim();

    const parsedSalary = salaryMin.trim() ? Number(salaryMin) : null;

    // إذا اختار المستخدم تاريخاً من التقويم ونسي الضغط على زر "إضافة اليوم" نضيفه تلقائياً
    const finalShiftDates =
      shiftDateInput && !shiftDates.includes(shiftDateInput)
        ? [...shiftDates, shiftDateInput].sort()
        : shiftDates;

    if (!trimmedRoleCategory || !trimmedTitle || !finalDistrict || !trimmedAddress || !trimmedDescription) {
      setError(`يرجى تعبئة جميع الحقول المطلوبة (بما في ذلك التخصص، الحي، والعنوان التفصيلي في ${DEFAULT_CITY}).`);
      return;
    }

    if (parsedSalary !== null && (!Number.isFinite(parsedSalary) || parsedSalary < 0)) {
      setError('يرجى إدخال قيمة أجر أو راتب صحيحة.');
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

    const isBlocked =
      userProfile.is_disabled === true ||
      userProfile.status === 'suspended' ||
      userProfile.status === 'banned';

    if (isBlocked) {
      setError('تم إيقاف حسابك من قِبل الإدارة، لا يمكنك نشر طلبات شفتات حالياً.');
      setSaving(false);
      return;
    }

    if (userProfile.account_type !== 'business') {
      setError('نشر طلبات الشفتات متاح لحسابات الشركات والمطاعم والكافيهات فقط.');
      setSaving(false);
      return;
    }

    const { error: insertError } = await supabase.from('jobs').insert({
      business_id: userProfile.id,
      role_category: trimmedRoleCategory,
      title: trimmedTitle,
      job_type: jobType,
      shift_dates: finalShiftDates,
      city: DEFAULT_CITY,
      district: finalDistrict,
      address: trimmedAddress,
      salary_min: parsedSalary,
      description: trimmedDescription,
      status: 'published',
    });
    setSaving(false);

    if (!insertError) {
      navigate('/jobs');
    } else {
      setError('حدث خطأ أثناء نشر طلب الشفت: ' + insertError.message);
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
            <h1 className="text-xl font-black text-slate-900 mb-2">هذه الصفحة مخصصة للمطاعم والكافيهات والشركات</h1>
            <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed mb-6">
              حسابك الحالي مسجل كـ{' '}
              <span className="font-bold text-slate-700">باحث عن شفت / كادر ضيافة</span>
              . نشر طلبات الشفتات متاح لحسابات الشركات والمنشآت في {DEFAULT_CITY} فقط.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link to="/jobs" className="btn-primary">
                تصفح الشفتات المتاحة
              </Link>
              <Link to="/add-skill" className="btn-ghost !bg-slate-100">
                إضافة خبرتي في كوادر الضيافة
              </Link>
            </div>
          </div>
        ) : (
          <div className="rounded-3xl bg-white p-6 sm:p-8 border border-slate-200/80 shadow-sm">
            <div className="flex items-center justify-between gap-3 mb-6">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-50 text-accent-600 shrink-0">
                  <Briefcase size={24} />
                </div>
                <div>
                  <h1 className="text-xl font-black text-slate-900">طلب شفت / دوام جزئي</h1>
                  <p className="text-xs text-slate-500">
                    النشر باسم: <span className="font-bold text-slate-700">{publisherName}</span>
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-3 py-1 text-xs font-bold text-primary-700 shrink-0">
                <MapPin size={13} />
                {DEFAULT_CITY}
              </span>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">التخصص المطلوب *</label>
                  <select
                    required
                    value={roleCategory}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRoleCategory(val);
                      if (!title.trim() && val && val !== 'عام') {
                        setTitle(val);
                      }
                    }}
                    className="input-field"
                  >
                    <option value="">اختر التخصص...</option>
                    {HOSPITALITY_ROLES.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                    <option value="عام">تخصص آخر / عام</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">عنوان الإعلان / المسمى *</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="مثال: باريستا شفت مسائي، كاشير..."
                    className="input-field"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">نظام العمل / الشفت *</label>
                  <select value={jobType} onChange={(e) => setJobType(e.target.value)} className="input-field">
                    <option value="shift">نظام ورديات / شفت</option>
                    <option value="part_time">دوام جزئي (Part-Time)</option>
                    <option value="temporary">عمل مؤقت / تغطية طارئة</option>
                    <option value="full_time">دوام كامل</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">المدينة *</label>
                  <select
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="input-field"
                  >
                    <option value={DEFAULT_CITY}>{DEFAULT_CITY}</option>
                  </select>
                </div>
              </div>

              {/* الحقل الأول: تاريخ الشفت (يوم واحد أو عدة أيام) */}
              <div className="rounded-2xl bg-amber-50/70 border border-amber-200/80 p-4 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-black text-slate-800">
                    <Calendar size={16} className="text-amber-600" />
                    تاريخ الشفت (اختر اليوم أو الأيام المحددة)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleQuickAddOffset(0)}
                      className="rounded-lg bg-white border border-amber-200 px-2.5 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100"
                    >
                      + اليوم
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickAddOffset(1)}
                      className="rounded-lg bg-white border border-amber-200 px-2.5 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100"
                    >
                      + غداً
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    min={todayIso}
                    value={shiftDateInput}
                    onChange={(e) => setShiftDateInput(e.target.value)}
                    className="input-field !bg-white flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddShiftDate()}
                    disabled={!shiftDateInput}
                    className="btn-primary !px-3.5 !py-3 !text-xs shrink-0 disabled:opacity-50"
                  >
                    <Plus size={15} />
                    إضافة اليوم
                  </button>
                </div>

                {shiftDates.length > 0 ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {shiftDates.map((d) => (
                      <span
                        key={d}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-amber-300 px-3 py-1.5 text-xs font-bold text-amber-900 shadow-sm"
                      >
                        <CheckCircle2 size={14} className="text-emerald-600" />
                        {formatArabicDate(d)}
                        <button
                          type="button"
                          onClick={() => handleRemoveShiftDate(d)}
                          className="text-slate-400 hover:text-error-600 mr-1"
                          title="حذف اليوم"
                        >
                          <X size={14} />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    حدد التاريخ واضغط «إضافة اليوم» — يمكنك تحديد يوم واحد أو عدة أيام لنفس الشفت.
                  </p>
                )}
              </div>

              {/* الحقل الثاني: الحي والعنوان داخل صنعاء */}
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-black text-slate-800">
                  <MapPin size={16} className="text-primary-600" />
                  <span>موقع المطعم / الكافيه في {DEFAULT_CITY}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      الحي داخل {DEFAULT_CITY} *
                    </label>
                    <select
                      required
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      className="input-field !bg-white"
                    >
                      <option value="">اختر الحي في {DEFAULT_CITY}</option>
                      {ALL_SANAA_DISTRICTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                      <option value="أخرى">حي آخر (اكتبه يدوياً)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      العنوان التفصيلي / أقرب معلم *
                    </label>
                    <input
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="مثال: شارع حدة، جوار جولة المصباحي..."
                      className="input-field !bg-white"
                    />
                  </div>
                </div>

                {district === 'أخرى' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      اسم الحي داخل {DEFAULT_CITY} *
                    </label>
                    <input
                      type="text"
                      required
                      value={customDistrict}
                      onChange={(e) => setCustomDistrict(e.target.value)}
                      placeholder="اكتب اسم الحي..."
                      className="input-field !bg-white"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">أجر الشفت / الراتب المتوقع (ر.ي - اختياري)</label>
                <input
                  type="number"
                  min="0"
                  value={salaryMin}
                  onChange={(e) => setSalaryMin(e.target.value)}
                  placeholder="مثال: 4000 للشفت الواحد أو 85000 شهرياً"
                  className="input-field"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">تفاصيل الشفت وساعات العمل والمتطلبات *</label>
                <textarea
                  required
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="اكتب وقت بداية ونهاية الشفت (مثلاً من 4 عصراً إلى 11 ليلاً)، المهام المطلوبة، والخبرة إن وجدت..."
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
                {saving ? <Loader2 size={20} className="animate-spin" /> : 'نشر طلب الشفت الآن'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}