type CacheEntry<T> = {
  data: T;
  expiresAt: number;
};

const DEFAULT_TTL_MS = 1000 * 60 * 10; // 10 دقائق

export function getCached<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(`mihra_cache:${key}`);
    if (!raw) return null;
    const entry = JSON.parse(raw) as CacheEntry<T>;
    if (Date.now() > entry.expiresAt) {
      localStorage.removeItem(`mihra_cache:${key}`);
      return null;
    }
    return entry.data;
  } catch {
    return null;
  }
}

export function setCached<T>(key: string, data: T, ttlMs = DEFAULT_TTL_MS): void {
  try {
    const entry: CacheEntry<T> = {
      data,
      expiresAt: Date.now() + ttlMs,
    };
    localStorage.setItem(`mihra_cache:${key}`, JSON.stringify(entry));
  } catch {
    // تجاهل امتلاء الذاكرة المؤقتة
  }
}

export function clearCached(key: string): void {
  try {
    localStorage.removeItem(`mihra_cache:${key}`);
  } catch {
    // لا شيء
  }
}