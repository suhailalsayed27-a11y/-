import { Routes, Route, Navigate, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  User, LogIn, Shield, Loader2, MessageSquare, Plus
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import Logo from '@/components/Logo';
import NotificationBell from '@/components/NotificationBell';
import HomePage from '@/pages/HomePage';
import ServicesPage from '@/pages/ServicesPage';
import ListingDetailPage from '@/pages/ListingDetailPage';
import AddSkillPage from '@/pages/AddSkillPage';
import CreateChoicePage from '@/pages/CreateChoicePage';
import JobsPage from '@/pages/JobsPage';
import PostJobPage from '@/pages/PostJobPage';
import TalentsPage from '@/pages/TalentsPage';
import OrdersPage from '@/pages/OrdersPage';
import OrderDetailPage from '@/pages/OrderDetailPage';
import MessagesPage from '@/pages/MessagesPage';
import NotificationsPage from '@/pages/NotificationsPage';
import WalletPage from '@/pages/WalletPage';
import ProfilePage from '@/pages/ProfilePage';
import AuthPage from '@/pages/AuthPage';
import AdminPage from '@/pages/AdminPage';

function FullPageLoader() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <Loader2 className="w-8 h-8 text-primary-600 animate-spin" />
    </div>
  );
}

function RequireAuth({ children }: { children: JSX.Element }) {
  const { profile, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (!profile) return <Navigate to="/auth" replace />;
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

  const isActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  const isBusiness = (profile?.account_type as string) === 'business';
  const quickCreatePath = !profile
    ? '/auth'
    : isBusiness
      ? '/post-job'
      : '/create';
  const quickCreateLabel = isBusiness ? 'نشر شفت جديد' : 'نشر خدمة أو إضافة خبرة';

  const hideBottomNav =
    location.pathname.startsWith('/admin') || location.pathname.startsWith('/auth');

  const isAccountActive =
    isActive('/profile') || isActive('/orders') || isActive('/wallet');

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200/80">
        <div className="mx-auto max-w-6xl px-4 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2 shrink-0">
            <Logo />
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            <Link
              to="/"
              className={`px-3.5 py-2 rounded-xl text-sm font-bold transition-colors ${
                isActive('/') ? 'bg-primary-50 text-primary-700' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              الرئيسية
            </Link>
            <Link
              to="/services"
              className={`px-3.5 py-2 rounded-xl text-sm font-bold transition-colors ${
                isActive('/services') ? 'bg-primary-50 text-primary-700' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              سوق الخدمات
            </Link>
            <Link
              to="/jobs"
              className={`px-3.5 py-2 rounded-xl text-sm font-bold transition-colors ${
                isActive('/jobs') ? 'bg-primary-50 text-primary-700' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              فرص العمل
            </Link>
            <Link
              to="/talents"
              className={`px-3.5 py-2 rounded-xl text-sm font-bold transition-colors ${
                isActive('/talents') ? 'bg-primary-50 text-primary-700' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              الموظفون المتاحون
            </Link>
            {profile && (
              <Link
                to="/orders"
                className={`px-3.5 py-2 rounded-xl text-sm font-bold transition-colors ${
                  isActive('/orders') ? 'bg-primary-50 text-primary-700' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                طلباتي
              </Link>
            )}
            {profile?.is_admin && (
              <Link
                to="/admin"
                className={`flex items-center gap-1 px-3.5 py-2 rounded-xl text-sm font-bold transition-colors ${
                  isActive('/admin') ? 'bg-amber-100 text-amber-800' : 'text-amber-700 hover:bg-amber-50'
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
                      isActive('/admin') ? 'bg-amber-100 text-amber-800' : 'text-amber-700 hover:bg-amber-50'
                    }`}
                  >
                    <Shield size={20} />
                  </Link>
                )}
                <Link to="/messages" className="p-2 rounded-xl text-slate-600 hover:bg-slate-100">
                  <MessageSquare size={20} />
                </Link>
                <NotificationBell />
                <Link
                  to="/profile"
                  className="flex items-center gap-2 rounded-xl bg-slate-100 hover:bg-slate-200 px-3 py-2 text-xs sm:text-sm font-bold text-slate-800"
                >
                  <User size={17} className="text-primary-600" />
                  <span className="max-w-[100px] truncate">{profile.full_name}</span>
                </Link>
              </>
            ) : (
              <Link to="/auth" className="btn-primary !px-4 !py-2 !text-xs sm:!text-sm">
                <LogIn size={16} />
                <span>دخول / تسجيل</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 pb-24 md:pb-0">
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
          <Route path="/post-job" element={<RequireAuth><PostJobPage /></RequireAuth>} />
          <Route path="/orders" element={<RequireAuth><OrdersPage /></RequireAuth>} />
          <Route path="/orders/:id" element={<RequireAuth><OrderDetailPage /></RequireAuth>} />
          <Route path="/messages" element={<RequireAuth><MessagesPage /></RequireAuth>} />
          <Route path="/notifications" element={<RequireAuth><NotificationsPage /></RequireAuth>} />
          <Route path="/wallet" element={<RequireAuth><WalletPage /></RequireAuth>} />
          <Route path="/profile" element={<RequireAuth><ProfilePage /></RequireAuth>} />

          {/* مسار الإدارة المحمي */}
          <Route path="/admin/*" element={<RequireAdmin><AdminPage /></RequireAdmin>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      {/* شريط التنقل السفلي للجوال فقط مع تجويف مقعّر للزر العائم */}
      {!hideBottomNav && (
        <nav
          aria-label="التنقل السفلي"
          className="md:hidden fixed bottom-0 inset-x-0 z-30 select-none"
        >
          {/* خلفية الشريط مع التجويف المنحني في المنتصف */}
          <div
            className="pointer-events-none absolute inset-0 flex items-stretch drop-shadow-[0_-6px_18px_rgba(15,23,42,0.07)]"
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

          {/* زر الإضافة الدائري العائم (+) داخل التجويف */}
          <button
            type="button"
            onClick={() => navigate(quickCreatePath)}
            title={quickCreateLabel}
            aria-label={quickCreateLabel}
            className="absolute left-1/2 -top-[25px] z-20 flex h-[54px] w-[54px] -translate-x-1/2 items-center justify-center rounded-full bg-primary-600 text-white shadow-[0_8px_22px_rgba(65,73,152,0.35)] transition-transform duration-200 hover:bg-primary-700 active:scale-90"
          >
            <Plus size={28} strokeWidth={2.8} />
          </button>

          {/* عناصر التنقل الأربعة (2 يمين + مسافة التجويف + 2 يسار) */}
          <div className="relative z-10 mx-auto flex max-w-lg items-center justify-between px-2 pt-2 pb-[max(0.45rem,env(safe-area-inset-bottom))]">
            {/* النصف الأيمن: الرئيسية + الخدمات */}
            <div className="flex flex-1 items-center justify-around">
              <Link
                to="/"
                className={`group flex min-w-0 flex-1 flex-col items-center gap-1 py-1 transition-colors active:scale-95 ${
                  isActive('/')
                    ? 'text-primary-600'
                    : 'text-slate-300 active:text-primary-600'
                }`}
              >
                <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="currentColor">
                  <path d="M11.47 3.84a.75.75 0 0 1 1.06 0l8.69 8.69a.75.75 0 1 0 1.06-1.06l-8.689-8.69a2.25 2.25 0 0 0-3.182 0l-8.69 8.69a.75.75 0 0 0 1.061 1.06l8.69-8.69Z" />
                  <path d="m12 5.432 8.159 8.159c.03.03.06.058.091.086v6.198c0 1.035-.84 1.875-1.875 1.875H15a.75.75 0 0 1-.75-.75v-4.5a.75.75 0 0 0-.75-.75h-3a.75.75 0 0 0-.75.75V21a.75.75 0 0 1-.75.75H5.625a1.875 1.875 0 0 1-1.875-1.875v-6.198a2.29 2.29 0 0 0 .091-.086L12 5.432Z" />
                </svg>
                <span
                  className={`text-[10px] leading-tight transition-colors ${
                    isActive('/')
                      ? 'font-black text-primary-600'
                      : 'font-bold text-slate-400 group-active:text-primary-600'
                  }`}
                >
                  الرئيسية
                </span>
              </Link>

              <Link
                to="/services"
                className={`group flex min-w-0 flex-1 flex-col items-center gap-1 py-1 transition-colors active:scale-95 ${
                  isActive('/services')
                    ? 'text-primary-600'
                    : 'text-slate-300 active:text-primary-600'
                }`}
              >
                <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="currentColor">
                  <path
                    fillRule="evenodd"
                    d="M7.5 6v.75H5.513c-.96 0-1.764.724-1.865 1.679l-1.263 12A1.875 1.875 0 0 0 4.25 22.5h15.5a1.875 1.875 0 0 0 1.865-2.071l-1.263-12a1.875 1.875 0 0 0-1.865-1.679H16.5V6a4.5 4.5 0 1 0-9 0ZM12 3a3 3 0 0 0-3 3v.75h6V6a3 3 0 0 0-3-3Zm-3 8.25a3 3 0 1 0 6 0v-.75a.75.75 0 0 1 1.5 0v.75a4.5 4.5 0 1 1-9 0v-.75a.75.75 0 0 1 1.5 0v.75Z"
                    clipRule="evenodd"
                  />
                </svg>
                <span
                  className={`text-[10px] leading-tight transition-colors ${
                    isActive('/services')
                      ? 'font-black text-primary-600'
                      : 'font-bold text-slate-400 group-active:text-primary-600'
                  }`}
                >
                  الخدمات
                </span>
              </Link>
            </div>

            {/* مساحة التجويف الأوسط للزر العائم */}
            <div className="w-[88px] shrink-0" aria-hidden="true" />

            {/* النصف الأيسر: الوظائف + حسابي */}
            <div className="flex flex-1 items-center justify-around">
              <Link
                to="/jobs"
                className={`group flex min-w-0 flex-1 flex-col items-center gap-1 py-1 transition-colors active:scale-95 ${
                  isActive('/jobs')
                    ? 'text-primary-600'
                    : 'text-slate-300 active:text-primary-600'
                }`}
              >
                <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="currentColor">
                  <path
                    fillRule="evenodd"
                    d="M7.5 5.25a3 3 0 0 1 3-3h3a3 3 0 0 1 3 3v.205c.933.085 1.857.197 2.774.334 1.454.218 2.476 1.483 2.476 2.917v3.033c0 1.211-.734 2.352-1.936 2.752A24.726 24.726 0 0 1 12 15.75c-2.73 0-5.357-.442-7.814-1.259-1.202-.4-1.936-1.541-1.936-2.752V8.706c0-1.434 1.022-2.7 2.476-2.917A48.814 48.814 0 0 1 7.5 5.455V5.25Zm7.5 0v.09a49.488 49.488 0 0 0-6 0v-.09a1.5 1.5 0 0 1 1.5-1.5h3a1.5 1.5 0 0 1 1.5 1.5Zm-3 8.25a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Z"
                    clipRule="evenodd"
                  />
                  <path d="M3 18.4v-2.796a4.3 4.3 0 0 0 .713.31A26.226 26.226 0 0 0 12 17.25c2.892 0 5.68-.468 8.287-1.335.252-.084.49-.189.713-.311V18.4c0 1.452-1.047 2.728-2.523 2.923-2.12.282-4.282.427-6.477.427a49.19 49.19 0 0 1-6.477-.427C4.047 21.128 3 19.852 3 18.4Z" />
                </svg>
                <span
                  className={`text-[10px] leading-tight transition-colors ${
                    isActive('/jobs')
                      ? 'font-black text-primary-600'
                      : 'font-bold text-slate-400 group-active:text-primary-600'
                  }`}
                >
                  الوظائف
                </span>
              </Link>

              <Link
                to={profile ? '/profile' : '/auth'}
                className={`group flex min-w-0 flex-1 flex-col items-center gap-1 py-1 transition-colors active:scale-95 ${
                  isAccountActive
                    ? 'text-primary-600'
                    : 'text-slate-300 active:text-primary-600'
                }`}
              >
                <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="currentColor">
                  <path
                    fillRule="evenodd"
                    d="M7.5 6a4.5 4.5 0 1 1 9 0 4.5 4.5 0 0 1-9 0ZM3.751 20.105a8.25 8.25 0 0 1 16.498 0 .75.75 0 0 1-.437.695A18.683 18.683 0 0 1 12 22.5c-2.786 0-5.433-.608-7.812-1.7a.75.75 0 0 1-.437-.695Z"
                    clipRule="evenodd"
                  />
                </svg>
                <span
                  className={`text-[10px] leading-tight transition-colors ${
                    isAccountActive
                      ? 'font-black text-primary-600'
                      : 'font-bold text-slate-400 group-active:text-primary-600'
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