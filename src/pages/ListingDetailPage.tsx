import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  MapPin, Briefcase, MessageCircle, ShoppingCart, ArrowRight,
  CheckCircle, ShieldCheck, X, Loader2, Wallet as WalletIcon, AlertCircle, Clock
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { getCategoryColor } from '@/types';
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

      if (rawListing) {
        setListing({
          ...rawListing,
          provider: profilesMap.get(rawListing.provider_id) as DetailedListing['provider'],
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
      setOrderStatus({ type: 'success' });

      setTimeout(() => {
        setShowOrderModal(false);
        setOrderStatus({ type: 'idle' });
        setOrderNotes('');

        if (data) {
          navigate(`/orders/${data}`);
        } else {
          navigate('/orders');
        }
      }, 1500);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <div className="animate-pulse space-y-4">
          <div className="h-64 rounded-2xl bg-slate-200" />
          <div className="h-8 w-1/2 rounded bg-slate-200" />
          <div className="h-32 rounded bg-slate-200" />
        </div>
      </div>
    );
  }

  const isOwner = profile?.id === listing?.provider_id;
  const isAdmin = Boolean(profile?.is_admin);
  const isPubliclyVisible = listing?.status === 'published';

  if (!listing || (!isPubliclyVisible && !isOwner && !isAdmin)) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center px-4">
        <h2 className="text-xl font-bold text-slate-700">الخبرة أو الخدمة غير متاحة حالياً</h2>
        <p className="text-sm text-slate-400 mt-1">قد تكون قيد المراجعة أو غير منشورة حالياً</p>
        <Link to="/services" className="btn-primary mt-4">العودة للخبرات والخدمات</Link>
      </div>
    );
  }

  const color = getCategoryColor(listing.category?.name || '');
  const providerExtra = listing.provider as Record<string, unknown> | undefined;
  const providerAvatar = listing.provider?.avatar_url;
  const providerName = listing.provider?.full_name || 'كادر ضيافة';
  const isProviderVerified = Boolean(providerExtra?.is_verified || listing.provider?.provider_verified);
  const isProviderAvailable = providerExtra?.is_available_now !== false;
  const providerDistrict = typeof providerExtra?.district === 'string' ? providerExtra.district : null;
  const providerShifts: string[] = Array.isArray(providerExtra?.available_shifts) ? (providerExtra.available_shifts as string[]) : [];
  const providerExpYears = typeof providerExtra?.experience_years === 'number' ? providerExtra.experience_years : null;
  const galleryImages = images.length > 0 ? images : [];

  return (
    <div className="pb-20 md:pb-8">
      <div className="mx-auto max-w-4xl px-4 py-6">
        {/* Breadcrumb */}
        <Link to="/services" className="flex items-center gap-1 text-sm font-bold text-slate-500 hover:text-primary-600 mb-4">
          <ArrowRight size={16} />
          العودة للخبرات والخدمات
        </Link>

        {/* تنبيه حالة الخدمة لصاحبها أو للأدمن إذا لم تكن منشورة */}
        {!isPubliclyVisible && (
          <div className={`mb-4 rounded-2xl border p-4 text-sm ${
            listing.status === 'rejected'
              ? 'border-error-200 bg-error-50 text-error-800'
              : 'border-accent-200 bg-accent-50 text-accent-800'
          }`}>
            <div className="flex items-center gap-2 font-bold">
              {listing.status === 'rejected' ? (
                <>
                  <AlertCircle size={18} className="text-error-600 shrink-0" />
                  <span>هذا الملف مرفوض ولا يظهر للمطاعم والكافيهات</span>
                </>
              ) : listing.status === 'pending' ? (
                <>
                  <Clock size={18} className="text-accent-600 shrink-0" />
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

        {/* Hero card */}
        <div className="card overflow-hidden mb-6">
          <div className={`relative h-44 overflow-hidden bg-gradient-to-br ${color.gradient}`}>
            {galleryImages[0]?.image_url ? (
              <img
                src={galleryImages[0].image_url}
                alt={listing.service_name}
                className="absolute inset-0 h-full w-full object-cover"
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-6xl font-black text-white/20">{listing.category?.name?.charAt(0)}</span>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent" />
            {listing.featured && (
              <span className="absolute top-4 left-4 rounded-full bg-accent-500 px-3 py-1 text-xs font-bold text-white shadow-md">
                كادر مميز
              </span>
            )}
          </div>

          <div className="relative z-10 bg-white px-6 pb-6">
            <h1 className="pt-5 text-2xl font-black leading-tight text-slate-800">{listing.service_name}</h1>
            <div className="mt-4 flex items-center gap-4 border-b border-slate-100 pb-5">
              <div className="relative shrink-0">
                {providerAvatar ? (
                  <img
                    src={providerAvatar}
                    alt={providerName}
                    className="h-20 w-20 rounded-2xl border-4 border-white bg-white object-cover shadow-lg"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                      e.currentTarget.nextElementSibling?.classList.remove('hidden');
                    }}
                  />
                ) : null}
                <div className={`flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-white bg-primary-100 text-2xl font-black text-primary-700 shadow-lg ${providerAvatar ? 'hidden' : ''}`}>
                  {providerName.charAt(0)}
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-sm text-slate-500">
                    الكادر / مقدم الخدمة: <span className="font-bold text-slate-800">{providerName}</span>
                  </p>
                  {isProviderVerified && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-bold text-blue-700">
                      <ShieldCheck size={13} />
                      موثق
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      isProviderAvailable
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isProviderAvailable ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                      }`}
                    />
                    {isProviderAvailable ? 'جاهز للشفت الآن' : 'غير متاح حالياً'}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <span className={`badge ${color.bg} ${color.text}`}>{listing.category?.name}</span>
                  <span className="flex items-center gap-1 text-sm text-slate-500">
                    <MapPin size={14} className="text-primary-500" />
                    {listing.city || 'صنعاء'}{providerDistrict ? ` - حي ${providerDistrict}` : ''}
                  </span>
                  <StarRating rating={listing.rating} size={14} showNumber count={listing.rating_count} />
                </div>

                {providerShifts.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-slate-400 flex items-center gap-1">
                      <Clock size={12} /> أوقات الشفتات المفضلة:
                    </span>
                    {providerShifts.map((shift) => (
                      <span
                        key={shift}
                        className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600"
                      >
                        {SHIFT_LABELS[shift] || shift}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Price */}
            <div className="mt-6 flex items-center justify-between rounded-2xl bg-slate-50 p-4">
              <div>
                <span className="text-xs text-slate-400">أجر الشفت / الخدمة</span>
                <div className="flex items-center gap-1">
                  <span className="text-2xl font-black text-primary-600">{formatYER(listing.price)}</span>
                  <span className="text-sm text-slate-400">ر.ي</span>
                </div>
              </div>
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <Briefcase size={16} className="text-slate-400" />
                <span>
                  {listing.experience || (providerExpYears ? `${providerExpYears} سنوات خبرة` : 'خبرة عملية')}
                </span>
              </div>
            </div>

            {/* Action buttons */}
            {isOwner ? (
              <div className="mt-4 rounded-xl bg-slate-50 border border-slate-200 p-3 text-center text-sm font-bold text-slate-600">
                هذا ملفك الخاص — يمكنك تعديله أو إدارته من <Link to="/profile" className="text-primary-600 underline">ملفك الشخصي</Link>
              </div>
            ) : isPubliclyVisible ? (
              <div className="mt-4 flex gap-3">
                <button onClick={handleContact} className="btn-secondary flex-1">
                  <MessageCircle size={20} />
                  مراسلة الكادر
                </button>
                <button onClick={handleOpenOrderModal} className="btn-primary flex-1">
                  <ShoppingCart size={20} />
                  حجز شفت / خدمة
                </button>
              </div>
            ) : null}

            <div className="mt-6 mb-4 p-4 bg-yellow-50 border-r-4 border-yellow-500 rounded-lg shadow-sm">
              <p className="text-sm text-yellow-800 text-right font-cairo leading-relaxed">
                <span className="font-bold">🛡️ سلامتك وحقوقك تهمنا:</span> تجنّب الاتفاقات والمدفوعات خارج منصة مِهرة، لأن المنصة لن تتمكن من حماية حقوقك أو معالجة النزاعات المالية في حال تم الدفع خارجها.
              </p>
            </div>
          </div>
        </div>

        {/* Description */}
        {listing.description && (
          <div className="card p-6 mb-6">
            <h2 className="text-lg font-bold text-slate-800 mb-3">تفاصيل الخبرة والمهام</h2>
            <p className="text-slate-600 leading-relaxed whitespace-pre-line">{listing.description}</p>
          </div>
        )}

        {/* Gallery */}
        {galleryImages.length > 0 && (
          <div className="card p-6 mb-6">
            <h2 className="text-lg font-bold text-slate-800 mb-4">معرض الأعمال والشهادات</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {galleryImages.map((img) => (
                <button
                  key={img.id}
                  onClick={() => setSelectedImage(img.image_url)}
                  className="aspect-square overflow-hidden rounded-xl bg-slate-100 transition-transform hover:scale-[1.02]"
                >
                  <img src={img.image_url} alt="عمل" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Reviews */}
        <div className="card p-6">
          <h2 className="text-lg font-bold text-slate-800 mb-4">
            تقييمات المطاعم والكافيهات ({reviews.length})
          </h2>
          {reviews.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-6">لا توجد تقييمات بعد</p>
          ) : (
            <div className="space-y-4">
              {reviews.map((rev) => (
                <div key={rev.id} className="border-b border-slate-100 pb-4 last:border-0">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-bold text-slate-700">
                      {rev.client_name || rev.client?.business_name || rev.client?.full_name || 'منشأة في مِهرة'}
                    </span>
                    <StarRating rating={rev.rating} size={14} />
                  </div>
                  {rev.comment && <p className="text-sm text-slate-600 leading-relaxed">{rev.comment}</p>}
                  <span className="text-xs text-slate-400 mt-1 block">
                    {new Date(rev.created_at).toLocaleDateString('ar-EG')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Image lightbox */}
      {selectedImage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setSelectedImage(null)}>
          <button className="absolute top-6 left-6 text-white" onClick={() => setSelectedImage(null)}>
            <X size={28} />
          </button>
          <img src={selectedImage} alt="عرض" className="max-h-[85vh] max-w-full rounded-2xl" />
        </div>
      )}

      {/* Order modal */}
      {showOrderModal && listing && !isOwner && isPubliclyVisible && (() => {
        const fees = calculateFees(Number(listing.price), commissionSettings);
        const hasEnoughBalance = walletBalance !== null && walletBalance >= fees.customer_total;

        return (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40" onClick={() => orderStatus.type !== 'loading' && setShowOrderModal(false)}>
            <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-6 animate-slide-up" onClick={(e) => e.stopPropagation()}>
              {orderStatus.type === 'success' ? (
                <div className="flex flex-col items-center py-8 text-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-success-100 mb-4">
                    <CheckCircle size={36} className="text-success-600" />
                  </div>
                  <h3 className="text-lg font-black text-slate-800 mb-1">تم دفع وحجز المبلغ بنجاح!</h3>
                  <p className="text-sm text-slate-500">جاري تحويلك لصفحة متابعة الطلب...</p>
                </div>
              ) : (
                <>
                  <h3 className="text-lg font-black text-slate-800 mb-1">ملخص طلب الحجز</h3>
                  <p className="text-sm text-slate-500 mb-4">{listing.service_name} — {providerName}</p>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-2">تفاصيل الشفت أو الملاحظات (اختياري)</label>
                      <textarea
                        value={orderNotes}
                        onChange={(e) => setOrderNotes(e.target.value)}
                        placeholder="حدد يوم وساعات الشفت وعنوان المطعم أو الكافيه في صنعاء..."
                        rows={3}
                        className="input-field resize-none"
                      />
                    </div>

                    {/* Fee breakdown */}
                    <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 space-y-2.5">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-slate-500">أجر الشفت / الخدمة</span>
                        <span className="font-bold text-slate-700">{formatYER(fees.service_price)} ريال</span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-slate-500">رسوم مِهرة</span>
                        <span className="font-bold text-accent-600">+ {formatYER(fees.customer_fee)} ريال</span>
                      </div>
                      <div className="h-px bg-slate-200" />
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-slate-700">الإجمالي</span>
                        <span className="text-xl font-black text-primary-600">{formatYER(fees.customer_total)} ريال</span>
                      </div>
                    </div>

                    {/* Wallet & Payment Info */}
                    <div className={`rounded-2xl border p-4 ${hasEnoughBalance || walletBalance === null ? 'border-primary-100 bg-primary-50/70' : 'border-error-200 bg-error-50/70'}`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <WalletIcon size={18} className={hasEnoughBalance || walletBalance === null ? 'text-primary-600' : 'text-error-600'} />
                          <span className="text-sm font-bold text-slate-700">رصيد محفظتك المتاح</span>
                        </div>
                        <span className={`text-sm font-black ${hasEnoughBalance || walletBalance === null ? 'text-primary-700' : 'text-error-600'}`}>
                          {walletBalance !== null ? formatYER(walletBalance) : '...'} ريال
                        </span>
                      </div>
                      {walletBalance !== null && !hasEnoughBalance ? (
                        <p className="mt-2 text-xs text-error-700 font-bold leading-relaxed">
                          رصيدك الحالي غير كافٍ لإتمام الحجز. <Link to="/wallet" className="underline">اشحن محفظتك أولاً</Link>
                        </p>
                      ) : (
                        <p className="mt-2 text-xs text-slate-500 leading-relaxed">
                          سيتم خصم المبلغ وحجزه في ضمان مِهرة، وسيظهر للكادر خيار تأكيد القبول وبدء التنفيذ فوراً.
                        </p>
                      )}
                    </div>

                    {orderStatus.type === 'error' && (
                      <p className="text-sm text-error-600 bg-error-50 rounded-xl p-3">{orderStatus.msg}</p>
                    )}

                    <div className="flex gap-2">
                      <button
                        onClick={() => setShowOrderModal(false)}
                        disabled={orderStatus.type === 'loading'}
                        className="btn-ghost flex-1 !bg-slate-100"
                      >
                        إلغاء
                      </button>
                      <button
                        onClick={handleOrder}
                        disabled={orderStatus.type === 'loading' || !session || walletBalance === null || !hasEnoughBalance}
                        className="btn-primary flex-1 disabled:opacity-50"
                      >
                        {orderStatus.type === 'loading' ? (
                          <span className="flex items-center gap-2">
                            <Loader2 size={18} className="animate-spin" />
                            جاري الدفع...
                          </span>
                        ) : (
                          <span className="flex items-center gap-2">
                            <ShoppingCart size={18} />
                            دفع وتأكيد الحجز
                          </span>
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