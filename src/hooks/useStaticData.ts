import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { getCached, setCached } from '@/lib/cache';
import { DEFAULT_CITY } from '@/types';
import type { Category, City, ServiceCatalogItem } from '@/types';

interface StaticCache {
  categories: Category[];
  cities: City[];
  services: ServiceCatalogItem[];
  loaded: boolean;
}

const STATIC_CACHE_KEY = 'static_data_v1';
const STATIC_CACHE_TTL_MS = 1000 * 60 * 30; // 30 دقيقة

const DEFAULT_SANAA_CITY: City = {
  id: 'sanaa',
  name: DEFAULT_CITY,
  sort_order: 1,
} as City;

function getInitialCache(): StaticCache {
  const cached = getCached<StaticCache>(STATIC_CACHE_KEY);
  if (cached && cached.loaded && cached.categories.length > 0) {
    return {
      categories: cached.categories,
      cities: cached.cities?.length > 0 ? cached.cities : [DEFAULT_SANAA_CITY],
      services: cached.services || [],
      loaded: true,
    };
  }

  return {
    categories: [],
    cities: [DEFAULT_SANAA_CITY],
    services: [],
    loaded: false,
  };
}

let memoryCache: StaticCache = getInitialCache();

let inflightPromise: Promise<StaticCache> | null = null;
let realtimeInitialized = false;
const listeners = new Set<(data: StaticCache) => void>();

function notifyListeners() {
  listeners.forEach((fn) => fn({ ...memoryCache }));
}

async function fetchStaticData(force = false): Promise<StaticCache> {
  if (memoryCache.loaded && !force) {
    return memoryCache;
  }

  if (inflightPromise && !force) {
    return inflightPromise;
  }

  inflightPromise = (async () => {
    try {
      const [catRes, cityRes, svcRes] = await Promise.all([
        supabase.from('categories').select('*').order('sort_order'),
        supabase.from('cities').select('*').eq('name', DEFAULT_CITY).order('sort_order'),
        supabase.from('services_catalog').select('*').order('sort_order'),
      ]);

      const fetchedCities = (cityRes.data as City[]) || [];

      memoryCache = {
        categories: (catRes.data as Category[]) || memoryCache.categories,
        cities: fetchedCities.length > 0 ? fetchedCities : [DEFAULT_SANAA_CITY],
        services: (svcRes.data as ServiceCatalogItem[]) || memoryCache.services,
        loaded: true,
      };

      // حفظ البيانات في localStorage لتسريع الفتح عند تحديث الصفحة
      setCached(STATIC_CACHE_KEY, memoryCache, STATIC_CACHE_TTL_MS);

      notifyListeners();
      return memoryCache;
    } finally {
      inflightPromise = null;
    }
  })();

  return inflightPromise;
}

function initStaticRealtime() {
  if (realtimeInitialized) return;
  realtimeInitialized = true;

  supabase
    .channel('realtime-static-data')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, () => {
      fetchStaticData(true);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'cities' }, () => {
      fetchStaticData(true);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'services_catalog' }, () => {
      fetchStaticData(true);
    })
    .subscribe();
}

export function useStaticData() {
  const [data, setData] = useState<StaticCache>(() => ({ ...memoryCache }));
  const [loading, setLoading] = useState(!memoryCache.loaded);

  useEffect(() => {
    initStaticRealtime();

    const handleUpdate = (next: StaticCache) => {
      setData(next);
      setLoading(false);
    };

    listeners.add(handleUpdate);

    if (!memoryCache.loaded) {
      fetchStaticData(false).then(handleUpdate);
    } else {
      setLoading(false);
    }

    return () => {
      listeners.delete(handleUpdate);
    };
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    const next = await fetchStaticData(true);
    setData(next);
    setLoading(false);
  }, []);

  return {
    categories: data.categories,
    cities: data.cities,
    services: data.services,
    loading,
    reload,
  };
}