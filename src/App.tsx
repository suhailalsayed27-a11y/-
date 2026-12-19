import { useState, useEffect, lazy, Suspense } from 'react';
import { Routes, Route, Navigate, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  User, LogIn, Shield, Loader2, MessageSquare, Plus,
  BellRing, ShoppingCart, MessageCircle, Megaphone, X, ArrowLeft,
  Mail, ExternalLink
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useNotifications } from '@/hooks/useNotifications';
import Logo from '@/components/Logo';
import NotificationBell from '@/components/NotificationBell';
import HomePage from '@/pages/HomePage';

// تحميل كسول للصفحات لتقليل حجم الحزمة الأولية وتسريع فتح التطبيق على الجوال
const ServicesPage = lazy(() => import('@/pages/ServicesPage'));
const ListingDetailPage = lazy(() => import('@/pages/ListingDetailPage'));
const AddSkillPage = lazy(() => import('@/pages/AddSkillPage'));
const CreateChoicePage = lazy(() => import('@/pages/CreateChoicePage'));
const JobsPage = lazy(() => import('@/pages/JobsPage'));
const PostJobPage = lazy(() => import('@/pages/PostJobPage'));
const TalentsPage = lazy(() => import('@/pages/TalentsPage'));
const OrdersPage = lazy(() => import('@/pages/OrdersPage'));
const OrderDetailPage = lazy(() => import('@/pages/OrderDetailPage'));
const JobOrderDetailPage = lazy(() => import('@/pages/JobOrderDetailPage'));
const MessagesPage = lazy(() => import('@/pages/MessagesPage'));
const NotificationsPage = lazy(() => import('@/pages/NotificationsPage'));
const WalletPage = lazy(() => import('@/pages/WalletPage'));
const ProfilePage = lazy(() => import('@/pages/ProfilePage'));
const AuthPage = lazy(() => import('@/pages/AuthPage'));
const AdminPage = lazy(() => import('@/pages/AdminPage'));
const VerificationRequiredPage = lazy(() => import('@/pages/VerificationRequiredPage'));
const VerifyIdentityPage = lazy(() => import('@/pages/VerifyIdentityPage'));
const PrivacyPolicyPage = lazy(() => import('@/pages/PrivacyPolicyPage'));
const TermsPage = lazy(() => import('@/pages/TermsPage'));

const SUPPORT_INFO = {
  whatsappNumber: '967781919119',
  email: 'Mihra.yemen@gmail.com',
  instagramHandle: '@Mihra_platfrom',
  instagramUrl: 'https://instagram.com/Mihra_platfrom',
};

function FullPageLoader() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <Loader2 className="w-8 h-8 text-[#312E81] animate-spin" />
    </div>
  );
}

