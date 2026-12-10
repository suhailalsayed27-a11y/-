import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import {
  Search, SlidersHorizontal, X, Inbox, ShieldCheck, Sparkles, Clock,
  AlertCircle, MapPin, ChevronDown, Heart, Star, Eye, BadgeCheck, Briefcase
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useStaticData } from '@/hooks/useStaticData';
import { formatYER } from '@/lib/commission';
import { DEFAULT_CITY, SANAA_DISTRICTS, SHIFT_OPTIONS } from '@/types';
import type { Listing } from '@/types';

// تدرجات لونية احترافية للأغلفة في حال عدم وجود صورة مرفوعة للخدمة
const COVER_GRADIENTS = [
  'from-[#2E3670] via-[#3B429F] to-sky-600',
  'from-amber-500 via-orange-500 to-amber-600',
  'from-emerald-600 via-teal-600 to-cyan-600',
  'from-slate-800 via-indigo-900 to-slate-900',
  'from-rose-500 via-pink-600 to-purple-700',
];

type SortOption = 'smart' | 'rating' | 'price_asc';

const SORT_LABELS: Record<SortOption, string> = {
  smart: 'مرتبة حسب الأنسب لك',
  rating: 'الأعلى تقييماً أولاً',
  price_asc: 'الأقل سعراً أولاً',
};

