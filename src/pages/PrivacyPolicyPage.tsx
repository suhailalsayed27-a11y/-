import { Link } from 'react-router-dom';
import {
  Shield, Lock, EyeOff, FileCheck, Cookie, Mail, Globe, ArrowRight, Server
} from 'lucide-react';

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4" dir="rtl">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* زر العودة */}
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[#312E81] hover:underline"
          >
            <ArrowRight size={16} />
            العودة إلى الرئيسية
          </Link>
        </div>

        {/* الترويسة */}
        <div className="rounded-3xl bg-gradient-to-l from-[#312E81] to-[#0D9488] p-6 sm:p-8 text-white shadow-lg">
          <div className="flex items-center gap-3 mb-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-sm">
              <Shield size={26} />
            </div>
            <div>
              <span className="text-xs font-bold text-teal-200">الوثيقة الموحدة لسياسات منصة مِهرة (MAHRA)</span>
              <h1 className="text-2xl sm:text-3xl font-black">سياسة الخصوصية وحماية البيانات</h1>
            </div>
          </div>
          <p className="text-sm text-white/90 leading-relaxed max-w-2xl">
            تلتزم منصة مِهرة (mihraplatform.com) بحماية خصوصية المستخدمين وبياناتهم الشخصية، وتطبيق أعلى معايير الأمان والتشفير لحفظ وثائق الهوية والمعلومات الحساسة.
          </p>
          <div className="mt-4 flex flex-wrap gap-3 text-xs text-white/85">
            <span className="rounded-full bg-white/15 px-3 py-1">الموقع الإلكتروني: mihraplatform.com</span>
            <span className="rounded-full bg-white/15 px-3 py-1">النطاق القانوني: الجمهورية اليمنية</span>
            <span className="rounded-full bg-white/15 px-3 py-1">آخر تحديث: 2026</span>
          </div>
        </div>

        {/* المحتوى */}
        <div className="rounded-3xl bg-white p-6 sm:p-8 shadow-sm border border-slate-200/80 space-y-8 text-slate-700 leading-relaxed">
          {/* أولاً */}
          <section className="space-y-2.5">
            <h2 className="text-lg font-black text-[#312E81] flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EEF2FF] text-xs font-black text-[#312E81]">1</span>
              المقدمة ونطاق السياسة
            </h2>
            <p className="text-sm">
              مِهرة منصة إلكترونية تهدف إلى ربط أصحاب المهارات بالعملاء، وتوفير فرص متنوعة للعمل، من خلال بيئة رقمية تساعد على عرض الخدمات وطلبها، ونشر فرص العمل والتقديم عليها.
            </p>
            <p className="text-sm">
              تهدف هذه السياسة إلى توضيح كيفية جمع واستخدام وحماية البيانات الشخصية لمستخدمي المنصة، وتعزيز الثقة والشفافية بين جميع الأطراف.
            </p>
          </section>

          {/* ثانياً */}
          <section className="space-y-2.5">
            <h2 className="text-lg font-black text-[#312E81] flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EEF2FF] text-xs font-black text-[#312E81]">2</span>
              البيانات التي نجمعها وكيفية استخدامها
            </h2>
            <p className="text-sm">
              تلتزم مِهرة بحماية بيانات المستخدمين والمعلومات الشخصية التي يتم جمعها أثناء التسجيل واستخدام المنصة (مثل الاسم، رقم الهاتف، البريد الإلكتروني، المدينة، الخبرات المهنية، وسجل الطلبات).
            </p>
            <p className="text-sm">
              تُستخدم البيانات لإدارة الحسابات، وتقديم الخدمات، ومعالجة الطلبات، وتوثيق الحسابات، وتحسين تجربة المستخدم، وإرسال الإشعارات اللازمة.
            </p>
            <p className="text-sm font-bold text-slate-800">
              ولا يتم بيع البيانات الشخصية للمستخدمين لأي جهة كانت، وتتم مشاركتها فقط عند الضرورة القصوى مع مزودي الخدمات التقنية والدفع المعتمدين لتشغيل المنصة أو الجهات المختصة وفق القانون.
            </p>
          </section>

          {/* ثالثاً: الحماية الصارمة لصور الهوية (قسم مميز) */}
          <section className="rounded-2xl border-2 border-[#0D9488]/30 bg-teal-50/40 p-5 sm:p-6 space-y-3">
            <div className="flex items-center gap-2.5 text-[#0D9488]">
              <Lock size={22} className="shrink-0" />
              <h2 className="text-lg font-black text-slate-900">
                الحماية الصارمة لصور الهوية الشخصية ووثائق التحقق
              </h2>
            </div>
            <p className="text-sm text-slate-700">
              تخضع صور البطاقة الشخصية أو جواز السفر وصورة التحقق الذاتي (السيلفي) المرفوعة لتوثيق الحساب لسياسة حماية وأمان صارمة وغير قابلة للتساهل:
            </p>
            <ul className="space-y-2 text-sm text-slate-700 list-disc pr-5">
              <li>
                <strong>تخزين مشفّر ومعزول تماماً:</strong> تُحفظ جميع صور الهوية ووثائق التحقق في خوادم تخزين خاصة ومشفّرة بالكامل (Private Encrypted Storage) ولا تُنشر في أي رابط عام.
              </li>
              <li>
                <strong>حظر العرض والمشاركة مع أي طرف خارجي:</strong> لا يُسمح لأي عميل أو منشأة أو مطعم أو مستخدم آخر بالاطلاع على صور هويتك أو تحميلها تحت أي ظرف؛ ما يظهر للطرف الآخر هو <strong>شارة «حساب موثق»</strong> فقط.
              </li>
              <li>
                <strong>قصر الاطلاع على فريق التوثيق المخوّل:</strong> يقتصر الوصول إلى صور الوثائق على فريق المراجعة والأمان المخوّل في إدارة مِهرة عبر روابط مؤقتة ومؤمّنة، وذلك لغرض مطابقة الهوية ومنع الحسابات الوهمية والاحتيال حصراً.
              </li>
              <li>
                <strong>الحذف عند إغلاق الحساب:</strong> يحق للمستخدم طلب إغلاق حسابه وحذف وثائق التحقق المرتبطة به وفق الإجراءات المعتمدة، ما لم يكن هناك التزام قانوني أو نزاع مالي قائم يستوجب الاحتفاظ المؤقت بها.
              </li>
            </ul>
            <div className="flex items-center gap-2 pt-1 text-xs font-bold text-[#312E81]">
              <EyeOff size={16} />
              <span>لا يتم استخدام صور الهوية في أي أغراض تسويقية أو إعلانية أو مشاركتها مع أطراف ثالثة.</span>
            </div>
          </section>

          {/* رابعاً */}
          <section className="space-y-2.5">
            <h2 className="text-lg font-black text-[#312E81] flex items-center gap-2">
              <FileCheck size={20} className="text-[#0D9488]" />
              التحقق من الحسابات
            </h2>
            <p className="text-sm">
              يجوز لمِهرة طلب معلومات أو مستندات إضافية للتحقق من هوية المستخدمين أو بيانات مقدمي الخدمات وأصحاب الأعمال.
            </p>
            <p className="text-sm">
              ويهدف التحقق إلى تعزيز الثقة والحد من الحسابات الوهمية والاحتيال، ولا يعني ضمان جودة الخدمات أو سلوك المستخدم خارج نطاق أحكام المنصة.
            </p>
          </section>

          {/* خامساً */}
          <section className="space-y-2.5">
            <h2 className="text-lg font-black text-[#312E81] flex items-center gap-2">
              <Cookie size={20} className="text-[#0D9488]" />
              سياسة ملفات تعريف الارتباط (Cookies)
            </h2>
            <p className="text-sm">
              قد تستخدم مِهرة ملفات تعريف الارتباط وتقنيات مشابهة لتشغيل الموقع، وإدارة جلسات المستخدمين، وحفظ التفضيلات، وتحليل الأداء وتحسين تجربة الاستخدام.
            </p>
            <p className="text-sm">
              ويجوز للمستخدم إدارة إعدادات ملفات تعريف الارتباط من خلال المتصفح أو أدوات الموافقة المتاحة في الموقع.
            </p>
          </section>

          {/* سادساً */}
          <section className="space-y-2.5">
            <h2 className="text-lg font-black text-[#312E81] flex items-center gap-2">
              <Server size={20} className="text-[#0D9488]" />
              أمن المعلومات وتعديل السياسة
            </h2>
            <p className="text-sm">
              نطبق ضوابط تقنية وإدارية لحماية البيانات من الوصول غير المصرح به أو التعديل أو الفقدان. وتحتفظ مِهرة بحق تحديث هذه السياسة عند الحاجة مع نشر النسخة المحدثة على الموقع، وطلب موافقة المستخدم مجدداً عند إجراء تعديلات جوهرية.
            </p>
          </section>

          {/* التواصل */}
          <section className="rounded-2xl bg-slate-50 border border-slate-200/80 p-5 space-y-2">
            <h3 className="font-black text-slate-900">التواصل والدعم بشأن الخصوصية</h3>
            <p className="text-sm text-slate-600">
              للاستفسارات أو الطلبات المتعلقة ببياناتك الشخصية أو سياسة الخصوصية، يمكنك التواصل معنا عبر:
            </p>
            <div className="flex flex-wrap gap-4 pt-1 text-sm font-bold text-[#312E81]">
              <span className="inline-flex items-center gap-1.5">
                <Globe size={16} />
                mihraplatform.com
              </span>
              <span className="inline-flex items-center gap-1.5" dir="ltr">
                <Mail size={16} />
                support@mihraplatform.com
              </span>
            </div>
          </section>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>مِهرة (MAHRA) — منصة تربط أصحاب المهارات بالعملاء وتفتح آفاقاً جديدة للفرص.</span>
            <Link to="/terms" className="font-bold text-[#312E81] hover:underline">
              الانتقال إلى شروط الاستخدام ←
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}