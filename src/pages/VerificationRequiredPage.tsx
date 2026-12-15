import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ShieldCheck, Lock, EyeOff, Scale, ArrowRight,
  Camera, Clock, AlertCircle, CheckCircle2
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

export default function VerificationRequiredPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const jobTitle = (location.state as { jobTitle?: string } | null)?.jobTitle;

  const p = profile as (typeof profile & {
    verification_status?: string;
    verification_rejection_reason?: string | null;
  }) | null;

  const isPending = p?.verification_status === 'pending';
  const isRejected = p?.verification_status === 'rejected';
  const isVerified = Boolean(p?.is_verified);

  return (
    <div className="min-h-[82vh] bg-[#F8FAFC] py-8 px-4" dir="rtl">
      <div className="mx-auto max-w-xl space-y-5">
        <button
          type="button"
          onClick={() => navigate('/jobs')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-[#312E81]"
        >
          <ArrowRight size={16} />
          <span>العودة إلى الشفتات المتاحة</span>
        </button>

        <div className="bg-white rounded-3xl border border-slate-200/85 p-6 sm:p-8 shadow-xs space-y-6">
          {/* الأيقونة والعنوان */}
          <div className="text-center space-y-3">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#EEF2FF] to-teal-50 border border-indigo-100 text-[#312E81]">
              <ShieldCheck size={34} className="text-[#0D9488]" />
            </div>

            <h1 className="text-xl sm:text-2xl font-black text-slate-900 leading-snug">
              يرجى توثيق الهوية لتتمكن من التقديم على الشفت
            </h1>

            {jobTitle && (
              <p className="inline-block rounded-full bg-indigo-50 px-3.5 py-1 text-xs font-bold text-[#312E81]">
                الشفت المختار: {jobTitle}
              </p>
            )}

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              لضمان بيئة عمل آمنة وموثوقة في منصة <strong>«مِهره»</strong>، يشترط توثيق الهوية الشخصية مرة واحدة فقط قبل التقديم على الشفتات واستلام المستحقات المالية.
            </p>
          </div>

          {/* تنبيه حالة الطلب إن وجد */}
          {isVerified && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3">
              <CheckCircle2 size={20} className="text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <p className="font-black text-emerald-900">تم توثيق حسابك بنجاح!</p>
                <p className="text-emerald-700">يمكنك الآن العودة والتقديم على جميع الشفتات المتاحة فوراً.</p>
              </div>
            </div>
          )}

          {isPending && !isVerified && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3">
              <Clock size={20} className="text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <p className="font-black text-amber-900">طلب التوثيق قيد المراجعة حالياً</p>
                <p className="text-amber-800 leading-relaxed">
                  لقد استلمنا صور وثيقتك بنجاح، ويقوم فريق الإدارة بمراجعتها الآن. سيصلك إشعار فور التفعيل لتتمكن من التقديم مباشرة.
                </p>
              </div>
            </div>
          )}

          {isRejected && !isVerified && (
            <div className="rounded-2xl bg-error-50 border border-error-200 p-4 flex items-start gap-3">
              <AlertCircle size={20} className="text-error-600 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <p className="font-black text-error-900">تم رفض طلب التوثيق السابق</p>
                {p?.verification_rejection_reason && (
                  <p className="text-error-800 font-bold">
                    السبب: {p.verification_rejection_reason}
                  </p>
                )}
                <p className="text-error-700">يرجى إعادة تصوير الوثيقة بوضوح لإتمام التوثيق.</p>
              </div>
            </div>
          )}

          {/* بطاقات طمأنة العميل وحفظ الحقوق */}
          <div className="space-y-3 rounded-2xl bg-slate-50 border border-slate-100 p-4">
            <h2 className="text-xs font-black text-slate-800">
              كيف نحمي بياناتك ونحفظ حقوقك في مِهره؟
            </h2>

            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white border border-slate-200/80 text-[#312E81]">
                <EyeOff size={16} />
              </div>
              <div>
                <p className="text-xs font-extrabold text-slate-800">سرية تامة وعدم اطلاع أي طرف خارجي</p>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  تُحفظ صور وثائقك في خوادم مشفّرة وخاصة، ولا يمكن لأي مطعم أو كافيه أو مستخدم آخر الاطلاع عليها إطلاقاً؛ يقتصر الاطلاع على فريق التحقق المختص فقط.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white border border-slate-200/80 text-[#0D9488]">
                <Scale size={16} />
              </div>
              <div>
                <p className="text-xs font-extrabold text-slate-800">ضمان حقوقك المالية والمهنية</p>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  توثيق الحساب يحمي حقك في أجور الشفتات، ويمنع انتحال الهوية، ويمنحك شارة «موثّق ✓» التي ترفع فرص قبولك لدى المنشآت.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white border border-slate-200/80 text-indigo-600">
                <Lock size={16} />
              </div>
              <div>
                <p className="text-xs font-extrabold text-slate-800">التقاط مباشر بالكاميرا فقط</p>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  يتم التصوير مباشرة عبر كاميرا جهازك (الوجه الأمامي، الوجه الخلفي، وصورة سيلفي مع الوثيقة) لضمان أعلى درجات الأمان والمصداقية.
                </p>
              </div>
            </div>
          </div>

          {/* أزرار الإجراء */}
          <div className="space-y-2.5 pt-1">
            {isVerified ? (
              <Link
                to="/jobs"
                style={{ background: 'linear-gradient(270deg, #3730A3 0%, #0D9488 100%)' }}
                className="w-full py-3.5 rounded-2xl text-white text-sm font-extrabold shadow-sm flex items-center justify-center gap-2 hover:opacity-95"
              >
                <span>الذهاب للتقديم على الشفتات</span>
              </Link>
            ) : (
              <Link
                to="/verify-identity"
                style={{ background: 'linear-gradient(270deg, #3730A3 0%, #0D9488 100%)' }}
                className="w-full py-3.5 rounded-2xl text-white text-sm font-extrabold shadow-sm flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.99] transition-all"
              >
                <Camera size={18} />
                <span>{isPending ? 'تحديث صور التوثيق' : 'توثيق الهوية الآن'}</span>
              </Link>
            )}

            <p className="text-center text-[11px] text-slate-400">
              بمتابعتك للتوثيق فإنك توافق على{' '}
              <Link to="/privacy" className="font-bold text-[#312E81] underline">
                سياسة الخصوصية
              </Link>{' '}
              و{' '}
              <Link to="/terms" className="font-bold text-[#312E81] underline">
                الشروط والأحكام
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}