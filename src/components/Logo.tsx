interface LogoProps {
  className?: string;
  showText?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export default function Logo({ className = '', showText = true, size = 'md' }: LogoProps) {
  const sizes = {
    sm: { box: 'h-9 w-9', text: 'text-lg', sub: 'text-[10px]' },
    md: { box: 'h-12 w-12', text: 'text-xl', sub: 'text-xs' },
    lg: { box: 'h-16 w-16', text: 'text-3xl', sub: 'text-sm' },
  };
  const s = sizes[size];

  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <div
        className={`${s.box} flex items-center justify-center rounded-2xl bg-white border border-slate-200/80 p-1.5 shadow-lg shadow-primary-600/10 shrink-0`}
      >
        <img
          src="/logo.png"
          alt="مِهرة"
          className="h-full w-full object-contain"
        />
      </div>
      {showText && (
        <div className="flex flex-col leading-none">
          <span className={`${s.text} font-black text-slate-800`}>مِهرة</span>
          <span className={`${s.sub} text-slate-500 font-bold mt-1`}>
            شفتات المطاعم والكافيهات • صنعاء
          </span>
        </div>
      )}
    </div>
  );
}