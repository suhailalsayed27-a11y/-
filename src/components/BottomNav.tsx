import { NavLink, useLocation } from 'react-router-dom';
import { Home, Search, Briefcase, ClipboardList, MessageCircle, User } from 'lucide-react';

const navItems = [
  { to: '/', label: 'الرئيسية', icon: Home },
  { to: '/jobs', label: 'الشفتات', icon: Briefcase },
  { to: '/services', label: 'الخبرات', icon: Search },
  { to: '/orders', label: 'الطلبات', icon: ClipboardList },
  { to: '/messages', label: 'الرسائل', icon: MessageCircle },
  { to: '/profile', label: 'الملف', icon: User },
];

export default function BottomNav() {
  const location = useLocation();

  // إخفاء شريط التنقل السفلي في صفحات الإدارة وتسجيل الدخول
  if (location.pathname.startsWith('/admin') || location.pathname.startsWith('/auth')) {
    return null;
  }

  return (
    <nav
      aria-label="التنقل السفلي"
      className="fixed bottom-0 left-0 right-0 z-40 w-full max-w-full border-t border-slate-200/80 bg-white/95 backdrop-blur-lg shadow-[0_-4px_20px_rgba(15,23,42,0.05)] md:hidden"
    >
      <div className="mx-auto flex max-w-lg items-stretch justify-around px-1 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom))]">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isWalletUnderProfile =
            item.to === '/profile' && location.pathname.startsWith('/wallet');

          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) => {
                const active = isActive || isWalletUnderProfile;
                return `group relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl py-1.5 transition-all active:scale-95 ${
                  active ? 'text-primary-600' : 'text-slate-400 hover:text-slate-600'
                }`;
              }}
            >
              {({ isActive }) => {
                const active = isActive || isWalletUnderProfile;
                return (
                  <>
                    <span
                      className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                        active ? 'bg-primary-50 text-primary-600' : 'bg-transparent'
                      }`}
                    >
                      <Icon
                        size={19}
                        strokeWidth={active ? 2.4 : 1.9}
                      />
                    </span>
                    <span
                      className={`max-w-full truncate px-0.5 text-[10px] leading-tight transition-colors ${
                        active ? 'font-black text-primary-700' : 'font-bold text-slate-400'
                      }`}
                    >
                      {item.label}
                    </span>
                  </>
                );
              }}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}