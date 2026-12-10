import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Clock, CheckCircle2, ShieldAlert, AlertTriangle, Loader2,
  ArrowRight, MessageSquare, Shield, Check, User,
  Calendar, AlertCircle, XCircle, FileText,
  CreditCard, Wallet, Copy, Printer, BadgeCheck, MapPin,
  Download, Wrench, FileCheck2, Headphones, ArrowLeft, Briefcase,
  Search, Phone, MessageCircle, Navigation, Star
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { formatYER } from '@/lib/commission';
import { DEFAULT_CITY } from '@/types';

interface JobApplicationDetail {
  id: string;
  job_id: string;
  applicant_id: string;
  status: string;
  created_at: string;
  updated_at?: string | null;
  accepted_at?: string | null;
  paid_at?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  confirmed_at?: string | null;
  payment_method?: string | null;
  dispute_reason?: string | null;
  rating?: number | null;
  review_comment?: string | null;
}

interface JobRecord {
  id: string;
  title: string;
  description?: string | null;
  job_type: string;
  city: string;
  district?: string | null;
  address?: string | null;
  shift_dates?: string[] | null;
  shift_time?: string | null;
  salary_min?: number | null;
  salary_max?: number | null;
  business_id: string;
}

interface ProfileRecord {
  id: string;
  full_name?: string | null;
  business_name?: string | null;
  phone?: string | null;
  avatar_url?: string | null;
  city?: string | null;
  district?: string | null;
  experience_years?: number | null;
  is_verified?: boolean | null;
  provider_verified?: boolean | null;
}

const PROGRESS_STEPS: { status: string; label: string; sublabel: string }[] = [
  { status: 'accepted', label: 'القبول وحجز الضمان', sublabel: 'قبول المتقدم وإيداع الأجر' },
  { status: 'in_progress', label: 'قيد التنفيذ', sublabel: 'حضور الكادر وبدء الشفت' },
  { status: 'awaiting_confirmation', label: 'تم إنهاء الشفت', sublabel: 'تسليم العمل ومراجعته' },
  { status: 'completed', label: 'مكتمل', sublabel: 'تأكيد الإنجاز وتحويل الأجر' },
];

