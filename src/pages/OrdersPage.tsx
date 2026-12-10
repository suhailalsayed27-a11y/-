import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Inbox, Clock, CheckCircle, XCircle, Loader2, AlertTriangle,
  Timer, MessageSquare, Shield, X, Play, ShieldAlert,
  type LucideIcon, LayoutList, ImagePlus, Briefcase, Sparkles,
  MapPin, Calendar, Lock, Banknote, ArrowLeft
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { formatYER } from '@/lib/commission';
import { DEFAULT_CITY } from '@/types';
import type { Order, OrderStatus } from '@/types';

const STATUS_CONFIG: Record<OrderStatus, { label: string; color: string; bg: string; icon: LucideIcon }> = {
  new: { label: 'طلب جديد', color: 'text-blue-700', bg: 'bg-blue-50 border-blue-200/80', icon: Clock },
  in_progress: { label: 'قيد التنفيذ', color: 'text-teal-700', bg: 'bg-teal-50 border-teal-200/80', icon: Loader2 },
  provider_completed: { label: 'تم الإنجاز', color: 'text-teal-700', bg: 'bg-teal-50 border-teal-200/80', icon: CheckCircle },
  awaiting_customer_confirmation: { label: 'بانتظار التأكيد', color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200/80', icon: Timer },
  pending_payment: { label: 'بانتظار الدفع', color: 'text-blue-700', bg: 'bg-blue-50 border-blue-200/80', icon: Clock },
  paid: { label: 'تم الدفع', color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200/80', icon: CheckCircle },
  waiting_for_provider: { label: 'بانتظار الكادر', color: 'text-blue-700', bg: 'bg-blue-50 border-blue-200/80', icon: Clock },
  accepted: { label: 'تم القبول', color: 'text-indigo-700', bg: 'bg-indigo-50 border-indigo-200/80', icon: CheckCircle },
  completed_by_customer: { label: 'أكدت المنشأة الاستلام', color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200/80', icon: CheckCircle },
  protection_period: { label: 'فترة حماية', color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200/80', icon: Timer },
  resolved: { label: 'تم حل النزاع', color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200/80', icon: CheckCircle },
  refunded: { label: 'تم الاسترداد', color: 'text-slate-700', bg: 'bg-slate-100 border-slate-200/80', icon: XCircle },
  completed: { label: 'مكتمل', color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200/80', icon: CheckCircle },
  cancelled: { label: 'ملغي', color: 'text-rose-700', bg: 'bg-rose-50 border-rose-200/80', icon: XCircle },
  disputed: { label: 'نزاع', color: 'text-rose-700', bg: 'bg-rose-50 border-rose-200/80', icon: AlertTriangle },
  confirmation_expired: { label: 'انتهت مهلة التأكيد', color: 'text-slate-700', bg: 'bg-slate-100 border-slate-200/80', icon: Clock },
};

const JOB_STATUS_CONFIG: Record<string, { label: string; color: string; bg: string; icon: LucideIcon }> = {
  pending: { label: 'قيد المراجعة', color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200/80', icon: Clock },
  accepted: { label: 'مقبول • بانتظار الضمان', color: 'text-[#312E81]', bg: 'bg-[#EEF2FF] border-indigo-200/80', icon: CheckCircle },
  escrow_paid: { label: 'المبلغ محجوز ومضمون', color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200/80', icon: Lock },
  in_progress: { label: 'جاري العمل', color: 'text-teal-700', bg: 'bg-teal-50 border-teal-200/80', icon: Play },
  awaiting_confirmation: { label: 'بانتظار تأكيد المنشأة', color: 'text-orange-700', bg: 'bg-orange-50 border-orange-200/80', icon: Timer },
  completed: { label: 'مكتمل • تم التحويل', color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200/80', icon: Banknote },
  rejected: { label: 'مرفوض', color: 'text-rose-700', bg: 'bg-rose-50 border-rose-200/80', icon: XCircle },
  withdrawn: { label: 'تم سحب الطلب', color: 'text-slate-600', bg: 'bg-slate-100 border-slate-200/80', icon: XCircle },
  disputed: { label: 'نزاع مفتوح', color: 'text-rose-700', bg: 'bg-rose-50 border-rose-200/80', icon: AlertTriangle },
};

export interface JobOrderItem {
  id: string;
  job_id: string;
  applicant_id: string;
  status: string;
  created_at: string;
  job?: {
    id: string;
    title: string;
    job_type: string;
    city: string;
    district?: string | null;
    address?: string | null;
    shift_dates?: string[] | null;
    salary_min?: number | null;
    salary_max?: number | null;
    business_id?: string;
  };
  business?: {
    id: string;
    full_name?: string | null;
    business_name?: string | null;
    avatar_url?: string | null;
  };
  applicant?: {
    id: string;
    full_name?: string | null;
    avatar_url?: string | null;
  };
}

const DISPUTE_REASONS = [
  'عدم التزام الطرف الآخر بمواعيد وتفاصيل الشفت أو الخدمة',
  'تأخر كبير في الحضور أو التنفيذ',
  'مستوى الأداء لا يطابق الاتفاق المطلوب',
  'عدم استجابة الطرف الآخر للرسائل',
  'سبب آخر',
];

function formatShortDate(dateStr?: string | null) {
  if (!dateStr) return '';
  const d = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? new Date(`${dateStr}T00:00:00`) : new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('ar-YE', { weekday: 'short', day: 'numeric', month: 'short' });
}

export default function OrdersPage() {
  const { profile, session, loading } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialSection = searchParams.get('tab') === 'jobs' ? 'jobs' : 'services';
  const [activeSection, setActiveSection] = useState<'services' | 'jobs'>(initialSection);

  // طلبات الخدمات
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState<OrderStatus | 'all'>('all');
  const [loadingOrders, setLoadingOrders] = useState(true);

  // طلبات الوظائف والشفتات
  const [jobOrders, setJobOrders] = useState<JobOrderItem[]>([]);
  const [jobFilter, setJobFilter] = useState<string>('all');
  const [loadingJobOrders, setLoadingJobOrders] = useState(true);

  // نوافذ الإجراءات لطلبات الخدمات
  const [showDisputeModal, setShowDisputeModal] = useState<string | null>(null);
  const [showCompleteModal, setShowCompleteModal] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [disputeDetails, setDisputeDetails] = useState('');
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [evidencePreview, setEvidencePreview] = useState<string | null>(null);
  const [completeNote, setCompleteNote] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [, setTick] = useState(0);

  const filterBarRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const switchSection = (sec: 'services' | 'jobs') => {
    setActiveSection(sec);
    setSearchParams(sec === 'jobs' ? { tab: 'jobs' } : {});
  };

  const handleSelectFilter = (tabKey: OrderStatus | 'all') => {
    setFilter(tabKey);
    if (window.innerWidth < 768) {
      const targetBtn = tabRefs.current[tabKey];
      targetBtn?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  };

  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!loading && !session) {
      navigate('/auth/signin', { state: { from: '/orders' } });
    }
  }, [session, loading, navigate]);

  const loadOrders = useCallback(async () => {
    if (!profile) return;
    try {
      const { data, error } = await supabase
        .from('orders')
        .select(`
          *,
          listing:listings(*, category:categories(*)),
          dispute:disputes(*)
        `)
        .or(`client_id.eq.${profile.id},provider_id.eq.${profile.id}`)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const rawOrders = (data as unknown as Order[]) || [];
      const profileIds = Array.from(
        new Set(
          rawOrders
            .flatMap((o) => [o.client_id, o.provider_id])
            .filter((v): v is string => Boolean(v))
        )
      );

      if (profileIds.length > 0) {
        const { data: publicProfilesData } = await supabase
          .from('public_profiles')
          .select('*')
          .in('id', profileIds);

        const profilesMap = new Map(
          (publicProfilesData || []).map((p) => {
            const rec = p as unknown as Record<string, unknown>;
            return [String(rec.id || ''), rec];
          })
        );

        const enrichedOrders = rawOrders.map((order) => ({
          ...order,
          client: (profilesMap.get(order.client_id) as unknown as Order['client']) || undefined,
          provider: (profilesMap.get(order.provider_id) as unknown as Order['provider']) || undefined,
        }));

        setOrders(enrichedOrders);
      } else {
        setOrders(rawOrders);
      }
    } catch (err: unknown) {
      console.error('Error loading service orders:', err);
    } finally {
      setLoadingOrders(false);
    }
  }, [profile]);

  const loadJobOrders = useCallback(async () => {
    if (!profile) return;
    try {
      // 1. جلب الوظائف التي تملكها المنشأة (إن كان حساب منشأة)
      const { data: myJobsData } = await supabase
        .from('jobs')
        .select('*')
        .eq('business_id', profile.id);

      const myOwnedJobs = (myJobsData || []) as NonNullable<JobOrderItem['job']>[];
      const myOwnedJobIds = myOwnedJobs.map((j) => j.id);

      // 2. جلب طلبات الوظائف إما التي قدّم عليها المستخدم أو المقدّمة على وظائف منشأته
      let appsQuery = supabase
        .from('job_applications')
        .select('*')
        .order('created_at', { ascending: false });

      if (myOwnedJobIds.length > 0) {
        appsQuery = appsQuery.or(
          `applicant_id.eq.${profile.id},job_id.in.(${myOwnedJobIds.join(',')})`
        );
      } else {
        appsQuery = appsQuery.eq('applicant_id', profile.id);
      }

      const { data: appsData, error: appsErr } = await appsQuery;
      if (appsErr) throw appsErr;

      const rawApps = (appsData || []) as JobOrderItem[];
      if (rawApps.length === 0) {
        setJobOrders([]);
        setLoadingJobOrders(false);
        return;
      }

      // 3. جلب بيانات الوظائف المرتبطة
      const allJobIds = Array.from(new Set(rawApps.map((a) => a.job_id).filter(Boolean)));
      const { data: allJobsData } = await supabase
        .from('jobs')
        .select('*')
        .in('id', allJobIds);

      const jobsMap = new Map(
        ((allJobsData || []) as NonNullable<JobOrderItem['job']>[]).map((j) => [j.id, j])
      );

      // 4. جلب بيانات الأطراف (المنشآت والمتقدمين)
      const userIds = Array.from(
        new Set(
          [
            ...rawApps.map((a) => a.applicant_id),
            ...Array.from(jobsMap.values()).map((j) => j.business_id),
          ].filter((v): v is string => Boolean(v))
        )
      );

      let profilesMap = new Map<string, Record<string, unknown>>();
      if (userIds.length > 0) {
        const { data: profData } = await supabase
          .from('public_profiles')
          .select('*')
          .in('id', userIds);

        profilesMap = new Map(
          (profData || []).map((p) => {
            const rec = p as unknown as Record<string, unknown>;
            return [String(rec.id || ''), rec];
          })
        );
      }

      const enrichedJobOrders: JobOrderItem[] = rawApps.map((app) => {
        const job = jobsMap.get(app.job_id);
        return {
          ...app,
          job,
          business: job?.business_id
            ? (profilesMap.get(job.business_id) as unknown as JobOrderItem['business'])
            : undefined,
          applicant: app.applicant_id
            ? (profilesMap.get(app.applicant_id) as unknown as JobOrderItem['applicant'])
            : undefined,
        };
      });

      setJobOrders(enrichedJobOrders);
    } catch (err) {
      console.error('Error loading job orders:', err);
    } finally {
      setLoadingJobOrders(false);
    }
  }, [profile]);

  useEffect(() => {
    loadOrders();
    loadJobOrders();
  }, [loadOrders, loadJobOrders]);

  const filteredServiceOrders = orders.filter((o) => {
    if (filter === 'all') return true;
    if (filter === 'new') {
      return ['new', 'pending_payment', 'paid', 'waiting_for_provider'].includes(o.status);
    }
    if (filter === 'in_progress') {
      return ['accepted', 'in_progress'].includes(o.status);
    }
    if (filter === 'completed') {
      return ['completed', 'completed_by_customer', 'resolved'].includes(o.status);
    }
    return o.status === filter;
  });

  const filteredJobOrders = jobOrders.filter((item) => {
    if (jobFilter === 'all') return true;
    if (jobFilter === 'pending') return item.status === 'pending';
    if (jobFilter === 'active') {
      return ['accepted', 'escrow_paid', 'in_progress', 'awaiting_confirmation'].includes(item.status);
    }
    if (jobFilter === 'completed') return item.status === 'completed';
    if (jobFilter === 'closed') {
      return ['rejected', 'withdrawn', 'disputed'].includes(item.status);
    }
    return item.status === jobFilter;
  });

  const handleStart = async (orderId: string) => {
    setActionLoading(true);
    setActionError(null);
    const { error } = await supabase.rpc('start_order', { p_order_id: orderId });
    setActionLoading(false);
    if (error) {
      setActionError(error.message);
      return;
    }
    loadOrders();
  };

  const handleDeliver = async () => {
    if (!showCompleteModal) return;
    setActionLoading(true);
    setActionError(null);
    const { error } = await supabase.rpc('deliver_order', {
      p_order_id: showCompleteModal,
      p_note: completeNote.trim() || null,
    });
    setActionLoading(false);
    if (error) {
      setActionError(error.message);
      return;
    }
    setShowCompleteModal(null);
    setCompleteNote('');
    loadOrders();
  };

  const handleAccept = async (orderId: string) => {
    setActionLoading(true);
    setActionError(null);
    const { error } = await supabase.rpc('accept_order', { p_order_id: orderId });
    setActionLoading(false);
    if (error) {
      setActionError(error.message);
      return;
    }
    loadOrders();
  };

  const handleCancel = async (orderId: string) => {
    if (!window.confirm('هل أنت متأكد من إلغاء هذا الطلب؟ سيتم إعادة المبلغ إلى المحفظة في حال تم الدفع.')) {
      return;
    }
    setActionLoading(true);
    setActionError(null);
    const { error } = await supabase.rpc('cancel_order', {
      p_order_id: orderId,
      p_reason: 'تم الإلغاء من صفحة الطلبات',
    });
    setActionLoading(false);
    if (error) {
      setActionError(error.message);
      return;
    }
    loadOrders();
  };

  const handleEvidenceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setActionError('حجم الصورة يجب ألا يتجاوز 5 ميجابايت');
      return;
    }
    if (evidencePreview) URL.revokeObjectURL(evidencePreview);
    setActionError(null);
    setEvidenceFile(file);
    setEvidencePreview(URL.createObjectURL(file));
  };

  const closeDisputeModal = () => {
    if (actionLoading) return;
    if (evidencePreview) URL.revokeObjectURL(evidencePreview);
    setShowDisputeModal(null);
    setDisputeReason('');
    setDisputeDetails('');
    setEvidenceFile(null);
    setEvidencePreview(null);
    setActionError(null);
  };

  const handleDispute = async () => {
    if (!showDisputeModal) return;
    if (!disputeReason.trim() || !disputeDetails.trim()) {
      setActionError('يرجى اختيار سبب النزاع وكتابة تفاصيل المشكلة بوضوح');
      return;
    }

    const orderId = showDisputeModal;
    setActionLoading(true);
    setActionError(null);

    try {
      let evidenceUrl: string | null = null;
      if (evidenceFile) {
        const fileExt = evidenceFile.name.split('.').pop();
        const filePath = `${orderId}/${Date.now()}.${fileExt}`;
        const { error: uploadError } = await supabase.storage
          .from('dispute-evidence')
          .upload(filePath, evidenceFile);

        if (uploadError) throw new Error('فشل رفع الصورة: ' + uploadError.message);

        const { data: urlData } = supabase.storage
          .from('dispute-evidence')
          .getPublicUrl(filePath);
        evidenceUrl = urlData.publicUrl;
      }

      const { error } = await supabase.rpc('dispute_order', {
        p_order_id: orderId,
        p_reason: disputeReason.trim(),
        p_details: disputeDetails.trim(),
        p_evidence_url: evidenceUrl,
      });

      if (error) throw error;

      if (evidencePreview) URL.revokeObjectURL(evidencePreview);
      setShowDisputeModal(null);
      setDisputeReason('');
      setDisputeDetails('');
      setEvidenceFile(null);
      setEvidencePreview(null);
      loadOrders();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'حدث خطأ أثناء فتح النزاع';
      setActionError(message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleContact = async (order: Order) => {
    if (!profile) return;
    const { data: existing } = await supabase
      .from('conversations')
      .select('id')
      .eq('listing_id', order.listing_id)
      .or(
        `and(user1_id.eq.${order.client_id},user2_id.eq.${order.provider_id}),and(user1_id.eq.${order.provider_id},user2_id.eq.${order.client_id})`
      )
      .maybeSingle();
    if (existing) {
      navigate(`/messages?conv=${existing.id}`);
      return;
    }
    const otherId = profile.id === order.client_id ? order.provider_id : order.client_id;
    const { data: newConv } = await supabase
      .from('conversations')
      .insert({ listing_id: order.listing_id, user1_id: profile.id, user2_id: otherId })
      .select('id')
      .single();
    if (newConv) navigate(`/messages?conv=${newConv.id}`);
  };

  if (!session) return null;

  const serviceFilterTabs: { key: OrderStatus | 'all'; label: string }[] = [
    { key: 'all', label: 'الكل' },
    { key: 'new', label: 'جديدة' },
    { key: 'in_progress', label: 'قيد التنفيذ' },
    { key: 'awaiting_customer_confirmation', label: 'بانتظار التأكيد' },
    { key: 'completed', label: 'مكتملة' },
    { key: 'cancelled', label: 'ملغاة' },
    { key: 'disputed', label: 'نزاعات' },
  ];

  const getServiceTabCount = (key: OrderStatus | 'all') => {
    if (key === 'all') return orders.length;
    if (key === 'new')
      return orders.filter((o) =>
        ['new', 'pending_payment', 'paid', 'waiting_for_provider'].includes(o.status)
      ).length;
    if (key === 'in_progress')
      return orders.filter((o) => ['accepted', 'in_progress'].includes(o.status)).length;
    if (key === 'completed')
      return orders.filter((o) =>
        ['completed', 'completed_by_customer', 'resolved'].includes(o.status)
      ).length;
    return orders.filter((o) => o.status === key).length;
  };

  const jobFilterTabs = [
    { key: 'all', label: 'الكل', count: jobOrders.length },
    { key: 'pending', label: 'قيد المراجعة', count: jobOrders.filter((j) => j.status === 'pending').length },
    {
      key: 'active',
      label: 'مقبول / جاري',
      count: jobOrders.filter((j) => ['accepted', 'escrow_paid', 'in_progress', 'awaiting_confirmation'].includes(j.status)).length,
    },
    { key: 'completed', label: 'مكتمل', count: jobOrders.filter((j) => j.status === 'completed').length },
    {
      key: 'closed',
      label: 'مرفوض / ملغي',
      count: jobOrders.filter((j) => ['rejected', 'withdrawn', 'disputed'].includes(j.status)).length,
    },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24 md:pb-12">
      <div className="mx-auto max-w-4xl px-4 pt-5 space-y-5">
        {/* الترويسة المدمجة */}
        <section className="bg-white rounded-3xl border border-slate-200/85 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h1 className="text-lg sm:text-2xl font-black text-slate-900">طلباتي ومتابعة الحجوزات</h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                تابع حجوزات الخدمات وطلبات الشفتات والوظائف في {DEFAULT_CITY} خطوة بخطوة
              </p>
            </div>
            <span className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#EEF2FF] text-[#312E81] border border-indigo-200/70 text-xs font-extrabold">
              <MapPin size={13} className="text-[#0D9488]" />
              <span>{DEFAULT_CITY}</span>
            </span>
          </div>

          {/* مفتاح التبديل الرئيسي بين القسمين: طلبات الخدمات vs طلبات الوظائف */}
          <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-slate-100/90 border border-slate-200/70">
            <button
              type="button"
              onClick={() => switchSection('services')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition-all ${
                activeSection === 'services'
                  ? 'bg-white text-[#312E81] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sparkles size={16} className={activeSection === 'services' ? 'text-[#0D9488]' : 'text-slate-400'} />
              <span>طلبات الخدمات</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                  activeSection === 'services'
                    ? 'bg-[#EEF2FF] text-[#312E81]'
                    : 'bg-slate-200/80 text-slate-600'
                }`}
              >
                {orders.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => switchSection('jobs')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition-all ${
                activeSection === 'jobs'
                  ? 'bg-white text-[#312E81] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Briefcase size={16} className={activeSection === 'jobs' ? 'text-[#0D9488]' : 'text-slate-400'} />
              <span>طلبات الوظائف</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                  activeSection === 'jobs'
                    ? 'bg-[#EEF2FF] text-[#312E81]'
                    : 'bg-slate-200/80 text-slate-600'
                }`}
              >
                {jobOrders.length}
              </span>
            </button>
          </div>
        </section>

        {actionError && !showDisputeModal && !showCompleteModal && (
          <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-bold text-rose-700 flex items-center justify-between">
            <span>{actionError}</span>
            <button type="button" onClick={() => setActionError(null)}>
              <X size={16} />
            </button>
          </div>
        )}

        {/* =================================================================
            القسم الأول: طلبات الخدمات
            ================================================================= */}
        {activeSection === 'services' ? (
          <>
            {/* شرائح تصفية طلبات الخدمات */}
            <div
              ref={filterBarRef}
              className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
            >
              {serviceFilterTabs.map((tab) => {
                const count = getServiceTabCount(tab.key);
                const isSelected = filter === tab.key;
                return (
                  <button
                    key={tab.key}
                    ref={(el) => {
                      tabRefs.current[tab.key] = el;
                    }}
                    type="button"
                    onClick={() => handleSelectFilter(tab.key)}
                    className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold transition-all ${
                      isSelected
                        ? 'bg-[#312E81] text-white shadow-xs'
                        : 'bg-white text-slate-600 border border-slate-200/85 hover:border-[#312E81]/40'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.key !== 'all' && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                          isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {loadingOrders ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="bg-white rounded-3xl border border-slate-200/80 p-5 animate-pulse space-y-3">
                    <div className="h-5 w-1/3 rounded bg-slate-200" />
                    <div className="h-4 w-1/2 rounded bg-slate-100" />
                  </div>
                ))}
              </div>
            ) : filteredServiceOrders.length === 0 ? (
              <div className="bg-white rounded-3xl border border-slate-200/85 p-10 text-center max-w-md mx-auto my-6 space-y-3 shadow-xs">
                <div className="flex h-14 w-14 mx-auto items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                  <Inbox size={28} />
                </div>
                <h3 className="text-base font-black text-slate-900">لا توجد طلبات خدمات</h3>
                <p className="text-xs text-slate-500">ليس لديك حجوزات خدمات في هذه الحالة حالياً</p>
                <div className="pt-1">
                  <Link
                    to="/services"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-[#312E81] text-white text-xs font-bold shadow-xs"
                  >
                    تصفح سوق الخدمات
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-3.5">
                {filteredServiceOrders.map((order) => {
                  const config = STATUS_CONFIG[order.status] || STATUS_CONFIG['new'];
                  const StatusIcon = config.icon;
                  const isProvider = profile?.id === order.provider_id;
                  const isClient = profile?.id === order.client_id;
                  const isAdmin = profile?.is_admin === true;
                  const otherParty = isProvider ? order.client : order.provider;
                  const otherPartyDisplayName =
                    (otherParty as unknown as { business_name?: string | null })?.business_name ||
                    otherParty?.full_name;
                  const canDispute = [
                    'in_progress',
                    'accepted',
                    'provider_completed',
                    'awaiting_customer_confirmation',
                  ].includes(order.status);
                  const canCancel = ['new', 'pending_payment'].includes(order.status);

                  return (
                    <div
                      key={order.id}
                      onClick={() => navigate(`/orders/${order.id}`)}
                      className="bg-white rounded-3xl border border-slate-200/85 p-5 shadow-xs hover:border-indigo-200 hover:shadow-md transition-all cursor-pointer space-y-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 flex-1 min-w-0">
                          {otherParty?.avatar_url ? (
                            <img
                              src={otherParty.avatar_url}
                              alt={otherPartyDisplayName || 'طرف الطلب'}
                              className="h-12 w-12 rounded-2xl object-cover shrink-0 border border-slate-100"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                                e.currentTarget.nextElementSibling?.classList.remove('hidden');
                              }}
                            />
                          ) : null}
                          <div
                            className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#EEF2FF] to-teal-50 border border-indigo-200/60 text-base font-black text-[#312E81] shrink-0 ${
                              otherParty?.avatar_url ? 'hidden' : ''
                            }`}
                          >
                            {otherPartyDisplayName?.charAt(0) || '?'}
                          </div>
                          <div className="flex-1 min-w-0">
                            <Link
                              to={`/listing/${order.listing_id}`}
                              onClick={(e) => e.stopPropagation()}
                              className="text-sm sm:text-base font-extrabold text-slate-900 hover:text-[#312E81] transition-colors block truncate"
                            >
                              {order.listing?.service_name || 'خدمة مِهرة'}
                            </Link>
                            <p className="text-xs text-slate-500 truncate mt-0.5">
                              {isProvider ? 'الجهة الطالبة' : 'مقدم الخدمة'}:{' '}
                              <span className="font-bold text-slate-700">{otherPartyDisplayName}</span>
                            </p>
                            <div className="flex items-center gap-2 mt-2 flex-wrap">
                              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${config.bg} ${config.color}`}>
                                <StatusIcon size={12} />
                                {config.label}
                              </span>
                              <span className="text-[11px] font-mono text-slate-400">#{order.id.slice(0, 6)}</span>
                            </div>
                          </div>
                        </div>

                        <div className="text-left shrink-0">
                          <span className="text-base font-black text-emerald-600">
                            {formatYER(order.service_price)}
                          </span>
                          <span className="text-[11px] font-bold text-slate-400 mr-1">ر.ي</span>
                        </div>
                      </div>

                      {/* ملخص الرسوم */}
                      {isProvider && order.status !== 'cancelled' && (
                        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-50/90 border border-slate-100 p-3 text-center">
                          <div>
                            <p className="text-[10px] text-slate-400">قيمة الخدمة</p>
                            <p className="text-xs sm:text-sm font-bold text-slate-800">{formatYER(order.service_price)}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-slate-400">رسوم مِهرة</p>
                            <p className="text-xs sm:text-sm font-bold text-rose-600">{formatYER(order.provider_fee)}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-slate-400">المستحق لك</p>
                            <p className="text-xs sm:text-sm font-extrabold text-emerald-600">{formatYER(order.provider_net)}</p>
                          </div>
                        </div>
                      )}

                      {isClient && order.status !== 'cancelled' && (
                        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-50/90 border border-slate-100 p-3 text-center">
                          <div>
                            <p className="text-[10px] text-slate-400">قيمة الخدمة</p>
                            <p className="text-xs sm:text-sm font-bold text-slate-800">{formatYER(order.service_price)}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-slate-400">رسوم مِهرة</p>
                            <p className="text-xs sm:text-sm font-bold text-[#0D9488]">+ {formatYER(order.customer_fee)}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-slate-400">الإجمالي</p>
                            <p className="text-xs sm:text-sm font-extrabold text-[#312E81]">{formatYER(order.customer_total)}</p>
                          </div>
                        </div>
                      )}

                      {/* أزرار الإجراءات */}
                      <div className="flex items-center justify-between flex-wrap gap-2 pt-3 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleContact(order);
                          }}
                          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#312E81] bg-[#EEF2FF] hover:bg-indigo-100 px-3.5 py-2 rounded-xl transition-colors"
                        >
                          <MessageSquare size={14} /> مراسلة
                        </button>

                        <div className="flex gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/orders/${order.id}`);
                            }}
                            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/70 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5"
                          >
                            <LayoutList size={14} /> تتبع الطلب
                          </button>

                          {(isProvider || isAdmin) &&
                            ['new', 'paid', 'waiting_for_provider'].includes(order.status) && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleStart(order.id);
                                }}
                                disabled={actionLoading}
                                className="px-3.5 py-2 rounded-xl bg-[#312E81] text-white text-xs font-bold inline-flex items-center gap-1 shadow-2xs"
                              >
                                <Play size={13} /> قبول والبدء
                              </button>
                            )}

                          {(isProvider || isAdmin) &&
                            ['in_progress', 'accepted'].includes(order.status) && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActionError(null);
                                  setCompleteNote('');
                                  setShowCompleteModal(order.id);
                                }}
                                disabled={actionLoading}
                                className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1 shadow-2xs"
                              >
                                <CheckCircle size={13} /> تسليم الخدمة
                              </button>
                            )}

                          {(isClient || isAdmin) &&
                            ['awaiting_customer_confirmation', 'provider_completed'].includes(order.status) && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAccept(order.id);
                                }}
                                disabled={actionLoading}
                                className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1 shadow-2xs"
                              >
                                <CheckCircle size={13} /> تأكيد الاستلام
                              </button>
                            )}

                          {(isClient || isProvider || isAdmin) && canCancel && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCancel(order.id);
                              }}
                              disabled={actionLoading}
                              className="px-3 py-2 rounded-xl bg-slate-100 text-slate-600 hover:bg-rose-50 hover:text-rose-600 text-xs font-bold inline-flex items-center gap-1"
                            >
                              <XCircle size={13} /> إلغاء
                            </button>
                          )}

                          {(isClient || isProvider) && canDispute && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActionError(null);
                                setDisputeReason('');
                                setDisputeDetails('');
                                setEvidenceFile(null);
                                setEvidencePreview(null);
                                setShowDisputeModal(order.id);
                              }}
                              disabled={actionLoading}
                              className="px-3 py-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 text-xs font-bold inline-flex items-center gap-1"
                            >
                              <ShieldAlert size={13} /> رفع نزاع
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          /* =================================================================
             القسم الثاني: طلبات الوظائف والشفتات (يفتح JobOrderDetailPage)
             ================================================================= */
          <>
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
              {jobFilterTabs.map((tab) => {
                const isSelected = jobFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setJobFilter(tab.key)}
                    className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold transition-all ${
                      isSelected
                        ? 'bg-[#312E81] text-white shadow-xs'
                        : 'bg-white text-slate-600 border border-slate-200/85 hover:border-[#312E81]/40'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.key !== 'all' && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                          isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {loadingJobOrders ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="bg-white rounded-3xl border border-slate-200/80 p-5 animate-pulse space-y-3">
                    <div className="h-5 w-1/2 rounded bg-slate-200" />
                    <div className="h-4 w-1/3 rounded bg-slate-100" />
                  </div>
                ))}
              </div>
            ) : filteredJobOrders.length === 0 ? (
              <div className="bg-white rounded-3xl border border-slate-200/85 p-10 text-center max-w-md mx-auto my-6 space-y-3 shadow-xs">
                <div className="flex h-14 w-14 mx-auto items-center justify-center rounded-2xl bg-[#EEF2FF] text-[#312E81]">
                  <Briefcase size={28} />
                </div>
                <h3 className="text-base font-black text-slate-900">لا توجد طلبات وظائف أو شفتات</h3>
                <p className="text-xs text-slate-500">
                  تقدّم على شفتات المطاعم والكافيهات في {DEFAULT_CITY} وتابع حالة قبولك هنا
                </p>
                <div className="pt-1">
                  <Link
                    to="/jobs"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-l from-[#3730A3] to-[#0D9488] text-white text-xs font-bold shadow-xs"
                  >
                    تصفح فرص العمل والشفتات
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-3.5">
                {filteredJobOrders.map((item) => {
                  const cfg = JOB_STATUS_CONFIG[item.status] || JOB_STATUS_CONFIG.pending;
                  const StatusIcon = cfg.icon;
                  const isApplicant = profile?.id === item.applicant_id;
                  const venueName =
                    item.business?.business_name || item.business?.full_name || 'منشأة في مِهرة';
                  const applicantName = item.applicant?.full_name || 'كادر متقدم';
                  const shiftDateLabel =
                    item.job?.shift_dates && item.job.shift_dates.length > 0
                      ? formatShortDate(item.job.shift_dates[0])
                      : formatShortDate(item.created_at);
                  const wage = Number(item.job?.salary_min || 0);

                  return (
                    <div
                      key={item.id}
                      onClick={() => navigate(`/job-orders/${item.id}`)}
                      className="bg-white rounded-3xl border border-slate-200/85 p-5 shadow-xs hover:border-indigo-200 hover:shadow-md transition-all cursor-pointer space-y-3.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#EEF2FF] to-teal-50 border border-indigo-200/60 text-[#312E81] font-black text-base flex items-center justify-center shrink-0">
                            {(isApplicant ? venueName : applicantName).charAt(0)}
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <h3 className="text-sm sm:text-base font-black text-slate-900 truncate">
                              {item.job?.title || 'شفت / وظيفة'} —{' '}
                              <span className="text-[#312E81]">
                                {isApplicant ? venueName : applicantName}
                              </span>
                            </h3>

                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              <span className="inline-flex items-center gap-1">
                                <Calendar size={12} className="text-[#0D9488]" />
                                {shiftDateLabel}
                              </span>
                              {item.job?.district && (
                                <span className="inline-flex items-center gap-1">
                                  <MapPin size={12} className="text-[#3730A3]" />
                                  حي {item.job.district}
                                </span>
                              )}
                            </div>

                            <div className="pt-1 flex items-center gap-2 flex-wrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${cfg.bg} ${cfg.color}`}
                              >
                                <StatusIcon size={12} />
                                {cfg.label}
                              </span>
                              {item.status === 'escrow_paid' && isApplicant && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold">
                                  <Shield size={11} /> أجرك مضمون
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="text-left shrink-0">
                          {wage > 0 ? (
                            <>
                              <span className="text-base font-black text-emerald-600">
                                {formatYER(wage)}
                              </span>
                              <span className="text-[11px] font-bold text-slate-400 mr-1">ر.ي</span>
                            </>
                          ) : (
                            <span className="text-xs font-bold text-slate-500">حسب الاتفاق</span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                        <span className="text-[11px] font-semibold text-slate-500">
                          {isApplicant ? `طلبك لدى ${venueName}` : `طلب توظيف من ${applicantName}`}
                        </span>

                        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#EEF2FF] text-[#312E81] text-xs font-extrabold">
                          <span>تتبع مراحل الطلب</span>
                          <ArrowLeft size={14} />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* نافذة فتح النزاع لطلبات الخدمات */}
      {showDisputeModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
          onClick={closeDisputeModal}
        >
          <div
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-rose-100 shrink-0">
                <AlertTriangle size={20} className="text-rose-600" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900">فتح نزاع ورفع شكوى</h3>
                <p className="text-xs text-slate-500">
                  رقم الطلب: <span className="font-mono font-bold text-slate-700">#{showDisputeModal.slice(0, 8)}</span>
                </p>
              </div>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">سبب النزاع *</label>
                <select
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3 text-xs sm:text-sm"
                >
                  <option value="">اختر سبب النزاع...</option>
                  {DISPUTE_REASONS.map((reason) => (
                    <option key={reason} value={reason}>
                      {reason}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">تفاصيل المشكلة *</label>
                <textarea
                  value={disputeDetails}
                  onChange={(e) => setDisputeDetails(e.target.value)}
                  placeholder="اشرح تفاصيل المشكلة بوضوح لمساعدة إدارة مِهرة..."
                  rows={3}
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3 text-xs sm:text-sm resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  إرفاق صورة توضيحية (اختياري)
                </label>
                {!evidencePreview ? (
                  <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 p-4 text-center hover:border-[#312E81]">
                    <ImagePlus size={22} className="text-slate-400 mb-1" />
                    <span className="text-xs font-bold text-slate-600">اضغط لاختيار صورة</span>
                    <input type="file" accept="image/*" onChange={handleEvidenceChange} className="hidden" />
                  </label>
                ) : (
                  <div className="relative rounded-2xl border border-slate-200 p-2 bg-slate-50">
                    <img src={evidencePreview} alt="معاينة" className="max-h-40 w-full rounded-xl object-contain" />
                    <button
                      type="button"
                      onClick={() => {
                        if (evidencePreview) URL.revokeObjectURL(evidencePreview);
                        setEvidenceFile(null);
                        setEvidencePreview(null);
                      }}
                      className="absolute top-3 left-3 flex h-7 w-7 items-center justify-center rounded-full bg-rose-600 text-white"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}
              </div>

              {actionError && (
                <p className="text-xs font-bold text-rose-700 bg-rose-50 rounded-2xl p-3">{actionError}</p>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={closeDisputeModal}
                  disabled={actionLoading}
                  className="px-4 py-3 rounded-2xl bg-slate-100 text-slate-700 text-xs font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={handleDispute}
                  disabled={actionLoading || !disputeReason.trim() || !disputeDetails.trim()}
                  className="flex-1 py-3 rounded-2xl bg-rose-600 text-white text-xs font-extrabold disabled:opacity-50 flex items-center justify-center gap-1.5"
                >
                  {actionLoading ? <Loader2 size={16} className="animate-spin" /> : <Shield size={16} />} تأكيد الشكوى
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* نافذة تسليم الخدمة */}
      {showCompleteModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => !actionLoading && setShowCompleteModal(null)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100">
                <CheckCircle size={20} className="text-emerald-600" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900">تسليم / إنهاء الخدمة</h3>
                <p className="text-xs text-slate-500">سيبدأ عداد 24 ساعة لتأكيد المنشأة أو العميل</p>
              </div>
            </div>

            <textarea
              value={completeNote}
              onChange={(e) => setCompleteNote(e.target.value)}
              placeholder="أضف تفاصيل إتمام الخدمة..."
              rows={3}
              className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3 text-xs sm:text-sm resize-none"
            />

            <div className="rounded-2xl bg-amber-50 border border-amber-200/80 p-3 text-xs text-amber-800">
              إذا لم يؤكد الطرف الطالب خلال 24 ساعة، سيتم تحرير الرصيد لمحفظتك تلقائياً.
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowCompleteModal(null)}
                disabled={actionLoading}
                className="px-4 py-3 rounded-2xl bg-slate-100 text-slate-700 text-xs font-bold"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleDeliver}
                disabled={actionLoading}
                className="flex-1 py-3 rounded-2xl bg-emerald-600 text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
              >
                {actionLoading ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle size={16} />} تأكيد التسليم
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}