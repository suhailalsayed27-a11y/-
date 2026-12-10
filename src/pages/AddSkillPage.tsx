import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Camera, X, CheckCircle, Loader2, Clock, MapPin,
  Building2, Users, Briefcase, ArrowRight, UserCheck,
  ChevronsUpDown, Sparkles, Banknote, Award, AlertCircle
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useStaticData } from '@/hooks/useStaticData';
import {
  getCategoryColor,
  DEFAULT_CITY,
  SANAA_DISTRICTS,
  SHIFT_OPTIONS,
} from '@/types';
import { formatYER } from '@/lib/commission';

interface WorkImage {
  previewUrl: string;
  file: File;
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

function getCategoryEmoji(name: string): string {
  if (name === 'باريستا ومشروبات' || name === 'المطاعم والضيافة') return '☕';
  if (name === 'المطبخ والطهي') return '👨‍🍳';
  if (name === 'الضيافة وخدمة الصالة') return '🍽️';
  if (name === 'الكاشير والاستقبال') return '🧾';
  if (name === 'التقنية والرقمية') return '💻';
  if (name === 'الأعمال والإدارة') return '💼';
  if (name === 'الحرف اليدوية' || name === 'Handicrafts') return '🔧';
  return '✨';
}

// ضغط وتصغير الصورة تلقائياً في المتصفح قبل الرفع لتسريع التحميل وتوفير الحجم
async function compressImage(file: File, maxDimension = 1200, quality = 0.78): Promise<File> {
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        if (width > height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          const baseName = file.name.replace(/\.[^/.]+$/, '');
          resolve(new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' }));
        },
        'image/jpeg',
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

export default function AddSkillPage() {
  const navigate = useNavigate();
  const { profile, session, loading: authLoading } = useAuth();
  const { categories, services } = useStaticData();

  const [serviceName, setServiceName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [city, setCity] = useState(DEFAULT_CITY);
  const [district, setDistrict] = useState('');
  const [preferredShift, setPreferredShift] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [experience, setExperience] = useState('');
  const [workImages, setWorkImages] = useState<WorkImage[]>([]);
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [isPublishedNow, setIsPublishedNow] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isBusiness = (profile?.account_type as string) === 'business';

  useEffect(() => {
    if (!authLoading && !session) {
      navigate('/auth/signin', { state: { from: '/add-skill' } });
    }
  }, [authLoading, session, navigate]);

  useEffect(() => {
    if (profile?.district && !district) {
      const saved = profile.district.trim();
      if (ALL_SANAA_DISTRICTS.includes(saved)) {
        setDistrict(saved);
      }
    }
  }, [profile?.district, district]);

  const availableServices = services.filter((s) => s.category_id === categoryId);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    setError(null);

    const remainingSlots = 5 - workImages.length;
    const selectedFiles = Array.from(files).slice(0, remainingSlots);
    if (selectedFiles.length === 0) return;

    setCompressing(true);
    try {
      const compressedAdditions: WorkImage[] = [];
      for (const rawFile of selectedFiles) {
        const compressedFile = await compressImage(rawFile);
        compressedAdditions.push({
          previewUrl: URL.createObjectURL(compressedFile),
          file: compressedFile,
        });
      }
      setWorkImages((prev) => [...prev, ...compressedAdditions]);
    } finally {
      setCompressing(false);
      e.target.value = '';
    }
  };

  const handleRemoveImage = (index: number) => {
    setWorkImages((prev) => {
      const target = prev[index];
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((_, idx) => idx !== index);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!session?.user && !profile) {
      setError('يجب تسجيل الدخول أولاً');
      return;
    }

    if (isBusiness) {
      setError('هذه الصفحة مخصصة للأفراد لعرض خدماتهم، يمكنك طلب موظف مباشرة أو نشر شفت.');
      return;
    }

    const trimmedServiceName = serviceName.trim();
    const numericPrice = Number(price);

    if (!trimmedServiceName || !categoryId || !price) {
      setError('يرجى ملء جميع الحقول المطلوبة');
      return;
    }

    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setError('يرجى إدخال سعر الخدمة بشكل صحيح أكبر من صفر');
      return;
    }

    setSubmitting(true);

    // التحقق من نوع الحساب وحالة الإيقاف وصلاحية الإدارة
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
      setSubmitting(false);
      return;
    }

    const isAdmin = userProfile.is_admin === true;
    const isBlocked =
      !isAdmin &&
      (userProfile.is_disabled === true ||
        userProfile.status === 'suspended' ||
        userProfile.status === 'banned');

    if (isBlocked) {
      setError('تم إيقاف حسابك من قِبل الإدارة، لا يمكنك النشر حالياً.');
      setSubmitting(false);
      return;
    }

    if (userProfile.account_type === 'business') {
      setError('هذه الصفحة مخصصة للأفراد لعرض خدماتهم، يمكنك طلب موظف مباشرة أو نشر شفت.');
      setSubmitting(false);
      return;
    }

    if (!isAdmin && userProfile.account_type === 'client') {
      setError('لا يمكنك نشر خدمة بحساب عميل');
      setSubmitting(false);
      return;
    }

    const targetStatus = isAdmin ? 'published' : 'pending';

    // دمج تفاصيل الحي ووقت التوفر ضمن الوصف لضمان التوافق التام مع مخطط جدول listings
    const shiftObj = SHIFT_OPTIONS.find((s) => s.value === preferredShift);
    const metaHeader = [
      district ? `الحي في ${DEFAULT_CITY}: ${district}` : '',
      shiftObj ? `أوقات التوفر: ${shiftObj.label}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    const finalDescription = [metaHeader, description.trim()]
      .filter(Boolean)
      .join('\n');

    const { data: insertedListing, error: insertError } = await supabase
      .from('listings')
      .insert({
        provider_id: userProfile.id,
        category_id: categoryId,
        service_name: trimmedServiceName,
        description: finalDescription || null,
        price: numericPrice,
        experience: experience.trim() || null,
        city: DEFAULT_CITY,
        status: targetStatus,
      })
      .select()
      .single();

    if (insertError || !insertedListing) {
      setError(insertError?.message || 'تعذر حفظ البيانات، يرجى المحاولة مرة أخرى');
      setSubmitting(false);
      return;
    }

    // رفع الصور المضغوطة بالتوازي لسرعة فائقة وحفظ روابطها في listing_images
    if (workImages.length > 0) {
      const uploadResults = await Promise.all(
        workImages.map(async ({ file }, i) => {
          const filePath = `${userProfile.id}/${insertedListing.id}/${Date.now()}_${i}.jpg`;
          const { error: uploadError } = await supabase.storage
            .from('listing-images')
            .upload(filePath, file, { contentType: 'image/jpeg', upsert: false });

          if (uploadError) return null;

          const { data: urlData } = supabase.storage
            .from('listing-images')
            .getPublicUrl(filePath);

          return urlData?.publicUrl
            ? { listing_id: insertedListing.id, image_url: urlData.publicUrl, sort_order: i }
            : null;
        })
      );

      const validRows = uploadResults.filter(
        (row): row is { listing_id: string; image_url: string; sort_order: number } => row !== null
      );

      if (validRows.length > 0) {
        await supabase.from('listing_images').insert(validRows);
      }
    }

    workImages.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    setIsPublishedNow(isAdmin);
    setSuccess(true);
    setSubmitting(false);
    setTimeout(() => {
      navigate('/services');
    }, 2500);
  };

  if (authLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center bg-[#F8FAFC]">
        <Loader2 size={32} className="animate-spin text-[#312E81]" />
      </div>
    );
  }

  if (!session) return null;

  // منع حسابات الشركات والمنشآت من نشر خدمات الأفراد
  if (isBusiness) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] pb-24 md:pb-12">
        <div className="mx-auto max-w-2xl px-4 pt-5 space-y-4">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white border border-slate-200/85 text-xs font-extrabold text-slate-700 hover:text-[#312E81] hover:border-indigo-200 shadow-2xs transition-all"
          >
            <ArrowRight size={15} />
            <span>رجوع</span>
          </button>

          <div className="rounded-3xl bg-white p-7 sm:p-10 border border-slate-200/85 shadow-xs text-center space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#EEF2FF] to-teal-50 border border-indigo-200/60 text-[#312E81]">
              <Building2 size={30} />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-lg sm:text-xl font-black text-slate-900">
                هذه الصفحة مخصصة للأفراد لعرض خدماتهم
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
                بصفتك صاحب منشأة، يمكنك استعراض الموظفين المتاحين مباشرة أو نشر طلب شفت جديد.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row justify-center gap-2.5 pt-2">
              <Link
                to="/talents"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#312E81] hover:bg-[#3730A3] text-white text-xs sm:text-sm font-bold shadow-xs transition-all"
              >
                <Users size={16} />
                <span>الموظفون المتاحون</span>
              </Link>
              <Link
                to="/post-job"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-l from-[#3730A3] to-[#0D9488] hover:opacity-95 text-white text-xs sm:text-sm font-bold shadow-xs transition-all"
              >
                <Briefcase size={16} />
                <span>نشر شفت جديد</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div className="min-h-[70vh] bg-[#F8FAFC] flex items-center justify-center px-4">
        <div className="bg-white rounded-3xl border border-slate-200/85 p-8 sm:p-10 text-center max-w-md w-full shadow-xs space-y-3">
          {isPublishedNow ? (
            <>
              <div className="flex h-16 w-16 mx-auto items-center justify-center rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600">
                <CheckCircle size={36} />
              </div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900">تم نشر خدمتك بنجاح!</h2>
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                خدمتك الآن ظاهرة في سوق الخدمات للعملاء وأصحاب المنشآت في {DEFAULT_CITY}.
              </p>
            </>
          ) : (
            <>
              <div className="flex h-16 w-16 mx-auto items-center justify-center rounded-2xl bg-amber-50 border border-amber-200 text-amber-600">
                <Clock size={36} />
              </div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900">تم إرسال خدمتك للمراجعة!</h2>
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                سيتم مراجعة خدمتك من قِبل إدارة مِهرة والموافقة عليها قبل نشرها في سوق الخدمات بـ {DEFAULT_CITY}.
              </p>
            </>
          )}
        </div>
      </div>
    );
  }

  const parsedPreviewPrice = price.trim() ? Number(price) : null;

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

        {/* بطاقة الترويسة المدمجة */}
        <section className="bg-white rounded-3xl border border-slate-200/85 p-5 sm:p-6 shadow-xs flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#312E81] to-[#0D9488] text-white flex items-center justify-center shrink-0 shadow-xs">
            <Sparkles size={22} />
          </div>
          <div className="min-w-0 space-y-0.5">
            <h1 className="text-lg sm:text-xl font-black text-slate-900">انشر خدمتك أو خبرتك</h1>
            <p className="text-xs text-slate-500 leading-relaxed">
              اعرض خدمة أو مهارة مستقلة بسعر محدد وصور أعمالك ليتمكن العملاء من طلبها في {DEFAULT_CITY}
            </p>
          </div>
        </section>

        {/* شريط توجيهي لمن يرغب بإضافة خبرته للعمل بالشفتات */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-3xl border border-teal-200/80 bg-teal-50/70 p-4 text-xs">
          <div className="flex items-center gap-2.5 text-teal-950">
            <div className="w-8 h-8 rounded-xl bg-teal-100/80 text-[#0D9488] flex items-center justify-center shrink-0">
              <UserCheck size={16} />
            </div>
            <span className="font-semibold leading-relaxed">
              تبحث عن عمل بنظام الشفتات فقط؟ أضف تخصصك ليظهر ملفك في «الموظفون المتاحون».
            </span>
          </div>
          <Link
            to="/profile?focus=experience"
            className="shrink-0 inline-flex items-center justify-center rounded-2xl bg-[#0D9488] hover:bg-teal-700 px-3.5 py-2 text-xs font-extrabold text-white transition-colors"
          >
            أضف خبرتك
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* القسم 1: القسم واسم الخدمة */}
          <section className="bg-white rounded-3xl border border-slate-200/85 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2">
              <span className="h-4 w-1 rounded-full bg-[#312E81]" />
              <h2 className="text-xs sm:text-sm font-black text-slate-900">القسم والتخصص</h2>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-2">اختر القسم / التصنيف *</label>
              <div className="grid grid-cols-2 gap-2.5">
                {categories.map((cat) => {
                  const color = getCategoryColor(cat.name);
                  const isSelected = categoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => { setCategoryId(cat.id); setServiceName(''); }}
                      className={`flex items-center gap-2.5 rounded-2xl border p-3 text-right transition-all ${
                        isSelected
                          ? 'border-[#312E81] bg-[#EEF2FF]/70 text-[#312E81] shadow-2xs'
                          : 'border-slate-200/85 bg-slate-50/50 text-slate-700 hover:bg-white hover:border-slate-300'
                      }`}
                    >
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${color.gradient} text-white text-sm shadow-2xs`}>
                        {getCategoryEmoji(cat.name)}
                      </span>
                      <span className="text-xs font-extrabold leading-tight line-clamp-2">{cat.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">اسم الخدمة *</label>
              {availableServices.length > 0 ? (
                <div className="relative">
                  <select
                    value={serviceName}
                    onChange={(e) => setServiceName(e.target.value)}
                    required
                    className="w-full appearance-none bg-slate-50/80 border border-slate-200/90 rounded-2xl pr-3.5 pl-9 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#312E81]/15 focus:border-[#312E81] transition-all cursor-pointer"
                  >
                    <option value="">اختر الخدمة (مثال: باريستا، صيانة معدات، تصميم منيو...)</option>
                    {availableServices.map((s) => (
                      <option key={s.id} value={s.name}>{s.name}</option>
                    ))}
                  </select>
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                    <ChevronsUpDown size={15} />
                  </span>
                </div>
              ) : (
                <input
                  type="text"
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  required
                  placeholder={categoryId ? 'مثال: صيانة ماكينات قهوة، تصميم منيو، باريستا فعاليات...' : 'اختر القسم أولاً'}
                  className="w-full bg-slate-50/80 border border-slate-200/90 rounded-2xl px-3.5 py-2.5 sm:py-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#312E81]/15 focus:border-[#312E81] transition-all disabled:opacity-60"
                  disabled={!categoryId}
                />
              )}
            </div>

            {/* المدينة والحي */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">المدينة *</label>
                <div className="relative">
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    required
                    className="w-full appearance-none bg-slate-50/80 border border-slate-200/90 rounded-2xl pr-3.5 pl-9 py-2.5 sm:py-3 text-xs sm:text-sm font-bold text-[#312E81] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#312E81]/15 focus:border-[#312E81] cursor-pointer"
                  >
                    <option value={DEFAULT_CITY}>{DEFAULT_CITY}</option>
                  </select>
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                    <ChevronsUpDown size={15} />
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">الحي في {DEFAULT_CITY}</label>
                <div className="relative">
                  <select
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full appearance-none bg-slate-50/80 border border-slate-200/90 rounded-2xl pr-3.5 pl-9 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#312E81]/15 focus:border-[#312E81] cursor-pointer"
                  >
                    <option value="">اختر الحي (اختياري)</option>
                    {ALL_SANAA_DISTRICTS.map((d) => (
                      <option key={d} value={d}>حي {d}</option>
                    ))}
                  </select>
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                    <ChevronsUpDown size={15} />
                  </span>
                </div>
              </div>
            </div>

            {/* أوقات التوفر */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">أوقات تقديم الخدمة</label>
              <div className="relative">
                <select
                  value={preferredShift}
                  onChange={(e) => setPreferredShift(e.target.value)}
                  className="w-full appearance-none bg-slate-50/80 border border-slate-200/90 rounded-2xl pr-3.5 pl-9 py-2.5 sm:py-3 text-xs sm:text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#312E81]/15 focus:border-[#312E81] cursor-pointer"
                >
                  <option value="">جميع الأوقات / مرن</option>
                  {SHIFT_OPTIONS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label} ({s.timeHint})
                    </option>
                  ))}
                </select>
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                  <ChevronsUpDown size={15} />
                </span>
              </div>
            </div>
          </section>

          {/* القسم 2: التفاصيل والسعر والخبرة */}
          <section className="bg-white rounded-3xl border border-slate-200/85 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2">
              <span className="h-4 w-1 rounded-full bg-[#0D9488]" />
              <h2 className="text-xs sm:text-sm font-black text-slate-900">التفاصيل والأجر</h2>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">تفاصيل الخدمة وخبرتك فيها</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={`اشرح تفاصيل الخدمة التي تقدمها في ${DEFAULT_CITY}، وما الذي يميز عملك...`}
                rows={4}
                className="w-full bg-slate-50/80 border border-slate-200/90 rounded-2xl p-3.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#312E81]/15 focus:border-[#312E81] transition-all resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="flex items-center gap-1 text-xs font-bold text-slate-700">
                    <Banknote size={14} className="text-emerald-600" />
                    <span>سعر الخدمة (ر.ي) *</span>
                  </label>
                  {parsedPreviewPrice !== null && Number.isFinite(parsedPreviewPrice) && parsedPreviewPrice > 0 && (
                    <span className="text-[11px] font-extrabold text-emerald-600">
                      {formatYER(parsedPreviewPrice)} ر.ي
                    </span>
                  )}
                </div>
                <input
                  type="number"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  required
                  placeholder="مثال: 3500"
                  className="w-full bg-slate-50/80 border border-slate-200/90 rounded-2xl px-3.5 py-2.5 sm:py-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#312E81]/15 focus:border-[#312E81] transition-all"
                  min="1"
                />
              </div>

              <div>
                <label className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1.5">
                  <Award size={14} className="text-[#312E81]" />
                  <span>سنوات الخبرة</span>
                </label>
                <input
                  type="text"
                  value={experience}
                  onChange={(e) => setExperience(e.target.value)}
                  placeholder="مثال: 3 سنوات"
                  className="w-full bg-slate-50/80 border border-slate-200/90 rounded-2xl px-3.5 py-2.5 sm:py-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#312E81]/15 focus:border-[#312E81] transition-all"
                />
              </div>
            </div>
          </section>

          {/* القسم 3: معرض الصور */}
          <section className="bg-white rounded-3xl border border-slate-200/85 p-5 sm:p-6 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="h-4 w-1 rounded-full bg-amber-500" />
                <h2 className="text-xs sm:text-sm font-black text-slate-900">صور من أعمالك أو شهاداتك (اختياري)</h2>
              </div>
              <span className="text-[11px] font-bold text-slate-400">{workImages.length}/5</span>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
              {workImages.map((img, i) => (
                <div key={i} className="relative aspect-square rounded-2xl border border-slate-200/80 overflow-hidden group">
                  <img src={img.previewUrl} alt="عمل" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => handleRemoveImage(i)}
                    className="absolute top-1.5 left-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-slate-950/70 text-white opacity-95 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
              {workImages.length < 5 && (
                <label className="aspect-square flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/60 cursor-pointer hover:border-[#312E81] hover:bg-[#EEF2FF]/40 transition-colors">
                  {compressing ? (
                    <Loader2 size={22} className="animate-spin text-[#312E81] mb-1" />
                  ) : (
                    <Camera size={22} className="text-slate-400 mb-1" />
                  )}
                  <span className="text-[11px] font-bold text-slate-500">{compressing ? 'جاري الضغط...' : 'إضافة صورة'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={compressing}
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </label>
              )}
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              مثل: صور تحضير القهوة واللاتيه آرت، الأطباق، أو نماذج أعمالك (حتى 5 صور)
            </p>
          </section>

          {error && (
            <div className="flex items-start gap-2 rounded-2xl bg-rose-50 border border-rose-200/80 px-4 py-3 text-xs font-bold text-rose-700">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || compressing}
            className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-l from-[#3730A3] to-[#0D9488] hover:opacity-95 text-white text-sm sm:text-base font-extrabold shadow-sm transition-all active:scale-[0.99] flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 size={20} className="animate-spin" />
                <span>جاري الإرسال...</span>
              </>
            ) : (
              <>
                <Sparkles size={18} />
                <span>إرسال الخدمة للمراجعة والنشر</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}