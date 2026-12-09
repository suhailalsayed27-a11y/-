import React from 'react';

export interface CategoryStripItem {
  id: string;
  label: string;
  iconKey:
    | 'all'
    | 'barista'
    | 'cashier'
    | 'chef'
    | 'waiter'
    | 'maintenance'
    | 'design'
    | 'delivery'
    | 'cleaning';
}

export const WORKER_CATEGORIES: CategoryStripItem[] = [
  { id: 'all', label: 'الكل', iconKey: 'all' },
  { id: 'باريستا', label: 'باريستا', iconKey: 'barista' },
  { id: 'كاشير', label: 'كاشير', iconKey: 'cashier' },
  { id: 'طباخ', label: 'طباخ', iconKey: 'chef' },
  { id: 'نادل', label: 'نادل صالة', iconKey: 'waiter' },
  { id: 'تجهيز ونظافة', label: 'تجهيز ونظافة', iconKey: 'cleaning' },
];

export const SERVICE_CATEGORIES: CategoryStripItem[] = [
  { id: 'all', label: 'الكل', iconKey: 'all' },
  { id: 'صيانة معدات', label: 'صيانة معدات', iconKey: 'maintenance' },
  { id: 'تصميم ومنيو', label: 'تصميم ومنيو', iconKey: 'design' },
  { id: 'توصيل وتوريد', label: 'توصيل وتوريد', iconKey: 'delivery' },
  { id: 'تجهيز ونظافة', label: 'تجهيز ونظافة', iconKey: 'cleaning' },
];

interface CategoryIconStripProps {
  title?: string;
  items: CategoryStripItem[];
  selectedId: string;
  onSelect: (id: string) => void;
  onShowAll?: () => void;
}

