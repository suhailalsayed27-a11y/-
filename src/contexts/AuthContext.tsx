import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { subscribeToPushNotifications } from '@/lib/pushNotifications';
import { DEFAULT_CITY } from '@/types';
import type { Profile } from '@/types';

interface AuthContextValue {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string, fullName: string, accountType: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

type ExtendedProfile = Profile & {
  is_disabled?: boolean;
  is_suspended?: boolean;
  status?: string | null;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const CACHED_PROFILE_KEY = 'mahara_cached_profile_v1';

function readCachedProfile(): Profile | null {
  try {
    const raw = localStorage.getItem(CACHED_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ExtendedProfile;
    if (!parsed || !parsed.id || isAccountBlocked(parsed)) {
      localStorage.removeItem(CACHED_PROFILE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedProfile(prof: Profile | null) {
  try {
    if (!prof) {
      localStorage.removeItem(CACHED_PROFILE_KEY);
      return;
    }
    const safeCopy = { ...prof };
    if (safeCopy.avatar_url && safeCopy.avatar_url.startsWith('data:')) {
      safeCopy.avatar_url = null;
    }
    localStorage.setItem(CACHED_PROFILE_KEY, JSON.stringify(safeCopy));
  } catch {
    // تجاهل امتلاء التخزين المحلي
  }
}

function clearPendingSignupStorage() {
  localStorage.removeItem('pending_account_type');
  localStorage.removeItem('pending_city');
  localStorage.removeItem('pending_business_name');
  localStorage.removeItem('pending_business_type');
}

function clearStaleSupabaseTokens() {
  try {
    Object.keys(localStorage).forEach((key) => {
      if (key.startsWith('sb-') && key.endsWith('-auth-token')) {
        localStorage.removeItem(key);
      }
    });
  } catch {
    // تجاهل أخطاء الوصول للتخزين
  }
}

function isAccountBlocked(prof: ExtendedProfile | null | undefined): boolean {
  if (!prof || prof.is_admin) return false;
  return Boolean(
    prof.is_disabled ||
    prof.is_suspended ||
    prof.status === 'suspended' ||
    prof.status === 'banned' ||
    prof.status === 'disabled'
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(() => readCachedProfile());
  const [loading, setLoading] = useState(true);

  const loadingUserIdRef = useRef<string | null>(null);
  const loadedUserIdRef = useRef<string | null>(null);
  const pushSubscribedForRef = useRef<string | null>(null);

  const applyProfile = (nextProfile: Profile | null) => {
    setProfile(nextProfile);
    writeCachedProfile(nextProfile);
  };

  useEffect(() => {
    let mounted = true;

    supabase.auth
      .getSession()
      .then(async ({ data, error }) => {
        if (!mounted) return;

        // إذا كانت الجلسة منتهية أو تالفة (Refresh Token Invalid)، نظفها بصمت لمنع أخطاء 400 المتكررة
        if (error) {
          clearStaleSupabaseTokens();
          await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
          setSession(null);
          applyProfile(null);
          setLoading(false);
          return;
        }

        setSession(data.session);

        if (data.session) {
          const cached = readCachedProfile();
          const matchesUser =
            cached &&
            (cached.auth_user_id === data.session.user.id || cached.id === data.session.user.id);

          if (matchesUser) {
            setProfile(cached);
            setLoading(false);
          } else if (cached) {
            applyProfile(null);
          }

          loadProfile(data.session.user);
        } else {
          applyProfile(null);
          setLoading(false);
        }
      })
      .catch(() => {
        if (mounted) {
          clearStaleSupabaseTokens();
          applyProfile(null);
          setLoading(false);
        }
      });

    const { data: authListener } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (!mounted) return;
      setSession(newSession);

      if (newSession) {
        if (event === 'INITIAL_SESSION' && loadedUserIdRef.current === newSession.user.id) {
          setLoading(false);
          return;
        }
        loadProfile(newSession.user, event === 'USER_UPDATED');
      } else {
        if (event === 'SIGNED_OUT') {
          clearStaleSupabaseTokens();
        }
        loadingUserIdRef.current = null;
        loadedUserIdRef.current = null;
        pushSubscribedForRef.current = null;
        applyProfile(null);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const profileId = profile?.id;
    if (!profileId) return;

    const channel = supabase
      .channel(`realtime-profile-${profileId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${profileId}`,
        },
        async (payload) => {
          const updated = payload.new as ExtendedProfile;
          if (isAccountBlocked(updated)) {
            await supabase.auth.signOut();
            setSession(null);
            applyProfile(null);
            return;
          }
          applyProfile(updated);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile?.id]);

  async function loadProfile(user: User, force = false) {
    if (!force && (loadingUserIdRef.current === user.id || loadedUserIdRef.current === user.id)) {
      setLoading(false);
      return;
    }
    loadingUserIdRef.current = user.id;

    try {
      const rawPendingType = localStorage.getItem('pending_account_type');
      const validPendingType =
        rawPendingType === 'business' || rawPendingType === 'individual' ? rawPendingType : null;
      const pendingCity = localStorage.getItem('pending_city') || DEFAULT_CITY;
      const pendingBusinessName = localStorage.getItem('pending_business_name');
      const pendingBusinessType = localStorage.getItem('pending_business_type');

      const { data, error: fetchError } = await supabase
        .from('profiles')
        .select('*')
        .or(`auth_user_id.eq.${user.id},id.eq.${user.id}`)
        .maybeSingle();

      if (fetchError) {
        console.error('Error fetching profile:', fetchError.message);
      }

      if (data) {
        const typedProfile = data as ExtendedProfile;

        if (isAccountBlocked(typedProfile)) {
          await supabase.auth.signOut();
          setSession(null);
          applyProfile(null);
          return;
        }

        const needsTypeUpdate = Boolean(validPendingType && typedProfile.account_type !== validPendingType);
        const needsCityUpdate = typedProfile.city !== DEFAULT_CITY;
        const needsBusinessUpdate = Boolean(
          (validPendingType === 'business' || typedProfile.account_type === 'business') &&
            (pendingBusinessName || pendingBusinessType)
        );

        let activeProfile: Profile = typedProfile;

        if (needsTypeUpdate || needsCityUpdate || needsBusinessUpdate) {
          const updates: Record<string, unknown> = {};
          if (needsTypeUpdate) updates.account_type = validPendingType;
          if (needsCityUpdate) updates.city = DEFAULT_CITY;
          if (pendingBusinessName) updates.business_name = pendingBusinessName;
          if (pendingBusinessType) updates.business_type = pendingBusinessType;

          const { data: updated } = await supabase
            .from('profiles')
            .update(updates)
            .eq('id', typedProfile.id)
            .select('*')
            .maybeSingle();

          if (updated) {
            activeProfile = updated as Profile;
          }
        }

        clearPendingSignupStorage();
        loadedUserIdRef.current = user.id;
        applyProfile(activeProfile);

        if (pushSubscribedForRef.current !== activeProfile.id) {
          pushSubscribedForRef.current = activeProfile.id;
          subscribeToPushNotifications(activeProfile.id).catch(console.error);
        }
        return;
      }

      const rawType = validPendingType || user.user_metadata?.account_type || 'individual';
      const resolvedAccountType = rawType === 'business' ? 'business' : 'individual';
      const resolvedName =
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.email?.split('@')[0] ||
        'مستخدم مِهرة';

      const { data: created, error: upsertError } = await supabase
        .from('profiles')
        .upsert(
          {
            auth_user_id: user.id,
            full_name: resolvedName,
            email: user.email,
            city: pendingCity || DEFAULT_CITY,
            account_type: resolvedAccountType,
            ...(resolvedAccountType === 'business' && pendingBusinessName
              ? { business_name: pendingBusinessName }
              : {}),
            ...(resolvedAccountType === 'business' && pendingBusinessType
              ? { business_type: pendingBusinessType }
              : {}),
            ...(user.user_metadata?.avatar_url ? { avatar_url: user.user_metadata.avatar_url } : {}),
          },
          { onConflict: 'auth_user_id' }
        )
        .select('*')
        .maybeSingle();

      if (upsertError) {
        console.error('Error upserting profile:', upsertError.message);
      }

      clearPendingSignupStorage();
      const finalProfile = (created as Profile) || null;
      loadedUserIdRef.current = user.id;
      applyProfile(finalProfile);

      if (finalProfile && pushSubscribedForRef.current !== finalProfile.id) {
        pushSubscribedForRef.current = finalProfile.id;
        subscribeToPushNotifications(finalProfile.id).catch(console.error);
      }
    } catch (err) {
      console.error('Unexpected error in loadProfile:', err);
    } finally {
      loadingUserIdRef.current = null;
      setLoading(false);
    }
  }

  async function refreshProfile() {
    if (session) {
      await loadProfile(session.user, true);
    }
  }

  async function signIn(email: string, password: string) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };

    if (data.user) {
      const { data: prof } = await supabase
        .from('profiles')
        .select('*')
        .or(`auth_user_id.eq.${data.user.id},id.eq.${data.user.id}`)
        .maybeSingle();

      if (isAccountBlocked(prof as ExtendedProfile | null)) {
        await supabase.auth.signOut();
        applyProfile(null);
        return { error: 'تم تعطيل هذا الحساب من قبل الإدارة. يرجى التواصل مع الدعم.' };
      }

      if (prof) {
        applyProfile(prof as Profile);
      }
    }

    return { error: null };
  }

  async function signUp(email: string, password: string, fullName: string, accountType: string) {
    const safeType = accountType === 'business' ? 'business' : 'individual';
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName, account_type: safeType, city: DEFAULT_CITY },
      },
    });
    return { error: error?.message || null };
  }

  async function signOut() {
    try {
      await supabase.auth.signOut();
    } finally {
      clearStaleSupabaseTokens();
      loadingUserIdRef.current = null;
      loadedUserIdRef.current = null;
      pushSubscribedForRef.current = null;
      setSession(null);
      applyProfile(null);
    }
  }

  return (
    <AuthContext.Provider value={{ session, profile, loading, signIn, signUp, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}