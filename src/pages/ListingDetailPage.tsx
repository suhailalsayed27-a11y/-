import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  MapPin, Briefcase, MessageCircle, ShoppingCart, ArrowRight,
  CheckCircle, ShieldCheck, X, Loader2, Wallet as WalletIcon, AlertCircle, Clock,
  Star, Image as ImageIcon, FileText
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { getCategoryColor, DEFAULT_CITY } from '@/types';
import { calculateFees, formatYER, CommissionSettings } from '@/lib/commission';
import type { Listing, Review, ListingImage } from '@/types';
import StarRating from '@/components/StarRating';

type DetailedListing = Listing & { rejection_reason?: string | null };
type DetailedReview = Review & { client?: { full_name?: string | null; business_name?: string | null } | null };

const SHIFT_LABELS: Record<string, string> = {
  morning: 'فترة صباحية',
  evening: 'فترة مسائية',
  full_day: 'دوام كامل',
  urgent: 'تغطية طارئة / فوري',
};

export default function ListingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile, session } = useAuth();
  const [listing, setListing] = useState<DetailedListing | null>(null);
  const [reviews, setReviews] = useState<DetailedReview[]>([]);
  const [images, setImages] = useState<ListingImage[]>([]);
  const [commissionSettings, setCommissionSettings] = useState<CommissionSettings | null>(null);
  const [loading, setLoading] = useState(true);

  // Order & Wallet States
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [orderNotes, setOrderNotes] = useState('');
  const [orderStatus, setOrderStatus] = useState<{ type: 'idle' | 'loading' | 'success' | 'error'; msg?: string }>({ type: 'idle' });
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);

  useEffect(() => {
    (async () => {
      if (!id) return;
      const [listRes, revRes, imgRes, settingsRes] = await Promise.all([
        supabase
          .from('listings')
          .select('*, category:categories(*)')
          .eq('id', id)
          .maybeSingle(),
        supabase
          .from('reviews')
          .select('*')
          .eq('listing_id', id)
          .order('created_at', { ascending: false }),
        supabase.from('listing_images').select('*').eq('listing_id', id).order('sort_order'),
        supabase
          .from('commission_settings')
          .select('customer_fee_percentage, provider_fee_percentage, minimum_customer_fee, minimum_provider_fee')
          .limit(1)
          .maybeSingle(),
      ]);

      const rawListing = listRes.data as DetailedListing | null;
      const rawReviews = (revRes.data as DetailedReview[]) || [];

      const profileIds = Array.from(
        new Set(
          [
            rawListing?.provider_id,
            ...rawReviews.map((r) => r.client_id),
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

      if (rawListing) {
        setListing({
          ...rawListing,
          provider: profilesMap.get(rawListing.provider_id) as unknown as DetailedListing['provider'],
        });
      } else {
        setListing(null);
      }

      const enrichedReviews = rawReviews.map((rev) => ({
        ...rev,
        client: rev.client_id
          ? (profilesMap.get(rev.client_id) as { full_name?: string | null; business_name?: string | null } | undefined) || null
          : null,
      }));

      setReviews(enrichedReviews);
      setImages((imgRes.data as ListingImage[]) || []);
      if (settingsRes.data) {
        setCommissionSettings(settingsRes.data as CommissionSettings);
      }
      setLoading(false);
    })();
  }, [id]);

  // جلب رصيد المحفظة للعرض عند فتح نافذة الطلب
  useEffect(() => {
    if (!showOrderModal || !profile?.id) return;

    supabase
      .from('wallet_accounts')
      .select('available_balance')
      .eq('profile_id', profile.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setWalletBalance(Number(data.available_balance || 0));
        } else {
          const candidateIds = Array.from(new Set([session?.user?.id, profile.id].filter((v): v is string => Boolean(v))));
          supabase
            .from('wallets')
            .select('balance')
            .in('user_id', candidateIds)
            .limit(1)
            .maybeSingle()
            .then(({ data: legacyWallet }) => {
              setWalletBalance(legacyWallet ? Number(legacyWallet.balance || 0) : 0);
            });
        }
      });
  }, [showOrderModal, profile, session]);

  const handleContact = async () => {
    if (!profile) {
      navigate('/auth/signin', { state: { from: `/listing/${id}` } });
      return;
    }
    if (!listing || profile.id === listing.provider_id) return;

    const { data: existing } = await supabase
      .from('conversations')
      .select('id')
      .eq('listing_id', listing.id)
      .or(`and(user1_id.eq.${profile.id},user2_id.eq.${listing.provider_id}),and(user1_id.eq.${listing.provider_id},user2_id.eq.${profile.id})`)
      .maybeSingle();

    if (existing) {
      navigate(`/messages?conv=${existing.id}`);
      return;
    }

    const { data: newConv } = await supabase
      .from('conversations')
      .insert({
        listing_id: listing.id,
        user1_id: profile.id,
        user2_id: listing.provider_id,
      })
      .select('id')
      .single();

    if (newConv) {
      navigate(`/messages?conv=${newConv.id}`);
    }
  };

  const handleOpenOrderModal = () => {
    if (!profile || !session) {
      navigate('/auth/signin', { state: { from: `/listing/${id}` } });
      return;
    }
    setOrderStatus({ type: 'idle' });
    setShowOrderModal(true);
  };

  // إرسال إشعار فوري للكادر عند حجز شفت / خدمة
  const notifyProviderNewOrder = async (orderId: string | null) => {
    if (!listing?.provider_id || listing.provider_id === profile?.id) return;
    const clientDisplayName = profile?.business_name || profile?.full_name || 'عميل في مِهرة';
    const orderLink = orderId ? `/orders/${orderId}` : '/orders';
    const title = 'لديك طلب حجز جديد مدفوع ومؤمّن!';
    const body = `قام "${clientDisplayName}" بحجز "${listing.service_name}" وإيداع المبلغ في ضمان مِهرة. يرجى مراجعة الطلب وتأكيد البدء.`;

    try {
      await supabase.from('notifications').insert({
        user_id: listing.provider_id,
        type: 'order_update',
        title,
        body,
        link: orderLink,
        is_read: false,
      });

      await supabase.functions.invoke('send-push', {
        body: {
          user_id: listing.provider_id,
          title,
          body,
          link: orderLink,
        },
      });
    } catch {
      // عدم إيقاف التوجيه إذا تعذر الإرسال الخارجي
    }
  };

  const handleOrder = async () => {
    if (!profile) {
      navigate('/auth/signin', { state: { from: `/listing/${id}` } });
      return;
    }
    if (!listing || profile.id === listing.provider_id) return;

    setOrderStatus({ type: 'loading' });
    const { data, error } = await supabase.rpc('create_order', {
      p_listing_id: listing.id,
      p_notes: orderNotes.trim() || null,
    });

    if (error) {
      setOrderStatus({ type: 'error', msg: error.message });
    } else {
      const createdOrderId = typeof data === 'string' && data ? data : null;
      void notifyProviderNewOrder(createdOrderId);

      setOrderStatus({ type: 'success' });

      setTimeout(() => {
        setShowOrderModal(false);
        setOrderStatus({ type: 'idle' });
        setOrderNotes('');

        if (createdOrderId) {
          navigate(`/orders/${createdOrderId}`);
        } else {
          navigate('/orders');
        }
      }, 1500);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC]">
        <div className="mx-auto max-w-4xl px-4 pt-5 space-y-4">
          <div className="h-9 w-36 rounded-2xl bg-slate-200/70 animate-pulse" />
          <div className="bg-white rounded-3xl border border-slate-200/80 overflow-hidden animate-pulse">
            <div className="h-44 bg-slate-200" />
            <div className="p-6 space-y-4">
              <div className="h-7 w-1/2 rounded-xl bg-slate-200" />
              <div className="h-20 rounded-2xl bg-slate-100" />
              <div className="h-14 rounded-2xl bg-slate-100" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isOwner = profile?.id === listing?.provider_id;
  const isAdmin = Boolean(profile?.is_admin);
  const isPubliclyVisible = listing?.status === 'published';

  if (!listing || (!isPubliclyVisible && !isOwner && !isAdmin)) {
    return (
      <div className="min-h-[70vh] bg-[#F8FAFC] flex flex-col items-center justify-center text-center px-4">
        <div className="bg-white rounded-3xl border border-slate-200/85 p-8 shadow-xs max-w-md w-full space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
            <AlertCircle size={28} />
          </div>
          <h2 className="text-lg font-black text-slate-900">الخبرة أو الخدمة غير متاحة حالياً</h2>
          <p className="text-xs sm:text-sm text-slate-500">قد تكون قيد المراجعة أو غير منشورة حالياً</p>
          <div className="pt-2">
            <Link
              to="/services"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-[#312E81] text-white text-xs sm:text-sm font-bold shadow-xs hover:bg-[#3730A3] transition-all"
            >
              العودة للخبرات والخدمات
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const color = getCategoryColor(listing.category?.name || '');
  const providerExtra = listing.provider as unknown as Record<string, unknown> | undefined;
  const providerAvatar = listing.provider?.avatar_url;
  const providerName = listing.provider?.full_name || 'كادر ضيافة';
  const isProviderVerified = Boolean(providerExtra?.is_verified || listing.provider?.provider_verified);
  const isProviderAvailable = providerExtra?.is_available_now !== false;
  const providerDistrict = typeof providerExtra?.district === 'string' ? providerExtra.district : null;
  const providerShifts: string[] = Array.isArray(providerExtra?.available_shifts) ? (providerExtra.available_shifts as string[]) : [];
  const providerExpYears = typeof providerExtra?.experience_years === 'number' ? providerExtra.experience_years : null;
  const galleryImages = images.length > 0 ? images : [];

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24 md:pb-12">
      <div className="mx-auto max-w-4xl px-4 pt-5 space-y-5">
        {/* شريط الرجوع العلوي */}
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/services"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white border border-slate-200/85 text-xs font-extrabold text-slate-700 hover:text-[#312E81] hover:border-indigo-200 shadow-2xs transition-all"
          >
            <ArrowRight size={15} />
            <span>العودة للخبرات والخدمات</span>
          </Link>

          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#EEF2FF] text-[#312E81] border border-indigo-200/70 text-xs font-extrabold">
            <MapPin size={13} className="text-[#0D9488]" />
            <span>{listing.city || DEFAULT_CITY}</span>
          </span>
        </div>

        {/* تنبيه حالة الخدمة لصاحبها أو للأدمن إذا لم تكن منشورة */}
        {!isPubliclyVisible && (
          <div
            className={`rounded-3xl border p-4 sm:p-5 text-xs sm:text-sm ${
              listing.status === 'rejected'
                ? 'border-rose-200 bg-rose-50/90 text-rose-800'
                : 'border-amber-200 bg-amber-50/90 text-amber-800'
            }`}
          >
            <div className="flex items-center gap-2 font-extrabold">
              {listing.status === 'rejected' ? (
                <>
                  <AlertCircle size={18} className="text-rose-600 shrink-0" />
                  <span>هذا الملف مرفوض ولا يظهر للمطاعم والكافيهات</span>
                </>
              ) : listing.status === 'pending' ? (
                <>
                  <Clock size={18} className="text-amber-600 shrink-0" />
                  <span>هذا الملف بانتظار موافقة إدارة مِهرة ولا يظهر للعملاء بعد</span>
                </>
              ) : (
                <>
                  <AlertCircle size={18} className="text-slate-600 shrink-0" />
                  <span>هذا الملف مخفي حالياً</span>
                </>
              )}
            </div>
            {listing.status === 'rejected' && listing.rejection_reason && (
              <p className="mt-1.5 text-xs leading-relaxed">
                <span className="font-bold">سبب الرفض:</span> {listing.rejection_reason}
              </p>
            )}
          </div>
        )}

        {/* البطاقة الرئيسية للتفاصيل */}
        <div className="bg-white rounded-3xl border border-slate-200/85 shadow-xs overflow-hidden">
          <div className={`relative h-44 sm:h-52 overflow-hidden bg-gradient-to-br ${color.gradient}`}>
            {galleryImages[0]?.image_url ? (
              <img
                src={galleryImages[0].image_url}
                alt={listing.service_name}
                className="absolute inset-0 h-full w-full object-cover"
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-6xl font-black text-white/25">{listing.category?.name?.charAt(0)}</span>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
            {listing.featured && (
              <span className="absolute top-4 left-4 rounded-full bg-amber-500 px-3 py-1 text-xs font-extrabold text-white shadow-sm">
                كادر مميز
              </span>
            )}
          </div>

          <div className="relative z-10 bg-white px-5 sm:px-7 pb-6 sm:pb-7 space-y-5">
            <h1 className="pt-5 text-xl sm:text-2xl font-black leading-tight text-slate-900">
              {listing.service_name}
            </h1>

            {/* بيانات الكادر */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 border-b border-slate-100 pb-5">
              <div className="relative shrink-0">
                {providerAvatar ? (
                  <img
                    src={providerAvatar}
                    alt={providerName}
                    className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl border-2 border-slate-100 bg-white object-cover shadow-sm"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                      e.currentTarget.nextElementSibling?.classList.remove('hidden');
                    }}
                  />
                ) : null}
                <div
                  className={`flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-[#EEF2FF] to-teal-50 border border-indigo-200/60 text-xl sm:text-2xl font-black text-[#312E81] ${
                    providerAvatar ? 'hidden' : ''
                  }`}
                >
                  {providerName.charAt(0)}
                </div>
              </div>

              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-xs sm:text-sm text-slate-500">
                    الكادر / مقدم الخدمة: <span className="font-extrabold text-slate-900">{providerName}</span>
                  </p>
                  {isProviderVerified && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200/80 px-2.5 py-0.5 text-[11px] font-bold text-sky-700">
                      <ShieldCheck size={12} className="text-sky-500" />
                      موثّق
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                      isProviderAvailable
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                        : 'bg-slate-100 text-slate-500 border-slate-200/80'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isProviderAvailable ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                      }`}
                    />
                    {isProviderAvailable ? 'جاهز للشفت الآن' : 'غير متاح حالياً'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {listing.category?.name && (
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${color.bg} ${color.text}`}>
                      {listing.category.name}
                    </span>
                  )}
                  <span className="flex items-center gap-1 text-xs font-semibold text-slate-600">
                    <MapPin size={13} className="text-[#3730A3]" />
                    {listing.city || DEFAULT_CITY}{providerDistrict ? ` - حي ${providerDistrict}` : ''}
                  </span>
                  <StarRating rating={listing.rating} size={14} showNumber count={listing.rating_count} />
                </div>

                {providerShifts.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[11px] text-slate-400 flex items-center gap-1 font-semibold">
                      <Clock size={12} /> أوقات الشفتات المفضلة:
                    </span>
                    {providerShifts.map((shift) => (
                      <span
                        key={shift}
                        className="rounded-lg bg-[#EEF2FF]/70 border border-indigo-100 px-2 py-0.5 text-[11px] font-bold text-[#312E81]"
                      >
                        {SHIFT_LABELS[shift] || shift}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* بطاقة الأجر والخبرة */}
            <div className="flex items-center justify-between rounded-2xl bg-slate-50/90 border border-slate-200/70 p-4">
              <div>
                <span className="text-[11px] font-bold text-slate-400 block">أجر الشفت / الخدمة</span>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span className="text-2xl font-black text-emerald-600">{formatYER(listing.price)}</span>
                  <span className="text-xs font-bold text-slate-500">ر.ي</span>
                </div>
              </div>
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-slate-200/80 text-xs font-bold text-slate-700">
                <Briefcase size={15} className="text-[#0D9488]" />
                <span>
                  {listing.experience || (providerExpYears ? `${providerExpYears} سنوات خبرة` : 'خبرة عملية')}
                </span>
              </div>
            </div>

            {/* أزرار الإجراءات */}
            {isOwner ? (
              <div className="rounded-2xl bg-[#EEF2FF]/70 border border-indigo-200/70 p-3.5 text-center text-xs sm:text-sm font-bold text-[#312E81]">
                هذا ملفك الخاص — يمكنك تعديله أو إدارته من{' '}
                <Link to="/profile" className="underline font-extrabold">
                  ملفك الشخصي
                </Link>
              </div>
            ) : isPubliclyVisible ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleContact}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#EEF2FF] hover:bg-indigo-100/80 text-[#312E81] border border-indigo-200/70 text-xs sm:text-sm font-extrabold transition-all active:scale-[0.98]"
                >
                  <MessageCircle size={18} />
                  <span>مراسلة الكادر</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenOrderModal}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-l from-[#3730A3] to-[#0D9488] hover:opacity-95 text-white text-xs sm:text-sm font-extrabold shadow-sm transition-all active:scale-[0.98]"
                >
                  <ShoppingCart size={18} />
                  <span>حجز شفت / خدمة</span>
                </button>
              </div>
            ) : null}

            {/* تنبيه الأمان */}
            <div className="p-4 bg-amber-50/80 border border-amber-200/80 rounded-2xl">
              <p className="text-xs sm:text-sm text-amber-900 leading-relaxed">
                <span className="font-extrabold">🛡️ سلامتك وحقوقك تهمنا:</span> تجنّب الاتفاقات والمدفوعات خارج منصة مِهرة، لأن المنصة لن تتمكن من حماية حقوقك أو معالجة النزاعات المالية في حال تم الدفع خارجها.
              </p>
            </div>
          </div>
        </div>

        {/* تفاصيل الخبرة والمهام */}
        {listing.description && (
          <section className="bg-white rounded-3xl border border-slate-200/85 p-5 sm:p-7 shadow-xs space-y-3">
            <div className="flex items-center gap-2">
              <span className="h-4 w-1 rounded-full bg-[#312E81]" />
              <FileText size={17} className="text-[#312E81]" />
              <h2 className="text-base sm:text-lg font-black text-slate-900">تفاصيل الخبرة والمهام</h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">
              {listing.description}
            </p>
          </section>
        )}

        {/* معرض الأعمال والشهادات */}
        {galleryImages.length > 0 && (
          <section className="bg-white rounded-3xl border border-slate-200/85 p-5 sm:p-7 shadow-xs space-y-4">
            <div className="flex items-center gap-2">
              <span className="h-4 w-1 rounded-full bg-[#0D9488]" />
              <ImageIcon size={17} className="text-[#0D9488]" />
              <h2 className="text-base sm:text-lg font-black text-slate-900">معرض الأعمال والشهادات</h2>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {galleryImages.map((img) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setSelectedImage(img.image_url)}
                  className="aspect-square overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-100 transition-transform hover:scale-[1.02]"
                >
                  <img src={img.image_url} alt="عمل" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          </section>
        )}

        {/* التقييمات */}
        <section className="bg-white rounded-3xl border border-slate-200/85 p-5 sm:p-7 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <span className="h-4 w-1 rounded-full bg-amber-500" />
            <Star size={17} className="text-amber-500" />
            <h2 className="text-base sm:text-lg font-black text-slate-900">
              تقييمات المطاعم والكافيهات ({reviews.length})
            </h2>
          </div>

          {reviews.length === 0 ? (
            <p className="text-xs sm:text-sm text-slate-400 text-center py-6">لا توجد تقييمات بعد</p>
          ) : (
            <div className="space-y-3.5">
              {reviews.map((rev) => (
                <div key={rev.id} className="rounded-2xl bg-slate-50/70 border border-slate-100 p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-extrabold text-slate-800">
                      {rev.client_name || rev.client?.business_name || rev.client?.full_name || 'منشأة في مِهرة'}
                    </span>
                    <StarRating rating={rev.rating} size={13} />
                  </div>
                  {rev.comment && <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{rev.comment}</p>}
                  <span className="text-[11px] text-slate-400 block">
                    {new Date(rev.created_at).toLocaleDateString('ar-YE')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Image lightbox */}
      {selectedImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-xs p-4"
          onClick={() => setSelectedImage(null)}
        >
          <button
            type="button"
            className="absolute top-6 left-6 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25"
            onClick={() => setSelectedImage(null)}
          >
            <X size={22} />
          </button>
          <img src={selectedImage} alt="عرض" className="max-h-[85vh] max-w-full rounded-3xl shadow-2xl" />
        </div>
      )}

      {/* Order modal */}
      {showOrderModal && listing && !isOwner && isPubliclyVisible && (() => {
        const fees = calculateFees(Number(listing.price), commissionSettings);
        const hasEnoughBalance = walletBalance !== null && walletBalance >= fees.customer_total;

        return (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
            onClick={() => orderStatus.type !== 'loading' && setShowOrderModal(false)}
          >
            <div
              className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-slate-200/85 p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {orderStatus.type === 'success' ? (
                <div className="flex flex-col items-center py-8 text-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 border border-emerald-200 mb-4">
                    <CheckCircle size={34} className="text-emerald-600" />
                  </div>
                  <h3 className="text-lg font-black text-slate-900 mb-1">تم دفع وحجز المبلغ بنجاح!</h3>
                  <p className="text-xs sm:text-sm text-slate-500">جاري تحويلك لصفحة متابعة الطلب...</p>
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-2 mb-4">
                    <div>
                      <h3 className="text-lg font-black text-slate-900">ملخص طلب الحجز</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {listing.service_name} — <span className="font-bold text-slate-700">{providerName}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowOrderModal(false)}
                      disabled={orderStatus.type === 'loading'}
                      className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:text-slate-800 flex items-center justify-center"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        تفاصيل الشفت أو الملاحظات (اختياري)
                      </label>
                      <textarea
                        value={orderNotes}
                        onChange={(e) => setOrderNotes(e.target.value)}
                        placeholder={`حدد يوم وساعات الشفت وعنوان المطعم أو الكافيه في ${DEFAULT_CITY}...`}
                        rows={3}
                        className="w-full bg-slate-50/80 border border-slate-200/90 rounded-2xl p-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#312E81]/15 focus:border-[#312E81] resize-none"
                      />
                    </div>

                    {/* Fee breakdown */}
                    <div className="rounded-2xl border border-slate-200/70 bg-slate-50/80 p-4 space-y-2.5">
                      <div className="flex items-center justify-between text-xs sm:text-sm">
                        <span className="text-slate-500">أجر الشفت / الخدمة</span>
                        <span className="font-bold text-slate-800">{formatYER(fees.service_price)} ريال</span>
                      </div>
                      <div className="flex items-center justify-between text-xs sm:text-sm">
                        <span className="text-slate-500">رسوم مِهرة</span>
                        <span className="font-bold text-[#0D9488]">+ {formatYER(fees.customer_fee)} ريال</span>
                      </div>
                      <div className="h-px bg-slate-200/80" />
                      <div className="flex items-center justify-between">
                        <span className="text-xs sm:text-sm font-extrabold text-slate-800">الإجمالي</span>
                        <span className="text-lg sm:text-xl font-black text-[#312E81]">{formatYER(fees.customer_total)} ريال</span>
                      </div>
                    </div>

                    {/* Wallet & Payment Info */}
                    <div
                      className={`rounded-2xl border p-4 ${
                        hasEnoughBalance || walletBalance === null
                          ? 'border-indigo-200/70 bg-[#EEF2FF]/60'
                          : 'border-rose-200 bg-rose-50/80'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <WalletIcon
                            size={17}
                            className={hasEnoughBalance || walletBalance === null ? 'text-[#312E81]' : 'text-rose-600'}
                          />
                          <span className="text-xs sm:text-sm font-bold text-slate-800">رصيد محفظتك المتاح</span>
                        </div>
                        <span
                          className={`text-xs sm:text-sm font-black ${
                            hasEnoughBalance || walletBalance === null ? 'text-[#312E81]' : 'text-rose-600'
                          }`}
                        >
                          {walletBalance !== null ? formatYER(walletBalance) : '...'} ريال
                        </span>
                      </div>
                      {walletBalance !== null && !hasEnoughBalance ? (
                        <p className="mt-2 text-xs text-rose-700 font-bold leading-relaxed">
                          رصيدك الحالي غير كافٍ لإتمام الحجز.{' '}
                          <Link to="/wallet" className="underline font-extrabold">
                            اشحن محفظتك أولاً
                          </Link>
                        </p>
                      ) : (
                        <p className="mt-2 text-[11px] sm:text-xs text-slate-600 leading-relaxed">
                          سيتم خصم المبلغ وحجزه في ضمان مِهرة، وسيظهر للكادر خيار تأكيد القبول وبدء التنفيذ فوراً.
                        </p>
                      )}
                    </div>

                    {orderStatus.type === 'error' && (
                      <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-2xl p-3">
                        {orderStatus.msg}
                      </p>
                    )}

                    <div className="flex gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowOrderModal(false)}
                        disabled={orderStatus.type === 'loading'}
                        className="px-4 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200/70 text-slate-700 text-xs sm:text-sm font-bold transition-all"
                      >
                        إلغاء
                      </button>
                      <button
                        type="button"
                        onClick={handleOrder}
                        disabled={orderStatus.type === 'loading' || !session || walletBalance === null || !hasEnoughBalance}
                        className="flex-1 py-3 px-4 rounded-2xl bg-gradient-to-l from-[#3730A3] to-[#0D9488] hover:opacity-95 text-white text-xs sm:text-sm font-extrabold shadow-sm transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                      >
                        {orderStatus.type === 'loading' ? (
                          <>
                            <Loader2 size={17} className="animate-spin" />
                            <span>جاري الدفع...</span>
                          </>
                        ) : (
                          <>
                            <ShoppingCart size={17} />
                            <span>دفع وتأكيد الحجز</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}