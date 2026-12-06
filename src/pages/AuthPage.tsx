import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Mail, Lock, User as UserIcon, Eye, EyeOff, ArrowLeft,
  AlertCircle, KeyRound, Building2, UserCheck, CheckCircle2, MapPin
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { DEFAULT_CITY } from '@/types';
import Logo from '@/components/Logo';

const BUSINESS_TYPES = [
  'مطعم',
  'كافيه / مقهى',
  'مخبز / حلويات',
  'فندق / ضيافة',
  'مطبخ سحابي / تموين',
  'أخرى',
];

export default function AuthPage({ mode }: { mode: 'signin' | 'signup' | 'forgot' }) {
  const { signIn, signUp, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [accountType, setAccountType] = useState<'individual' | 'business' | null>(null);

  // حقول حساب المنشأة (مطعم / كافيه)
  const [businessName, setBusinessName] = useState('');
  const [businessType, setBusinessType] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);

  const persistPendingAccountData = (
    type: 'individual' | 'business',
    bName: string,
    bType: string
  ) => {
    localStorage.setItem('pending_account_type', type);
    localStorage.setItem('pending_city', DEFAULT_CITY);
    if (type === 'business') {
      localStorage.setItem('pending_business_name', bName.trim());
      localStorage.setItem('pending_business_type', bType);
    } else {
      localStorage.removeItem('pending_business_name');
      localStorage.removeItem('pending_business_type');
    }
  };

  const clearPendingAccountData = () => {
    localStorage.removeItem('pending_account_type');
    localStorage.removeItem('pending_city');
    localStorage.removeItem('pending_business_name');
    localStorage.removeItem('pending_business_type');
  };

  const handleGoogleAuth = async () => {
    setError(null);
    setInfoMessage(null);

    if (mode === 'signup') {
      if (!accountType) {
        setError('الرجاء اختيار نوع الحساب (باحث عن شفت أو مطعم / كافيه) أولاً قبل المتابعة باستخدام Google');
        return;
      }
      if (accountType === 'business' && (!businessName.trim() || !businessType)) {
        setError('يرجى إدخال اسم المطعم / الكافيه ونوع النشاط قبل المتابعة باستخدام Google');
        return;
      }
    }

    setGoogleLoading(true);

    if (accountType) {
      persistPendingAccountData(accountType, businessName, businessType);
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/`,
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account',
        },
      },
    });

    if (error) {
      setError('حدث خطأ أثناء الاتصال بحساب Google، يرجى المحاولة مرة أخرى');
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setLoading(true);

    if (mode === 'signin') {
      const { error } = await signIn(email.trim(), password);
      if (error) {
        setError(
          error === 'Invalid login credentials'
            ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة'
            : error
        );
        setLoading(false);
      } else {
        const from = (location.state as { from?: string })?.from || '/';
        navigate(from, { replace: true });
      }
    } else if (mode === 'signup') {
      if (!accountType) {
        setError('الرجاء اختيار نوع الحساب لإكمال التسجيل');
        setLoading(false);
        return;
      }
      if (accountType === 'business' && (!businessName.trim() || !businessType)) {
        setError('يرجى إدخال اسم المطعم أو الكافيه واختيار نوع النشاط');
        setLoading(false);
        return;
      }
      if (password.length < 6) {
        setError('كلمة المرور يجب أن تكون 6 أحرف على الأقل');
        setLoading(false);
        return;
      }

      // حفظ بيانات الحساب مؤقتاً لضمان تطبيقها سواء تم تفعيل الجلسة فوراً أو بعد تأكيد البريد
      persistPendingAccountData(accountType, businessName, businessType);

      const { error } = await signUp(email.trim(), password, fullName.trim(), accountType);
      if (error) {
        setError(error === 'User already registered' ? 'هذا البريد مسجل بالفعل' : error);
        setLoading(false);
      } else {
        const { data: sessionData } = await supabase.auth.getSession();
        if (sessionData.session) {
          const profileUpdates: Record<string, unknown> = {
            account_type: accountType,
            city: DEFAULT_CITY,
          };

          if (accountType === 'business') {
            profileUpdates.business_name = businessName.trim();
            profileUpdates.business_type = businessType;
          }

          await supabase
            .from('profiles')
            .update(profileUpdates)
            .eq('auth_user_id', sessionData.session.user.id);

          clearPendingAccountData();
          await refreshProfile();
          navigate('/profile', { replace: true });
        } else {
          setLoading(false);
          setInfoMessage(
            'تم إنشاء الحساب بنجاح! يرجى التحقق من بريدك الإلكتروني لتفعيل الحساب ثم تسجيل الدخول.'
          );
        }
      }
    } else if (mode === 'forgot') {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/signin`,
      });
      if (error) {
        setError('تعذر إرسال رابط الاستعادة، تأكد من صحة البريد الإلكتروني وحاول مرة أخرى');
      } else {
        setForgotSent(true);
      }
      setLoading(false);
    }
  };

  const titles = {
    signin: { title: 'تسجيل الدخول', subtitle: 'أهلاً بعودتك إلى مِهرة! سجل دخولك للمتابعة' },
    signup: { title: 'إنشاء حساب', subtitle: `انضم إلى مِهرة • منصة الشفتات في ${DEFAULT_CITY}` },
    forgot: { title: 'نسيت كلمة المرور', subtitle: 'أدخل بريدك لاستعادة كلمة المرور' },
  };

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-slate-50 to-primary-50/30">
      {/* Top bar */}
      <div className="flex items-center justify-between p-4">
        <Link to="/" className="flex items-center gap-1 text-sm font-bold text-slate-500 hover:text-primary-600">
          <ArrowLeft size={18} className="rotate-180" />
          الرئيسية
        </Link>
        <Logo size="sm" />
      </div>

      <div className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md">
          {/* Logo + Title */}
          <div className="text-center mb-8">
            <Logo size="lg" showText={false} className="justify-center mb-4" />
            <h1 className="text-2xl font-black text-slate-800">{titles[mode].title}</h1>
            <p className="text-slate-500 mt-1">{titles[mode].subtitle}</p>
          </div>

          {mode === 'forgot' && forgotSent ? (
            <div className="card p-8 text-center">
              <div className="flex h-16 w-16 mx-auto items-center justify-center rounded-full bg-success-100 mb-4">
                <Mail size={32} className="text-success-600" />
              </div>
              <h3 className="text-lg font-bold text-slate-800 mb-2">تم إرسال الرابط</h3>
              <p className="text-sm text-slate-500 mb-6">تحقق من بريدك الإلكتروني لإعادة تعيين كلمة المرور</p>
              <Link to="/auth/signin" className="btn-primary w-full">
                العودة لتسجيل الدخول
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="card p-6 space-y-4">
              {mode === 'signup' && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <label className="block text-sm font-bold text-slate-700">
                      نوع الحساب <span className="text-red-500">*</span>
                    </label>
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2.5 py-0.5 text-xs font-bold text-primary-700">
                      <MapPin size={12} />
                      {DEFAULT_CITY}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3">
                    {/* بطاقة حساب فرد / باحث عن شفت */}
                    <button
                      type="button"
                      onClick={() => setAccountType('individual')}
                      className={`flex items-start gap-3 rounded-xl border-2 p-3.5 transition-all text-right ${
                        accountType === 'individual'
                          ? 'border-primary-500 bg-primary-50'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div
                        className={`p-2.5 rounded-xl shrink-0 transition-colors ${
                          accountType === 'individual'
                            ? 'bg-primary-100 text-primary-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        <UserCheck size={22} />
                      </div>
                      <div>
                        <span
                          className={`block text-sm font-black mb-1 ${
                            accountType === 'individual' ? 'text-primary-800' : 'text-slate-800'
                          }`}
                        >
                          باحث عن شفت / كادر ضيافة
                        </span>
                        <span className="block text-xs text-slate-500 leading-relaxed">
                          للتقديم على الشفتات والأعمال الجزئية في مطاعم وكافيهات {DEFAULT_CITY} (باريستا، كاشير، طباخ، نادل) وعرض خبرتك.
                        </span>
                      </div>
                    </button>

                    {/* بطاقة حساب منشأة (مطعم / كافيه) */}
                    <button
                      type="button"
                      onClick={() => setAccountType('business')}
                      className={`flex items-start gap-3 rounded-xl border-2 p-3.5 transition-all text-right ${
                        accountType === 'business'
                          ? 'border-primary-500 bg-primary-50'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div
                        className={`p-2.5 rounded-xl shrink-0 transition-colors ${
                          accountType === 'business'
                            ? 'bg-primary-100 text-primary-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        <Building2 size={22} />
                      </div>
                      <div>
                        <span
                          className={`block text-sm font-black mb-1 ${
                            accountType === 'business' ? 'text-primary-800' : 'text-slate-800'
                          }`}
                        >
                          مطعم / كافيه / منشأة
                        </span>
                        <span className="block text-xs text-slate-500 leading-relaxed">
                          لنشر طلبات الشفتات والدوام الجزئي في {DEFAULT_CITY} واستقطاب الكوادر الجاهزة للعمل فوراً.
                        </span>
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {/* حقول إضافية عند اختيار حساب مطعم / كافيه */}
              {mode === 'signup' && accountType === 'business' && (
                <div className="rounded-xl bg-slate-50 p-3.5 space-y-3 border border-slate-200/80">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      اسم المطعم أو الكافيه <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Building2 size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        required
                        placeholder="مثال: كافيه أرابيكا، مطعم البيت اليمني..."
                        className="input-field !pr-10 !bg-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      نوع النشاط <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={businessType}
                      onChange={(e) => setBusinessType(e.target.value)}
                      required
                      className="input-field !bg-white"
                    >
                      <option value="">اختر نوع المنشأة</option>
                      {BUSINESS_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {mode === 'signup' && (
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">
                    {accountType === 'business' ? 'اسم المسؤول / المدير' : 'الاسم الكامل'}
                  </label>
                  <div className="relative">
                    <UserIcon size={18} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                      placeholder={accountType === 'business' ? 'أدخل اسم مسؤول التواصل' : 'أدخل اسمك الكامل'}
                      className="input-field !pr-11"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">البريد الإلكتروني</label>
                <div className="relative">
                  <Mail size={18} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="example@email.com"
                    className="input-field !pr-11"
                    dir="ltr"
                  />
                </div>
              </div>

              {mode !== 'forgot' && (
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">كلمة المرور</label>
                  <div className="relative">
                    <Lock size={18} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      placeholder="••••••••"
                      className="input-field !pr-11 !pl-11"
                      dir="ltr"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div className="flex items-center gap-2 rounded-xl bg-error-50 px-4 py-3 text-sm text-error-700">
                  <AlertCircle size={18} className="shrink-0" />
                  {error}
                </div>
              )}

              {infoMessage && (
                <div className="flex items-center gap-2 rounded-xl bg-success-50 px-4 py-3 text-sm text-success-700">
                  <CheckCircle2 size={18} className="shrink-0" />
                  {infoMessage}
                </div>
              )}

              {mode === 'signin' && (
                <div className="flex justify-end">
                  <Link to="/auth/forgot" className="text-sm font-bold text-primary-600 hover:text-primary-700 flex items-center gap-1">
                    <KeyRound size={14} />
                    نسيت كلمة المرور؟
                  </Link>
                </div>
              )}

              <button type="submit" disabled={loading || googleLoading} className="btn-primary w-full !h-14">
                {loading ? 'جاري...' : titles[mode].title}
              </button>

              {mode !== 'forgot' && (
                <>
                  <div className="relative my-4">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-slate-200" />
                    </div>
                    <div className="relative flex justify-center text-xs">
                      <span className="bg-white px-3 font-bold text-slate-400">أو</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleGoogleAuth}
                    disabled={loading || googleLoading}
                    className="w-full h-14 flex items-center justify-center gap-3 rounded-xl border-2 border-slate-200 bg-white px-4 font-bold text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-all disabled:opacity-60"
                  >
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                      />
                    </svg>
                    <span>
                      {googleLoading
                        ? 'جاري التحويل إلى Google...'
                        : mode === 'signin'
                        ? 'المتابعة باستخدام Google'
                        : 'التسجيل باستخدام Google'}
                    </span>
                  </button>
                </>
              )}
            </form>
          )}

          {/* Switch links */}
          {mode !== 'forgot' && (
            <p className="text-center text-sm text-slate-500 mt-6">
              {mode === 'signin' ? (
                <>ليس لديك حساب؟ <Link to="/auth/signup" className="font-bold text-primary-600 hover:text-primary-700">إنشاء حساب</Link></>
              ) : (
                <>لديك حساب؟ <Link to="/auth/signin" className="font-bold text-primary-600 hover:text-primary-700">تسجيل الدخول</Link></>
              )}
            </p>
          )}
          {mode === 'forgot' && !forgotSent && (
            <p className="text-center text-sm text-slate-500 mt-6">
              <Link to="/auth/signin" className="font-bold text-primary-600 hover:text-primary-700">العودة لتسجيل الدخول</Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}