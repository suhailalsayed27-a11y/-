import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Camera, X, CheckCircle, Loader2, Clock, MapPin,
  Building2, Users, Briefcase, ArrowRight, UserCheck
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
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 size={32} className="animate-spin text-primary-600" />
      </div>
    );
  }

  if (!session) return null;

  // منع حسابات الشركات والمنشآت من نشر خدمات الأفراد
  if (isBusiness) {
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

          <div className="rounded-3xl bg-white p-8 border border-slate-200/80 shadow-sm text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-50 text-primary-600 mb-4">
              <Building2 size={32} />
            </div>
            <h1 className="text-xl font-black text-slate-900 mb-2">
              هذه الصفحة مخصصة للأفراد لعرض خدماتهم
            </h1>
            <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed mb-6">
              بصفتك صاحب منشأة، يمكنك استعراض الموظفين المتاحين مباشرة أو نشر طلب شفت جديد.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link to="/talents" className="btn-primary">
                <Users size={16} />
                الموظفون المتاحون
              </Link>
              <Link to="/post-job" className="btn-accent">
                <Briefcase size={16} />
                نشر شفت جديد
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4">
        <div className="card p-8 text-center max-w-md w-full">
          {isPublishedNow ? (
            <>
              <div className="flex h-20 w-20 mx-auto items-center justify-center rounded-full bg-success-100 mb-4">
                <CheckCircle size={44} className="text-success-600" />
              </div>
              <h2 className="text-xl font-black text-slate-800 mb-2">تم نشر خدمتك بنجاح!</h2>
              <p className="text-slate-500">خدمتك الآن ظاهرة في سوق الخدمات للعملاء وأصحاب المنشآت في {DEFAULT_CITY}.</p>
            </>
          ) : (
            <>
              <div className="flex h-20 w-20 mx-auto items-center justify-center rounded-full bg-orange-100 mb-4">
                <Clock size={44} className="text-orange-600" />
              </div>
              <h2 className="text-xl font-black text-slate-800 mb-2">تم إرسال خدمتك للمراجعة!</h2>
              <p className="text-slate-500">سيتم مراجعة خدمتك من قِبل إدارة مِهرة والموافقة عليها قبل نشرها في سوق الخدمات بـ {DEFAULT_CITY}.</p>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="pb-20 md:pb-8">
      <div className="mx-auto max-w-2xl px-4 py-6">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 hover:text-primary-600 mb-4"
        >
          <ArrowRight size={16} />
          رجوع
        </button>

        <div className="flex items-center justify-between gap-2 mb-1">
          <h1 className="text-2xl font-black text-slate-800">انشر خدمتك</h1>
          <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-3 py-1 text-xs font-bold text-primary-700">
            <MapPin size={13} />
            {DEFAULT_CITY}
          </span>
        </div>
        <p className="text-slate-500 mb-4">
          اعرض خدمة أو مهارة مستقلة بسعر محدد وصور أعمالك ليتمكن العملاء من طلبها في {DEFAULT_CITY}
        </p>

        {/* شريط توجيهي لمن يرغب بإضافة خبرته للعمل بالشفتات بدلاً من نشر خدمة */}
        <div className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-3 text-xs">
          <div className="flex items-center gap-2 text-emerald-900">
            <UserCheck size={16} className="text-emerald-600 shrink-0" />
            <span>تبحث عن عمل بنظام الشفتات فقط؟ أضف تخصصك ليظهر ملفك في «الموظفون المتاحون».</span>
          </div>
          <Link
            to="/profile?focus=experience"
            className="shrink-0 rounded-xl bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700 transition-colors"
          >
            أضف خبرتك
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Category & Service name */}
          <div className="card p-5 space-y-4">
            {/* Category */}
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">القسم / التصنيف *</label>
              <div className="grid grid-cols-2 gap-2">
                {categories.map((cat) => {
                  const color = getCategoryColor(cat.name);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => { setCategoryId(cat.id); setServiceName(''); }}
                      className={`flex items-center gap-2 rounded-xl border-2 p-3 text-sm font-bold transition-all ${
                        categoryId === cat.id
                          ? 'border-primary-500 bg-primary-50 text-primary-700'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <span className={`flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br ${color.gradient} text-white text-xs`}>
                        {getCategoryEmoji(cat.name)}
                      </span>
                      <span className="text-xs leading-tight text-right">{cat.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">اسم الخدمة *</label>
              {availableServices.length > 0 ? (
                <select
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  required
                  className="input-field"
                >
                  <option value="">اختر الخدمة (مثال: باريستا، صيانة معدات، تصميم منيو...)</option>
                  {availableServices.map((s) => (
                    <option key={s.id} value={s.name}>{s.name}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  required
                  placeholder={categoryId ? 'مثال: صيانة ماكينات قهوة، تصميم منيو، باريستا فعاليات...' : 'اختر القسم أولاً'}
                  className="input-field"
                  disabled={!categoryId}
                />
              )}
            </div>

            {/* City & District */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">المدينة *</label>
                <select value={city} onChange={(e) => setCity(e.target.value)} required className="input-field">
                  <option value={DEFAULT_CITY}>{DEFAULT_CITY}</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">الحي في {DEFAULT_CITY}</label>
                <select value={district} onChange={(e) => setDistrict(e.target.value)} className="input-field">
                  <option value="">اختر الحي (اختياري)</option>
                  {ALL_SANAA_DISTRICTS.map((d) => (
                    <option key={d} value={d}>حي {d}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Preferred Shift */}
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">أوقات تقديم الخدمة</label>
              <select value={preferredShift} onChange={(e) => setPreferredShift(e.target.value)} className="input-field">
                <option value="">جميع الأوقات / مرن</option>
                {SHIFT_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label} ({s.timeHint})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Details */}
          <div className="card p-5 space-y-4">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">تفاصيل الخدمة وخبرتك فيها</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={`اشرح تفاصيل الخدمة التي تقدمها في ${DEFAULT_CITY}، وما الذي يميز عملك...`}
                rows={4}
                className="input-field resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">سعر الخدمة (ر.ي) *</label>
                <input
                  type="number"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  required
                  placeholder="مثال: 3500"
                  className="input-field"
                  min="1"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">سنوات الخبرة</label>
                <input
                  type="text"
                  value={experience}
                  onChange={(e) => setExperience(e.target.value)}
                  placeholder="مثال: 3 سنوات"
                  className="input-field"
                />
              </div>
            </div>
          </div>

          {/* Images */}
          <div className="card p-5">
            <label className="block text-sm font-bold text-slate-700 mb-3">صور من أعمالك أو شهاداتك (اختياري)</label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {workImages.map((img, i) => (
                <div key={i} className="relative aspect-square rounded-xl overflow-hidden group">
                  <img src={img.previewUrl} alt="عمل" className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => handleRemoveImage(i)}
                    className="absolute top-1 left-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
              {workImages.length < 5 && (
                <label className="aspect-square flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 cursor-pointer hover:border-primary-400 hover:bg-primary-50/30 transition-colors">
                  {compressing ? (
                    <Loader2 size={22} className="animate-spin text-primary-500 mb-1" />
                  ) : (
                    <Camera size={24} className="text-slate-400 mb-1" />
                  )}
                  <span className="text-xs text-slate-400">{compressing ? 'جاري الضغط...' : 'إضافة'}</span>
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
            <p className="text-xs text-slate-400 mt-2">مثل: صور تحضير القهوة واللاتيه آرت، الأطباق، أو نماذج أعمالك (حتى 5 صور)</p>
          </div>

          {error && (
            <div className="rounded-xl bg-error-50 px-4 py-3 text-sm text-error-700">{error}</div>
          )}

          <button type="submit" disabled={submitting || compressing} className="btn-primary w-full !h-14 text-lg">
            {submitting ? (
              <span className="flex items-center gap-2">
                <Loader2 size={20} className="animate-spin" />
                جاري الإرسال...
              </span>
            ) : (
              'إرسال الخدمة للمراجعة والنشر'
            )}
          </button>
        </form>
      </div>
    </div>
  );
}