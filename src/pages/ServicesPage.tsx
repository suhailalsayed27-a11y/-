import { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search, SlidersHorizontal, X, Inbox, ShieldCheck, Sparkles, Clock, AlertCircle, MapPin
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useStaticData } from '@/hooks/useStaticData';
import { DEFAULT_CITY, SANAA_DISTRICTS, SHIFT_OPTIONS } from '@/types';
import type { Listing } from '@/types';
import ListingCard from '@/components/ListingCard';

export default function ServicesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { profile } = useAuth();
  const { categories, loading } = useStaticData();
  const [listings, setListings] = useState<Listing[]>([]);
  const [loadingListings, setLoadingListings] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [selectedDistrict, setSelectedDistrict] = useState(searchParams.get('district') || '');
  const [minPrice, setMinPrice] = useState(searchParams.get('minPrice') || '');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('maxPrice') || '');
  const [minRating, setMinRating] = useState(searchParams.get('minRating') || '');

  // فلاتر التوثيق والمطابقة الذكية
  const [verifiedOnly, setVerifiedOnly] = useState(searchParams.get('verified') === '1');
  const [availableOnly, setAvailableOnly] = useState(searchParams.get('available') === '1');
  const [selectedShift, setSelectedShift] = useState(searchParams.get('shift') || '');
  const [smartSort, setSmartSort] = useState(true);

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
      setFetchError('تعذر تحميل قائمة الكوادر والخبرات حالياً، يرجى المحاولة مرة أخرى.');
      setListings([]);
      setLoadingListings(false);
      return;
    }

    const rawListings = (data as Listing[]) || [];

    // جلب البيانات العامة لمقدمي الخدمة من الواجهة الآمنة public_profiles
    const providerIds = Array.from(
      new Set(rawListings.map((item) => item.provider_id).filter(Boolean))
    );

    if (providerIds.length > 0) {
      const { data: providersData } = await supabase
        .from('public_profiles')
        .select('*')
        .in('id', providerIds);

      const providerMap = new Map(
        (providersData || []).map((p: Record<string, any>) => [p.id, p])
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

  // حساب درجة المطابقة الذكية (Smart Matching Score)
  const calculateSmartScore = useCallback(
    (item: Listing) => {
      const provider = (item.provider || {}) as Record<string, any>;
      const userProfile = (profile || {}) as Record<string, any>;

      let score = 0;

      // 1. التوثيق بالبطاقة الشخصية (أعلى أولوية للأمان)
      if (provider.is_verified || provider.provider_verified) {
        score += 35;
      }

      // 2. التوفر الفوري للشفتات
      if (provider.is_available_now !== false) {
        score += 25;
      }

      // 3. الخدمة المميزة
      if (item.featured) {
        score += 10;
      }

      // 4. القرب الجغرافي داخل صنعاء (الحي / المنطقة)
      if (item.city === DEFAULT_CITY || provider.city === DEFAULT_CITY) {
        score += 15;
      }
      const itemDistrict = String(item.district || provider.district || '').trim();
      const targetDistrict = String(selectedDistrict || userProfile.district || '').trim();
      if (targetDistrict && itemDistrict && itemDistrict === targetDistrict) {
        score += 15;
      }

      // 5. مطابقة الوردية / الشفت المطلوب
      const itemShifts = Array.isArray(provider.available_shifts)
        ? provider.available_shifts
        : item.shift_type
          ? [item.shift_type]
          : [];
      if (selectedShift && itemShifts.includes(selectedShift)) {
        score += 12;
      }

      // 6. سنوات الخبرة (حد أقصى 10 نقاط)
      const expYears = Number(provider.experience_years || 0);
      score += Math.min(expYears * 2, 10);

      // 7. التقييم ومؤشر الالتزام
      const ratingVal = Number(item.rating || 0);
      const commitmentVal = Number(provider.commitment_score ?? 5);
      score += ratingVal * 2 + commitmentVal;

      return score;
    },
    [profile, selectedShift, selectedDistrict]
  );

  // تطبيق فلاتر التوثيق/التوفر/الحي/الشفت وترتيب المطابقة الذكية
  const displayedListings = useMemo(() => {
    const filtered = listings.filter((item) => {
      const provider = (item.provider || {}) as Record<string, any>;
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

    if (!smartSort) return filtered;

    return [...filtered].sort((a, b) => calculateSmartScore(b) - calculateSmartScore(a));
  }, [listings, verifiedOnly, availableOnly, selectedDistrict, selectedShift, smartSort, calculateSmartScore]);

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

  return (
    <div className="pb-20 md:pb-8">
      {/* Header */}
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h1 className="text-2xl font-black text-slate-800">خبرات وكوادر الضيافة</h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-3 py-1 text-xs font-bold text-primary-700">
              <MapPin size={13} />
              {DEFAULT_CITY}{selectedDistrict ? ` • حي ${selectedDistrict}` : ''}
            </span>
          </div>

          {/* Search + Filter toggle */}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search size={20} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && applyFilters()}
                placeholder={`ابحث عن باريستا، كاشير، طباخ، نادل في ${DEFAULT_CITY}...`}
                className="input-field !pr-11 !pl-9"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    syncUrlParams({ q: '' });
                  }}
                  aria-label="مسح البحث"
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X size={16} />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition-colors ${
                activeFilters > 0 ? 'bg-primary-50 text-primary-700 ring-1 ring-primary-200' : 'bg-slate-100 text-slate-600'
              }`}
            >
              <SlidersHorizontal size={18} />
              <span className="hidden sm:inline">فلترة</span>
              {activeFilters > 0 && (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary-600 text-xs text-white">
                  {activeFilters}
                </span>
              )}
            </button>
          </div>

          {/* أزرار المطابقة الذكية والتوثيق والتوفر السريعة */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSmartSort(!smartSort)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                smartSort
                  ? 'bg-primary-50 text-primary-700 ring-1 ring-primary-200'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Sparkles size={14} className={smartSort ? 'text-primary-600' : 'text-slate-400'} />
              المطابقة الذكية {smartSort ? 'مفعّلة' : ''}
            </button>

            <button
              type="button"
              onClick={toggleVerifiedFilter}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                verifiedOnly
                  ? 'bg-blue-600 text-white'
                  : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
              }`}
            >
              <ShieldCheck size={14} />
              موثقون فقط
            </button>

            <button
              type="button"
              onClick={toggleAvailableFilter}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                availableOnly
                  ? 'bg-emerald-600 text-white'
                  : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${availableOnly ? 'bg-white' : 'bg-emerald-500'}`} />
              متاحون للشفتات الآن
            </button>

            {activeFilters > 0 && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold text-slate-500 hover:bg-slate-100"
              >
                <X size={13} />
                مسح الكل
              </button>
            )}
          </div>

          {/* Quick category tabs */}
          <div className="mt-4 flex gap-2 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => handleSelectCategory('')}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold transition-colors ${
                !category ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              الكل
            </button>
            {categories.map((c) => (
              <button
                type="button"
                key={c.id}
                onClick={() => handleSelectCategory(c.name)}
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold transition-colors ${
                  category === c.name ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filter panel */}
      {showFilters && (
        <div className="fixed inset-0 z-50 md:relative md:z-auto" onClick={() => setShowFilters(false)}>
          <div className="absolute inset-0 bg-black/30 md:hidden" />
          <div
            className="absolute bottom-0 left-0 right-0 rounded-t-3xl bg-white p-6 md:relative md:rounded-3xl md:max-w-md md:mx-auto md:mt-4 md:border md:border-slate-200 md:shadow-lg animate-slide-up max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-black text-slate-800">الفلاتر والمطابقة</h3>
              <button type="button" onClick={() => setShowFilters(false)} className="text-slate-400 hover:text-slate-600">
                <X size={22} />
              </button>
            </div>

            <div className="space-y-4">
              {/* District in Sanaa */}
              <div>
                <label className="flex items-center gap-1.5 text-sm font-bold text-slate-700 mb-2">
                  <MapPin size={15} className="text-primary-600" />
                  الحي في {DEFAULT_CITY}
                </label>
                <select value={selectedDistrict} onChange={(e) => setSelectedDistrict(e.target.value)} className="input-field">
                  <option value="">كل أحياء {DEFAULT_CITY}</option>
                  {SANAA_DISTRICTS.map((dist) => (
                    <option key={dist} value={dist}>حي {dist}</option>
                  ))}
                </select>
              </div>

              {/* Category */}
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">التخصص / التصنيف</label>
                <select value={category} onChange={(e) => setCategory(e.target.value)} className="input-field">
                  <option value="">كل التخصصات</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>

              {/* Shift */}
              <div>
                <label className="flex items-center gap-1.5 text-sm font-bold text-slate-700 mb-2">
                  <Clock size={15} className="text-primary-600" />
                  وقت الشفت / الوردية
                </label>
                <select value={selectedShift} onChange={(e) => setSelectedShift(e.target.value)} className="input-field">
                  <option value="">كل الشفتات</option>
                  {SHIFT_OPTIONS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label} ({s.timeHint})
                    </option>
                  ))}
                </select>
              </div>

              {/* Price */}
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">أجر الشفت / السعر (ر.ي)</label>
                <div className="flex gap-2">
                  <input type="number" min="0" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} placeholder="من" className="input-field" />
                  <input type="number" min="0" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder="إلى" className="input-field" />
                </div>
              </div>

              {/* Rating */}
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">التقييم</label>
                <select value={minRating} onChange={(e) => setMinRating(e.target.value)} className="input-field">
                  <option value="">كل التقييمات</option>
                  <option value="4">4 نجوم فأكثر</option>
                  <option value="4.5">4.5 نجوم فأكثر</option>
                  <option value="5">5 نجوم</option>
                </select>
              </div>

              <div className="flex gap-2 pt-2">
                <button type="button" onClick={clearFilters} className="btn-ghost flex-1 !bg-slate-100">
                  مسح الفلاتر
                </button>
                <button type="button" onClick={applyFilters} className="btn-primary flex-1">
                  تطبيق
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Results */}
      <div className="mx-auto max-w-6xl px-4 py-6">
        {fetchError && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-error-200 bg-error-50 p-4 text-xs font-bold text-error-700">
            <div className="flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0" />
              <span>{fetchError}</span>
            </div>
            <button type="button" onClick={fetchListings} className="underline">
              إعادة المحاولة
            </button>
          </div>
        )}

        <div className="flex items-center justify-between mb-4">
          <p className="text-sm text-slate-500">
            {loadingListings ? 'جاري التحميل...' : `${displayedListings.length} عرض متاح في ${DEFAULT_CITY}`}
          </p>
          {smartSort && !loadingListings && displayedListings.length > 0 && (
            <span className="text-xs font-bold text-primary-600 flex items-center gap-1">
              <Sparkles size={13} /> مرتبة حسب الأنسب لمنشأتك
            </span>
          )}
        </div>

        {loadingListings ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="card animate-pulse">
                <div className="h-24 rounded-t-2xl bg-slate-200" />
                <div className="p-4 space-y-3">
                  <div className="h-4 w-3/4 rounded bg-slate-200" />
                  <div className="h-3 w-1/2 rounded bg-slate-200" />
                  <div className="h-8 w-full rounded bg-slate-200" />
                </div>
              </div>
            ))}
          </div>
        ) : displayedListings.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 mb-4">
              <Inbox size={32} className="text-slate-400" />
            </div>
            <h3 className="text-lg font-bold text-slate-700 mb-1">لا توجد نتائج مطابقة في {DEFAULT_CITY}</h3>
            <p className="text-sm text-slate-400">جرّب تعديل الفلاتر أو البحث بتخصص أو حي آخر</p>
            {activeFilters > 0 && (
              <button type="button" onClick={clearFilters} className="btn-ghost mt-4 !bg-slate-100">
                مسح الفلاتر
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {displayedListings.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}