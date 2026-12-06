import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Plus, LogOut, Shield, User as UserIcon, ChevronDown,
  MessageCircle, Briefcase, Sparkles, Users
} from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { DEFAULT_CITY } from '@/types';
import Logo from './Logo';
import NotificationBell from './NotificationBell';

export default function Header() {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const isBusiness = profile?.account_type === 'business';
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

  const navLinks = [
    { to: '/jobs', label: 'سوق الشفتات', icon: Briefcase },
    { to: '/talents', label: 'كوادر الضيافة', icon: Users },
    { to: '/services', label: 'الخبرات والخدمات', icon: Sparkles },
  ];

  return (
    <header className="sticky top-0 z-30 w-full border-b border-slate-200/80 bg-white/90 backdrop-blur-lg">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-3 sm:px-4 gap-2">
        <div className="flex items-center gap-3 lg:gap-6 min-w-0">
          <Link to="/" className="flex items-center gap-2 min-w-0">
            <div className="shrink-0">
              <Logo size="sm" />
            </div>
            <span className="hidden lg:inline-flex shrink-0 items-center rounded-full bg-primary-50 px-2.5 py-0.5 text-[11px] font-bold text-primary-700">
              {DEFAULT_CITY}
            </span>
          </Link>

          {/* روابط الأسواق الرئيسية */}
          <nav className="hidden md:flex items-center gap-1.5">
            {navLinks.map(({ to, label, icon: Icon }) => {
              const active = location.pathname === to;
              return (
                <Link
                  key={to}
                  to={to}
                  className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold transition-colors ${
                    active
                      ? 'bg-primary-50 text-primary-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon size={16} />
                  {label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <div className="flex items-center gap-0.5 sm:gap-1">
            {profile && (
              <>
                <NotificationBell />
                <Link
                  to="/messages"
                  className="relative flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-primary-600"
                >
                  <MessageCircle size={20} className="sm:w-[22px] sm:h-[22px]" />
                </Link>
              </>
            )}

            {/* زر الإجراء الأساسي حسب نوع الحساب */}
            {isBusiness ? (
              <Link to="/post-job" className="btn-primary hidden sm:inline-flex !px-4 !py-2.5 !text-sm">
                <Plus size={18} />
                اطلب شفت
              </Link>
            ) : (
              <Link to="/add-skill" className="btn-primary hidden sm:inline-flex !px-4 !py-2.5 !text-sm">
                <Plus size={18} />
                سجّل خبرتك
              </Link>
            )}
          </div>

          {profile ? (
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setMenuOpen(!menuOpen)}
                className="flex items-center gap-1.5 rounded-xl p-1 sm:p-1.5 transition-colors hover:bg-slate-100"
              >
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={displayName}
                    className="h-8 w-8 sm:h-9 sm:w-9 rounded-full object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                      e.currentTarget.nextElementSibling?.classList.remove('hidden');
                    }}
                  />
                ) : null}
                <div
                  className={`flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-primary-100 text-sm font-bold text-primary-700 ${
                    profile.avatar_url ? 'hidden' : ''
                  }`}
                >
                  {displayName.charAt(0)}
                </div>
                <ChevronDown size={15} className="text-slate-400 hidden sm:block" />
              </button>

              {menuOpen && (
                <div className="absolute left-0 mt-2 w-56 animate-slide-down rounded-2xl border border-slate-100 bg-white p-2 shadow-xl shadow-slate-200/60">
                  <div className="px-3 py-2 border-b border-slate-100 mb-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-slate-800 truncate">{displayName}</p>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                        {isBusiness ? 'منشأة' : 'كادر'}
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
                        className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100"
                      >
                        <Icon size={17} className="text-primary-600" />
                        {label}
                      </Link>
                    ))}
                  </div>

                  <Link
                    to="/profile"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100"
                  >
                    <UserIcon size={18} className="text-slate-400" />
                    الملف الشخصي
                  </Link>
                  {profile.is_admin && (
                    <Link
                      to="/admin"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-primary-700 transition-colors hover:bg-primary-50"
                    >
                      <Shield size={18} />
                      لوحة التحكم
                    </Link>
                  )}
                  <button
                    onClick={() => {
                      setMenuOpen(false);
                      signOut();
                      navigate('/');
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-error-600 transition-colors hover:bg-error-50"
                  >
                    <LogOut size={18} />
                    تسجيل الخروج
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link to="/auth/signin" className="btn-ghost !px-3 !py-2 !text-xs sm:!text-sm">
              تسجيل الدخول
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}