// أيقونات خطية دقيقة (Line Art) مخصصة لكل قسم مع تلوين جزء محدد بلون منصة مِهرة
function getServiceLogoSvg(name: string) {
  const n = name.trim();

  // 1. التقنية والصيانة
  if (n.includes('تقنية') || n.includes('صيانة') || n.includes('معدات') || n.includes('برمجة') || n.includes('كهرباء')) {
    return (
      <svg viewBox="0 0 40 40" className="w-8 h-8" fill="none">
        <rect x="7" y="10" width="17" height="13" rx="2.5" stroke="#1E293B" strokeWidth="1.8" />
        <path d="M12 27h7M15.5 23v4" stroke="#1E293B" strokeWidth="1.8" strokeLinecap="round" />
        <path
          d="M29.5 13a4.5 4.5 0 0 0-5.7 5.7l-5.3 5.3a2 2 0 0 0 2.8 2.8l5.3-5.3a4.5 4.5 0 0 0 5.7-5.7l-2.6 2.6-2-2 2.6-2.6z"
          className="fill-[#3B429F]"
          stroke="#1E293B"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // 2. الأعمال والإدارة
  if (n.includes('أعمال') || n.includes('ادارة') || n.includes('إدارة') || n.includes('محاسب') || n.includes('كاشير')) {
    return (
      <svg viewBox="0 0 40 40" className="w-8 h-8" fill="none">
        <rect x="8" y="14" width="24" height="17" rx="3" stroke="#1E293B" strokeWidth="1.8" />
        <path d="M15 14v-3a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v3" stroke="#1E293B" strokeWidth="1.8" />
        <path
          d="M8 20h24v3.5a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V20z"
          className="fill-[#3B429F]"
          stroke="#1E293B"
          strokeWidth="1.6"
        />
        <rect x="18" y="19" width="4" height="4" rx="1" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.5" />
      </svg>
    );
  }

  // 3. المطاعم والضيافة
  if (n.includes('مطاعم') || n.includes('ضيافة') || n.includes('باريستا') || n.includes('قهوة') || n.includes('طباخ') || n.includes('نادل')) {
    return (
      <svg viewBox="0 0 40 40" className="w-8 h-8" fill="none">
        <path
          d="M9 25a11 11 0 0 1 22 0H9z"
          stroke="#1E293B"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <circle cx="20" cy="11.5" r="2.2" className="fill-[#0EA5E9]" stroke="#1E293B" strokeWidth="1.6" />
        <rect
          x="6"
          y="25"
          width="28"
          height="4.2"
          rx="2"
          className="fill-[#3B429F]"
          stroke="#1E293B"
          strokeWidth="1.8"
        />
        <path d="M13.5 20.5a6.5 6.5 0 0 1 6.5-5" stroke="#1E293B" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }

  // 4. العناية والجمال
  if (n.includes('عناية') || n.includes('جمال') || n.includes('تجميل') || n.includes('صالون') || n.includes('حلاقة')) {
    return (
      <svg viewBox="0 0 40 40" className="w-8 h-8" fill="none">
        <rect x="14" y="15" width="12" height="17" rx="3" stroke="#1E293B" strokeWidth="1.8" />
        <path
          d="M14 20h12v6H14v-6z"
          className="fill-[#3B429F]"
          stroke="#1E293B"
          strokeWidth="1.6"
        />
        <path d="M17 15v-4h6v4M15 9h10" stroke="#1E293B" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M29 10v3M27.5 11.5h3" stroke="#1E293B" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }

  // 5. التعليم والتدريب
  if (n.includes('تعليم') || n.includes('تدريب') || n.includes('دروس') || n.includes('تطوير')) {
    return (
      <svg viewBox="0 0 40 40" className="w-8 h-8" fill="none">
        <path
          d="M20 9L6 16l14 7 14-7-14-7z"
          className="fill-[#3B429F]"
          stroke="#1E293B"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path d="M11 19v7c0 2.5 4 4.5 9 4.5s9-2 9-4.5v-7" stroke="#1E293B" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M32 17v8" stroke="#1E293B" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }

  // 6. التصميم والتسويق والتصوير
  if (n.includes('تصميم') || n.includes('منيو') || n.includes('تسويق') || n.includes('تصوير')) {
    return (
      <svg viewBox="0 0 40 40" className="w-8 h-8" fill="none">
        <rect x="9" y="8" width="18" height="24" rx="2.5" stroke="#1E293B" strokeWidth="1.8" />
        <path d="M13 14h10M13 19h10M13 24h6" stroke="#1E293B" strokeWidth="1.7" strokeLinecap="round" />
        <path
          d="M29.5 13.5l3 3-9.5 9.5-3.5.5.5-3.5 9.5-9.5z"
          className="fill-[#0EA5E9]"
          stroke="#1E293B"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // 7. التوصيل والنقل والتوريد
  if (n.includes('توصيل') || n.includes('توريد') || n.includes('نقل') || n.includes('سائق')) {
    return (
      <svg viewBox="0 0 40 40" className="w-8 h-8" fill="none">
        <rect
          x="6"
          y="12"
          width="18"
          height="15"
          rx="2"
          className="fill-[#3B429F]"
          stroke="#1E293B"
          strokeWidth="1.8"
        />
        <path
          d="M24 17h6l4 5v5H24V17z"
          stroke="#1E293B"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <circle cx="13" cy="28.5" r="2.8" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.8" />
        <circle cx="29" cy="28.5" r="2.8" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.8" />
      </svg>
    );
  }

  // 8. النظافة والخدمات المنزلية والتجهيز
  if (n.includes('نظافة') || n.includes('تجهيز') || n.includes('منزل') || n.includes('تعقيم')) {
    return (
      <svg viewBox="0 0 40 40" className="w-8 h-8" fill="none">
        <rect
          x="12"
          y="16"
          width="11"
          height="16"
          rx="2.5"
          className="fill-[#3B429F]"
          stroke="#1E293B"
          strokeWidth="1.8"
        />
        <path
          d="M15.5 16v-4h4v4M12 11h10l3 2"
          stroke="#1E293B"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M28.5 9.5v3M27 11h3M31.5 14v2M30.5 15h2" stroke="#1E293B" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }

  // أيقونة الكل أو أي قسم إضافي
  return (
    <svg viewBox="0 0 40 40" className="w-8 h-8" fill="none">
      <rect x="9" y="9" width="9" height="9" rx="2" className="fill-[#3B429F]" stroke="#1E293B" strokeWidth="1.8" />
      <rect x="22" y="9" width="9" height="9" rx="2" stroke="#1E293B" strokeWidth="1.8" />
      <rect x="9" y="22" width="9" height="9" rx="2" stroke="#1E293B" strokeWidth="1.8" />
      <rect x="22" y="22" width="9" height="9" rx="2" className="fill-[#0EA5E9]" stroke="#1E293B" strokeWidth="1.8" />
    </svg>
  );
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'م';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0].charAt(0)} ${parts[1].charAt(0)}`;
}

function getPriceUnitLabel(listing: Record<string, unknown>): string {
  const rawType = String(listing.price_type || listing.pricing_type || listing.shift_type || '').trim();
  if (!rawType) return 'للخدمة';
  if (rawType.includes('shift') || rawType.includes('شفت')) return 'لكل شفت';
  if (rawType.includes('hour') || rawType.includes('ساعة')) return 'للساعة';
  if (rawType.includes('day') || rawType.includes('يوم')) return 'لليوم';
  return rawType;
}

export default function ServicesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { categories, loading } = useStaticData();

  const [listings, setListings] = useState<Listing[]>([]);
  const [loadingListings, setLoadingListings] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [showDistrictMenu, setShowDistrictMenu] = useState(false);
  const [quickViewListing, setQuickViewListing] = useState<Listing | null>(null);

  const [savedIds, setSavedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('mahrah_saved_listings');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const stripScrollRef = useRef<HTMLDivElement | null>(null);
  const districtMenuRef = useRef<HTMLDivElement | null>(null);
  const [activeDot, setActiveDot] = useState(0);

  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [selectedDistrict, setSelectedDistrict] = useState(searchParams.get('district') || '');
  const [minPrice, setMinPrice] = useState(searchParams.get('minPrice') || '');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('maxPrice') || '');
  const [minRating, setMinRating] = useState(searchParams.get('minRating') || '');

  const [verifiedOnly, setVerifiedOnly] = useState(searchParams.get('verified') === '1');
  const [availableOnly, setAvailableOnly] = useState(searchParams.get('available') === '1');
  const [selectedShift, setSelectedShift] = useState(searchParams.get('shift') || '');
  const [sortMode, setSortMode] = useState<SortOption>('smart');

  useEffect(() => {
    setSearch(searchParams.get('q') || '');
    setCategory(searchParams.get('category') || '');
    setSelectedDistrict(searchParams.get('district') || '');
    setMinPrice(searchParams.get('minPrice') || '');
    setMaxPrice(searchParams.get('maxPrice') || '');
    setMinRating(searchParams.get('minRating') || '');
    setVerifiedOnly(searchParams.get('verified') === '1');
    setAvailableOnly(searchParams.get('available') === '1');
    setSelectedShift(searchParams.get('shift') || '');
  }, [searchParams]);

  // إغلاق قائمة الأحياء عند النقر خارجها
  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (districtMenuRef.current && !districtMenuRef.current.contains(e.target as Node)) {
        setShowDistrictMenu(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const toggleSaveListing = (listingId: string) => {
    setSavedIds((prev) => {
      const next = prev.includes(listingId)
        ? prev.filter((id) => id !== listingId)
        : [...prev, listingId];
      try {
        localStorage.setItem('mahrah_saved_listings', JSON.stringify(next));
      } catch {
        // ignore storage quota error
      }
      return next;
    });
  };

  const handleStripScroll = () => {
    const el = stripScrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0) {
      setActiveDot(0);
      return;
    }
    const progress = Math.abs(el.scrollLeft) / maxScroll;
    const index = Math.min(2, Math.max(0, Math.round(progress * 2)));
    setActiveDot(index);
  };

  const fetchListings = useCallback(async () => {
    setLoadingListings(true);
    setFetchError(null);

    let query = supabase
      .from('listings')
      .select('*, category:categories(*), images:listing_images(*)')
      .eq('status', 'published')
      .eq('city', DEFAULT_CITY)
      .order('featured', { ascending: false })
      .order('rating', { ascending: false });

    const sanitizedSearch = search.trim().replace(/[%_\\]/g, '');
    if (sanitizedSearch) {
      query = query.or(`service_name.ilike.%${sanitizedSearch}%,description.ilike.%${sanitizedSearch}%`);
    }

    if (category) {
      const cat = categories.find((c) => c.name === category);
      if (cat) query = query.eq('category_id', cat.id);
    }

    const parsedMin = Number(minPrice);
    if (minPrice !== '' && Number.isFinite(parsedMin) && parsedMin >= 0) {
      query = query.gte('price', parsedMin);
    }

    const parsedMax = Number(maxPrice);
    if (maxPrice !== '' && Number.isFinite(parsedMax) && parsedMax >= 0) {
      query = query.lte('price', parsedMax);
    }

    const parsedRating = Number(minRating);
    if (minRating !== '' && Number.isFinite(parsedRating)) {
      query = query.gte('rating', parsedRating);
    }

    const { data, error } = await query.limit(80);
    if (error) {
      setFetchError('تعذر تحميل الخدمات حالياً، يرجى المحاولة مرة أخرى.');
      setListings([]);
      setLoadingListings(false);
      return;
    }

    const rawListings = (data as Listing[]) || [];

    const providerIds = Array.from(
      new Set(rawListings.map((item) => item.provider_id).filter(Boolean))
    );

    if (providerIds.length > 0) {
      const { data: providersData } = await supabase
        .from('public_profiles')
        .select('*')
        .in('id', providerIds);

      const providerMap = new Map(
        (providersData || []).map((p: Record<string, unknown>) => [p.id as string, p])
      );

      const enrichedListings = rawListings.map((item) => ({
        ...item,
        provider: providerMap.get(item.provider_id) || undefined,
      }));

      setListings(enrichedListings as Listing[]);
    } else {
      setListings(rawListings);
    }

    setLoadingListings(false);
  }, [search, category, minPrice, maxPrice, minRating, categories]);

  useEffect(() => {
    if (!loading) fetchListings();
  }, [fetchListings, loading]);

  const calculateSmartScore = useCallback(
    (item: Listing) => {
      const provider = (item.provider || {}) as Record<string, unknown>;
      const userProfile = (profile || {}) as Record<string, unknown>;

      let score = 0;
      if (provider.is_verified || provider.provider_verified) score += 35;
      if (provider.is_available_now !== false) score += 25;
      if (item.featured) score += 10;
      if (item.city === DEFAULT_CITY || provider.city === DEFAULT_CITY) score += 15;

      const itemDistrict = String(item.district || provider.district || '').trim();
      const targetDistrict = String(selectedDistrict || userProfile.district || '').trim();
      if (targetDistrict && itemDistrict && itemDistrict === targetDistrict) score += 15;

      const itemShifts = Array.isArray(provider.available_shifts)
        ? provider.available_shifts
        : item.shift_type
          ? [item.shift_type]
          : [];
      if (selectedShift && itemShifts.includes(selectedShift)) score += 12;

      const expYears = Number(provider.experience_years || 0);
      score += Math.min(expYears * 2, 10);

      const ratingVal = Number(item.rating || 0);
      const commitmentVal = Number(provider.commitment_score ?? 5);
      score += ratingVal * 2 + commitmentVal;

      return score;
    },
    [profile, selectedShift, selectedDistrict]
  );

  const displayedListings = useMemo(() => {
    const filtered = listings.filter((item) => {
      const provider = (item.provider || {}) as Record<string, unknown>;
      const isVerified = Boolean(provider.is_verified || provider.provider_verified);
      const isAvailable = provider.is_available_now !== false;

      if (verifiedOnly && !isVerified) return false;
      if (availableOnly && !isAvailable) return false;

      if (selectedDistrict) {
        const itemDistrict = String(item.district || provider.district || '').trim();
        if (itemDistrict !== selectedDistrict.trim()) return false;
      }

      if (selectedShift) {
        const shifts = Array.isArray(provider.available_shifts)
          ? [...provider.available_shifts]
          : [];
        if (item.shift_type) shifts.push(item.shift_type);
        if (!shifts.includes(selectedShift)) return false;
      }

      return true;
    });

    if (sortMode === 'rating') {
      return [...filtered].sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0));
    }

    if (sortMode === 'price_asc') {
      return [...filtered].sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    }

    return [...filtered].sort((a, b) => calculateSmartScore(b) - calculateSmartScore(a));
  }, [listings, verifiedOnly, availableOnly, selectedDistrict, selectedShift, sortMode, calculateSmartScore]);

  const syncUrlParams = (overrides?: {
    q?: string;
    category?: string;
    district?: string;
    minPrice?: string;
    maxPrice?: string;
    minRating?: string;
    verified?: boolean;
    available?: boolean;
    shift?: string;
  }) => {
    const next = {
      q: overrides?.q !== undefined ? overrides.q : search,
      category: overrides?.category !== undefined ? overrides.category : category,
      district: overrides?.district !== undefined ? overrides.district : selectedDistrict,
      minPrice: overrides?.minPrice !== undefined ? overrides.minPrice : minPrice,
      maxPrice: overrides?.maxPrice !== undefined ? overrides.maxPrice : maxPrice,
      minRating: overrides?.minRating !== undefined ? overrides.minRating : minRating,
      verified: overrides?.verified !== undefined ? overrides.verified : verifiedOnly,
      available: overrides?.available !== undefined ? overrides.available : availableOnly,
      shift: overrides?.shift !== undefined ? overrides.shift : selectedShift,
    };

    const params = new URLSearchParams();
    if (next.q.trim()) params.set('q', next.q.trim());
    if (next.category) params.set('category', next.category);
    if (next.district) params.set('district', next.district);
    if (next.minPrice) params.set('minPrice', next.minPrice);
    if (next.maxPrice) params.set('maxPrice', next.maxPrice);
    if (next.minRating) params.set('minRating', next.minRating);
    if (next.verified) params.set('verified', '1');
    if (next.available) params.set('available', '1');
    if (next.shift) params.set('shift', next.shift);
    setSearchParams(params);
  };

  const handleSelectCategory = (selectedCat: string) => {
    setCategory(selectedCat);
    syncUrlParams({ category: selectedCat });
  };

  const handleSelectDistrict = (districtValue: string) => {
    setSelectedDistrict(districtValue);
    setShowDistrictMenu(false);
    syncUrlParams({ district: districtValue });
  };

  const toggleVerifiedFilter = () => {
    const nextVal = !verifiedOnly;
    setVerifiedOnly(nextVal);
    syncUrlParams({ verified: nextVal });
  };

  const toggleAvailableFilter = () => {
    const nextVal = !availableOnly;
    setAvailableOnly(nextVal);
    syncUrlParams({ available: nextVal });
  };

  const cycleSortMode = () => {
    const order: SortOption[] = ['smart', 'rating', 'price_asc'];
    const nextIdx = (order.indexOf(sortMode) + 1) % order.length;
    setSortMode(order[nextIdx]);
  };

  const applyFilters = () => {
    syncUrlParams();
    setShowFilters(false);
  };

  const clearFilters = () => {
    setSearch('');
    setCategory('');
    setSelectedDistrict('');
    setMinPrice('');
    setMaxPrice('');
    setMinRating('');
    setVerifiedOnly(false);
    setAvailableOnly(false);
    setSelectedShift('');
    setSortMode('smart');
    setSearchParams({});
    setShowFilters(false);
  };

  const activeFilters = [
    category,
    selectedDistrict,
    minPrice,
    maxPrice,
    minRating,
    verifiedOnly ? '1' : '',
    availableOnly ? '1' : '',
    selectedShift,
  ].filter(Boolean).length;

  const locationDisplay = selectedDistrict ? `${DEFAULT_CITY} - ${selectedDistrict}` : DEFAULT_CITY;

  return (
    <div className="min-h-screen bg-[#F6F8FC] pb-24 md:pb-12">
      {/* =================================================================
          1. رأس الصفحة + اختيار الحي + البحث + الفلاتر السريعة + التصنيفات
         ================================================================= */}
      <div className="border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-4 py-5 space-y-4">
          {/* Hero Header + Interactive Sana'a District Selector */}
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-snug">
                خدمات المطاعم والكافيهات
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                خدمات الصيانة، التصميم، التوريد، والتجهيز في{' '}
                <span className="font-bold text-slate-700">{locationDisplay}</span>
              </p>
            </div>

            {/* قائمة اختيار الحي في صنعاء */}
            <div className="relative shrink-0" ref={districtMenuRef}>
              <button
                type="button"
                onClick={() => setShowDistrictMenu((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white hover:bg-slate-50 border border-slate-200/90 shadow-2xs text-xs font-extrabold text-[#2E3670] transition-all"
              >
                <MapPin size={14} className="text-[#0EA5E9]" />
                <span>{selectedDistrict || DEFAULT_CITY}</span>
                <ChevronDown size={13} className={`text-slate-400 transition-transform ${showDistrictMenu ? 'rotate-180' : ''}`} />
              </button>

              {showDistrictMenu && (
                <div className="absolute left-0 mt-2 w-48 rounded-2xl bg-white shadow-xl border border-slate-100 py-1.5 z-40 max-h-64 overflow-y-auto">
                  <div className="px-3.5 py-1.5 text-[10px] font-bold text-slate-400">
                    اختر المنطقة في {DEFAULT_CITY}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectDistrict('')}
                    className={`w-full text-right px-3.5 py-2 text-xs flex items-center justify-between hover:bg-[#EEF0FA]/60 ${
                      !selectedDistrict ? 'font-extrabold text-[#2E3670] bg-[#EEF0FA]/40' : 'font-medium text-slate-700'
                    }`}
                  >
                    <span>كل مناطق {DEFAULT_CITY}</span>
                    <span className="text-[10px] font-bold text-[#3B429F]">الكل</span>
                  </button>
                  {SANAA_DISTRICTS.map((dist) => (
                    <button
                      key={dist}
                      type="button"
                      onClick={() => handleSelectDistrict(dist)}
                      className={`w-full text-right px-3.5 py-2 text-xs hover:bg-[#EEF0FA]/60 transition-colors ${
                        selectedDistrict === dist
                          ? 'font-extrabold text-[#2E3670] bg-[#EEF0FA]/40'
                          : 'font-medium text-slate-700'
                      }`}
                    >
                      حي {dist}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Search + Filter Drawer Button */}
          <div className="flex items-center gap-2.5">
            <div className="relative flex-1">
              <Search size={18} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && applyFilters()}
                placeholder={`ابحث عن خدمة صيانة، تصميم منيو، مبيعات في ${DEFAULT_CITY}...`}
                className="w-full bg-white border border-slate-200/90 rounded-2xl pr-10 pl-9 py-2.5 sm:py-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#2E3670]/15 focus:border-[#2E3670] transition-all"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    syncUrlParams({ q: '' });
                  }}
                  aria-label="مسح البحث"
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              title="خيارات التصفية المتقدمة"
              className={`relative h-11 px-3.5 sm:px-4 rounded-2xl border shadow-2xs flex items-center justify-center gap-2 text-xs sm:text-sm font-bold transition-all shrink-0 ${
                activeFilters > 0
                  ? 'bg-[#EEF0FA] text-[#2E3670] border-[#3B429F]/30'
                  : 'bg-white hover:bg-slate-50 text-[#2E3670] border-slate-200/90'
              }`}
            >
              <SlidersHorizontal size={18} />
              <span className="hidden sm:inline">تصفية</span>
              {activeFilters > 0 && (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#2E3670] text-[11px] font-bold text-white">
                  {activeFilters}
                </span>
              )}
            </button>
          </div>

          {/* Horizontal Scrollable Quick-Filter Chips */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setSortMode('smart')}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold transition-all ${
                sortMode === 'smart'
                  ? 'bg-[#2E3670] text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-200/90 hover:border-[#2E3670]/40'
              }`}
            >
              <Sparkles size={13} className={sortMode === 'smart' ? 'text-sky-300' : 'text-[#3B429F]'} />
              <span>الأقرب والأنسب</span>
            </button>

            <button
              type="button"
              onClick={toggleVerifiedFilter}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold transition-all ${
                verifiedOnly
                  ? 'bg-[#3B429F] text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-200/90 hover:border-[#3B429F]/40'
              }`}
            >
              <ShieldCheck size={14} className={verifiedOnly ? 'text-white' : 'text-sky-600'} />
              <span>حسابات موثقة</span>
            </button>

            <button
              type="button"
              onClick={toggleAvailableFilter}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold transition-all ${
                availableOnly
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-200/90 hover:border-emerald-400'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${availableOnly ? 'bg-white' : 'bg-emerald-500'}`} />
              <span>متوفر الآن</span>
            </button>

            {activeFilters > 0 && (
              <button
                type="button"
                onClick={clearFilters}
                className="shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-2 text-xs font-bold text-slate-500 hover:bg-slate-100 transition-colors"
              >
                <X size={13} />
                <span>مسح الكل</span>
              </button>
            )}
          </div>

          {/* ===============================================================
              شريط التصنيفات الموحد (بطاقات أيقونية أنيقة للجوال والويب)
             =============================================================== */}
          <div className="pt-1">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">التصنيفات</h2>
              <button
                type="button"
                onClick={() => handleSelectCategory('')}
                className="text-xs font-bold text-[#3B429F] hover:text-[#2E3670] transition-colors"
              >
                عرض الكل
              </button>
            </div>

            <div
              ref={stripScrollRef}
              onScroll={handleStripScroll}
              className="flex items-start gap-3 sm:gap-4 overflow-x-auto pb-2 no-scrollbar"
            >
              {/* خيار الكل */}
              <button
                type="button"
                onClick={() => handleSelectCategory('')}
                className="group flex flex-col items-center shrink-0 w-[76px] sm:w-[86px] focus:outline-none"
              >
                <div
                  className={`flex h-[68px] w-[68px] sm:h-[74px] sm:w-[74px] items-center justify-center rounded-2xl bg-white transition-all duration-200 ${
                    !category
                      ? 'border-2 border-[#2E3670] shadow-md'
                      : 'border border-slate-200/80 group-hover:border-[#2E3670]/40 shadow-2xs'
                  }`}
                >
                  {getServiceLogoSvg('الكل')}
                </div>
                <span
                  className={`mt-2 text-center text-[11px] sm:text-xs leading-tight ${
                    !category ? 'font-extrabold text-[#2E3670]' : 'font-semibold text-slate-700'
                  }`}
                >
                  الكل
                </span>
              </button>

              {/* باقي الأقسام */}
              {categories.map((c) => {
                const isActive = category === c.name;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectCategory(c.name)}
                    className="group flex flex-col items-center shrink-0 w-[76px] sm:w-[86px] focus:outline-none"
                  >
                    <div
                      className={`flex h-[68px] w-[68px] sm:h-[74px] sm:w-[74px] items-center justify-center rounded-2xl bg-white transition-all duration-200 ${
                        isActive
                          ? 'border-2 border-[#2E3670] shadow-md'
                          : 'border border-slate-200/80 group-hover:border-[#2E3670]/40 shadow-2xs'
                      }`}
                    >
                      {getServiceLogoSvg(c.name)}
                    </div>
                    <span
                      className={`mt-2 text-center text-[11px] sm:text-xs leading-tight line-clamp-2 ${
                        isActive ? 'font-extrabold text-[#2E3670]' : 'font-semibold text-slate-700'
                      }`}
                    >
                      {c.name}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* النقاط السفلية المتحركة للجوال */}
            {categories.length > 3 && (
              <div className="flex md:hidden items-center justify-center gap-1.5 mt-1">
                {[0, 1, 2].map((dotIdx) => (
                  <span
                    key={dotIdx}
                    className={`h-1.5 rounded-full transition-all duration-200 ${
                      activeDot === dotIdx ? 'w-4 bg-[#2E3670]' : 'w-1.5 bg-slate-300'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* =================================================================
          2. نافذة / لوحة الفلاتر المتقدمة
         ================================================================= */}
      {showFilters && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setShowFilters(false)}>
          <div
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-2xl border border-slate-200/80 animate-slide-up max-h-[88vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-lg font-black text-slate-900">خيارات التصفية المتقدمة</h3>
              <button
                type="button"
                onClick={() => setShowFilters(false)}
                className="w-8 h-8 rounded-xl bg-slate-100 text-slate-500 hover:text-slate-800 flex items-center justify-center"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 mb-2">
                  <MapPin size={14} className="text-[#3B429F]" />
                  الحي في {DEFAULT_CITY}
                </label>
                <select value={selectedDistrict} onChange={(e) => setSelectedDistrict(e.target.value)} className="input-field">
                  <option value="">كل أحياء {DEFAULT_CITY}</option>
                  {SANAA_DISTRICTS.map((dist) => (
                    <option key={dist} value={dist}>حي {dist}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-2">نوع الخدمة</label>
                <select value={category} onChange={(e) => setCategory(e.target.value)} className="input-field">
                  <option value="">كل الخدمات</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 mb-2">
                  <Clock size={14} className="text-[#3B429F]" />
                  وقت التوفر
                </label>
                <select value={selectedShift} onChange={(e) => setSelectedShift(e.target.value)} className="input-field">
                  <option value="">جميع الأوقات</option>
                  {SHIFT_OPTIONS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label} ({s.timeHint})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-2">السعر (ر.ي)</label>
                <div className="flex gap-2">
                  <input type="number" min="0" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} placeholder="من" className="input-field" />
                  <input type="number" min="0" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder="إلى" className="input-field" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-2">التقييم</label>
                <select value={minRating} onChange={(e) => setMinRating(e.target.value)} className="input-field">
                  <option value="">كل التقييمات</option>
                  <option value="4">4 نجوم فأكثر</option>
                  <option value="4.5">4.5 نجوم فأكثر</option>
                  <option value="5">5 نجوم</option>
                </select>
              </div>

              <div className="flex gap-2.5 pt-3">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="flex-1 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200/70 text-slate-700 text-xs font-bold transition-colors"
                >
                  مسح الكل
                </button>
                <button
                  type="button"
                  onClick={applyFilters}
                  className="flex-1 py-3 rounded-2xl bg-[#2E3670] hover:bg-[#3B429F] text-white text-xs font-bold shadow-sm transition-colors"
                >
                  عرض النتائج
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================
          3. شريط العداد والترتيب + شبكة بطاقات الخدمات المحدثة
         ================================================================= */}
      <div className="mx-auto max-w-6xl px-4 py-6">
        {fetchError && (
          <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-error-200 bg-error-50 p-4 text-xs font-bold text-error-700">
            <div className="flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0" />
              <span>{fetchError}</span>
            </div>
            <button type="button" onClick={fetchListings} className="underline">
              إعادة المحاولة
            </button>
          </div>
        )}

        {/* شريط العداد والفرز التفاعلي */}
        <div className="flex items-center justify-between gap-2 pb-4 mb-5 border-b border-slate-200/70">
          <p className="text-xs sm:text-sm font-medium text-slate-500">
            {loadingListings ? (
              'جاري تحميل الخدمات...'
            ) : (
              <>
                <span className="font-extrabold text-slate-900">{displayedListings.length}</span>{' '}
                خدمة متاحة في <span className="font-semibold text-slate-700">{locationDisplay}</span>
              </>
            )}
          </p>

          {!loadingListings && displayedListings.length > 0 && (
            <button
              type="button"
              onClick={cycleSortMode}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3B429F] hover:text-[#2E3670] py-1.5 px-2.5 rounded-xl hover:bg-[#EEF0FA]/70 transition-colors"
            >
              <Sparkles size={14} />
              <span>{SORT_LABELS[sortMode]}</span>
            </button>
          )}
        </div>

        {/* حالة التحميل */}
        {loadingListings ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="bg-white rounded-3xl border border-slate-200/80 overflow-hidden animate-pulse">
                <div className="h-[124px] bg-slate-200" />
                <div className="p-4 space-y-3">
                  <div className="h-4 w-3/4 rounded bg-slate-200" />
                  <div className="h-3 w-1/2 rounded bg-slate-200" />
                  <div className="h-10 w-full rounded-xl bg-slate-200 mt-4" />
                </div>
              </div>
            ))}
          </div>
        ) : displayedListings.length === 0 ? (
          /* حالة عدم وجود نتائج */
          <div className="bg-white rounded-3xl border border-slate-200/80 p-10 text-center max-w-md mx-auto my-8 space-y-3 shadow-xs">
            <div className="w-16 h-16 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
              <Inbox size={32} />
            </div>
            <h3 className="text-base font-extrabold text-slate-900">
              لا توجد خدمات مطابقة في {locationDisplay}
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              جرّب تغيير كلمات البحث أو اختيار تصنيف آخر لعرض جميع الخدمات المتاحة.
            </p>
            {activeFilters > 0 && (
              <button
                type="button"
                onClick={clearFilters}
                className="px-5 py-2.5 rounded-xl bg-[#2E3670] hover:bg-[#3B429F] text-white text-xs font-bold shadow-xs transition-colors"
              >
                إعادة ضبط الفلاتر
              </button>
            )}
          </div>
        ) : (
          /* شبكة البطاقات الحديثة */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {displayedListings.map((listing, idx) => {
              const listingRecord = listing as unknown as Record<string, unknown>;
              const provider = (listing.provider || {}) as Record<string, unknown>;
              const categoryObj = (listing.category || {}) as Record<string, unknown>;
              const imagesArr = Array.isArray(listing.images) ? listing.images : [];
              const firstImageObj = (imagesArr[0] || {}) as unknown as Record<string, unknown>;
              const coverImageUrl = String(firstImageObj.image_url || firstImageObj.url || '');

              const providerName = String(
                provider.business_name || provider.full_name || 'مقدم خدمة في مِهرة'
              );
              const providerAvatar = String(provider.avatar_url || '');
              const isVerified = Boolean(provider.is_verified || provider.provider_verified);
              const isAvailable = provider.is_available_now !== false;
              const expYears = Number(provider.experience_years || 0);
              const ratingVal = Number(listing.rating || 0);
              const reviewsCount = Number(listingRecord.reviews_count || 0);
              const priceVal = Number(listing.price || 0);
              const itemDistrict = String(listing.district || provider.district || '').trim();
              const itemLocation = itemDistrict ? `${DEFAULT_CITY} - ${itemDistrict}` : DEFAULT_CITY;
              const categoryLabel = String(categoryObj.name || 'خدمات مِهرة');
              const isSaved = savedIds.includes(listing.id);
              const gradientClass = COVER_GRADIENTS[idx % COVER_GRADIENTS.length];

              return (
                <article
                  key={listing.id}
                  className="bg-white rounded-3xl border border-slate-200/80 shadow-xs hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 overflow-hidden flex flex-col justify-between group"
                >
                  <div>
                    {/* الغلاف العلوي بارتفاع 124px */}
                    <div
                      className={`relative h-[124px] bg-gradient-to-l ${gradientClass} p-3.5 flex items-start justify-between overflow-hidden`}
                    >
                      {coverImageUrl ? (
                        <>
                          <img
                            src={coverImageUrl}
                            alt={listing.service_name}
                            className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-slate-900/20 to-slate-950/35" />
                        </>
                      ) : (
                        <>
                          {/* نقش هندسي خفيف وزخرفة ضوئية */}
                          <div
                            className="absolute inset-0 opacity-20 pointer-events-none"
                            style={{
                              backgroundImage:
                                'radial-gradient(rgba(255,255,255,0.85) 1.5px, transparent 1.5px)',
                              backgroundSize: '14px 14px',
                            }}
                          />
                          <div className="absolute -bottom-8 -left-8 w-32 h-32 rounded-full bg-white/15 blur-xl pointer-events-none" />
                        </>
                      )}

                      {/* أعلى اليمين: شارة التصنيف */}
                      <span className="relative z-10 inline-flex items-center px-2.5 py-1 rounded-full bg-slate-950/35 backdrop-blur-md text-white text-[11px] font-semibold border border-white/15">
                        {categoryLabel}
                      </span>

                      {/* أعلى اليسار: حالة التوفر الحية + زر المفضلة */}
                      <div className="relative z-10 flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/95 backdrop-blur-md text-slate-900 text-[11px] font-bold shadow-2xs">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isAvailable ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'
                            }`}
                          />
                          <span>{isAvailable ? 'متاح الآن' : 'متاح قريباً'}</span>
                        </span>

                        <button
                          type="button"
                          onClick={() => toggleSaveListing(listing.id)}
                          aria-label="حفظ الخدمة"
                          className={`w-8 h-8 rounded-full bg-white/90 hover:bg-white backdrop-blur-md flex items-center justify-center shadow-2xs transition-colors ${
                            isSaved ? 'text-rose-500' : 'text-slate-500 hover:text-rose-500'
                          }`}
                        >
                          <Heart size={15} className={isSaved ? 'fill-rose-500' : ''} />
                        </button>
                      </div>
                    </div>

                    {/* جسم البطاقة */}
                    <div className="px-4 pt-0">
                      {/* الصورة الرمزية المتداخلة لمقدم الخدمة + شارة التقييم الذكية */}
                      <div className="flex items-end justify-between -mt-8 mb-3">
                        <div className="relative">
                          <div className="w-16 h-16 rounded-2xl bg-white p-1 shadow-md border border-slate-100">
                            {providerAvatar ? (
                              <img
                                src={providerAvatar}
                                alt={providerName}
                                className="w-full h-full rounded-xl object-cover"
                              />
                            ) : (
                              <div className="w-full h-full rounded-xl bg-gradient-to-br from-[#2E3670] to-[#3B429F] text-white font-extrabold text-sm flex items-center justify-center">
                                {getInitials(providerName)}
                              </div>
                            )}
                          </div>
                          <span
                            className={`absolute -bottom-0.5 -left-0.5 w-4 h-4 rounded-full border-2 border-white ${
                              isAvailable ? 'bg-emerald-500' : 'bg-slate-300'
                            }`}
                          />
                        </div>

                        {/* شارة التقييم الذكية */}
                        <div className="pb-1">
                          {ratingVal > 0 ? (
                            <div className="inline-flex items-center gap-1 text-xs font-bold text-slate-800 bg-amber-50/80 border border-amber-200/70 px-2.5 py-1 rounded-lg">
                              <Star size={13} className="text-amber-400 fill-amber-400" />
                              <span>{ratingVal.toFixed(1)}</span>
                              {reviewsCount > 0 && (
                                <span className="text-slate-400 font-medium text-[11px]">
                                  ({reviewsCount})
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EEF0FA] text-[#2E3670] text-[11px] font-bold">
                              <span>✨</span>
                              <span>جديد على مِهرة</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* عنوان الخدمة واسم مقدم الخدمة الموثق */}
                      <div className="space-y-1">
                        <Link
                          to={`/listing/${listing.id}`}
                          className="text-base font-extrabold text-slate-900 group-hover:text-[#2E3670] transition-colors leading-snug line-clamp-1 block"
                        >
                          {listing.service_name}
                        </Link>

                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-slate-600">
                            {providerName}
                          </span>
                          {isVerified && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200/80 text-[10px] font-bold">
                              <BadgeCheck size={12} className="text-sky-500" />
                              <span>موثق</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* سطر البيانات الوصفية: الموقع + الخبرة/التفاصيل */}
                      <div className="flex flex-wrap items-center gap-2.5 mt-3 text-[11px] text-slate-500 font-medium">
                        <div className="inline-flex items-center gap-1">
                          <MapPin size={13} className="text-[#3B429F]" />
                          <span>{itemLocation}</span>
                        </div>

                        <span className="text-slate-300">•</span>

                        <div className="inline-flex items-center gap-1">
                          <Briefcase size={13} className="text-slate-400" />
                          <span>
                            {expYears > 0
                              ? `خبرة ${expYears} سنوات`
                              : listing.shift_type || 'جاهز للتنفيذ'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* ذيل البطاقة المفصول بنظافة */}
                  <div className="px-4 pb-4 pt-3 mt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div>
                      <span className="block text-[10px] text-slate-400 font-medium">التسعير</span>
                      <span className="text-xs sm:text-sm font-extrabold text-[#2E3670]">
                        {priceVal > 0
                          ? `${formatYER(priceVal)} ر.ي / ${getPriceUnitLabel(listingRecord)}`
                          : 'حسب الاتفاق'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setQuickViewListing(listing)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#EEF0FA]/80 hover:bg-[#EEF0FA] text-[#2E3670] text-xs font-bold transition-colors"
                      >
                        <Eye size={14} />
                        <span>عرض الملف</span>
                      </button>

                      <Link
                        to={`/listing/${listing.id}`}
                        className="inline-flex items-center justify-center px-3.5 py-2 rounded-xl bg-[#2E3670] hover:bg-[#3B429F] text-white text-xs font-bold shadow-2xs transition-colors"
                      >
                        طلب الخدمة
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* =================================================================
          4. نافذة المعاينة السريعة لملف مقدم الخدمة والخدمة
         ================================================================= */}
      {quickViewListing && (() => {
        const provider = (quickViewListing.provider || {}) as Record<string, unknown>;
        const providerName = String(
          provider.business_name || provider.full_name || 'مقدم خدمة في مِهرة'
        );
        const providerAvatar = String(provider.avatar_url || '');
        const providerBio = String(
          provider.bio || quickViewListing.description || 'مختص معتمد في منصة مِهرة لتقديم الخدمات المهنية والشفتات في صنعاء.'
        );
        const isVerified = Boolean(provider.is_verified || provider.provider_verified);
        const expYears = Number(provider.experience_years || 0);
        const ratingVal = Number(quickViewListing.rating || 0);
        const priceVal = Number(quickViewListing.price || 0);
        const itemDistrict = String(quickViewListing.district || provider.district || '').trim();

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setQuickViewListing(null)}
          >
            <div
              className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5 animate-slide-up"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto sm:hidden" />

              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  {providerAvatar ? (
                    <img
                      src={providerAvatar}
                      alt={providerName}
                      className="w-14 h-14 rounded-2xl object-cover border border-slate-200 shadow-xs"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-2xl bg-[#2E3670] text-white font-extrabold text-lg flex items-center justify-center shadow-xs">
                      {getInitials(providerName)}
                    </div>
                  )}
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="text-base font-extrabold text-slate-900">{providerName}</h3>
                      {isVerified && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200/70 text-[10px] font-bold">
                          <BadgeCheck size={12} /> موثق
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-bold text-[#3B429F] mt-0.5">
                      {quickViewListing.service_name}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {itemDistrict ? `${DEFAULT_CITY} - ${itemDistrict}` : DEFAULT_CITY}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setQuickViewListing(null)}
                  className="p-2 rounded-xl bg-slate-100 text-slate-500 hover:text-slate-800"
                >
                  <X size={16} />
                </button>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                {providerBio}
              </p>

              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="block text-sm font-extrabold text-slate-900">
                    {expYears > 0 ? `${expYears} سنوات` : 'معتمد'}
                  </span>
                  <span className="text-[10px] text-slate-500">الخبرة</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="block text-sm font-extrabold text-emerald-600">
                    {ratingVal > 0 ? `★ ${ratingVal.toFixed(1)}` : 'جديد ✨'}
                  </span>
                  <span className="text-[10px] text-slate-500">التقييم</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="block text-xs font-extrabold text-[#2E3670]">
                    {priceVal > 0 ? `${formatYER(priceVal)} ر.ي` : 'حسب الاتفاق'}
                  </span>
                  <span className="text-[10px] text-slate-500">التسعير</span>
                </div>
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const targetId = quickViewListing.id;
                    setQuickViewListing(null);
                    navigate(`/listing/${targetId}`);
                  }}
                  className="flex-1 py-3 px-4 rounded-2xl bg-[#2E3670] hover:bg-[#3B429F] text-white text-xs font-bold shadow-sm transition-colors"
                >
                  طلب الخدمة الآن
                </button>
                <button
                  type="button"
                  onClick={() => setQuickViewListing(null)}
                  className="py-3 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200/70 text-slate-700 text-xs font-bold transition-colors"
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