import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Plus, LogOut, Shield, User as UserIcon, ChevronDown,
  MessageCircle, Briefcase, Sparkles, Users, Wallet
} from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { DEFAULT_CITY } from '@/types';
import Logo from './Logo';
import NotificationBell from './NotificationBell';

export default function Header() {
  const { profile, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const isBusiness = (profile?.account_type as string) === 'business';
  const displayName = (profile as any)?.business_name || profile?.full_name || 'مستخدم مِهرة';

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const navLinks = [
    { to: '/jobs', label: 'سوق الشفتات', icon: Briefcase },
    { to: '/talents', label: 'الموظفون المتاحون', icon: Users },
    { to: '/services', label: 'الخبرات والخدمات', icon: Sparkles },
  ];

  const isMessagesActive = location.pathname.startsWith('/messages');

  return (
    <header className="sticky top-0 z-30 w-full max-w-full border-b border-slate-200/80 bg-white/95 backdrop-blur-lg pt-safe shadow-[0_2px_16px_rgba(49,46,129,0.04)]">
      <div className="mx-auto flex h-14 sm:h-16 max-w-6xl items-center justify-between px-3 sm:px-4 gap-1.5 sm:gap-2">
        <div className="flex items-center gap-3 lg:gap-6 min-w-0">
          <Link to="/" className="flex items-center gap-2 min-w-0">
            <div className="shrink-0">
              <Logo size="sm" />
            </div>
            <span className="hidden lg:inline-flex shrink-0 items-center rounded-full bg-[#EEF2FF] border border-indigo-200/70 px-2.5 py-0.5 text-[11px] font-extrabold text-[#312E81]">
              {DEFAULT_CITY}
            </span>
          </Link>

          {/* روابط الأسواق الرئيسية (كمبيوتر) */}
          <nav className="hidden md:flex items-center gap-1.5">
            {navLinks.map(({ to, label, icon: Icon }) => {
              const active = location.pathname === to;
              return (
                <Link
                  key={to}
                  to={to}
                  className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-extrabold transition-all ${
                    active
                      ? 'bg-[#EEF2FF] text-[#312E81] shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100/80 hover:text-[#312E81]'
                  }`}
                >
                  <Icon
                    size={16}
                    className={active ? 'text-[#0D9488]' : 'text-slate-400'}
                  />
                  {label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <div className="flex items-center gap-1 sm:gap-1.5">
            {profile && (
              <>
                <NotificationBell />
                <Link
                  to="/messages"
                  aria-label="الرسائل"
                  className={`relative flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl transition-colors ${
                    isMessagesActive
                      ? 'bg-[#EEF2FF] text-[#312E81]'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-[#312E81]'
                  }`}
                >
                  <MessageCircle size={19} className="sm:w-[21px] sm:h-[21px]" />
                </Link>
              </>
            )}

            {/* زر الإجراء الأساسي حسب نوع الحساب (متجاوب للجوال والكمبيوتر) */}
            {isBusiness ? (
              <Link
                to="/post-job"
                style={{
                  background: 'linear-gradient(270deg, #3730A3 0%, #0D9488 100%)',
                  color: '#FFFFFF',
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[11px] sm:px-4 sm:py-2.5 sm:text-sm font-extrabold rounded-xl !text-white shadow-[0_4px_14px_rgba(49,46,129,0.22)] hover:opacity-95 active:scale-95 transition-all shrink-0"
              >
                <Plus size={15} className="sm:w-[18px] sm:h-[18px]" strokeWidth={2.6} />
                <span>اطلب شفت</span>
              </Link>
            ) : (
              <Link
                to="/add-skill"
                style={{
                  background: 'linear-gradient(270deg, #3730A3 0%, #0D9488 100%)',
                  color: '#FFFFFF',
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[11px] sm:px-4 sm:py-2.5 sm:text-sm font-extrabold rounded-xl !text-white shadow-[0_4px_14px_rgba(49,46,129,0.22)] hover:opacity-95 active:scale-95 transition-all shrink-0"
              >
                <Plus size={15} className="sm:w-[18px] sm:h-[18px]" strokeWidth={2.6} />
                <span>أضف خبرتك</span>
              </Link>
            )}
          </div>

          {profile ? (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen(!menuOpen)}
                aria-label="قائمة الحساب"
                className="flex items-center gap-1 rounded-xl p-1 sm:p-1.5 transition-colors hover:bg-slate-100"
              >
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={displayName}
                    className="h-8 w-8 sm:h-9 sm:w-9 rounded-full object-cover ring-2 ring-indigo-100"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                      e.currentTarget.nextElementSibling?.classList.remove('hidden');
                    }}
                  />
                ) : null}
                <div
                  style={{
                    background: 'linear-gradient(135deg, #312E81 0%, #0D9488 100%)',
                  }}
                  className={`flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full text-sm font-black text-white shadow-2xs ${
                    profile.avatar_url ? 'hidden' : ''
                  }`}
                >
                  {displayName.charAt(0)}
                </div>
                <ChevronDown size={15} className="text-slate-400 hidden sm:block" />
              </button>

              {menuOpen && (
                <div className="absolute left-0 mt-2 w-60 max-w-[calc(100vw-1.5rem)] animate-slide-down rounded-2xl border border-slate-200/85 bg-white p-2 shadow-xl shadow-slate-200/70">
                  <div className="px-3 py-2 border-b border-slate-100 mb-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-black text-slate-900 truncate">{displayName}</p>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          isBusiness
                            ? 'bg-[#EEF2FF] text-[#312E81]'
                            : 'bg-teal-50 text-[#0D9488]'
                        }`}
                      >
                        {isBusiness ? 'منشأة' : 'فرد'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 truncate mt-0.5">{profile.email}</p>
                  </div>

                  {/* روابط سريعة للجوال داخل القائمة */}
                  <div className="md:hidden border-b border-slate-100 pb-1 mb-1">
                    {navLinks.map(({ to, label, icon: Icon }) => (
                      <Link
                        key={to}
                        to={to}
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold text-slate-700 transition-colors hover:bg-[#EEF2FF]/60 hover:text-[#312E81]"
                      >
                        <Icon size={17} className="text-[#0D9488]" />
                        {label}
                      </Link>
                    ))}
                  </div>

                  <Link
                    to="/profile"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#312E81]"
                  >
                    <UserIcon size={18} className="text-slate-400" />
                    الملف الشخصي
                  </Link>
                  <Link
                    to="/wallet"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#312E81]"
                  >
                    <Wallet size={18} className="text-[#0D9488]" />
                    محفظتي
                  </Link>
                  {profile.is_admin && (
                    <Link
                      to="/admin"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-bold text-[#312E81] transition-colors hover:bg-[#EEF2FF]"
                    >
                      <Shield size={18} className="text-[#312E81]" />
                      لوحة التحكم
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      signOut();
                      navigate('/');
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-bold text-error-600 transition-colors hover:bg-error-50"
                  >
                    <LogOut size={18} />
                    تسجيل الخروج
                  </button>
                </div>
              )}
            </div>
          ) : loading ? (
            <div
              aria-hidden="true"
              className="h-8 w-8 sm:h-9 sm:w-9 animate-pulse rounded-full bg-slate-200 shrink-0"
            />
          ) : (
            <Link
              to="/auth/signin"
              className="inline-flex items-center justify-center rounded-xl border border-indigo-200/80 bg-[#EEF2FF] px-3 py-1.5 text-xs sm:px-3.5 sm:py-2 sm:text-sm font-extrabold text-[#312E81] hover:bg-indigo-100/80 transition-colors shrink-0"
            >
              تسجيل الدخول
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}