function MaharaCategoryLogo({ iconKey }: { iconKey: CategoryStripItem['iconKey'] }) {
  switch (iconKey) {
    case 'barista':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" fill="none">
          <path
            d="M11 16h18l-2 17H13l-2-17z"
            fill="#E0F2FE"
            stroke="#1E293B"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M12.2 22h15.6l-.8 6H13l-.8-6z" fill="#1D4ED8" />
          <path
            d="M9 16h22v-3a2 2 0 0 0-2-2H11a2 2 0 0 0-2 2v3z"
            fill="#38BDF8"
            stroke="#1E293B"
            strokeWidth="2"
          />
          <path
            d="M16 7c0-1.5 1.5-2 1.5-3.5M23 7c0-1.5 1.5-2 1.5-3.5"
            stroke="#0EA5E9"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'cashier':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" fill="none">
          <rect
            x="8"
            y="18"
            width="24"
            height="14"
            rx="3"
            fill="#E0F2FE"
            stroke="#1E293B"
            strokeWidth="2"
          />
          <rect
            x="12"
            y="8"
            width="16"
            height="10"
            rx="2"
            fill="#1D4ED8"
            stroke="#1E293B"
            strokeWidth="2"
          />
          <path d="M15 12h10M15 15h6" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="14" cy="23" r="1.5" fill="#1D4ED8" />
          <circle cx="20" cy="23" r="1.5" fill="#1D4ED8" />
          <circle cx="26" cy="23" r="1.5" fill="#0EA5E9" />
          <rect x="13" y="27" width="14" height="2.5" rx="1" fill="#38BDF8" />
        </svg>
      );

    case 'chef':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" fill="none">
          <path
            d="M12 22v8h16v-8c3.3 0 6-2.5 6-5.5S31.3 11 28 11c-.6 0-1.2.1-1.8.3A7 7 0 0 0 20 7a7 7 0 0 0-6.2 4.3c-.6-.2-1.2-.3-1.8-.3-3.3 0-6 2.5-6 5.5S8.7 22 12 22z"
            fill="#E0F2FE"
            stroke="#1E293B"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect
            x="12"
            y="26"
            width="16"
            height="5"
            rx="1.5"
            fill="#1D4ED8"
            stroke="#1E293B"
            strokeWidth="2"
          />
          <path
            d="M16 17v4M20 16v5M24 17v4"
            stroke="#0EA5E9"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'waiter':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" fill="none">
          <path
            d="M9 26a11 11 0 0 1 22 0H9z"
            fill="#38BDF8"
            stroke="#1E293B"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="20" cy="13" r="2.2" fill="#1D4ED8" stroke="#1E293B" strokeWidth="1.8" />
          <rect
            x="6"
            y="26"
            width="28"
            height="4"
            rx="2"
            fill="#1D4ED8"
            stroke="#1E293B"
            strokeWidth="2"
          />
          <path d="M14 21a6 6 0 0 1 6-5" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'maintenance':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" fill="none">
          <path
            d="M26.5 9.5a6.5 6.5 0 0 0-8.2 8.2L9.5 26.5a2.8 2.8 0 0 0 4 4l8.8-8.8a6.5 6.5 0 0 0 8.2-8.2l-3.8 3.8-3-3 3.8-3.8z"
            fill="#38BDF8"
            stroke="#1E293B"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="28" r="1.5" fill="#1D4ED8" />
        </svg>
      );

    case 'design':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" fill="none">
          <rect
            x="9"
            y="8"
            width="22"
            height="24"
            rx="3"
            fill="#E0F2FE"
            stroke="#1E293B"
            strokeWidth="2"
          />
          <path d="M14 14h12M14 19h8" stroke="#1D4ED8" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="24" cy="25" r="3.5" fill="#38BDF8" stroke="#1E293B" strokeWidth="1.8" />
        </svg>
      );

    case 'delivery':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" fill="none">
          <rect
            x="6"
            y="13"
            width="18"
            height="14"
            rx="2"
            fill="#1D4ED8"
            stroke="#1E293B"
            strokeWidth="2"
          />
          <path
            d="M24 17h6l4 5v5H24V17z"
            fill="#38BDF8"
            stroke="#1E293B"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="13" cy="29" r="3" fill="#FFFFFF" stroke="#1E293B" strokeWidth="2" />
          <circle cx="29" cy="29" r="3" fill="#FFFFFF" stroke="#1E293B" strokeWidth="2" />
        </svg>
      );

    case 'cleaning':
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" fill="none">
          <rect
            x="13"
            y="16"
            width="12"
            height="16"
            rx="3"
            fill="#38BDF8"
            stroke="#1E293B"
            strokeWidth="2"
          />
          <path
            d="M16 16v-4h6v4M13 11h11l3 2"
            stroke="#1E293B"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M29 10v4M27 12h4" stroke="#1D4ED8" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'all':
    default:
      return (
        <svg viewBox="0 0 40 40" className="w-9 h-9" fill="none">
          <rect
            x="8"
            y="8"
            width="10"
            height="10"
            rx="2.5"
            fill="#1D4ED8"
            stroke="#1E293B"
            strokeWidth="2"
          />
          <rect
            x="22"
            y="8"
            width="10"
            height="10"
            rx="2.5"
            fill="#38BDF8"
            stroke="#1E293B"
            strokeWidth="2"
          />
          <rect
            x="8"
            y="22"
            width="10"
            height="10"
            rx="2.5"
            fill="#E0F2FE"
            stroke="#1E293B"
            strokeWidth="2"
          />
          <rect
            x="22"
            y="22"
            width="10"
            height="10"
            rx="2.5"
            fill="#1D4ED8"
            stroke="#1E293B"
            strokeWidth="2"
          />
        </svg>
      );
  }
}

export default function CategoryIconStrip({
  title = 'اختر التخصص',
  items,
  selectedId,
  onSelect,
  onShowAll,
}: CategoryIconStripProps) {
  return (
    <div className="w-full py-2 md:hidden">
      <div className="flex items-center justify-between mb-3 px-1">
        <h2 className="text-base font-black text-slate-900">{title}</h2>
        {onShowAll && (
          <button
            type="button"
            onClick={onShowAll}
            className="text-xs font-bold text-primary-600 hover:text-primary-700"
          >
            عرض الكل
          </button>
        )}
      </div>

      <div className="flex items-start gap-3 overflow-x-auto pb-2 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
        {items.map((item) => {
          const isActive = selectedId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className="group flex flex-col items-center shrink-0 w-[76px] focus:outline-none"
            >
              <div
                className={`flex h-[68px] w-[68px] items-center justify-center rounded-2xl transition-all duration-200 ${
                  isActive
                    ? 'bg-primary-50 border-2 border-primary-600 shadow-sm scale-[1.03]'
                    : 'bg-white border border-slate-200/80 shadow-sm group-hover:border-primary-300 group-hover:bg-slate-50'
                }`}
              >
                <MaharaCategoryLogo iconKey={item.iconKey} />
              </div>
              <span
                className={`mt-2 text-center text-[11px] leading-tight line-clamp-2 ${
                  isActive ? 'font-black text-primary-700' : 'font-bold text-slate-700'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}