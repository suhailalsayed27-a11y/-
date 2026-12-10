import type { ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

interface NavItem {
  to: string;
  label: string;
  renderIcon: () => ReactNode;
}

const rightNavItems: NavItem[] = [
  {
    to: '/',
    label: 'الرئيسية',
    renderIcon: () => (
      <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="currentColor">
        <path d="M11.47 3.84a.75.75 0 0 1 1.06 0l8.69 8.69a.75.75 0 1 0 1.06-1.06l-8.689-8.69a2.25 2.25 0 0 0-3.182 0l-8.69 8.69a.75.75 0 0 0 1.061 1.06l8.69-8.69Z" />
        <path d="m12 5.432 8.159 8.159c.03.03.06.058.091.086v6.198c0 1.035-.84 1.875-1.875 1.875H15a.75.75 0 0 1-.75-.75v-4.5a.75.75 0 0 0-.75-.75h-3a.75.75 0 0 0-.75.75V21a.75.75 0 0 1-.75.75H5.625a1.875 1.875 0 0 1-1.875-1.875v-6.198a2.29 2.29 0 0 0 .091-.086L12 5.432Z" />
      </svg>
    ),
  },
  {
    to: '/jobs',
    label: 'الشفتات',
    renderIcon: () => (
      <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="currentColor">
        <path
          fillRule="evenodd"
          d="M7.5 5.25a3 3 0 0 1 3-3h3a3 3 0 0 1 3 3v.205c.933.085 1.857.197 2.774.334 1.454.218 2.476 1.483 2.476 2.917v3.033c0 1.211-.734 2.352-1.936 2.752A24.726 24.726 0 0 1 12 15.75c-2.73 0-5.357-.442-7.814-1.259-1.202-.4-1.936-1.541-1.936-2.752V8.706c0-1.434 1.022-2.7 2.476-2.917A48.814 48.814 0 0 1 7.5 5.455V5.25Zm7.5 0v.09a49.488 49.488 0 0 0-6 0v-.09a1.5 1.5 0 0 1 1.5-1.5h3a1.5 1.5 0 0 1 1.5 1.5Zm-3 8.25a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Z"
          clipRule="evenodd"
        />
        <path d="M3 18.4v-2.796a4.3 4.3 0 0 0 .713.31A26.226 26.226 0 0 0 12 17.25c2.892 0 5.68-.468 8.287-1.335.252-.084.49-.189.713-.311V18.4c0 1.452-1.047 2.728-2.523 2.923-2.12.282-4.282.427-6.477.427a49.19 49.19 0 0 1-6.477-.427C4.047 21.128 3 19.852 3 18.4Z" />
      </svg>
    ),
  },
  {
    to: '/services',
    label: 'الخبرات',
    renderIcon: () => (
      <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="currentColor">
        <path
          fillRule="evenodd"
          d="M10.5 3.75a6.75 6.75 0 1 0 0 13.5 6.75 6.75 0 0 0 0-13.5ZM2.25 10.5a8.25 8.25 0 1 1 14.59 5.28l4.69 4.69a.75.75 0 1 1-1.06 1.06l-4.69-4.69A8.25 8.25 0 0 1 2.25 10.5Z"
          clipRule="evenodd"
        />
      </svg>
    ),
  },
];

const leftNavItems: NavItem[] = [
  {
    to: '/orders',
    label: 'الطلبات',
    renderIcon: () => (
      <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="currentColor">
        <path
          fillRule="evenodd"
          d="M7.502 6h7.128A3.375 3.375 0 0 1 18 9.375v9.375a3 3 0 0 0 3-3V6.108c0-1.505-1.125-2.811-2.664-2.94a48.972 48.972 0 0 0-.673-.05A3 3 0 0 0 15 1.5h-1.5a3 3 0 0 0-2.663 1.618c-.225.015-.45.032-.673.05C8.662 3.295 7.554 4.542 7.502 6ZM13.5 3A1.5 1.5 0 0 0 12 4.5h4.5A1.5 1.5 0 0 0 15 3h-1.5Z"
          clipRule="evenodd"
        />
        <path
          fillRule="evenodd"
          d="M3 9.375C3 8.339 3.84 7.5 4.875 7.5h9.75c1.036 0 1.875.84 1.875 1.875v11.25c0 1.035-.84 1.875-1.875 1.875h-9.75A1.875 1.875 0 0 1 3 20.625V9.375ZM6 12a.75.75 0 0 1 .75-.75h.008a.75.75 0 0 1 .75.75v.008a.75.75 0 0 1-.75.75H6.75a.75.75 0 0 1-.75-.75V12Zm2.25 0a.75.75 0 0 1 .75-.75h3.75a.75.75 0 0 1 0 1.5H9a.75.75 0 0 1-.75-.75ZM6 15a.75.75 0 0 1 .75-.75h.008a.75.75 0 0 1 .75.75v.008a.75.75 0 0 1-.75.75H6.75a.75.75 0 0 1-.75-.75V15Zm2.25 0a.75.75 0 0 1 .75-.75h3.75a.75.75 0 0 1 0 1.5H9a.75.75 0 0 1-.75-.75ZM6 18a.75.75 0 0 1 .75-.75h.008a.75.75 0 0 1 .75.75v.008a.75.75 0 0 1-.75.75H6.75a.75.75 0 0 1-.75-.75V18Zm2.25 0a.75.75 0 0 1 .75-.75h3.75a.75.75 0 0 1 0 1.5H9a.75.75 0 0 1-.75-.75Z"
          clipRule="evenodd"
        />
      </svg>
    ),
  },
  {
    to: '/messages',
    label: 'الرسائل',
    renderIcon: () => (
      <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="currentColor">
        <path
          fillRule="evenodd"
          d="M4.804 21.644A6.707 6.707 0 0 0 6 21.75a6.721 6.721 0 0 0 3.583-1.029c.774.182 1.584.279 2.417.279 5.322 0 9.75-3.97 9.75-9 0-5.03-4.428-9-9.75-9s-9.75 3.97-9.75 9c0 2.409 1.025 4.587 2.674 6.192.232.226.277.428.254.543a3.73 3.73 0 0 1-.814 1.686.75.75 0 0 0 .44 1.223ZM8.25 10.875a1.125 1.125 0 1 0 0 2.25 1.125 1.125 0 0 0 0-2.25ZM10.875 12a1.125 1.125 0 1 1 2.25 0 1.125 1.125 0 0 1-2.25 0Zm4.875-1.125a1.125 1.125 0 1 0 0 2.25 1.125 1.125 0 0 0 0-2.25Z"
          clipRule="evenodd"
        />
      </svg>
    ),
  },
  {
    to: '/profile',
    label: 'الملف',
    renderIcon: () => (
      <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="currentColor">
        <path
          fillRule="evenodd"
          d="M7.5 6a4.5 4.5 0 1 1 9 0 4.5 4.5 0 0 1-9 0ZM3.751 20.105a8.25 8.25 0 0 1 16.498 0 .75.75 0 0 1-.437.695A18.683 18.683 0 0 1 12 22.5c-2.786 0-5.433-.608-7.812-1.7a.75.75 0 0 1-.437-.695Z"
          clipRule="evenodd"
        />
      </svg>
    ),
  },
];

export default function BottomNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const { profile } = useAuth();

  // إخفاء شريط التنقل السفلي في صفحات الإدارة وتسجيل الدخول
  if (location.pathname.startsWith('/admin') || location.pathname.startsWith('/auth')) {
    return null;
  }

  const isBusiness = profile?.account_type === 'business';
  const createPath = !profile
    ? '/auth/signin'
    : isBusiness
      ? '/jobs/new'
      : '/services/new';
  const createTitle = isBusiness ? 'نشر شفت جديد' : 'نشر خدمة جديدة';

  const renderNavLink = (item: NavItem) => {
    const isWalletUnderProfile =
      item.to === '/profile' && location.pathname.startsWith('/wallet');

    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.to === '/'}
        className={({ isActive }) => {
          const active = isActive || isWalletUnderProfile;
          return `group relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 py-1.5 transition-all active:scale-95 ${
            active ? 'text-[#312E81]' : 'text-slate-400 hover:text-slate-600'
          }`;
        }}
      >
        {({ isActive }) => {
          const active = isActive || isWalletUnderProfile;
          return (
            <>
              {active && (
                <span className="absolute -top-1.5 h-1 w-5 rounded-full bg-[#0D9488]" />
              )}
              <span
                className={`flex h-6 w-6 items-center justify-center transition-transform duration-200 ${
                  active ? 'scale-105 text-[#312E81]' : 'text-slate-400 group-hover:text-slate-600'
                }`}
              >
                {item.renderIcon()}
              </span>
              <span
                className={`max-w-full truncate px-0.5 text-[10px] leading-tight transition-colors ${
                  active ? 'font-black text-[#312E81]' : 'font-bold text-slate-500'
                }`}
              >
                {item.label}
              </span>
            </>
          );
        }}
      </NavLink>
    );
  };

  return (
    <nav
      aria-label="التنقل السفلي"
      className="fixed bottom-0 left-0 right-0 z-40 block w-full max-w-full overflow-visible rounded-t-[26px] border-t border-slate-200/80 bg-white/95 backdrop-blur-md shadow-[0_-6px_24px_rgba(49,46,129,0.08)] md:hidden"
    >
      <div className="mx-auto flex max-w-lg items-center justify-between overflow-visible px-1.5 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))]">
        {/* العناصر الثلاثة اليمنى */}
        <div className="flex flex-1 items-center justify-around">
          {rightNavItems.map(renderNavLink)}
        </div>

        {/* زر الإضافة الدائري البارز في المنتصف (+) */}
        <div className="relative z-10 flex shrink-0 flex-col items-center justify-center px-1.5">
          <button
            type="button"
            onClick={() => navigate(createPath)}
            title={createTitle}
            aria-label={createTitle}
            className="-mt-7 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-l from-[#3730A3] to-[#0D9488] text-white shadow-[0_8px_22px_rgba(49,46,129,0.32)] ring-4 ring-white transition-all duration-200 hover:opacity-95 active:scale-90"
          >
            <Plus size={28} strokeWidth={2.8} />
          </button>
        </div>

        {/* العناصر الثلاثة اليسرى */}
        <div className="flex flex-1 items-center justify-around">
          {leftNavItems.map(renderNavLink)}
        </div>
      </div>
    </nav>
  );
}