function formatShiftDay(dateStr?: string | null) {
  if (!dateStr) return 'حسب الجدول المتفق عليه';
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const parsed = new Date(`${dateStr}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('ar-YE', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      });
    }
  }
  return dateStr;
}

export default function JobOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile, session } = useAuth();

  const [application, setApplication] = useState<JobApplicationDetail | null>(null);
  const [job, setJob] = useState<JobRecord | null>(null);
  const [business, setBusiness] = useState<ProfileRecord | null>(null);
  const [applicant, setApplicant] = useState<ProfileRecord | null>(null);
  const [loading, setLoading] = useState(true);

  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [insufficientBalance, setInsufficientBalance] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  // رصيد المحفظة للمنشأة
  const [walletBalance, setWalletBalance] = useState<number | null>(null);

  // النوافذ المنبثقة (Modals)
  const [showDisputeModal, setShowDisputeModal] = useState(false);
  const [showDeliverModal, setShowDeliverModal] = useState(false);
  const [showBusinessConfirmModal, setShowBusinessConfirmModal] = useState(false);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);

  const [disputeReason, setDisputeReason] = useState('عدم الالتزام بمواعيد وتفاصيل الشفت');
  const [disputeDetails, setDisputeDetails] = useState('');
  const [deliverNote, setDeliverNote] = useState('');

  // التقييم بالنجوم
  const [ratingStars, setRatingStars] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [hasSubmittedReview, setHasSubmittedReview] = useState(false);

  const fetchDetails = useCallback(async () => {
    if (!id) return;
    try {
      const { data: appData, error: appErr } = await supabase
        .from('job_applications')
        .select('*')
        .eq('id', id)
        .single();

      if (appErr) throw appErr;

      const record = appData as JobApplicationDetail;
      setApplication(record);
      if (record.rating) {
        setRatingStars(record.rating);
        setHasSubmittedReview(true);
      }

      const { data: jobData } = await supabase
        .from('jobs')
        .select('*')
        .eq('id', record.job_id)
        .single();

      const jobRec = jobData as JobRecord | null;
      setJob(jobRec);

      const idsToFetch = Array.from(
        new Set([record.applicant_id, jobRec?.business_id].filter((v): v is string => Boolean(v)))
      );

      if (idsToFetch.length > 0) {
        const { data: profilesData } = await supabase
          .from('public_profiles')
          .select('*')
          .in('id', idsToFetch);

        const list = (profilesData || []) as ProfileRecord[];
        const biz = list.find((p) => p.id === jobRec?.business_id) || null;
        const appUser = list.find((p) => p.id === record.applicant_id) || null;
        setBusiness(biz);
        setApplicant(appUser);
      }
    } catch (err) {
      console.error('Error loading job application detail:', err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  const fetchWalletBalance = useCallback(async () => {
    if (!profile?.id) return;
    const { data } = await supabase
      .from('wallet_accounts')
      .select('available_balance')
      .eq('profile_id', profile.id)
      .maybeSingle();

    if (data) {
      setWalletBalance(Number(data.available_balance || 0));
    } else {
      const candidateIds = Array.from(
        new Set([session?.user?.id, profile.id].filter((v): v is string => Boolean(v)))
      );
      const { data: legacyWallet } = await supabase
        .from('wallets')
        .select('balance')
        .in('user_id', candidateIds)
        .limit(1)
        .maybeSingle();
      setWalletBalance(legacyWallet ? Number(legacyWallet.balance || 0) : 0);
    }
  }, [profile?.id, session?.user?.id]);

  useEffect(() => {
    fetchDetails();
    fetchWalletBalance();
    if (!id) return;

    const channel = supabase
      .channel(`realtime-job-app-${id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'job_applications', filter: `id=eq.${id}` },
        () => fetchDetails()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, fetchDetails, fetchWalletBalance]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center bg-[#F8FAFC]">
        <Loader2 className="h-10 w-10 animate-spin text-[#312E81] mb-2" />
        <p className="text-slate-500 font-bold">جاري تحميل تفاصيل طلب الوظيفة...</p>
      </div>
    );
  }

  if (!application || !job || !profile) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <XCircle className="mx-auto h-16 w-16 text-error-500 mb-4" />
        <h2 className="text-xl font-black text-slate-800">طلب الوظيفة غير موجود</h2>
        <Link to="/orders?tab=jobs" className="btn-primary mt-4">العودة لطلبات الوظائف</Link>
      </div>
    );
  }

  // تحديد الصلاحيات بدقة
  const isApplicant = profile.id === application.applicant_id;
  const isBusinessOwner = profile.id === job.business_id;
  const isAdmin = profile.is_admin === true && !isApplicant && !isBusinessOwner;

  const status = application.status || 'pending';

  // حالات المسار الموحدة
  const isPendingReview = status === 'pending';
  const isPendingPayment = status === 'accepted';
  const isPaidAndReady = status === 'escrow_paid';
  const isInProgress = status === 'in_progress';
  const isAwaitingConfirmation = status === 'awaiting_confirmation';
  const isCompleted = status === 'completed';
  const isCancelledOrRejected = status === 'rejected' || status === 'withdrawn';
  const isDisputed = status === 'disputed';
  const isEscrowSecured = ['escrow_paid', 'in_progress', 'awaiting_confirmation', 'completed'].includes(status);

  const venueName = business?.business_name || business?.full_name || 'المنشأة';
  const applicantName = applicant?.full_name || 'الكادر المتقدم';
  const shiftWage = Number(job.salary_min || 50000);
  const platformFee = Math.round(shiftWage * 0.05); // 5% عمولة المنصة
  const businessTotal = shiftWage + platformFee;
  const workerNet = shiftWage - platformFee;

  const formattedOrderCode = `#SHF-${application.id.slice(0, 8).toUpperCase()}`;
  const paymentRefCode = `WAL-${application.id.slice(0, 6).toUpperCase()}`;

  const handleCopyOrderNumber = () => {
    navigator.clipboard.writeText(formattedOrderCode);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  // إرسال إشعار فوري (داخل التطبيق + Push) للطرف الآخر عند أي تحديث لحالة طلب الشفت
  const sendJobOrderNotification = async (
    recipientId: string | undefined,
    title: string,
    body: string
  ) => {
    if (!recipientId || recipientId === profile.id) return;
    const link = `/job-orders/${application.id}`;

    try {
      await supabase.from('notifications').insert({
        user_id: recipientId,
        type: 'order_update',
        title,
        body,
        link,
        is_read: false,
      });

      await supabase.functions.invoke('send-push', {
        body: {
          user_id: recipientId,
          title,
          body,
          link,
        },
      });
    } catch {
      // عدم تعطيل سير العملية إذا تعذر الإرسال الخارجي
    }
  };

  // تحديث الحالة في قاعدة البيانات
  const updateApplicationStatus = async (
    nextStatus: string,
    extraFields: Partial<JobApplicationDetail> = {}
  ) => {
    setActionLoading(true);
    setActionError(null);
    setInsufficientBalance(false);

    const nowIso = new Date().toISOString();
    const payload: Partial<JobApplicationDetail> = {
      status: nextStatus,
      updated_at: nowIso,
      ...extraFields,
    };

    const { error } = await supabase
      .from('job_applications')
      .update(payload)
      .eq('id', application.id);

    setActionLoading(false);

    if (error) {
      setActionError('تعذر تنفيذ العملية: ' + error.message);
      return false;
    }

    setApplication((prev) => (prev ? { ...prev, ...payload } : prev));
    return true;
  };

  // 1. قبول المنشأة للمتقدم -> ينقله لمرحلة الدفع وحجز المبلغ من المحفظة
  const handleBusinessAcceptApplicant = async () => {
    const ok = await updateApplicationStatus('accepted', {
      accepted_at: new Date().toISOString(),
    });
    if (ok) {
      void sendJobOrderNotification(
        application.applicant_id,
        `تم قبول طلبك للعمل لدى ${venueName} (${formattedOrderCode})`,
        `وافقت منشأة "${venueName}" على طلبك لشفت "${job.title}". بانتظار إيداع الأجر في الضمان.`
      );
    }
  };

  // 2. دفع المنشأة من المحفظة وحجز المبلغ في الضمان
  const handlePayFromWallet = async () => {
    setActionLoading(true);
    setActionError(null);
    setInsufficientBalance(false);

    try {
      const { data: walletAcc } = await supabase
        .from('wallet_accounts')
        .select('id, available_balance, pending_balance')
        .eq('profile_id', profile.id)
        .maybeSingle();

      if (walletAcc) {
        const available = Number(walletAcc.available_balance || 0);
        if (available < businessTotal) {
          setActionLoading(false);
          setInsufficientBalance(true);
          setActionError(
            `رصيد محفظتك المتاح (${formatYER(available)} ر.ي) غير كافٍ لحجز إجمالي الشفت (${formatYER(businessTotal)} ر.ي).`
          );
          return;
        }

        const { error: walletUpdateErr } = await supabase
          .from('wallet_accounts')
          .update({
            available_balance: available - businessTotal,
            pending_balance: Number(walletAcc.pending_balance || 0) + businessTotal,
          })
          .eq('id', walletAcc.id);

        if (walletUpdateErr) throw walletUpdateErr;
      } else {
        const candidateIds = Array.from(
          new Set([session?.user?.id, profile.id].filter((v): v is string => Boolean(v)))
        );
        const { data: legacyWallet } = await supabase
          .from('wallets')
          .select('id, balance')
          .in('user_id', candidateIds)
          .limit(1)
          .maybeSingle();

        if (legacyWallet) {
          const available = Number(legacyWallet.balance || 0);
          if (available < businessTotal) {
            setActionLoading(false);
            setInsufficientBalance(true);
            setActionError(
              `رصيد محفظتك المتاح (${formatYER(available)} ر.ي) غير كافٍ لحجز إجمالي الشفت (${formatYER(businessTotal)} ر.ي).`
            );
            return;
          }
          await supabase
            .from('wallets')
            .update({ balance: available - businessTotal })
            .eq('id', legacyWallet.id);
        }
      }

      // تسجيل العملية في سجل معاملات محفظة المنشأة إن وجدت
      const { data: bizLegacyWallet } = await supabase
        .from('wallets')
        .select('id')
        .eq('user_id', profile.id)
        .limit(1)
        .maybeSingle();

      if (bizLegacyWallet?.id) {
        await supabase.from('wallet_transactions').insert({
          wallet_id: bizLegacyWallet.id,
          type: 'PAYMENT',
          amount: -businessTotal,
          status: 'completed',
          reference_id: application.id,
          description: `حجز أجر شفت: ${job.title} (${formattedOrderCode})`,
        });
      }

      const nowIso = new Date().toISOString();
      const { error } = await supabase
        .from('job_applications')
        .update({
          status: 'escrow_paid',
          paid_at: nowIso,
          payment_method: 'mahara_wallet',
          updated_at: nowIso,
        })
        .eq('id', application.id);

      if (error) throw error;

      void sendJobOrderNotification(
        application.applicant_id,
        `تم تأكيد الشفت وحجز أجرك بالضمان (${formattedOrderCode})`,
        `أودعت منشأة "${venueName}" أجر شفت "${job.title}" (${formatYER(shiftWage)} ر.ي) في ضمان مِهرة. الشفت مؤكد الآن!`
      );

      setApplication((prev) =>
        prev
          ? {
              ...prev,
              status: 'escrow_paid',
              paid_at: nowIso,
              payment_method: 'mahara_wallet',
              updated_at: nowIso,
            }
          : prev
      );
      fetchWalletBalance();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'حدث خطأ أثناء إتمام الدفع من المحفظة';
      setActionError(msg);
    } finally {
      setActionLoading(false);
    }
  };

  // 3. بدء العامل للشفت
  const handleStartShift = async () => {
    const ok = await updateApplicationStatus('in_progress', {
      started_at: new Date().toISOString(),
    });
    if (ok) {
      void sendJobOrderNotification(
        job.business_id,
        `وصل الكادر وبدأ الشفت (${formattedOrderCode})`,
        `وصل الكادر "${applicantName}" إلى موقع المنشأة وبدأ العمل في شفت "${job.title}".`
      );
    }
  };

  // 4. تسليم / إنهاء العامل للشفت
  const handleDeliverShift = async () => {
    const ok = await updateApplicationStatus('awaiting_confirmation', {
      completed_at: new Date().toISOString(),
      review_comment: deliverNote.trim() || application.review_comment || null,
    });
    if (ok) {
      void sendJobOrderNotification(
        job.business_id,
        `تم إنهاء الشفت — بانتظار تأكيدك (${formattedOrderCode})`,
        `سجّل الكادر "${applicantName}" إنهاء شفت "${job.title}". يرجى التأكيد لتحويل المستحقات.`
      );
      setDeliverNote('');
      setShowDeliverModal(false);
    }
  };

  // 5. تأكيد المنشأة لإنجاز الشفت وتحويل صافي الأجر مباشرة إلى محفظة الكادر في مِهرة
  const handleConfirmCompletion = async () => {
    setActionLoading(true);
    setActionError(null);

    try {
      const { data: bizWallet } = await supabase
        .from('wallet_accounts')
        .select('id, pending_balance, total_paid, total_fees')
        .eq('profile_id', job.business_id)
        .maybeSingle();

      if (bizWallet) {
        await supabase
          .from('wallet_accounts')
          .update({
            pending_balance: Math.max(0, Number(bizWallet.pending_balance || 0) - businessTotal),
            total_paid: Number(bizWallet.total_paid || 0) + businessTotal,
            total_fees: Number(bizWallet.total_fees || 0) + platformFee,
          })
          .eq('id', bizWallet.id);
      }

      const { data: workerWallet } = await supabase
        .from('wallet_accounts')
        .select('id, available_balance, total_earnings, total_fees')
        .eq('profile_id', application.applicant_id)
        .maybeSingle();

      if (workerWallet) {
        await supabase
          .from('wallet_accounts')
          .update({
            available_balance: Number(workerWallet.available_balance || 0) + workerNet,
            total_earnings: Number(workerWallet.total_earnings || 0) + workerNet,
            total_fees: Number(workerWallet.total_fees || 0) + platformFee,
          })
          .eq('id', workerWallet.id);
      } else {
        await supabase.from('wallet_accounts').insert({
          profile_id: application.applicant_id,
          available_balance: workerNet,
          pending_balance: 0,
          total_earnings: workerNet,
          total_paid: 0,
          total_withdrawn: 0,
          total_fees: platformFee,
          currency: 'YER',
        });
      }

      const { data: workerLegacyWallet } = await supabase
        .from('wallets')
        .select('id, balance')
        .eq('user_id', application.applicant_id)
        .limit(1)
        .maybeSingle();

      if (workerLegacyWallet?.id) {
        await supabase
          .from('wallets')
          .update({ balance: Number(workerLegacyWallet.balance || 0) + workerNet })
          .eq('id', workerLegacyWallet.id);

        await supabase.from('wallet_transactions').insert({
          wallet_id: workerLegacyWallet.id,
          type: 'EARNING',
          amount: workerNet,
          status: 'completed',
          reference_id: application.id,
          description: `مستحقات شفت: ${job.title} (${formattedOrderCode})`,
        });
      }

      const nowIso = new Date().toISOString();
      const { error } = await supabase
        .from('job_applications')
        .update({
          status: 'completed',
          confirmed_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', application.id);

      if (error) throw error;

      void sendJobOrderNotification(
        application.applicant_id,
        `تم إيداع مستحقات الشفت في محفظتك (${formattedOrderCode})`,
        `أكدت منشأة "${venueName}" إنجاز شفت "${job.title}" وتم تحويل ${formatYER(workerNet)} ر.ي إلى محفظتك.`
      );

      setApplication((prev) =>
        prev ? { ...prev, status: 'completed', confirmed_at: nowIso, updated_at: nowIso } : prev
      );
      setShowBusinessConfirmModal(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'تعذر تأكيد الإنجاز وتحويل المستحقات';
      setActionError(msg);
    } finally {
      setActionLoading(false);
    }
  };

  // 6. إلغاء أو رفض أو سحب الطلب
  const handleCancelOrReject = async (targetStatus: 'rejected' | 'withdrawn') => {
    const confirmText =
      targetStatus === 'withdrawn'
        ? 'هل أنت متأكد من سحب طلب التقديم على هذا الشفت؟'
        : 'هل أنت متأكد من رفض / إلغاء هذا الطلب؟';
    if (!window.confirm(confirmText)) return;
    const ok = await updateApplicationStatus(targetStatus);
    if (ok) {
      const recipientId = targetStatus === 'withdrawn' ? job.business_id : application.applicant_id;
      void sendJobOrderNotification(
        recipientId,
        targetStatus === 'withdrawn'
          ? `تم سحب طلب التقديم (${formattedOrderCode})`
          : `تحديث على طلب الشفت (${formattedOrderCode})`,
        targetStatus === 'withdrawn'
          ? `سحب الكادر "${applicantName}" طلبه من شفت "${job.title}".`
          : `اعتذرت منشأة "${venueName}" عن قبول الطلب لشفت "${job.title}".`
      );
    }
  };

  // 7. فتح نزاع
  const handleOpenDispute = async () => {
    if (!disputeDetails.trim()) {
      setActionError('يرجى كتابة تفاصيل المشكلة');
      return;
    }
    const combinedReason = `${disputeReason.trim()}: ${disputeDetails.trim()}`;
    const ok = await updateApplicationStatus('disputed', {
      dispute_reason: combinedReason,
    });
    if (ok) {
      const otherUserId = isBusinessOwner ? application.applicant_id : job.business_id;
      void sendJobOrderNotification(
        otherUserId,
        `تم فتح نزاع حول الشفت (${formattedOrderCode})`,
        `تم تعليق طلب شفت "${job.title}" مؤقتاً لمراجعة إدارة مِهرة.`
      );
      setDisputeDetails('');
      setShowDisputeModal(false);
    }
  };

  // إرسال التقييم بالنجوم
  const handleSubmitReview = async () => {
    setActionLoading(true);
    setActionError(null);
    const nowIso = new Date().toISOString();
    const { error } = await supabase
      .from('job_applications')
      .update({
        rating: ratingStars,
        review_comment: reviewComment.trim() || null,
        updated_at: nowIso,
      })
      .eq('id', application.id);

    setActionLoading(false);
    if (error) {
      setActionError('تعذر حفظ التقييم: ' + error.message);
      return;
    }
    setApplication((prev) =>
      prev
        ? { ...prev, rating: ratingStars, review_comment: reviewComment.trim() || null, updated_at: nowIso }
        : prev
    );
    setHasSubmittedReview(true);
    setShowReviewModal(false);
  };

  // المحادثة المباشرة
  const handleContact = async () => {
    const otherUserId = isBusinessOwner ? application.applicant_id : job.business_id;
    if (!otherUserId) return;

    const { data: existing } = await supabase
      .from('conversations')
      .select('id')
      .or(
        `and(user1_id.eq.${profile.id},user2_id.eq.${otherUserId}),and(user1_id.eq.${otherUserId},user2_id.eq.${profile.id})`
      )
      .limit(1)
      .maybeSingle();

    if (existing) {
      navigate(`/messages?conv=${existing.id}`);
      return;
    }

    const { data: newConv } = await supabase
      .from('conversations')
      .insert({ user1_id: profile.id, user2_id: otherUserId })
      .select('id')
      .single();

    if (newConv) navigate(`/messages?conv=${newConv.id}`);
  };

  const handleDownloadPdf = () => {
    setShowInvoiceModal(true);
    setTimeout(() => {
      window.print();
    }, 250);
  };

  // حساب حالة شريط التقدم الأفقي (4 مراحل)
  const getNormalizedStatus = (st: string) => {
    if (['pending', 'accepted', 'escrow_paid'].includes(st)) return 'accepted';
    if (st === 'in_progress') return 'in_progress';
    if (st === 'awaiting_confirmation') return 'awaiting_confirmation';
    if (st === 'completed') return 'completed';
    return st;
  };

  const getStepStatus = (stepStatus: string) => {
    if (isCancelledOrRejected || isDisputed) return 'disabled';
    if (isPendingReview) return 'upcoming';
    const orderList = ['accepted', 'in_progress', 'awaiting_confirmation', 'completed'];
    const currentNorm = getNormalizedStatus(status);
    const currentIndex = orderList.indexOf(currentNorm);
    const stepIndex = orderList.indexOf(stepStatus);

    if (currentNorm === 'completed' || currentIndex > stepIndex) return 'completed';
    if (currentIndex === stepIndex) return 'current';
    return 'upcoming';
  };

  const getProgressPercentage = () => {
    if (isCancelledOrRejected || isDisputed || isPendingReview) return '0%';
    const currentNorm = getNormalizedStatus(status);
    if (currentNorm === 'completed') return '100%';
    if (currentNorm === 'awaiting_confirmation') return '66.6%';
    if (currentNorm === 'in_progress') return '33.3%';
    return '0%';
  };

  const getStatusMeta = () => {
    if (isCancelledOrRejected) {
      return {
        label: status === 'withdrawn' ? 'تم سحب الطلب' : 'تم الاعتذار / الرفض',
        badgeClass: 'bg-error-50 text-error-700 border-error-200',
        dotClass: 'bg-error-500',
        headline:
          status === 'withdrawn'
            ? 'تم سحب طلب التقديم من قِبل المتقدم'
            : 'تم إغلاق هذا الطلب من قِبل المنشأة',
        stepTitle: 'مغلق',
        stepSub: 'لا توجد إجراءات مطلوبة',
      };
    }
    if (isDisputed) {
      return {
        label: 'قيد مراجعة النزاع',
        badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
        dotClass: 'bg-orange-500',
        headline: 'الطلب معلّق حالياً لمراجعة المشكلة من إدارة مِهرة',
        stepTitle: 'معلّق للمراجعة',
        stepSub: 'المبلغ محفوظ بأمان',
      };
    }
    if (isPendingReview) {
      return {
        label: 'بانتظار مراجعة المنشأة',
        badgeClass: 'bg-[#EEF2FF] text-[#312E81] border-indigo-200',
        dotClass: 'bg-[#312E81]',
        headline: isBusinessOwner
          ? `تقدّم ${applicantName} لهذا الشفت وبانتظار قرارك بالقبول`
          : `طلبك عند ${venueName} قيد المراجعة من قِبل إدارة المنشأة`,
        stepTitle: 'مرحلة المراجعة',
        stepSub: 'بانتظار قبول المنشأة',
      };
    }
    if (isPendingPayment) {
      return {
        label: 'تم القبول — بانتظار الدفع',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        dotClass: 'bg-amber-500',
        headline: isBusinessOwner
          ? 'تم قبول الكادر — بانتظار إتمام الدفع وحجز المبلغ بالمحفظة لتأكيد الشفت'
          : `قبلت منشأة ${venueName} طلبك! بانتظار إيداع المنشأة للأجر في الضمان`,
        stepTitle: 'الخطوة 1 من 4',
        stepSub: 'بانتظار إتمام الدفع',
      };
    }
    if (isPaidAndReady) {
      return {
        label: 'مدفوع ومؤمّن في الضمان',
        badgeClass: 'bg-[#EEF2FF] text-[#312E81] border-indigo-200',
        dotClass: 'bg-[#312E81]',
        headline: isBusinessOwner
          ? 'تم حجز المبلغ في الضمان بنجاح وبانتظار حضور الكادر وبدء الشفت'
          : 'أجرك محجوز ومضمون في مِهرة! راجع تفاصيل الحضور واضغط بدء العمل عند الوصول',
        stepTitle: 'الخطوة 1 من 4',
        stepSub: 'جاهز لبدء الشفت',
      };
    }
    if (isInProgress) {
      return {
        label: 'قيد التنفيذ',
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
        dotClass: 'bg-amber-500',
        headline: 'الشفت قيد التنفيذ حالياً وفق الموعد والاتفاق',
        stepTitle: 'الخطوة 2 من 4',
        stepSub: 'يسير وفق الجدول',
      };
    }
    if (isAwaitingConfirmation) {
      return {
        label: 'تم إنهاء الشفت',
        badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
        dotClass: 'bg-[#0D9488]',
        headline: 'تم إنهاء الشفت وبانتظار تأكيد المنشأة لتحويل المستحقات لمحفظتك',
        stepTitle: 'الخطوة 3 من 4',
        stepSub: 'جاهز للمراجعة والتأكيد',
      };
    }
    return {
      label: 'مكتمل',
      badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
      dotClass: 'bg-[#0D9488]',
      headline: 'تم إنجاز الشفت وتحويل الأجر مباشرة إلى محفظة مِهرة بنجاح',
      stepTitle: 'مكتمل بنجاح ✓',
      stepSub: 'تم تحويل المبلغ للمحفظة',
    };
  };

  const statusMeta = getStatusMeta();
  const firstShiftDate = job.shift_dates?.[0];

  const createdDateObj = new Date(application.created_at);
  const formattedFullDateTime = `${createdDateObj.toLocaleDateString('ar-YE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })} — ${createdDateObj.toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' })}`;

  const formattedShortDate = createdDateObj.toLocaleDateString('ar-YE', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const formatTimeShort = (iso?: string | null, fallback = '—') => {
    if (!iso) return fallback;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return fallback;
    return d.toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' });
  };

  const stepTimestamps = [
    formatTimeShort(application.paid_at || application.accepted_at),
    formatTimeShort(application.started_at, isInProgress || isAwaitingConfirmation || isCompleted ? 'تم البدء' : '—'),
    formatTimeShort(application.completed_at, isAwaitingConfirmation || isCompleted ? 'تم الإنهاء' : 'قريباً'),
    formatTimeShort(application.confirmed_at, isCompleted ? 'مكتمل' : '—'),
  ];

  // الطرف الآخر للعرض في بطاقة التواصل
  const otherParty = isBusinessOwner ? applicant : business;
  const otherPartyName = isBusinessOwner ? applicantName : venueName;
  const isOtherPartyVerified = Boolean(otherParty?.is_verified || otherParty?.provider_verified);

  const cleanPhone = (otherParty?.phone || '').replace(/[^0-9+]/g, '');
  const whatsappPhone = cleanPhone.startsWith('0') ? `967${cleanPhone.slice(1)}` : cleanPhone;
  const mapsQuery = encodeURIComponent(
    `${venueName} ${job.district ? `حي ${job.district}` : ''} ${job.address || ''} ${job.city || DEFAULT_CITY}`
  );

  // بناء سجل التحديثات الزمني من التواريخ المسجلة
  const timelineEvents: { title: string; time: string }[] = [];
  if (application.confirmed_at) {
    timelineEvents.push({
      title: 'أكدت المنشأة إتمام الشفت وتم تحويل صافي المستحقات مباشرة إلى محفظة الكادر في مِهرة.',
      time: formatTimeShort(application.confirmed_at),
    });
  }
  if (application.completed_at) {
    timelineEvents.push({
      title: 'سجّل الكادر إنهاء الشفت وأرسل إشعار التأكيد للمنشأة.',
      time: formatTimeShort(application.completed_at),
    });
  }
  if (application.started_at) {
    timelineEvents.push({
      title: 'وصل الكادر إلى موقع المنشأة وبدأ العمل في الشفت.',
      time: formatTimeShort(application.started_at),
    });
  }
  if (application.paid_at) {
    timelineEvents.push({
      title: 'أتمت المنشأة الدفع من المحفظة وحجز المبلغ في ضمان مِهرة.',
      time: formatTimeShort(application.paid_at),
    });
  }
  if (application.accepted_at) {
    timelineEvents.push({
      title: 'وافقت المنشأة على طلب التقديم.',
      time: formatTimeShort(application.accepted_at),
    });
  }
  timelineEvents.push({
    title: 'تم تقديم الطلب على الوظيفة بنجاح.',
    time: formatTimeShort(application.created_at),
  });

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24 pt-6">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
        {/* =================================================================
1. شريط التنقل العلوي وشارة الدور
           ================================================================= */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Link
              to="/orders?tab=jobs"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-white border border-slate-200/85 hover:border-indigo-200 hover:text-[#312E81] text-xs font-extrabold text-slate-700 transition-colors shadow-2xs"
            >
              <ArrowRight size={15} />
              <span>جميع طلبات الوظائف</span>
            </Link>
            <Link
              to="/jobs"
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-white border border-slate-200/85 hover:border-indigo-200 hover:text-[#312E81] text-xs font-extrabold text-slate-700 transition-colors shadow-2xs"
            >
              <Search size={14} className="text-[#0D9488]" />
              <span>تصفح الشفتات</span>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`text-xs font-extrabold px-3.5 py-1.5 rounded-full border ${
                isBusinessOwner
                  ? 'bg-[#EEF2FF] text-[#312E81] border-indigo-200/80'
                  : isApplicant
                    ? 'bg-teal-50 text-teal-800 border-teal-200/80'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              {isBusinessOwner ? 'أنت: صاحب المنشأة' : isApplicant ? 'أنت: الكادر المتقدم' : 'عرض الإدارة'}
            </span>
          </div>
        </div>

        {/* تنبيه حالة الدفع */}
        {isPendingPayment && (
          <div className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 flex items-start gap-3 border border-amber-200">
            <CreditCard size={20} className="shrink-0 mt-0.5 text-amber-600" />
            <div>
              <h4 className="font-black text-sm">
                {isBusinessOwner
                  ? 'تم قبول الكادر — بانتظار إتمام الدفع من المحفظة'
                  : 'تم قبول طلبك — بانتظار إتمام المنشأة للدفع'}
              </h4>
              <p className="text-xs text-amber-800 mt-1 leading-relaxed">
                {isBusinessOwner
                  ? 'اضغط على «دفع الآن من المحفظة» لحجز أجر الشفت بأمان وتأكيد الحضور للكادر فوراً.'
                  : 'بانتظار إتمام صاحب المنشأة للدفع وحجز الأجر في ضمان مِهرة قبل موعد الشفت.'}
              </p>
            </div>
          </div>
        )}

        {/* تنبيه الأخطاء + رابط شحن المحفظة عند عدم كفاية الرصيد */}
        {actionError && !showDisputeModal && !showDeliverModal && (
          <div className="rounded-2xl bg-error-50 p-4 text-sm text-error-700 flex flex-wrap items-center justify-between gap-3 border border-error-200">
            <div className="flex items-center gap-2">
              <AlertTriangle size={18} className="shrink-0" />
              <span className="text-xs sm:text-sm font-bold">{actionError}</span>
            </div>
            <div className="flex items-center gap-2">
              {insufficientBalance && (
                <Link
                  to="/wallet"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0D9488] text-white text-xs font-bold hover:bg-teal-700"
                >
                  <Wallet size={14} />
                  <span>شحن المحفظة</span>
                </Link>
              )}
              <button type="button" onClick={() => setActionError(null)} className="font-bold text-xs underline">
                تجاهل
              </button>
            </div>
          </div>
        )}

        {/* =================================================================
2. بطاقة رأس الطلب والحالة + شريط التقدم الأفقي ذو الـ 4 خطوات
           ================================================================= */}
        <section className="bg-white rounded-3xl border border-slate-200/85 p-6 sm:p-8 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-8 border-b border-slate-100">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleCopyOrderNumber}
                  title="نسخ رقم الطلب"
                  className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-slate-100 hover:bg-slate-200/70 text-slate-800 text-xs font-bold transition-colors"
                >
                  <span>رقم الطلب</span>
                  <span className="font-mono font-black" dir="ltr">{formattedOrderCode}</span>
                  {copiedId ? (
                    <Check size={13} className="text-[#0D9488]" />
                  ) : (
                    <Copy size={13} className="text-slate-400" />
                  )}
                </button>

                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${statusMeta.badgeClass}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                  {statusMeta.label}
                </span>
              </div>

              <h1 className="text-xl sm:text-2xl lg:text-[26px] font-black text-slate-900 leading-snug">
                {statusMeta.headline}
              </h1>

              <p className="text-xs sm:text-sm text-slate-500">
                تاريخ التقديم: <span className="font-semibold text-slate-600">{formattedFullDateTime}</span>
              </p>
            </div>

            <div className="flex items-center justify-between lg:justify-end gap-4 bg-slate-50/90 border border-slate-200/80 rounded-2xl px-5 py-4 min-w-[240px]">
              <div className="text-right">
                <span className="text-[11px] font-bold text-slate-400 block mb-0.5">حالة مسار الشفت</span>
                <span className="text-base sm:text-lg font-black text-slate-900 block">{statusMeta.stepTitle}</span>
                <span className="text-xs font-bold text-[#0D9488] block mt-0.5">{statusMeta.stepSub}</span>
              </div>
              <div className="w-11 h-11 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center text-[#312E81] shrink-0 shadow-2xs">
                <Calendar size={20} />
              </div>
            </div>
          </div>

          {/* شريط التقدم الأفقي (4 مراحل) */}
          {!isCancelledOrRejected && !isDisputed ? (
            <div className="pt-8">
              <div className="relative">
                <div className="hidden sm:block absolute top-6 right-[12%] left-[12%] h-0.5 bg-slate-200 rounded-full" />
                <div
                  className="hidden sm:block absolute top-6 right-[12%] h-0.5 bg-[#0D9488] rounded-full transition-all duration-500"
                  style={{ width: `calc(${getProgressPercentage()} * 0.76)` }}
                />

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-6 relative z-10">
                  {PROGRESS_STEPS.map((step, idx) => {
                    const state = getStepStatus(step.status);
                    return (
                      <div key={step.status} className="flex sm:flex-col items-center sm:text-center gap-4 sm:gap-2.5">
                        <div
                          className={`w-12 h-12 rounded-full flex items-center justify-center border-2 transition-all shrink-0 ${
                            state === 'completed'
                              ? 'bg-[#0D9488] border-[#0D9488] text-white shadow-xs'
                              : state === 'current'
                                ? 'bg-[#312E81] border-[#312E81] text-white ring-4 ring-indigo-500/15 shadow-xs'
                                : 'bg-white border-slate-200 text-slate-400'
                          }`}
                        >
                          {state === 'completed' ? (
                            <Check size={20} strokeWidth={2.5} />
                          ) : state === 'current' ? (
                            <Wrench size={19} />
                          ) : idx === 2 ? (
                            <FileCheck2 size={19} />
                          ) : (
                            <CheckCircle2 size={19} />
                          )}
                        </div>

                        <div>
                          <h3 className={`text-sm font-black ${state === 'upcoming' ? 'text-slate-400' : 'text-slate-900'}`}>
                            {step.label}
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">{step.sublabel}</p>
                          <span className="text-[11px] text-slate-400 font-mono mt-1 block" dir="ltr">
                            {stepTimestamps[idx]}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div
              className={`mt-6 p-4 rounded-2xl space-y-3 ${
                isCancelledOrRejected
                  ? 'bg-error-50 text-error-800 border border-error-200'
                  : 'bg-orange-50 text-orange-900 border border-orange-200'
              }`}
            >
              <div className="flex items-center gap-3">
                <AlertCircle className="shrink-0" size={24} />
                <div>
                  <h4 className="font-black text-sm">
                    {isCancelledOrRejected
                      ? status === 'withdrawn'
                        ? 'تم سحب الطلب'
                        : 'تم إلغاء / رفض الطلب'
                      : `الطلب قيد مراجعة النزاع (${formattedOrderCode})`}
                  </h4>
                  <p className="text-xs opacity-90 mt-0.5">
                    {isCancelledOrRejected
                      ? 'تم إغلاق هذا الطلب ولا توجد أي التزامات مالية قائمة.'
                      : 'تم إيقاف تحويل المبلغ مؤقتاً لحين مراجعة المشكلة من إدارة مِهرة.'}
                  </p>
                </div>
              </div>

              {isDisputed && application.dispute_reason && (
                <div className="rounded-xl bg-white/90 p-3.5 text-xs space-y-1.5 border border-orange-200/80">
                  <p><strong className="text-slate-800">تفاصيل النزاع:</strong> {application.dispute_reason}</p>
                </div>
              )}
            </div>
          )}
        </section>

        {/* =================================================================
3. الشبكة الرئيسية (العمود الأيمن 2/3 + العمود الأيسر 1/3)
           ================================================================= */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* ==============================================================
              العمود الأيمن (2/3): لوحة الإجراءات الخاصة بكل دور + تفاصيل الشفت + الطرف الآخر + السجل
             ============================================================== */}
          <div className="lg:col-span-2 space-y-6">
            {/* 1) لوحة إجراءات صاحب المنشأة (تظهر لصاحب المنشأة فقط!) */}
            {isBusinessOwner && !isCancelledOrRejected && !isDisputed && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200/85 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                    <Shield size={18} className="text-[#0D9488]" />
                    <span>إجراءات صاحب المنشأة</span>
                  </h2>
                  {isPendingPayment && walletBalance !== null && (
                    <span className="text-xs font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
                      رصيد المحفظة: <strong className="text-slate-900">{formatYER(walletBalance)} ر.ي</strong>
                    </span>
                  )}
                </div>

                <div className="space-y-4">
                  {isPendingReview && (
                    <div className="rounded-2xl bg-[#EEF2FF] border border-indigo-200/80 p-3.5 text-xs font-bold text-[#312E81] flex items-center gap-2">
                      <User size={16} className="shrink-0 text-[#312E81]" />
                      <span>تقدّم {applicantName} لهذا الشفت. عند القبول ستنتقل مباشرة لإيداع الأجر وحجزه بالمحفظة.</span>
                    </div>
                  )}

                  {isPendingPayment && (
                    <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs font-bold text-amber-900 flex items-center gap-2">
                      <Wallet size={16} className="shrink-0 text-amber-600" />
                      <span>
                        تم قبول {applicantName}. اضغط على «دفع الآن من المحفظة» لحجز {formatYER(businessTotal)} ر.ي بأمان وتأكيد الشفت.
                      </span>
                    </div>
                  )}

                  {isPaidAndReady && (
                    <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-xs font-bold text-slate-700 flex items-center gap-2">
                      <Clock size={16} className="shrink-0 text-[#312E81]" />
                      <span>المبلغ محجوز بأمان في مِهرة. بانتظار حضور الكادر {applicantName} وبدء العمل في الشفت.</span>
                    </div>
                  )}

                  {isInProgress && (
                    <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-xs font-bold text-slate-700 flex items-center gap-2">
                      <Loader2 size={16} className="shrink-0 animate-spin text-[#312E81]" />
                      <span>الكادر {applicantName} يعمل على الشفت حالياً. عند انتهائه سيصلك إشعار لتأكيد الإنجاز.</span>
                    </div>
                  )}

                  {isAwaitingConfirmation && (
                    <div className="rounded-2xl bg-teal-50/80 border border-teal-200 p-3.5 text-xs font-bold text-teal-900 flex items-center gap-2">
                      <CheckCircle2 size={16} className="shrink-0 text-[#0D9488]" />
                      <span>أنهى الكادر الشفت! يرجى الضغط على «تأكيد الاستلام والإنجاز» لتحويل صافي الأجر مباشرة إلى محفظته في مِهرة.</span>
                    </div>
                  )}

                  {isCompleted && (
                    <div className="rounded-2xl bg-teal-50/80 border border-teal-200 p-3.5 text-xs font-bold text-teal-900 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <CheckCircle2 size={16} className="shrink-0 text-[#0D9488]" />
                        تم تأكيد إنجاز الشفت وتحويل المستحقات إلى محفظة الكادر في مِهرة.
                      </span>
                      {!hasSubmittedReview && (
                        <button
                          type="button"
                          onClick={() => setShowReviewModal(true)}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-amber-500 text-white text-xs font-bold hover:bg-amber-600"
                        >
                          <Star size={13} /> تقييم الكادر
                        </button>
                      )}
                    </div>
                  )}

                  {/* أزرار صاحب المنشأة الحصرية */}
                  <div className="flex flex-wrap gap-3">
                    {isPendingReview && (
                      <>
                        <button
                          type="button"
                          onClick={handleBusinessAcceptApplicant}
                          disabled={actionLoading}
                          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-[#312E81] hover:bg-[#3730A3] text-white text-xs font-bold transition-colors flex-1 sm:flex-none"
                        >
                          {actionLoading ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                          <span>قبول المتقدم والمتابعة للدفع</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCancelOrReject('rejected')}
                          disabled={actionLoading}
                          className="btn-ghost !bg-error-50 !text-error-600 flex-1 sm:flex-none"
                        >
                          رفض الطلب
                        </button>
                      </>
                    )}

                    {isPendingPayment && (
                      <>
                        <button
                          type="button"
                          onClick={handlePayFromWallet}
                          disabled={actionLoading}
                          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-l from-[#3730A3] to-[#0D9488] hover:opacity-95 text-white text-xs font-bold transition-all"
                        >
                          {actionLoading ? <Loader2 size={16} className="animate-spin" /> : <Wallet size={16} />}
                          <span>دفع الآن من المحفظة ({formatYER(businessTotal)} ر.ي)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCancelOrReject('rejected')}
                          disabled={actionLoading}
                          className="btn-ghost !bg-error-50 !text-error-600"
                        >
                          إلغاء الحجز
                        </button>
                      </>
                    )}

                    {isAwaitingConfirmation && (
                      <>
                        <button
                          type="button"
                          onClick={() => setShowBusinessConfirmModal(true)}
                          disabled={actionLoading}
                          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-l from-[#3730A3] to-[#0D9488] hover:opacity-95 text-white text-xs font-bold transition-all w-full sm:w-auto"
                        >
                          <CheckCircle2 size={16} />
                          <span>تأكيد الاستلام والإنجاز</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActionError(null);
                            setDisputeReason('عدم الالتزام بمواعيد أو مهام الشفت');
                            setShowDisputeModal(true);
                          }}
                          disabled={actionLoading}
                          className="btn-ghost !bg-error-50 !text-error-600"
                        >
                          <ShieldAlert size={16} /> لم يتم الإنجاز / فتح نزاع
                        </button>
                      </>
                    )}

                    {isInProgress && (
                      <button
                        type="button"
                        onClick={() => {
                          setActionError(null);
                          setDisputeReason('تأخر أو مشكلة أثناء تنفيذ الشفت');
                          setShowDisputeModal(true);
                        }}
                        disabled={actionLoading}
                        className="btn-ghost !bg-error-50 !text-error-600"
                      >
                        <ShieldAlert size={16} /> فتح نزاع
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 2) لوحة إجراءات الكادر المتقدم (تظهر للعامل المتقدم فقط!) */}
            {isApplicant && !isCancelledOrRejected && !isDisputed && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200/85 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                    <Shield size={18} className="text-[#0D9488]" />
                    <span>إجراءات الكادر المتقدم</span>
                  </h2>
                </div>

                <div className="space-y-4">
                  {isPendingReview && (
                    <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-xs font-bold text-slate-700 flex items-center gap-2">
                      <Clock size={16} className="shrink-0 text-[#312E81]" />
                      <span>طلبك عند منشأة {venueName} قيد المراجعة. يمكنك سحب الطلب في أي وقت قبل القبول.</span>
                    </div>
                  )}

                  {isPendingPayment && (
                    <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs font-bold text-amber-800 flex items-center gap-2">
                      <Clock size={16} className="shrink-0 text-amber-600" />
                      <span>قبلت المنشأة طلبك! بانتظار إتمام صاحب المنشأة للدفع وحجز الأجر بالمحفظة حتى يظهر لك زر بدء الشفت.</span>
                    </div>
                  )}

                  {isPaidAndReady && (
                    <div className="rounded-2xl bg-teal-50/80 border border-teal-200 p-3.5 text-xs font-bold text-teal-900 flex items-center gap-2">
                      <CheckCircle2 size={16} className="shrink-0 text-[#0D9488]" />
                      <span>أجرك ({formatYER(shiftWage)} ر.ي) محجوز بأمان في مِهرة. عند وصولك لمقر العمل اضغط على «تأكيد الوصول وبدء الشفت».</span>
                    </div>
                  )}

                  {isAwaitingConfirmation && (
                    <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-xs font-bold text-slate-700 flex items-center gap-2">
                      <Clock size={16} className="shrink-0 text-[#312E81]" />
                      <span>تم تسجيل إنهاء الشفت بنجاح. بانتظار تأكيد المنشأة لتحويل صافي أجرك ({formatYER(workerNet)} ر.ي) مباشرة إلى محفظتك في مِهرة.</span>
                    </div>
                  )}

                  {isCompleted && (
                    <div className="rounded-2xl bg-teal-50/80 border border-teal-200 p-3.5 text-xs font-bold text-teal-900 flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <CheckCircle2 size={16} className="shrink-0 text-[#0D9488]" />
                        تم تأكيد الإنجاز وإيداع صافي أجرك ({formatYER(workerNet)} ر.ي) في محفظتك.
                      </span>
                      <div className="flex items-center gap-2">
                        {!hasSubmittedReview && (
                          <button
                            type="button"
                            onClick={() => setShowReviewModal(true)}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-amber-500 text-white text-xs font-bold hover:bg-amber-600"
                          >
                            <Star size={13} /> تقييم المنشأة
                          </button>
                        )}
                        <Link to="/wallet" className="inline-flex items-center gap-1 underline text-[#312E81]">
                          <Wallet size={14} /> المحفظة
                        </Link>
                      </div>
                    </div>
                  )}

                  {/* أزرار الكادر الحصرية */}
                  <div className="flex flex-wrap gap-3">
                    {isPendingReview && (
                      <button
                        type="button"
                        onClick={() => handleCancelOrReject('withdrawn')}
                        disabled={actionLoading}
                        className="btn-ghost !bg-error-50 !text-error-600"
                      >
                        سحب الطلب
                      </button>
                    )}

                    {isPaidAndReady && (
                      <>
                        <button
                          type="button"
                          onClick={handleStartShift}
                          disabled={actionLoading}
                          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-[#312E81] hover:bg-[#3730A3] text-white text-xs font-bold transition-colors flex-1 sm:flex-none"
                        >
                          {actionLoading ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                          <span>تأكيد الوصول وبدء الشفت</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActionError(null);
                            setDisputeReason('مشكلة عند الوصول لمقر المنشأة');
                            setShowDisputeModal(true);
                          }}
                          disabled={actionLoading}
                          className="btn-ghost !bg-error-50 !text-error-600"
                        >
                          <ShieldAlert size={16} /> فتح نزاع
                        </button>
                      </>
                    )}

                    {isInProgress && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setActionError(null);
                            setDeliverNote('');
                            setShowDeliverModal(true);
                          }}
                          disabled={actionLoading}
                          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-l from-[#3730A3] to-[#0D9488] hover:opacity-95 text-white text-xs font-bold transition-all flex-1 sm:flex-none"
                        >
                          <CheckCircle2 size={16} />
                          <span>تسليم العمل / إنهاء الشفت</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActionError(null);
                            setDisputeReason('مشكلة أثناء تنفيذ الشفت');
                            setShowDisputeModal(true);
                          }}
                          disabled={actionLoading}
                          className="btn-ghost !bg-error-50 !text-error-600"
                        >
                          <ShieldAlert size={16} /> فتح نزاع
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 3) لوحة الإدارة (تظهر للمشرف العام فقط إذا لم يكن طرفاً) */}
            {isAdmin && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs">
                <h2 className="text-base font-black text-slate-900 mb-4 flex items-center gap-2">
                  <Shield size={18} className="text-[#312E81]" /> إجراءات الإدارة
                </h2>
                <div className="flex flex-wrap gap-3">
                  {isPaidAndReady && (
                    <button type="button" onClick={handleStartShift} disabled={actionLoading} className="btn-primary">
                      بدء الشفت (إدارة)
                    </button>
                  )}
                  {isInProgress && (
                    <button type="button" onClick={() => setShowDeliverModal(true)} disabled={actionLoading} className="btn-primary !bg-[#0D9488]">
                      إنهاء الشفت (إدارة)
                    </button>
                  )}
                  {isAwaitingConfirmation && (
                    <button type="button" onClick={handleConfirmCompletion} disabled={actionLoading} className="btn-primary !bg-[#0D9488]">
                      تأكيد الإنجاز وتحويل الأجر (إدارة)
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* ==============================================================
                بطاقة تفاصيل الشفت والوظيفة
               ============================================================== */}
            <div className="bg-white rounded-3xl border border-slate-200/85 p-6 shadow-xs space-y-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-black text-slate-900">تفاصيل الشفت والوظيفة</h2>
                <span className="px-3.5 py-1 rounded-full bg-[#EEF2FF] text-[#312E81] border border-indigo-200/70 text-xs font-bold">
                  مضمون عبر مِهرة
                </span>
              </div>

              <div className="rounded-2xl border border-slate-200/80 p-5 space-y-4">
                <div className="flex items-start gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#312E81] to-[#0D9488] text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Briefcase size={24} />
                  </div>

                  <div className="flex-1 min-w-0">
                    <span className="text-xs font-semibold text-slate-400 block mb-0.5">
                      {venueName} • {job.city || DEFAULT_CITY}
                    </span>
                    <h3 className="text-base sm:text-lg font-black text-slate-900">
                      {job.title}
                    </h3>
                    {job.description && (
                      <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed whitespace-pre-line">
                        {job.description}
                      </p>
                    )}
                  </div>
                </div>

                {/* شارات الموعد والموقع وحالة الضمان */}
                <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs font-bold text-slate-700">
                    <Calendar size={13} className="text-[#0D9488]" />
                    <span>{formatShiftDay(firstShiftDate)}</span>
                  </span>

                  {job.shift_time && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs font-bold text-slate-700">
                      <Clock size={13} className="text-amber-600" />
                      <span>{job.shift_time}</span>
                    </span>
                  )}

                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs font-bold text-slate-700">
                    <Shield size={13} className="text-[#0D9488]" />
                    <span>{isEscrowSecured ? 'مدفوع ومؤمّن بالضمان' : 'بانتظار حجز الضمان'}</span>
                  </span>
                </div>

                {/* تفاصيل الموقع والاتجاهات */}
                <div className="rounded-2xl bg-slate-50/90 border border-slate-200/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 text-xs">
                    <MapPin size={16} className="text-[#312E81] shrink-0 mt-0.5" />
                    <div>
                      <span className="text-slate-400 font-bold block">موقع العمل:</span>
                      <span className="font-extrabold text-slate-800">
                        {job.city || DEFAULT_CITY}
                        {job.district ? ` - حي ${job.district}` : ''}
                        {job.address ? ` (${job.address})` : ''}
                      </span>
                    </div>
                  </div>

                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${mapsQuery}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-xs font-bold text-[#312E81] shrink-0"
                  >
                    <Navigation size={13} className="text-[#0D9488]" />
                    <span>فتح على الخريطة</span>
                  </a>
                </div>
              </div>
            </div>

            {/* ==============================================================
                بطاقة الطرف الآخر (المنشأة / الكادر المتقدم)
               ============================================================== */}
            <div className="rounded-3xl border border-indigo-200/80 bg-gradient-to-l from-[#EEF2FF]/60 to-teal-50/40 p-5 sm:p-6 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="relative shrink-0">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#312E81] to-[#0D9488] text-white flex items-center justify-center font-black text-xl overflow-hidden shadow-xs">
                      {otherParty?.avatar_url ? (
                        <img
                          src={otherParty.avatar_url}
                          alt={otherPartyName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        otherPartyName.charAt(0)
                      )}
                    </div>
                    {isOtherPartyVerified && (
                      <span
                        title="حساب موثّق في مِهرة"
                        className="absolute -bottom-1 -left-1 w-6 h-6 rounded-full bg-[#0D9488] text-white flex items-center justify-center ring-2 ring-white"
                      >
                        <BadgeCheck size={14} />
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="px-2.5 py-0.5 rounded-full bg-white text-[#312E81] border border-indigo-200/70 text-[11px] font-bold">
                        {isBusinessOwner ? 'الكادر المتقدم' : 'المنشأة صاحبة الشفت'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600">
                        <MapPin size={12} className="text-[#0D9488]" />
                        {otherParty?.city || job.city || DEFAULT_CITY}
                      </span>
                    </div>

                    <h3 className="text-base sm:text-lg font-black text-slate-900">
                      {otherPartyName}
                    </h3>

                    <p className="text-xs text-slate-500 mt-0.5">
                      {isBusinessOwner
                        ? Number(otherParty?.experience_years || 0) > 0
                          ? `خبرة ${otherParty?.experience_years} سنوات • حساب مسجل في مِهرة`
                          : 'كادر مسجل في منصة مِهرة'
                        : 'منشأة مسجلة ومعتمدة في منصة مِهرة'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 self-end sm:self-center">
                  {isEscrowSecured && cleanPhone && (
                    <a
                      href={`tel:${cleanPhone}`}
                      title="اتصال هاتفي"
                      className="w-10 h-10 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 flex items-center justify-center transition-colors shadow-2xs"
                    >
                      <Phone size={16} />
                    </a>
                  )}

                  {isEscrowSecured && whatsappPhone && (
                    <a
                      href={`https://wa.me/${whatsappPhone}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="تواصل عبر واتساب"
                      className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 hover:bg-teal-100 text-[#0D9488] flex items-center justify-center transition-colors shadow-2xs"
                    >
                      <MessageCircle size={16} />
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={handleContact}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#312E81] hover:bg-[#3730A3] text-white text-xs font-bold transition-colors shadow-xs"
                  >
                    <MessageSquare size={15} className="text-teal-300" />
                    <span>مراسلة</span>
                  </button>
                </div>
              </div>
            </div>

            {/* ==============================================================
                بطاقة سجل تحديثات الطلب
               ============================================================== */}
            <div className="bg-white rounded-3xl border border-slate-200/85 p-6 shadow-xs">
              <h2 className="text-base sm:text-lg font-black text-slate-900 mb-5">
                سجل تحديثات الطلب
              </h2>

              <div className="rounded-2xl border border-slate-200/80 p-5 space-y-5">
                {timelineEvents.map((ev, index) => (
                  <div key={index} className="flex items-start gap-3.5">
                    <span
                      className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${
                        index === 0 ? 'bg-[#0D9488] ring-4 ring-teal-500/15' : 'bg-slate-300'
                      }`}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-slate-800">{ev.title}</p>
                      <span className="text-[11px] text-slate-400 font-mono mt-0.5 block" dir="ltr">
                        {ev.time}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* ================================================================
              العمود الأيسر (1/3): ملخص التكلفة والفاتورة
             ================================================================ */}
          <div className="space-y-6">
            <div className="bg-white rounded-3xl border border-slate-200/85 p-6 shadow-xs space-y-5">
              <h2 className="text-lg font-black text-slate-900">ملخص التكلفة والفاتورة</h2>

              <div className="rounded-2xl bg-slate-50/90 border border-slate-200/70 p-5 space-y-4">
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>أجر الشفت المتفق عليه</span>
                    <span className="font-bold text-slate-900">{formatYER(shiftWage)} ر.ي</span>
                  </div>

                  <div className="flex items-center justify-between text-slate-600">
                    <span>رسوم الخدمة والضمان (٥٪)</span>
                    <span className="font-bold text-slate-900">
                      {isBusinessOwner ? `+ ${formatYER(platformFee)}` : `- ${formatYER(platformFee)}`} ر.ي
                    </span>
                  </div>
                </div>

                <div className="pt-3.5 border-t border-slate-200/80 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-sm font-black text-slate-900 block">
                      {isBusinessOwner ? 'الإجمالي المطلوب' : 'صافي المبلغ لك'}
                    </span>
                    <span className="text-[11px] text-slate-400 block mt-0.5">
                      {isCompleted
                        ? 'تم التحويل لمحفظة مِهرة'
                        : 'يُحوَّل مباشرة لمحفظتك في مِهرة بعد الإنهاء'}
                    </span>
                  </div>
                  <span className="text-xl font-black text-slate-900 shrink-0">
                    {formatYER(isBusinessOwner ? businessTotal : workerNet)} ر.ي
                  </span>
                </div>

                <div className="rounded-xl bg-teal-50/80 border border-teal-200/90 p-3.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-teal-100 text-[#0D9488] flex items-center justify-center shrink-0">
                      <Shield size={16} />
                    </div>
                    <div>
                      <p className="text-xs font-black text-teal-950">
                        {isEscrowSecured ? 'مدفوع بالكامل عبر محفظة مِهرة' : 'بانتظار الدفع عبر المحفظة'}
                      </p>
                      <p className="text-[10px] text-teal-700 font-mono" dir="ltr">
                        رقم العملية: {paymentRefCode}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                      isEscrowSecured
                        ? 'bg-teal-100 text-teal-900'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {isEscrowSecured ? 'مؤكد' : 'معلّق'}
                  </span>
                </div>

                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowInvoiceModal(true)}
                    className="w-full py-3 px-4 rounded-xl bg-[#312E81] hover:bg-[#3730A3] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors shadow-xs"
                  >
                    <FileText size={15} className="text-teal-300" />
                    <span>عرض وطباعة الفاتورة</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    className="w-full py-3 px-4 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Download size={15} className="text-slate-500" />
                    <span>تحميل الإيصال كملف PDF</span>
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50/70 border border-slate-200/80 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400 font-bold">المنشأة</span>
                  <span className="font-black text-slate-800">{venueName}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400 font-bold">الكادر المتقدم</span>
                  <span className="font-bold text-slate-700">{applicantName}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* =================================================================
4. شريط مركز مساعدة مِهرة بعرض الصفحة الكامل
           ================================================================= */}
        <section className="bg-white rounded-3xl border border-slate-200/85 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-200/70 text-[#0D9488] flex items-center justify-center shrink-0">
              <Headphones size={22} />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900">مركز مساعدة مِهرة</h3>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                هل لديك استفسار حول سير الشفت أو مشكلة في الطلب؟ فريق ضمان الجودة جاهز لمساعدتك عبر واتساب.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            {(isPaidAndReady || isInProgress || isAwaitingConfirmation) && !isDisputed && (
              <button
                type="button"
                onClick={() => {
                  setActionError(null);
                  setDisputeReason('مشكلة أو خلاف حول تنفيذ الشفت');
                  setShowDisputeModal(true);
                }}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-error-50 hover:bg-error-100 text-error-700 text-xs font-bold transition-colors shrink-0"
              >
                <ShieldAlert size={15} />
                <span>فتح نزاع</span>
              </button>
            )}

            <a
              href={`https://wa.me/967781919119?text=${encodeURIComponent(
                `مرحباً فريق دعم مِهرة، أحتاج إلى مساعدة بخصوص طلب الوظيفة رقم ${formattedOrderCode}`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-bold transition-colors shrink-0 shadow-2xs"
            >
              <span>تواصل مع الدعم الفني</span>
              <ArrowLeft size={15} />
            </a>
          </div>
        </section>
      </div>

      {/* =================================================================
          نافذة فاتورة الطلب القابلة للطباعة وحفظ PDF
         ================================================================= */}
      {showInvoiceModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowInvoiceModal(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-6 animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-100 pb-5">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#312E81] to-[#0D9488] text-white flex items-center justify-center font-black text-xl">
                  م
                </div>
                <div>
                  <h3 className="font-black text-lg text-slate-900">فاتورة وإيصال الشفت</h3>
                  <p className="text-xs text-slate-500">منصة مِهرة • {DEFAULT_CITY}</p>
                </div>
              </div>
              <div className="text-left text-xs">
                <span className="font-mono font-black text-slate-900 block" dir="ltr">{formattedOrderCode}</span>
                <span className="text-slate-500">{formattedShortDate}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-slate-50 p-4 rounded-2xl">
              <div>
                <span className="text-slate-400 font-bold block mb-0.5">المنشأة:</span>
                <span className="font-black text-slate-900 block">{venueName}</span>
                <span className="text-slate-500">الكادر: {applicantName}</span>
              </div>
              <div className="sm:text-left">
                <span className="text-slate-400 font-bold block mb-0.5">طريقة الدفع:</span>
                <span className="font-black text-slate-900 block">محفظة مِهرة ({paymentRefCode})</span>
                <span className={`font-bold ${isEscrowSecured ? 'text-[#0D9488]' : 'text-amber-600'}`}>
                  {isEscrowSecured ? 'مدفوع ومؤمّن' : 'بانتظار الدفع'}
                </span>
              </div>
            </div>

            <table className="w-full text-xs text-right">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 font-bold">الوظيفة / الشفت</th>
                  <th className="py-2 font-bold text-left">المبلغ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-3 font-bold text-slate-800">{job.title}</td>
                  <td className="py-3 text-left font-bold">{formatYER(shiftWage)} ر.ي</td>
                </tr>
                <tr>
                  <td className="py-3 font-medium text-slate-600">رسوم الخدمة والضمان (٥٪)</td>
                  <td className="py-3 text-left font-semibold">{formatYER(platformFee)} ر.ي</td>
                </tr>
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-900 font-black text-sm">
                  <td className="py-3 text-slate-900">
                    {isBusinessOwner ? 'الإجمالي المدفوع' : 'صافي المستحقات'}
                  </td>
                  <td className="py-3 text-left text-[#312E81]">
                    {formatYER(isBusinessOwner ? businessTotal : workerNet)} ر.ي
                  </td>
                </tr>
              </tfoot>
            </table>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowInvoiceModal(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                إغلاق
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#312E81] text-white text-xs font-bold hover:bg-[#3730A3]"
              >
                <Printer size={14} className="text-teal-300" />
                <span>طباعة / حفظ PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 1. نافذة تأكيد الاستلام والإنجاز للمنشأة */}
      {showBusinessConfirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => !actionLoading && setShowBusinessConfirmModal(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl animate-scale-up text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-teal-50 mb-4">
              <CheckCircle2 size={32} className="text-[#0D9488]" />
            </div>
            <h3 className="text-xl font-black text-slate-800 mb-2">تأكيد الاستلام والإنجاز</h3>
            <p className="text-sm font-bold text-slate-600 mb-5 leading-relaxed">
              هل أتمّ الكادر {applicantName} الشفت المطلوب بنجاح؟ بتأكيدك سيتم تحويل صافي الأجر ({formatYER(workerNet)} ر.ي) مباشرة إلى محفظته في مِهرة.
            </p>

            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={handleConfirmCompletion}
                disabled={actionLoading}
                className="btn-primary w-full !bg-[#0D9488] hover:!bg-teal-700 !h-12 !text-sm"
              >
                {actionLoading ? <Loader2 size={18} className="animate-spin" /> : 'نعم، تم الإنجاز بنجاح'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowBusinessConfirmModal(false);
                  setDisputeReason('عدم الالتزام بمواعيد وتفاصيل الشفت');
                  setShowDisputeModal(true);
                }}
                disabled={actionLoading}
                className="btn-ghost w-full !bg-error-50 !text-error-700 !h-12 !text-sm"
              >
                لا، لم يتم الإنجاز / فتح نزاع
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. نافذة تسليم العمل وإنهاء الشفت للعامل */}
      {showDeliverModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => !actionLoading && setShowDeliverModal(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-black text-slate-800 mb-1.5">تسليم العمل / إنهاء الشفت</h3>
            <p className="text-xs text-slate-500 mb-4 leading-relaxed">
              سيتم إرسال إشعار فوري إلى منشأة {venueName} لتأكيد إتمام الشفت وتحرير مستحقاتك إلى محفظتك.
            </p>

            <div className="mb-4">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">ملاحظات الإنهاء (اختياري)</label>
              <textarea
                value={deliverNote}
                onChange={(e) => setDeliverNote(e.target.value)}
                placeholder="اكتب ملاحظاتك حول إتمام الشفت..."
                rows={3}
                className="w-full rounded-2xl border border-slate-200 p-3 text-xs focus:ring-2 focus:ring-[#312E81] outline-none resize-none"
              />
            </div>

            <div className="flex gap-2 mt-4">
              <button
                type="button"
                onClick={() => setShowDeliverModal(false)}
                disabled={actionLoading}
                className="btn-ghost flex-1 !bg-slate-100"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleDeliverShift}
                disabled={actionLoading}
                className="btn-primary flex-1 !bg-[#0D9488] hover:!bg-teal-700"
              >
                {actionLoading ? <Loader2 size={16} className="animate-spin" /> : 'تأكيد إنهاء الشفت'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. نافذة فتح النزاع */}
      {showDisputeModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => !actionLoading && setShowDisputeModal(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-error-100 text-error-600 shrink-0">
                <ShieldAlert size={20} />
              </div>
              <div>
                <h3 className="text-lg font-black text-slate-800">فتح نزاع حول الشفت</h3>
                <p className="text-xs text-slate-500">رقم الطلب: <span className="font-mono font-bold" dir="ltr">{formattedOrderCode}</span></p>
              </div>
            </div>

            <div className="space-y-3 mb-4">
              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">سبب النزاع *</label>
                <input
                  type="text"
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                  className="w-full rounded-2xl border border-slate-200 px-3 py-2.5 text-xs focus:ring-2 focus:ring-[#312E81] outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">تفاصيل المشكلة *</label>
                <textarea
                  value={disputeDetails}
                  onChange={(e) => setDisputeDetails(e.target.value)}
                  placeholder="اشرح المشكلة بالتفصيل لمساعدة إدارة مِهرة في حلها..."
                  className="w-full rounded-2xl border border-slate-200 p-3 text-xs focus:ring-2 focus:ring-[#312E81] outline-none h-28 resize-none"
                />
              </div>
            </div>

            {actionError && <p className="mb-3 text-xs text-error-600 bg-error-50 rounded-xl p-2.5">{actionError}</p>}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowDisputeModal(false)}
                disabled={actionLoading}
                className="btn-ghost flex-1 !bg-slate-100"
              >
                تراجع
              </button>
              <button
                type="button"
                onClick={handleOpenDispute}
                disabled={actionLoading || !disputeDetails.trim()}
                className="btn-primary flex-1 !bg-error-600 disabled:opacity-50"
              >
                {actionLoading ? <Loader2 size={16} className="animate-spin" /> : 'تأكيد فتح النزاع'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. نافذة التقييم بالنجوم بعد الإكمال */}
      {showReviewModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => !actionLoading && setShowReviewModal(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl animate-scale-up space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-black text-slate-900">
              {isApplicant ? `تقييم تجربة العمل لدى ${venueName}` : `تقييم أداء ${applicantName}`}
            </h3>

            <div className="flex items-center justify-center gap-2 py-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRatingStars(star)}
                  className="p-1 transition-transform hover:scale-110"
                >
                  <Star
                    size={32}
                    className={
                      star <= ratingStars
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-slate-300'
                    }
                  />
                </button>
              ))}
            </div>

            <textarea
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="اكتب ملاحظتك حول الالتزام بالمواعيد والتعامل..."
              rows={3}
              className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3 text-xs sm:text-sm resize-none"
            />

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowReviewModal(false)}
                className="btn-ghost flex-1 !bg-slate-100"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleSubmitReview}
                className="btn-primary flex-1 !bg-[#312E81] hover:!bg-[#3730A3]"
              >
                {actionLoading ? 'جاري الحفظ...' : 'إرسال التقييم'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}