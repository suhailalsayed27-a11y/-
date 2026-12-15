import { Link } from 'react-router-dom';
import {
  FileText, ArrowRight, Scale, ShieldCheck, Wallet, AlertCircle, Globe, Mail
} from 'lucide-react';

export default function TermsPage() {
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
              <FileText size={26} />
            </div>
            <div>
              <span className="text-xs font-bold text-teal-200">الوثيقة الموحدة لسياسات منصة مِهرة (MAHRA)</span>
              <h1 className="text-2xl sm:text-3xl font-black">شروط الاستخدام والأحكام</h1>
            </div>
          </div>
          <p className="text-sm text-white/90 leading-relaxed max-w-2xl">
            تنظم هذه الوثيقة استخدام منصة مِهرة (mihraplatform.com)، وتحدد حقوق والتزامات جميع الأطراف لتعزيز الثقة والشفافية.
          </p>
          <div className="mt-4 flex flex-wrap gap-3 text-xs text-white/85">
            <span className="rounded-full bg-white/15 px-3 py-1">اسم المنصة: مِهرة (MAHRA)</span>
            <span className="rounded-full bg-white/15 px-3 py-1">الموقع الإلكتروني: mihraplatform.com</span>
            <span className="rounded-full bg-white/15 px-3 py-1">القانون الواجب التطبيق: الجمهورية اليمنية</span>
          </div>
        </div>

        {/* البنود الكاملة */}
        <div className="rounded-3xl bg-white p-6 sm:p-8 shadow-sm border border-slate-200/80 space-y-7 text-slate-700 leading-relaxed">
          {/* أولاً */}
          <section className="space-y-2">
            <h2 className="text-lg font-black text-[#312E81]">أولاً: المقدمة</h2>
            <p className="text-sm">
              مِهرة منصة إلكترونية تهدف إلى ربط أصحاب المهارات بالعملاء، وتوفير فرص متنوعة للعمل، من خلال بيئة رقمية تساعد على عرض الخدمات وطلبها، ونشر فرص العمل والتقديم عليها.
            </p>
            <p className="text-sm">
              تهدف هذه الوثيقة إلى تنظيم استخدام المنصة، وتحديد حقوق والتزامات المستخدمين، وتعزيز الثقة والشفافية بين جميع الأطراف.
            </p>
          </section>

          {/* ثانياً */}
          <section className="space-y-2">
            <h2 className="text-lg font-black text-[#312E81]">ثانياً: الشروط والأحكام العامة</h2>
            <p className="text-sm">
              يلتزم جميع مستخدمي المنصة بتقديم معلومات صحيحة ودقيقة، والمحافظة على سرية حساباتهم، واستخدام المنصة للأغراض المسموح بها.
            </p>
            <p className="text-sm">
              تعمل مِهرة كوسيط إلكتروني يربط العملاء بمقدمي الخدمات، وأصحاب الأعمال بالباحثين عن فرص العمل، ولا تعتبر طرفاً في العلاقة الوظيفية أو مقدماً للخدمة لمجرد استخدام المنصة.
            </p>
          </section>

          {/* ثالثاً */}
          <section className="space-y-2">
            <h2 className="text-lg font-black text-[#312E81]">ثالثاً: سياسة الخصوصية وحماية الهوية</h2>
            <p className="text-sm">
              تلتزم مِهرة بحماية بيانات المستخدمين والمعلومات الشخصية التي يتم جمعها أثناء التسجيل واستخدام المنصة، وتخضع جميع وثائق وصور الهوية الشخصية لتشفير وحماية صارمة تمنع مشاركتها مع أي طرف خارجي. لمزيد من التفاصيل يُرجى مراجعة{' '}
              <Link to="/privacy" className="font-bold text-[#0D9488] underline">
                صفحة سياسة الخصوصية
              </Link>
              .
            </p>
          </section>

          {/* رابعاً */}
          <section className="space-y-2">
            <h2 className="text-lg font-black text-[#312E81]">رابعاً: سياسة تقديم الخدمات</h2>
            <p className="text-sm">
              يلتزم مقدم الخدمة بتقديم معلومات صحيحة عن مهاراته وخدماته وأسعاره، وتنفيذ الطلبات وفق الاتفاق مع العميل.
            </p>
            <p className="text-sm">
              كما يلتزم العميل بتوضيح متطلباته والالتزام بالمبالغ المتفق عليها.
            </p>
            <p className="text-sm">
              ويجب أن تتم الطلبات من خلال المنصة وفق مراحل الطلب المعتمدة، ابتداءً من إرسال الطلب وحتى تأكيد استلام الخدمة وإتمام المعاملة.
            </p>
          </section>

          {/* خامساً */}
          <section className="space-y-2">
            <h2 className="text-lg font-black text-[#312E81]">خامساً: سياسة فرص العمل والتوظيف</h2>
            <p className="text-sm">
              تتيح مِهرة لأصحاب الأعمال والمنشآت نشر فرص العمل واستقبال طلبات المتقدمين.
            </p>
            <p className="text-sm">
              يلتزم صاحب العمل بتوضيح طبيعة الوظيفة والمهام والراتب وساعات العمل والموقع والشروط المطلوبة. كما يلتزم المتقدم بتقديم معلومات صحيحة عن مؤهلاته وخبراته.
            </p>
            <p className="text-sm">
              ويُمنع نشر الوظائف الوهمية أو المضللة أو التي تتضمن ممارسات احتيالية أو مخالفة للقوانين.
            </p>
          </section>

          {/* سادساً: الدفع والعمولات */}
          <section className="rounded-2xl bg-[#EEF2FF]/60 border border-[#312E81]/15 p-5 space-y-2.5">
            <h2 className="text-lg font-black text-[#312E81] flex items-center gap-2">
              <Wallet size={20} className="text-[#0D9488]" />
              سادساً: سياسة الدفع والعمولات
            </h2>
            <p className="text-sm">
              تعتمد مِهرة عمولة أساسية بنسبة <strong>5%</strong> من قيمة طلب الخدمة، موزعة على النحو التالي:
            </p>
            <ul className="list-disc pr-5 text-sm font-bold text-slate-800 space-y-1">
              <li>2.5% على العميل.</li>
              <li>2.5% على مقدم الخدمة.</li>
            </ul>
            <p className="text-sm">
              ويتم توضيح جميع المبالغ والعمولات قبل تأكيد الطلب. وتتم عمليات الدفع من خلال وسائل الدفع المتاحة والمعتمدة في المنصة، ويتم تحويل مستحقات مقدم الخدمة بعد تأكيد استلام الخدمة وفق آلية الدفع المعتمدة.
            </p>
            <p className="text-sm font-semibold text-[#312E81]">
              ولا تطبق عمولة الخدمات تلقائياً على الرواتب أو الأجور الناتجة عن فرص العمل.
            </p>
          </section>

          {/* سابعاً */}
          <section className="space-y-2">
            <h2 className="text-lg font-black text-[#312E81]">سابعاً: سياسة الإلغاء والاسترداد</h2>
            <p className="text-sm">
              يجوز إلغاء طلب الخدمة وفق حالة الطلب ومرحلة التنفيذ. وفي حال عدم تنفيذ الخدمة أو وجود اختلاف جوهري عن الاتفاق، يحق للعميل تقديم طلب مراجعة واسترداد.
            </p>
            <p className="text-sm">
              تتم دراسة الطلب بناءً على تفاصيل المعاملة والأدلة المتاحة، ويحدد الاسترداد وفق نتيجة المراجعة والالتزامات القانونية وشروط مزود الدفع.
            </p>
          </section>

          {/* ثامناً */}
          <section className="space-y-2">
            <h2 className="text-lg font-black text-[#312E81] flex items-center gap-2">
              <Scale size={20} className="text-[#0D9488]" />
              ثامناً: سياسة النزاعات والشكاوى
            </h2>
            <p className="text-sm">
              تتيح مِهرة للمستخدمين تقديم الشكاوى المتعلقة بالخدمات أو فرص العمل أو المدفوعات أو إساءة الاستخدام.
            </p>
            <p className="text-sm">
              تقوم إدارة المنصة بمراجعة الشكوى والتحقق من المعلومات والتواصل مع الأطراف المعنية عند الحاجة، واتخاذ الإجراء المناسب. وقد تشمل الإجراءات تسوية النزاع أو إزالة المحتوى المخالف أو تعليق الحساب عند ثبوت المخالفة.
            </p>
          </section>

          {/* تاسعاً */}
          <section className="space-y-2">
            <h2 className="text-lg font-black text-[#312E81] flex items-center gap-2">
              <AlertCircle size={20} className="text-rose-600" />
              تاسعاً: سياسة الاستخدام المقبول
            </h2>
            <p className="text-sm">
              يُمنع استخدام المنصة في الاحتيال أو التضليل أو الإساءة أو التهديد أو التحرش أو نشر المعلومات المزيفة أو المحتوى المخالف للقانون.
            </p>
            <p className="text-sm">
              كما يُمنع إنشاء حسابات وهمية أو استخدام المنصة للإضرار بالمستخدمين الآخرين أو التحايل على نظام العمولات. وتحتفظ مِهرة بحق اتخاذ الإجراءات المناسبة بحق الحسابات المخالفة.
            </p>
          </section>

          {/* عاشراً */}
          <section className="space-y-2">
            <h2 className="text-lg font-black text-[#312E81]">عاشراً: سياسة التقييمات والمراجعات</h2>
            <p className="text-sm">
              يحق للمستخدمين تقديم تقييمات ومراجعات تعكس تجاربهم الفعلية مع الخدمات. ويجب أن تكون التقييمات صادقة وموضوعية وخالية من الإساءة أو التلاعب أو التقييمات الوهمية. وتحتفظ مِهرة بحق مراجعة وحذف التقييمات المخالفة لهذه السياسة.
            </p>
          </section>

          {/* الحادي عشر */}
          <section className="space-y-2">
            <h2 className="text-lg font-black text-[#312E81] flex items-center gap-2">
              <ShieldCheck size={20} className="text-[#0D9488]" />
              الحادي عشر: سياسة التحقق من الحسابات وحماية الهوية
            </h2>
            <p className="text-sm">
              يجوز لمِهرة طلب معلومات أو مستندات إضافية للتحقق من هوية المستخدمين أو بيانات مقدمي الخدمات وأصحاب الأعمال. وتُحفظ صور الهوية ووثائق التحقق في بيئة مشفّرة ومغلقة لا يُسمح لأي طرف خارجي بالاطلاع عليها، ويقتصر فحصها على فريق الأمان المختص في المنصة.
            </p>
            <p className="text-sm">
              ويهدف التحقق إلى تعزيز الثقة والحد من الحسابات الوهمية والاحتيال، ولا يعني ضمان جودة الخدمات أو سلوك المستخدم.
            </p>
          </section>

          {/* الثاني عشر */}
          <section className="space-y-2">
            <h2 className="text-lg font-black text-[#312E81]">الثاني عشر: سياسة الملكية الفكرية</h2>
            <p className="text-sm">
              تحتفظ مِهرة بحقوق الملكية الفكرية المتعلقة باسم المنصة وشعارها وتصميماتها وأنظمتها ومحتواها الأصلي. ويحتفظ المستخدمون بحقوقهم في المحتوى الذي يملكونه، مع منح المنصة حق استخدامه بالقدر اللازم لتشغيل الخدمات وعرض المحتوى وفق هذه السياسات. ويُمنع استخدام العلامة التجارية أو نسخ محتوى المنصة دون تصريح أو سند قانوني.
            </p>
          </section>

          {/* الثالث عشر */}
          <section className="space-y-2">
            <h2 className="text-lg font-black text-[#312E81]">الثالث عشر: سياسة ملفات تعريف الارتباط (Cookies)</h2>
            <p className="text-sm">
              قد تستخدم مِهرة ملفات تعريف الارتباط وتقنيات مشابهة لتشغيل الموقع، وإدارة جلسات المستخدمين، وحفظ التفضيلات، وتحليل الأداء وتحسين تجربة الاستخدام. ويجوز للمستخدم إدارة إعدادات ملفات تعريف الارتباط من خلال المتصفح أو أدوات الموافقة المتاحة في الموقع.
            </p>
          </section>

          {/* الرابع عشر */}
          <section className="space-y-2">
            <h2 className="text-lg font-black text-[#312E81]">الرابع عشر: تعليق الحسابات وإنهاؤها</h2>
            <p className="text-sm">
              تحتفظ مِهرة بحق تعليق الحساب أو تقييد استخدام بعض الخدمات أو إنهاء الحساب في حال مخالفة السياسات أو تقديم معلومات مزيفة أو ممارسة الاحتيال أو إساءة استخدام المنصة. ويتم التعامل مع الطلبات والمعاملات والالتزامات المالية القائمة وفق الإجراءات المعتمدة والقانون.
            </p>
          </section>

          {/* الخامس عشر */}
          <section className="space-y-2">
            <h2 className="text-lg font-black text-[#312E81]">الخامس عشر: تعديل السياسات</h2>
            <p className="text-sm">
              تحتفظ مِهرة بحق تحديث هذه الوثيقة أو تعديل أي من سياساتها عند الحاجة، مع توضيح تاريخ آخر تحديث ونشر النسخة الجديدة على الموقع. ويتم طلب موافقة المستخدم مجدداً عند الحاجة، خصوصاً في التعديلات الجوهرية.
            </p>
          </section>

          {/* السادس عشر */}
          <section className="space-y-2">
            <h2 className="text-lg font-black text-[#312E81]">السادس عشر: القانون الواجب التطبيق</h2>
            <p className="text-sm">
              تخضع هذه الوثيقة للقوانين والأنظمة النافذة في <strong>الجمهورية اليمنية</strong>، وتفسر أحكامها وفقاً لها، مع مراعاة اختصاص الجهات القضائية والرسمية المختصة.
            </p>
          </section>

          {/* السابع عشر */}
          <section className="rounded-2xl bg-slate-50 border border-slate-200/80 p-5 space-y-2">
            <h2 className="text-base font-black text-[#312E81]">السابع عشر: التواصل والدعم</h2>
            <p className="text-sm text-slate-600">
              للاستفسارات أو الشكاوى المتعلقة بسياسات المنصة، يمكن التواصل عبر:
            </p>
            <div className="flex flex-wrap gap-4 pt-1 text-sm font-bold text-[#312E81]">
              <a
                href="https://mihraplatform.com"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 hover:underline"
              >
                <Globe size={16} />
                https://mihraplatform.com
              </a>
              <span className="inline-flex items-center gap-1.5" dir="ltr">
                <Mail size={16} />
                support@mihraplatform.com
              </span>
            </div>
          </section>

          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>مِهرة (MAHRA) — منصة تربط أصحاب المهارات بالعملاء وتفتح آفاقاً جديدة للفرص.</span>
            <Link to="/privacy" className="font-bold text-[#0D9488] hover:underline">
              الاطلاع على سياسة الخصوصية ←
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}