function RequireAuth({ children }: { children: JSX.Element }) {
  const { profile, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (!profile) return <Navigate to="/auth" replace />;
  return children;
}

function RequireBusiness({ children }: { children: JSX.Element }) {
  const { profile, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (!profile) return <Navigate to="/auth" replace />;
  if ((profile.account_type as string) !== 'business') return <Navigate to="/jobs" replace />;
  return children;
}

function RequireAdmin({ children }: { children: JSX.Element }) {
  const { profile, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (!profile) return <Navigate to="/auth" replace />;
  if (!profile.is_admin) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  const { profile } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { latestNotification, clearLatestNotification, markAsRead } = useNotifications();
  const [comingSoonSocial, setComingSoonSocial] = useState<string | null>(null);

  useEffect(() => {
    if (!latestNotification) return;
    const timer = setTimeout(() => {
      clearLatestNotification();
    }, 6500);
    return () => clearTimeout(timer);
  }, [latestNotification, clearLatestNotification]);

  const handleOpenToastNotification = () => {
    if (!latestNotification) return;
    const targetLink = latestNotification.link;
    if (!latestNotification.is_read) {
      markAsRead(latestNotification.id);
    }
    clearLatestNotification();
    if (targetLink) {
      navigate(targetLink);
    } else {
      navigate('/notifications');
    }
  };

  const handleComingSoonSocial = (name: string) => {
    setComingSoonSocial(name);
    setTimeout(() => {
      setComingSoonSocial((prev) => (prev === name ? null : prev));
    }, 2500);
  };

  const isActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  const isHomePage = location.pathname === '/';

  const isBusiness = (profile?.account_type as string) === 'business';
  const quickCreatePath = !profile
    ? '/auth'
    : isBusiness
      ? '/post-job'
      : '/create';
  const quickCreateLabel = isBusiness ? 'نشر شفت جديد' : 'نشر خدمة أو إضافة خبرة';

  const isAdminOrAuth =
    location.pathname.startsWith('/admin') || location.pathname.startsWith('/auth');

  const isInsideChat =
    location.pathname === '/messages' && location.search.includes('conv=');

  const isAccountActive =
    isActive('/profile') || isActive('/orders') || isActive('/job-orders') || isActive('/wallet');

  const comingSoonSocials = [
    {
      id: 'facebook',
      name: 'فيسبوك',
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
          <path d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12c0 4.84 3.44 8.87 8 9.8V15H8v-3h2V9.5C10 7.57 11.57 6 13.5 6H16v3h-2c-.55 0-1 .45-1 1v2h3v3h-3v6.95c5.05-.5 9-4.76 9-9.95z" />
        </svg>
      ),
    },
    {
      id: 'youtube',
      name: 'يوتيوب',
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
        </svg>
      ),
    },
    {
      id: 'tiktok',
      name: 'تيك توك',
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
        </svg>
      ),
    },
    {
      id: 'x',
      name: 'اكس',
      icon: (
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      ),
    },
    {
      id: 'threads',
      name: 'ثريدز',
      icon: (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="2">
          <path d="M19 12a7 7 0 1 0-7 7c3.87 0 7-2.69 7-6v-1.5a2.5 2.5 0 0 1-5 0V12a2 2 0 1 1-4 0 2 2 0 0 1 4 0" />
        </svg>
      ),
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* بطاقة الإشعار الفوري المنبثق */}
      {profile && latestNotification && (
        <div
          dir="rtl"
          className="fixed top-18 inset-x-4 sm:inset-x-auto sm:left-5 sm:w-[390px] z-50 animate-in fade-in slide-in-from-top-3 duration-200"
        >
          <div
            onClick={handleOpenToastNotification}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') handleOpenToastNotification();
            }}
            className="group cursor-pointer rounded-2xl border border-[#312E81]/20 bg-white/95 backdrop-blur-md p-3.5 shadow-[0_14px_34px_rgba(49,46,129,0.18)] ring-1 ring-[#0D9488]/20 transition-all hover:shadow-[0_18px_40px_rgba(49,46,129,0.24)]"
          >
            <div className="flex items-start gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  latestNotification.type === 'order' || latestNotification.type === 'order_update'
                    ? 'bg-teal-50 text-[#0D9488]'
                    : latestNotification.type === 'admin_broadcast'
                      ? 'bg-amber-50 text-amber-600'
                      : 'bg-[#EEF2FF] text-[#312E81]'
                }`}
              >
                {latestNotification.type === 'order' || latestNotification.type === 'order_update' ? (
                  <ShoppingCart size={20} />
                ) : latestNotification.type === 'message' ? (
                  <MessageCircle size={20} />
                ) : latestNotification.type === 'admin_broadcast' ? (
                  <Megaphone size={20} />
                ) : (
                  <BellRing size={20} />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0D9488]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#0D9488] animate-ping" />
                    إشعار فوري جديد
                  </span>
                  <button
                    type="button"
                    aria-label="إغلاق الإشعار"
                    onClick={(e) => {
                      e.stopPropagation();
                      clearLatestNotification();
                    }}
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    <X size={14} />
                  </button>
                </div>

                <p className="mt-0.5 text-sm font-black text-slate-900 leading-snug line-clamp-1">
                  {latestNotification.title}
                </p>
                {latestNotification.body && (
                  <p className="mt-0.5 text-xs text-slate-600 leading-relaxed line-clamp-2">
                    {latestNotification.body}
                  </p>
                )}

                <div className="mt-2 flex items-center justify-end">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#312E81] group-hover:underline">
                    عرض التفاصيل
                    <ArrowLeft size={12} />
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* الشريط العلوي للكمبيوتر والجوال (يختفي على الجوال داخل المحادثة) */}
      <header
        className={`${
          isInsideChat ? 'hidden md:block' : ''
        } sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/85 shadow-[0_2px_16px_rgba(49,46,129,0.04)]`}
      >
        <div className="mx-auto max-w-6xl px-4 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2 shrink-0">
            <Logo />
          </Link>

          <nav className="hidden md:flex items-center gap-1.5">
            <Link
              to="/"
              className={`relative px-3.5 py-2 rounded-xl text-sm font-extrabold transition-all ${
                isActive('/')
                  ? 'bg-[#EEF2FF] text-[#312E81]'
                  : 'text-slate-600 hover:bg-slate-100/80 hover:text-[#312E81]'
              }`}
            >
              الرئيسية
              {isActive('/') && (
                <span className="absolute bottom-1 inset-x-4 h-0.5 rounded-full bg-[#0D9488]" />
              )}
            </Link>
            <Link
              to="/services"
              className={`relative px-3.5 py-2 rounded-xl text-sm font-extrabold transition-all ${
                isActive('/services')
                  ? 'bg-[#EEF2FF] text-[#312E81]'
                  : 'text-slate-600 hover:bg-slate-100/80 hover:text-[#312E81]'
              }`}
            >
              سوق الخدمات
              {isActive('/services') && (
                <span className="absolute bottom-1 inset-x-4 h-0.5 rounded-full bg-[#0D9488]" />
              )}
            </Link>
            <Link
              to="/jobs"
              className={`relative px-3.5 py-2 rounded-xl text-sm font-extrabold transition-all ${
                isActive('/jobs')
                  ? 'bg-[#EEF2FF] text-[#312E81]'
                  : 'text-slate-600 hover:bg-slate-100/80 hover:text-[#312E81]'
              }`}
            >
              فرص العمل
              {isActive('/jobs') && (
                <span className="absolute bottom-1 inset-x-4 h-0.5 rounded-full bg-[#0D9488]" />
              )}
            </Link>
            <Link
              to="/talents"
              className={`relative px-3.5 py-2 rounded-xl text-sm font-extrabold transition-all ${
                isActive('/talents')
                  ? 'bg-[#EEF2FF] text-[#312E81]'
                  : 'text-slate-600 hover:bg-slate-100/80 hover:text-[#312E81]'
              }`}
            >
              الموظفون المتاحون
              {isActive('/talents') && (
                <span className="absolute bottom-1 inset-x-4 h-0.5 rounded-full bg-[#0D9488]" />
              )}
            </Link>
            {profile && (
              <Link
                to="/orders"
                className={`relative px-3.5 py-2 rounded-xl text-sm font-extrabold transition-all ${
                  isActive('/orders') || isActive('/job-orders')
                    ? 'bg-[#EEF2FF] text-[#312E81]'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-[#312E81]'
                }`}
              >
                طلباتي
                {(isActive('/orders') || isActive('/job-orders')) && (
                  <span className="absolute bottom-1 inset-x-4 h-0.5 rounded-full bg-[#0D9488]" />
                )}
              </Link>
            )}
            {profile?.is_admin && (
              <Link
                to="/admin"
                className={`flex items-center gap-1 px-3.5 py-2 rounded-xl text-sm font-extrabold transition-all ${
                  isActive('/admin')
                    ? 'bg-teal-50 text-[#0D9488] ring-1 ring-[#0D9488]/30'
                    : 'text-[#0D9488] hover:bg-teal-50/70'
                }`}
              >
                <Shield size={15} />
                <span>الإدارة</span>
              </Link>
            )}
          </nav>

          <div className="flex items-center gap-2">
            {profile ? (
              <>
                {profile.is_admin && (
                  <Link
                    to="/admin"
                    title="لوحة الإدارة"
                    className={`md:hidden p-2 rounded-xl transition-colors ${
                      isActive('/admin')
                        ? 'bg-teal-50 text-[#0D9488]'
                        : 'text-[#0D9488] hover:bg-teal-50/70'
                    }`}
                  >
                    <Shield size={20} />
                  </Link>
                )}
                <Link
                  to="/messages"
                  aria-label="الرسائل"
                  className={`p-2 rounded-xl transition-colors ${
                    isActive('/messages')
                      ? 'bg-[#EEF2FF] text-[#312E81]'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-[#312E81]'
                  }`}
                >
                  <MessageSquare size={20} />
                </Link>
                <NotificationBell />
                <Link
                  to="/profile"
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs sm:text-sm font-extrabold transition-all ${
                    isAccountActive
                      ? 'border-[#312E81]/30 bg-[#EEF2FF] text-[#312E81]'
                      : 'border-indigo-100 bg-[#EEF2FF]/65 hover:bg-[#EEF2FF] text-[#312E81]'
                  }`}
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#312E81] text-white">
                    <User size={14} />
                  </span>
                  <span className="max-w-[100px] truncate">{profile.full_name}</span>
                </Link>
              </>
            ) : (
              <Link
                to="/auth"
                style={{
                  background: 'linear-gradient(270deg, #3730A3 0%, #0D9488 100%)',
                  color: '#FFFFFF',
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-extrabold !text-white shadow-[0_4px_14px_rgba(49,46,129,0.22)] hover:opacity-95 active:scale-95 transition-all"
              >
                <LogIn size={16} />
                <span>دخول / تسجيل</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className={`flex-1 ${isInsideChat ? 'pb-0' : 'pb-24 md:pb-0'}`}>
        <Suspense fallback={<FullPageLoader />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/services" element={<ServicesPage />} />
            <Route path="/listing/:id" element={<ListingDetailPage />} />
            <Route path="/listings/:id" element={<ListingDetailPage />} />
            <Route path="/jobs" element={<JobsPage />} />
            <Route path="/talents" element={<TalentsPage />} />

            {/* مسارات المصادقة المتوافقة */}
            <Route path="/auth" element={<AuthPage mode="signin" />} />
            <Route path="/auth/signin" element={<AuthPage mode="signin" />} />
            <Route path="/signup" element={<AuthPage mode="signup" />} />
            <Route path="/auth/signup" element={<AuthPage mode="signup" />} />
            <Route path="/auth/forgot" element={<AuthPage mode="forgot" />} />

            {/* مسارات محمية للمستخدمين المسجلين */}
            <Route path="/create" element={<RequireAuth><CreateChoicePage /></RequireAuth>} />
            <Route path="/add-skill" element={<RequireAuth><AddSkillPage /></RequireAuth>} />
            <Route path="/post-job" element={<RequireBusiness><PostJobPage /></RequireBusiness>} />
            <Route path="/orders" element={<RequireAuth><OrdersPage /></RequireAuth>} />
            <Route path="/orders/:id" element={<RequireAuth><OrderDetailPage /></RequireAuth>} />
            <Route path="/job-orders/:id" element={<RequireAuth><JobOrderDetailPage /></RequireAuth>} />
            <Route path="/messages" element={<RequireAuth><MessagesPage /></RequireAuth>} />
            <Route path="/notifications" element={<RequireAuth><NotificationsPage /></RequireAuth>} />
            <Route path="/wallet" element={<RequireAuth><WalletPage /></RequireAuth>} />
            <Route path="/profile" element={<RequireAuth><ProfilePage /></RequireAuth>} />

            {/* مسارات توثيق الهوية والصفحات القانونية */}
            <Route path="/verification-required" element={<RequireAuth><VerificationRequiredPage /></RequireAuth>} />
            <Route path="/verify-identity" element={<RequireAuth><VerifyIdentityPage /></RequireAuth>} />
            <Route path="/privacy" element={<PrivacyPolicyPage />} />
            <Route path="/terms" element={<TermsPage />} />

            {/* مسار الإدارة المحمي */}
            <Route path="/admin/*" element={<RequireAdmin><AdminPage /></RequireAdmin>} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>

      {/* شريط التواصل والحقوق والروابط القانونية (يظهر على الجوال في الرئيسية فقط، وعلى الكمبيوتر دائماً) */}
      {!isAdminOrAuth && !isInsideChat && (
        <footer
          className={`${
            isHomePage ? 'block' : 'hidden md:block'
          } border-t border-slate-200/80 bg-white text-xs text-slate-500 pb-24 md:pb-6`}
        >
          {/* قسم التواصل ومواقع التواصل على الكمبيوتر */}
          <div className="hidden md:block mx-auto max-w-6xl px-6 pt-6 pb-5 border-b border-slate-100">
            <div className="flex flex-col lg:flex-row items-center justify-between gap-5">
              {/* الشعار والوصف */}
              <div className="flex items-center gap-3">
                <Logo />
                <span className="text-slate-300">|</span>
                <span className="text-xs font-bold text-slate-500">
                  منصة الشفتات والأعمال الجزئية والخدمات في صنعاء
                </span>
              </div>

              {/* قنوات التواصل (واتساب وإيميل) */}
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <a
                  href={`https://wa.me/${SUPPORT_INFO.whatsappNumber}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-50/80 hover:bg-teal-100 border border-teal-200/70 px-3.5 py-2 text-xs font-bold text-[#0D9488] transition-colors"
                >
                  <MessageCircle size={14} />
                  <span>واتساب خدمة العملاء</span>
                </a>

                <a
                  href={`mailto:${SUPPORT_INFO.email}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-50 hover:bg-[#EEF2FF] border border-slate-200/80 hover:border-[#312E81]/30 px-3.5 py-2 text-xs font-bold text-slate-700 hover:text-[#312E81] transition-colors"
                >
                  <Mail size={14} className="text-[#312E81]" />
                  <span dir="ltr">{SUPPORT_INFO.email}</span>
                </a>
              </div>

              {/* حسابات مواقع التواصل */}
              <div className="flex flex-col items-end gap-1.5">
                <div className="flex items-center gap-2">
                  <a
                    href={SUPPORT_INFO.instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`انستجرام ${SUPPORT_INFO.instagramHandle}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-tr from-amber-500 via-pink-600 to-purple-600 px-3 py-2 text-xs font-bold text-white shadow-xs hover:opacity-95 transition-opacity"
                  >
                    <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="2">
                      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                    </svg>
                    <span dir="ltr">{SUPPORT_INFO.instagramHandle}</span>
                    <ExternalLink size={12} />
                  </a>

                  {comingSoonSocials.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleComingSoonSocial(item.name)}
                      title={`${item.name} (قريباً)`}
                      className="flex h-8.5 w-8.5 items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-500 transition-colors"
                    >
                      {item.icon}
                    </button>
                  ))}
                </div>

                {comingSoonSocial && (
                  <span className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-lg">
                    حساب مِهرة على {comingSoonSocial} — قريباً
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* السطر السفلي: سياسة الخصوصية وشروط الاستخدام والحقوق */}
          <div className="mx-auto max-w-6xl px-4 pt-4 text-center">
            <div className="flex flex-wrap items-center justify-center gap-4">
              <Link to="/privacy" className="hover:text-[#312E81] font-bold transition-colors">
                سياسة الخصوصية
              </Link>
              <span className="text-slate-300">|</span>
              <Link to="/terms" className="hover:text-[#312E81] font-bold transition-colors">
                شروط الاستخدام
              </Link>
              <span className="text-slate-300">|</span>
              <span>منصة مِهرة © {new Date().getFullYear()} — جميع الحقوق محفوظة</span>
            </div>
          </div>
        </footer>
      )}

      {/* شريط التنقل السفلي للجوال فقط مع تجويف مقعّر للزر العائم */}
      {!isAdminOrAuth && !isInsideChat && (
        <nav
          aria-label="التنقل السفلي"
          className="md:hidden fixed bottom-0 inset-x-0 z-30 select-none"
        >
          <div
            className="pointer-events-none absolute inset-0 flex items-stretch drop-shadow-[0_-6px_18px_rgba(49,46,129,0.08)]"
            aria-hidden="true"
          >
            <div className="flex-1 rounded-tr-[22px] border-t border-slate-200/80 bg-white" />
            <svg
              viewBox="0 0 96 68"
              preserveAspectRatio="none"
              className="h-full w-[96px] shrink-0"
            >
              <path
                d="M 0 0.5 L 8 0.5 C 18 0.5, 20 35, 48 35 C 76 35, 78 0.5, 88 0.5 L 96 0.5 L 96 68 L 0 68 Z"
                fill="#ffffff"
              />
              <path
                d="M 0 0.5 L 8 0.5 C 18 0.5, 20 35, 48 35 C 76 35, 78 0.5, 88 0.5 L 96 0.5"
                fill="none"
                stroke="#e2e8f0"
                strokeOpacity="0.8"
                strokeWidth="1"
              />
            </svg>
            <div className="flex-1 rounded-tl-[22px] border-t border-slate-200/80 bg-white" />
          </div>

          <button
            type="button"
            onClick={() => navigate(quickCreatePath)}
            title={quickCreateLabel}
            aria-label={quickCreateLabel}
            style={{
              background: 'linear-gradient(270deg, #3730A3 0%, #0D9488 100%)',
              color: '#FFFFFF',
            }}
            className="absolute left-1/2 -top-[25px] z-20 flex h-[54px] w-[54px] -translate-x-1/2 items-center justify-center rounded-full !text-white shadow-[0_8px_22px_rgba(49,46,129,0.34)] transition-transform duration-200 hover:opacity-95 active:scale-90"
          >
            <Plus size={28} strokeWidth={2.8} />
          </button>

          <div className="relative z-10 mx-auto flex max-w-lg items-center justify-between px-2 pt-2 pb-[max(0.45rem,env(safe-area-inset-bottom))]">
            <div className="flex flex-1 items-center justify-around">
              <Link
                to="/"
                style={{ color: isActive('/') ? '#312E81' : '#94A3B8' }}
                className="group relative flex min-w-0 flex-1 flex-col items-center gap-1 py-1 transition-colors active:scale-95"
              >
                {isActive('/') && (
                  <span className="absolute -top-2 h-1 w-5 rounded-full bg-[#0D9488]" />
                )}
                <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="currentColor">
                  <path d="M11.47 3.84a.75.75 0 0 1 1.06 0l8.69 8.69a.75.75 0 1 0 1.06-1.06l-8.689-8.69a2.25 2.25 0 0 0-3.182 0l-8.69 8.69a.75.75 0 0 0 1.061 1.06l8.69-8.69Z" />
                  <path d="m12 5.432 8.159 8.159c.03.03.06.058.091.086v6.198c0 1.035-.84 1.875-1.875 1.875H15a.75.75 0 0 1-.75-.75v-4.5a.75.75 0 0 0-.75-.75h-3a.75.75 0 0 0-.75.75V21a.75.75 0 0 1-.75.75H5.625a1.875 1.875 0 0 1-1.875-1.875v-6.198a2.29 2.29 0 0 0 .091-.086L12 5.432Z" />
                </svg>
                <span
                  style={{ color: isActive('/') ? '#312E81' : '#64748B' }}
                  className={`text-[10px] leading-tight transition-colors ${
                    isActive('/') ? 'font-black' : 'font-bold'
                  }`}
                >
                  الرئيسية
                </span>
              </Link>

              <Link
                to="/services"
                style={{ color: isActive('/services') ? '#312E81' : '#94A3B8' }}
                className="group relative flex min-w-0 flex-1 flex-col items-center gap-1 py-1 transition-colors active:scale-95"
              >
                {isActive('/services') && (
                  <span className="absolute -top-2 h-1 w-5 rounded-full bg-[#0D9488]" />
                )}
                <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="currentColor">
                  <path
                    fillRule="evenodd"
                    d="M7.5 6v.75H5.513c-.96 0-1.764.724-1.865 1.679l-1.263 12A1.875 1.875 0 0 0 4.25 22.5h15.5a1.875 1.875 0 0 0 1.865-2.071l-1.263-12a1.875 1.875 0 0 0-1.865-1.679H16.5V6a4.5 4.5 0 1 0-9 0ZM12 3a3 3 0 0 0-3 3v.75h6V6a3 3 0 0 0-3-3Zm-3 8.25a3 3 0 1 0 6 0v-.75a.75.75 0 0 1 1.5 0v.75a4.5 4.5 0 1 1-9 0v-.75a.75.75 0 0 1 1.5 0v.75Z"
                    clipRule="evenodd"
                  />
                </svg>
                <span
                  style={{ color: isActive('/services') ? '#312E81' : '#64748B' }}
                  className={`text-[10px] leading-tight transition-colors ${
                    isActive('/services') ? 'font-black' : 'font-bold'
                  }`}
                >
                  الخدمات
                </span>
              </Link>
            </div>

            <div className="w-[88px] shrink-0" aria-hidden="true" />

            <div className="flex flex-1 items-center justify-around">
              <Link
                to="/jobs"
                style={{ color: isActive('/jobs') ? '#312E81' : '#94A3B8' }}
                className="group relative flex min-w-0 flex-1 flex-col items-center gap-1 py-1 transition-colors active:scale-95"
              >
                {isActive('/jobs') && (
                  <span className="absolute -top-2 h-1 w-5 rounded-full bg-[#0D9488]" />
                )}
                <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="currentColor">
                  <path
                    fillRule="evenodd"
                    d="M7.5 5.25a3 3 0 0 1 3-3h3a3 3 0 0 1 3 3v.205c.933.085 1.857.197 2.774.334 1.454.218 2.476 1.483 2.476 2.917v3.033c0 1.211-.734 2.352-1.936 2.752A24.726 24.726 0 0 1 12 15.75c-2.73 0-5.357-.442-7.814-1.259-1.202-.4-1.936-1.541-1.936-2.752V8.706c0-1.434 1.022-2.7 2.476-2.917A48.814 48.814 0 0 1 7.5 5.455V5.25Zm7.5 0v.09a49.488 49.488 0 0 0-6 0v-.09a1.5 1.5 0 0 1 1.5-1.5h3a1.5 1.5 0 0 1 1.5 1.5Zm-3 8.25a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Z"
                    clipRule="evenodd"
                  />
                  <path d="M3 18.4v-2.796a4.3 4.3 0 0 0 .713.31A26.226 26.226 0 0 0 12 17.25c2.892 0 5.68-.468 8.287-1.335.252-.084.49-.189.713-.311V18.4c0 1.452-1.047 2.728-2.523 2.923-2.12.282-4.282.427-6.477.427a49.19 49.19 0 0 1-6.477-.427C4.047 21.128 3 19.852 3 18.4Z" />
                </svg>
                <span
                  style={{ color: isActive('/jobs') ? '#312E81' : '#64748B' }}
                  className={`text-[10px] leading-tight transition-colors ${
                    isActive('/jobs') ? 'font-black' : 'font-bold'
                  }`}
                >
                  الوظائف
                </span>
              </Link>

              <Link
                to={profile ? '/profile' : '/auth'}
                style={{ color: isAccountActive ? '#312E81' : '#94A3B8' }}
                className="group relative flex min-w-0 flex-1 flex-col items-center gap-1 py-1 transition-colors active:scale-95"
              >
                {isAccountActive && (
                  <span className="absolute -top-2 h-1 w-5 rounded-full bg-[#0D9488]" />
                )}
                <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="currentColor">
                  <path
                    fillRule="evenodd"
                    d="M7.5 6a4.5 4.5 0 1 1 9 0 4.5 4.5 0 0 1-9 0ZM3.751 20.105a8.25 8.25 0 0 1 16.498 0 .75.75 0 0 1-.437.695A18.683 18.683 0 0 1 12 22.5c-2.786 0-5.433-.608-7.812-1.7a.75.75 0 0 1-.437-.695Z"
                    clipRule="evenodd"
                  />
                </svg>
                <span
                  style={{ color: isAccountActive ? '#312E81' : '#64748B' }}
                  className={`text-[10px] leading-tight transition-colors ${
                    isAccountActive ? 'font-black' : 'font-bold'
                  }`}
                >
                  {profile ? 'حسابي' : 'دخول'}
                </span>
              </Link>
            </div>
          </div>
        </nav>
      )}
    </div>
  );
}