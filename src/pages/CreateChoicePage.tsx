import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Loader2,
  MapPin,
  Sparkles,
  UserCheck,
  Building2,
  Users,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { DEFAULT_CITY } from '@/types';

export default function CreateChoicePage() {
  const navigate = useNavigate();
  const { profile, session, loading: authLoading } = useAuth();

  const isBusiness = (profile?.account_type as string) === 'business';

  useEffect(() => {
    if (!authLoading && !session) {
      navigate('/auth/signin', { state: { from: '/create' } });
    }
  }, [authLoading, session, navigate]);

  if (authLoading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center">
        <Loader2 size={32} className="animate-spin text-primary-600" />
      </div>
    );
  }

  if (!session) return null;

  // في حال دخول حساب منشأة بالخطأ إلى هذه الصفحة
  if (isBusiness) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-slate-50/70 flex items-center justify-center px-4 py-12">
        <div className="max-w-lg w-full rounded-3xl bg-white p-8 border border-slate-200/80 shadow-xl shadow-slate-200/40 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-50 text-primary-600 mb-5">
            <Building2 size={30} />
          </div>
          <h1 className="text-xl font-black text-slate-900 mb-2">
            هذه الصفحة مخصصة لحسابات الأفراد
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-6">
            بصفتك صاحب منشأة، يمكنك نشر طلب شفت جديد أو استعراض الموظفين المتاحين في {DEFAULT_CITY} مباشرة.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link to="/post-job" className="btn-primary">
              <Briefcase size={16} />
              طلب شفت جديد
            </Link>
            <Link
              to="/talents"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-100 px-5 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-200 transition-colors"
            >
              <Users size={16} />
              الموظفون المتاحون
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-[calc(100vh-4rem)] overflow-hidden bg-gradient-to-b from-slate-50 via-white to-slate-50/80 pb-24 md:pb-16">
      {/* إضاءة خلفية ناعمة لإبراز البطاقات */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-80 max-w-4xl rounded-full bg-gradient-to-r from-[#414998]/10 via-primary-500/10 to-[#2d9dcc]/10 blur-3xl"
      />

      <div className="relative mx-auto max-w-4xl px-4 pt-6 sm:pt-10">
        {/* زر الرجوع */}
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors mb-6"
        >
          <ArrowRight size={16} />
          <span>رجوع</span>
        </button>

        {/* ترويسة الصفحة */}
        <div className="text-center max-w-xl mx-auto mb-10 sm:mb-12">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-primary-200/70 bg-primary-50/80 px-3.5 py-1 text-xs font-bold text-primary-700 mb-4 shadow-2xs">
            <MapPin size={13} />
            <span>بوابة الأفراد والكوادر • {DEFAULT_CITY}</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
            ماذا تود أن تضيف اليوم؟
          </h1>
          <p className="mt-2.5 text-sm sm:text-base text-slate-500 leading-relaxed">
            اختر الطريقة الأنسب لعرض مهاراتك واستقبال الفرص وطلبات العمل في {DEFAULT_CITY}
          </p>
        </div>

        {/* البطاقتان */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-7">
          {/* البطاقة الأولى: انشر خدمتك */}
          <Link
            to="/add-skill"
            className="group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-7 sm:p-8 shadow-lg shadow-slate-200/40 transition-all duration-300 hover:-translate-y-1.5 hover:border-primary-400 hover:shadow-2xl hover:shadow-primary-600/15 focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            {/* شريط علوي متدرج عند التحويم */}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-l from-[#414998] via-primary-600 to-[#2d9dcc] opacity-80 transition-opacity duration-300 group-hover:opacity-100"
            />

            <div>
              {/* رأس البطاقة */}
              <div className="flex items-start justify-between gap-4 mb-6">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#414998] to-[#2d9dcc] text-white shadow-lg shadow-primary-600/25 transition-transform duration-300 group-hover:scale-105">
                  <Sparkles size={30} strokeWidth={2} />
                </div>

                <span className="rounded-full bg-primary-50 px-3 py-1 text-[11px] font-black text-primary-700 border border-primary-100">
                  خدمات ومهارات مستقلة
                </span>
              </div>

              {/* العنوان والوصف */}
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 group-hover:text-primary-700 transition-colors">
                انشر خدمتك
              </h2>
              <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                اعرض خدمة أو مهارة محددة بسعر واضح وصور من نماذج أعمالك ليتمكن العملاء وأصحاب المشاريع من طلبها مباشرة.
              </p>

              {/* المميزات */}
              <ul className="mt-6 space-y-2.5 border-t border-slate-100 pt-5 text-xs sm:text-sm font-medium text-slate-600">
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-primary-600 shrink-0" />
                  <span>تحديد سعر الخدمة أو أجر الشفت المتوقع</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-primary-600 shrink-0" />
                  <span>إرفاق صور أعمالك وشهاداتك المهنية</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-primary-600 shrink-0" />
                  <span>الظهور في قسم «الخبرات والخدمات»</span>
                </li>
              </ul>
            </div>

            {/* زر الإجراء السفلي */}
            <div className="mt-8 flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3.5 text-sm font-black text-slate-800 transition-all duration-300 group-hover:bg-gradient-to-l group-hover:from-[#414998] group-hover:to-[#2d9dcc] group-hover:text-white">
              <span>ابدأ بنشر خدمتك</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-primary-600 shadow-2xs transition-transform duration-300 group-hover:-translate-x-1">
                <ArrowLeft size={16} />
              </span>
            </div>
          </Link>

          {/* البطاقة الثانية: أضف خبرتك */}
          <Link
            to="/profile?focus=experience"
            className="group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-7 sm:p-8 shadow-lg shadow-slate-200/40 transition-all duration-300 hover:-translate-y-1.5 hover:border-emerald-400 hover:shadow-2xl hover:shadow-emerald-600/15 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            {/* شريط علوي زمردي أنيق */}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-l from-emerald-600 via-teal-500 to-cyan-500 opacity-80 transition-opacity duration-300 group-hover:opacity-100"
            />

            <div>
              {/* رأس البطاقة */}
              <div className="flex items-start justify-between gap-4 mb-6">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-500 text-white shadow-lg shadow-emerald-600/25 transition-transform duration-300 group-hover:scale-105">
                  <UserCheck size={30} strokeWidth={2} />
                </div>

                <span className="rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-black text-emerald-700 border border-emerald-100">
                  للشفتات والعمل الجزئي
                </span>
              </div>

              {/* العنوان والوصف */}
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 group-hover:text-emerald-700 transition-colors">
                أضف خبرتك
              </h2>
              <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                حدّث تخصصك المهني، سنوات خبرتك، والحي السكني لتظهر بطاقتك للمطاعم والكافيهات وتستقبل عروض الشفتات الفورية.
              </p>

              {/* المميزات */}
              <ul className="mt-6 space-y-2.5 border-t border-slate-100 pt-5 text-xs sm:text-sm font-medium text-slate-600">
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                  <span>تفعيل حالة «متاح للشفتات الفورية»</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                  <span>تحديد تخصصاتك (باريستا، كاشير، طباخ، نادل...)</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                  <span>الظهور المباشر في «الموظفون المتاحون»</span>
                </li>
              </ul>
            </div>

            {/* زر الإجراء السفلي */}
            <div className="mt-8 flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3.5 text-sm font-black text-slate-800 transition-all duration-300 group-hover:bg-gradient-to-l group-hover:from-emerald-600 group-hover:to-teal-500 group-hover:text-white">
              <span>أكمل ملف خبرتك الآن</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-emerald-600 shadow-2xs transition-transform duration-300 group-hover:-translate-x-1">
                <ArrowLeft size={16} />
              </span>
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
}