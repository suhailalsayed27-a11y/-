import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Briefcase, Loader2, ArrowRight, AlertCircle, Building2,
  Calendar, MapPin, Plus, X, CheckCircle2, ChevronsUpDown,
  Banknote, FileText, Sparkles, Clock, Shield
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { DEFAULT_CITY, SANAA_DISTRICTS, HOSPITALITY_ROLES } from '@/types';
import { formatYER } from '@/lib/commission';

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

const SHIFT_TIME_PRESETS = [
  'صباحي (8:00 ص - 4:00 م)',
  'مسائي (4:00 م - 12:00 ص)',
  'ليلي (10:00 م - 6:00 ص)',
];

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

  // حقل تاريخ ووقت الشفت
  const [shiftDateInput, setShiftDateInput] = useState('');
  const [shiftDates, setShiftDates] = useState<string[]>([]);
  const [shiftTime, setShiftTime] = useState('');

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
    const trimmedShiftTime = shiftTime.trim();
    const trimmedDescription = description.trim();
    const trimmedAddress = address.trim();
    const finalDistrict =
      district === 'أخرى' ? customDistrict.trim() : district.trim();

    const parsedSalary = salaryMin.trim() ? Number(salaryMin) : NaN;

    const finalShiftDates =
      shiftDateInput && !shiftDates.includes(shiftDateInput)
        ? [...shiftDates, shiftDateInput].sort()
        : shiftDates;

    if (
      !trimmedRoleCategory ||
      !trimmedTitle ||
      !trimmedShiftTime ||
      !finalDistrict ||
      !trimmedAddress ||
      !trimmedDescription
    ) {
      setError(`يرجى تعبئة جميع الحقول المطلوبة (بما في ذلك التخصص، وقت الشفت، الحي، والعنوان التفصيلي في ${DEFAULT_CITY}).`);
      return;
    }

    if (finalShiftDates.length === 0) {
      setError('يرجى تحديد تاريخ الشفت (يوم واحد على الأقل).');
      return;
    }

    if (!Number.isFinite(parsedSalary) || parsedSalary <= 0) {
      setError('يرجى إدخال أجر شفت صحيح بالريال اليمني.');
      return;
    }

    setSaving(true);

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
      shift_time: trimmedShiftTime,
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
      <div className="min-h-[60vh] flex items-center justify-center bg-[#F8FAFC]">
        <Loader2 size={32} className="animate-spin text-[#312E81]" />
      </div>
    );
  }

  if (!session) return null;

  const publisherName =
    (profile as unknown as { business_name?: string | null })?.business_name || profile?.full_name;
  const parsedPreviewSalary = salaryMin.trim() ? Number(salaryMin) : 0;
  const previewFee = parsedPreviewSalary > 0 ? Math.round(parsedPreviewSalary * 0.05) : 0;
  const previewTotalEscrow = parsedPreviewSalary + previewFee;

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24 md:pb-12">
      <div className="mx-auto max-w-2xl px-4 pt-5 space-y-4">
        {/* شريط الرجوع العلوي */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white border border-slate-200/85 text-xs font-extrabold text-slate-700 hover:text-[#312E81] hover:border-indigo-200 shadow-2xs transition-all"
          >
            <ArrowRight size={15} />
            <span>رجوع</span>
          </button>

          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#EEF2FF] text-[#312E81] border border-indigo-200/70 text-xs font-extrabold">
            <MapPin size={13} className="text-[#0D9488]" />
            <span>{DEFAULT_CITY}</span>
          </span>
        </div>

        {!canPostJob ? (
          <div className="rounded-3xl bg-white p-7 sm:p-10 border border-slate-200/85 shadow-xs text-center space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#EEF2FF] to-teal-50 border border-indigo-200/60 text-[#312E81]">
              <Building2 size={30} />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-lg sm:text-xl font-black text-slate-900">
                هذه الصفحة مخصصة للمطاعم والكافيهات والشركات
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
                حسابك الحالي مسجل كـ{' '}
                <span className="font-extrabold text-slate-800">باحث عن شفت / كادر ضيافة</span>
                . نشر طلبات الشفتات متاح لحسابات الشركات والمنشآت في {DEFAULT_CITY} فقط.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row justify-center gap-2.5 pt-2">
              <Link
                to="/jobs"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#312E81] hover:bg-[#3730A3] text-white text-xs sm:text-sm font-bold shadow-xs transition-all"
              >
                <Briefcase size={16} />
                <span>تصفح الشفتات المتاحة</span>
              </Link>
              <Link
                to="/add-skill"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200/70 text-slate-800 text-xs sm:text-sm font-bold transition-all"
              >
                <Sparkles size={16} className="text-[#0D9488]" />
                <span>إضافة خبرتي في كوادر الضيافة</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* بطاقة الترويسة المدمجة */}
            <section className="bg-white rounded-3xl border border-slate-200/85 p-5 sm:p-6 shadow-xs flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#312E81] to-[#0D9488] text-white flex items-center justify-center shrink-0 shadow-xs">
                <Briefcase size={22} />
              </div>
              <div className="min-w-0 space-y-0.5">
                <h1 className="text-lg sm:text-xl font-black text-slate-900">
                  طلب شفت / دوام جزئي جديد
                </h1>
                <p className="text-xs text-slate-500 truncate">
                  النشر باسم المنشأة: <span className="font-extrabold text-[#312E81]">{publisherName}</span>
                </p>
              </div>
            </section>

            {/* بطاقة النموذج */}
            <form
              onSubmit={handleSubmit}
              className="rounded-3xl bg-white p-5 sm:p-7 border border-slate-200/85 shadow-xs space-y-5"
            >
              {/* القسم 1: بيانات الوظيفة والتخصص */}
              <div className="space-y-3.5">
                <div className="flex items-center gap-2">
                  <span className="h-4 w-1 rounded-full bg-[#312E81]" />
                  <h2 className="text-xs sm:text-sm font-black text-slate-900">تفاصيل التخصص ونظام الشفت</h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">التخصص المطلوب *</label>
                    <div className="relative">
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
                        className="w-full appearance-none bg-slate-50/80 border border-slate-200/90 rounded-2xl pr-3.5 pl-9 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#312E81]/15 focus:border-[#312E81] transition-all cursor-pointer"
                      >
                        <option value="">اختر التخصص...</option>
                        {HOSPITALITY_ROLES.map((role) => (
                          <option key={role} value={role}>
                            {role}
                          </option>
                        ))}
                        <option value="عام">تخصص آخر / عام</option>
                      </select>
                      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                        <ChevronsUpDown size={15} />
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">عنوان الإعلان / المسمى *</label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="مثال: باريستا شفت مسائي، كاشير..."
                      className="w-full bg-slate-50/80 border border-slate-200/90 rounded-2xl px-3.5 py-2.5 sm:py-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#312E81]/15 focus:border-[#312E81] transition-all"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">نظام العمل / الشفت *</label>
                    <div className="relative">
                      <select
                        value={jobType}
                        onChange={(e) => setJobType(e.target.value)}
                        className="w-full appearance-none bg-slate-50/80 border border-slate-200/90 rounded-2xl pr-3.5 pl-9 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#312E81]/15 focus:border-[#312E81] transition-all cursor-pointer"
                      >
                        <option value="shift">نظام ورديات / شفت</option>
                        <option value="part_time">دوام جزئي (Part-Time)</option>
                        <option value="temporary">عمل مؤقت / تغطية طارئة</option>
                        <option value="full_time">دوام كامل</option>
                      </select>
                      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                        <ChevronsUpDown size={15} />
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">المدينة *</label>
                    <div className="relative">
                      <select
                        required
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full appearance-none bg-slate-50/80 border border-slate-200/90 rounded-2xl pr-3.5 pl-9 py-2.5 sm:py-3 text-xs sm:text-sm font-bold text-[#312E81] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#312E81]/15 focus:border-[#312E81] transition-all cursor-pointer"
                      >
                        <option value={DEFAULT_CITY}>{DEFAULT_CITY}</option>
                      </select>
                      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                        <ChevronsUpDown size={15} />
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* القسم 2: تاريخ ووقت الشفت */}
              <div className="rounded-2xl bg-amber-50/60 border border-amber-200/80 p-4 space-y-3.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-black text-slate-800">
                    <Calendar size={16} className="text-amber-600" />
                    <span>تاريخ الشفت (اختر اليوم أو الأيام المحددة) *</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleQuickAddOffset(0)}
                      className="rounded-xl bg-white border border-amber-200 px-2.5 py-1 text-[11px] font-extrabold text-amber-800 hover:bg-amber-100/70 transition-colors"
                    >
                      + اليوم
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickAddOffset(1)}
                      className="rounded-xl bg-white border border-amber-200 px-2.5 py-1 text-[11px] font-extrabold text-amber-800 hover:bg-amber-100/70 transition-colors"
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
                    className="flex-1 bg-white border border-amber-200/90 rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddShiftDate()}
                    disabled={!shiftDateInput}
                    className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#312E81] hover:bg-[#3730A3] text-white text-xs font-bold shadow-2xs transition-all disabled:opacity-45"
                  >
                    <Plus size={15} />
                    <span>إضافة اليوم</span>
                  </button>
                </div>

                {shiftDates.length > 0 ? (
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    {shiftDates.map((d) => (
                      <span
                        key={d}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-amber-300 px-3 py-1.5 text-xs font-bold text-amber-900 shadow-2xs"
                      >
                        <CheckCircle2 size={14} className="text-emerald-600" />
                        <span>{formatArabicDate(d)}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveShiftDate(d)}
                          className="text-slate-400 hover:text-rose-600 mr-1 transition-colors"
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

                {/* وقت الشفت */}
                <div className="pt-2 border-t border-amber-200/60 space-y-2">
                  <label className="flex items-center gap-1.5 text-xs font-black text-slate-800">
                    <Clock size={15} className="text-amber-600" />
                    <span>وقت وساعات الشفت *</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={shiftTime}
                    onChange={(e) => setShiftTime(e.target.value)}
                    placeholder="مثال: من 4:00 عصراً إلى 11:30 ليلاً (7 ساعات ونصف)"
                    className="w-full bg-white border border-amber-200/90 rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {SHIFT_TIME_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setShiftTime(preset)}
                        className={`rounded-xl border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                          shiftTime === preset
                            ? 'bg-amber-600 border-amber-600 text-white'
                            : 'bg-white border-amber-200/80 text-slate-700 hover:bg-amber-100/60'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* القسم 3: الحي والعنوان داخل صنعاء */}
              <div className="rounded-2xl bg-slate-50/90 border border-slate-200/80 p-4 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-black text-slate-800">
                  <MapPin size={16} className="text-[#0D9488]" />
                  <span>موقع المطعم / الكافيه في {DEFAULT_CITY}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      الحي داخل {DEFAULT_CITY} *
                    </label>
                    <div className="relative">
                      <select
                        required
                        value={district}
                        onChange={(e) => setDistrict(e.target.value)}
                        className="w-full appearance-none bg-white border border-slate-200/90 rounded-2xl pr-3.5 pl-9 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#312E81]/15 focus:border-[#312E81] cursor-pointer"
                      >
                        <option value="">اختر الحي في {DEFAULT_CITY}</option>
                        {ALL_SANAA_DISTRICTS.map((d) => (
                          <option key={d} value={d}>
                            حي {d}
                          </option>
                        ))}
                        <option value="أخرى">حي آخر (اكتبه يدوياً)</option>
                      </select>
                      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                        <ChevronsUpDown size={15} />
                      </span>
                    </div>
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
                      className="w-full bg-white border border-slate-200/90 rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#312E81]/15 focus:border-[#312E81]"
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
                      className="w-full bg-white border border-slate-200/90 rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#312E81]/15 focus:border-[#312E81]"
                    />
                  </div>
                )}
              </div>

              {/* القسم 4: الأجر والتفاصيل */}
              <div className="space-y-3.5">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                      <Banknote size={15} className="text-emerald-600" />
                      <span>أجر الشفت المتفق عليه (ر.ي) *</span>
                    </label>
                    {parsedPreviewSalary > 0 && (
                      <span className="text-xs font-extrabold text-emerald-600">
                        {formatYER(parsedPreviewSalary)} ر.ي
                      </span>
                    )}
                  </div>
                  <input
                    type="number"
                    required
                    min="500"
                    value={salaryMin}
                    onChange={(e) => setSalaryMin(e.target.value)}
                    placeholder="مثال: 5000 للشفت الواحد"
                    className="w-full bg-slate-50/80 border border-slate-200/90 rounded-2xl px-3.5 py-2.5 sm:py-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#312E81]/15 focus:border-[#312E81] transition-all"
                  />

                  {parsedPreviewSalary > 0 && (
                    <div className="mt-2 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11px]">
                      <span className="flex items-center gap-1.5 font-bold text-emerald-900">
                        <Shield size={14} className="text-emerald-600 shrink-0" />
                        <span>إجمالي الحجز عند قبول الكادر (شامل ٥٪ رسوم ضمان مِهرة):</span>
                      </span>
                      <span className="font-black text-emerald-800 shrink-0">
                        {formatYER(previewTotalEscrow)} ر.ي
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1.5">
                    <FileText size={15} className="text-[#312E81]" />
                    <span>تفاصيل الشفت والمهام والمتطلبات *</span>
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="اكتب المهام المطلوبة أثناء الشفت، الزي المطلوب، والخبرة إن وجدت..."
                    className="w-full bg-slate-50/80 border border-slate-200/90 rounded-2xl p-3.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#312E81]/15 focus:border-[#312E81] transition-all resize-none"
                  />
                </div>
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-2xl bg-rose-50 border border-rose-200/80 px-4 py-3 text-xs font-bold text-rose-700">
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-l from-[#3730A3] to-[#0D9488] hover:opacity-95 text-white text-sm sm:text-base font-extrabold shadow-sm transition-all active:scale-[0.99] flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 size={20} className="animate-spin" />
                ) : (
                  <>
                    <Plus size={18} />
                    <span>نشر طلب الشفت الآن</span>
                  </>
                )}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}