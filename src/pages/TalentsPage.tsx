import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Users, Search, MapPin, ShieldCheck, MessageSquare,
  Briefcase, Loader2, Clock, UserCheck, AlertCircle
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useStaticData } from '@/hooks/useStaticData';
import { useAuth } from '@/contexts/AuthContext';

interface TalentProfile {
  id: string;
  full_name: string | null;
  city?: string | null;
  district?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
  skills?: string[] | null;
  desired_roles?: string[] | null;
  experience_years?: number | null;
  is_available_now?: boolean;
  is_verified?: boolean;
}

export default function TalentsPage() {
  const navigate = useNavigate();
  const { cities } = useStaticData();
  const { profile } = useAuth();
  const [talents, setTalents] = useState<TalentProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  const fetchTalents = useCallback(async () => {
    setLoading(true);
    setFetchError(null);

    const { data, error } = await supabase
      .from('public_profiles')
      .select('id, full_name, city, district, bio, avatar_url, skills, desired_roles, experience_years, is_available_now, is_verified')
      .in('account_type', ['individual', 'provider'])
      .order('is_verified', { ascending: false });

    if (error) {
      setFetchError('تعذر تحميل دليل الكفاءات حالياً، يرجى المحاولة مرة أخرى.');
      setTalents([]);
    } else {
      setTalents((data as TalentProfile[]) || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchTalents();
  }, [fetchTalents]);

  const handleDirectContact = (targetId: string) => {
    if (!profile) {
      navigate('/auth/signin', { state: { from: '/talents' } });
      return;
    }
    if (profile.id === targetId) {
      navigate('/profile');
      return;
    }
    navigate(`/messages?to=${targetId}`);
  };

  const filteredTalents = talents.filter((t) => {
    const matchesCity = !selectedCity || t.city === selectedCity;
    const matchesAvail = !onlyAvailable || t.is_available_now !== false;
    const q = searchQuery.trim().toLowerCase();
    const displayName = (t.full_name || '').toLowerCase();
    const skillsText = [...(t.skills || []), ...(t.desired_roles || [])].join(' ').toLowerCase();
    const matchesQuery =
      !q ||
      displayName.includes(q) ||
      (t.bio || '').toLowerCase().includes(q) ||
      skillsText.includes(q);
    return matchesCity && matchesAvail && matchesQuery;
  });

  return (
    <div className="min-h-screen bg-slate-50 pb-24 md:pb-12">
      <div className="mx-auto max-w-5xl px-4 py-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-black text-slate-900">دليل الكفاءات والأفراد</h1>
            <p className="text-sm text-slate-500 mt-1">
              ابحث عن أصحاب المهارات والباحثين عن عمل وتواصل معهم مباشرة
            </p>
          </div>
          <Link to="/jobs" className="btn-primary !px-4 !py-2.5 !text-sm self-start">
            سوق فرص العمل
          </Link>
        </div>

        <div className="rounded-2xl bg-white p-4 border border-slate-200/80 shadow-sm mb-6 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative sm:col-span-2">
              <Search size={18} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث بالمهارة أو الوظيفة: باريستا، مصمم، كاشير، مبرمج..."
                className="input-field !pr-11"
              />
            </div>

            <select
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              className="input-field"
            >
              <option value="">جميع المدن</option>
              {cities.map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyAvailable}
              onChange={(e) => setOnlyAvailable(e.target.checked)}
              className="rounded text-primary-600"
            />
            إظهار المتاحين للعمل الفوري فقط
          </label>
        </div>

        {fetchError && (
          <div className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-error-200 bg-error-50 p-4 text-xs font-bold text-error-700">
            <div className="flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0" />
              <span>{fetchError}</span>
            </div>
            <button type="button" onClick={fetchTalents} className="underline">
              إعادة المحاولة
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 size={32} className="animate-spin text-primary-600" />
          </div>
        ) : filteredTalents.length === 0 ? (
          <div className="rounded-2xl bg-white p-12 text-center border border-slate-200/80">
            <Users size={40} className="mx-auto text-slate-300 mb-3" />
            <p className="text-slate-500 font-bold">لا توجد نتائج مطابقة لبحثك</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTalents.map((person) => {
              const displayName = person.full_name?.trim() || 'مستخدم مَهَرَة';
              const isSelf = profile?.id === person.id;
              const combinedTags = [
                ...(person.skills || []),
                ...(person.desired_roles || []).filter((r) => !(person.skills || []).includes(r)),
              ];

              return (
                <div key={person.id} className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-3 mb-3">
                      <div className="relative shrink-0">
                        {person.avatar_url ? (
                          <img
                            src={person.avatar_url}
                            alt={displayName}
                            className="h-14 w-14 rounded-2xl object-cover bg-slate-100"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                              e.currentTarget.nextElementSibling?.classList.remove('hidden');
                            }}
                          />
                        ) : null}
                        <div className={`flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-100 text-lg font-black text-primary-700 ${person.avatar_url ? 'hidden' : ''}`}>
                          {displayName.charAt(0)}
                        </div>
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <h3 className="font-black text-slate-800 truncate">{displayName}</h3>
                          {person.is_verified && (
                            <ShieldCheck size={15} className="text-blue-600 shrink-0" />
                          )}
                        </div>
                        {person.city && (
                          <p className="flex items-center gap-1 text-xs text-slate-500 mt-0.5">
                            <MapPin size={12} className="text-primary-500 shrink-0" />
                            <span className="truncate">
                              {person.city}{person.district ? ` - ${person.district}` : ''}
                            </span>
                          </p>
                        )}
                      </div>
                    </div>

                    {person.bio && (
                      <p className="text-xs text-slate-600 line-clamp-2 mb-3 leading-relaxed">
                        {person.bio}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-1.5 mb-3">
                      {person.is_available_now !== false && (
                        <span className="badge bg-emerald-50 text-emerald-700 text-[11px]">
                          <Clock size={11} className="ml-1 inline" />
                          متاح للعمل
                        </span>
                      )}
                      {(person.experience_years ?? 0) > 0 && (
                        <span className="badge bg-slate-100 text-slate-700 text-[11px]">
                          <Briefcase size={11} className="ml-1 inline" />
                          خبرة {person.experience_years} سنوات
                        </span>
                      )}
                      {combinedTags.slice(0, 3).map((tag, idx) => (
                        <span key={idx} className="badge bg-primary-50 text-primary-700 text-[11px]">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  {isSelf ? (
                    <Link
                      to="/profile"
                      className="btn-ghost w-full !bg-slate-100 !text-slate-700 !py-2 !text-xs mt-2 font-bold"
                    >
                      <UserCheck size={14} />
                      ملفك الشخصي
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleDirectContact(person.id)}
                      className="btn-primary w-full !py-2 !text-xs mt-2"
                    >
                      <MessageSquare size={14} />
                      تواصل مباشر
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}