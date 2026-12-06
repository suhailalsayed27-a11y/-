import { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  Clock, CheckCircle2, ShieldAlert, AlertTriangle, Loader2,
  ArrowRight, MessageSquare, Shield, Check, User,
  Calendar, AlertCircle, XCircle, ImagePlus, X, FileText, CreditCard, Wallet
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { formatYER } from '@/lib/commission';
import type { Order, OrderLog } from '@/types';

const PROGRESS_STEPS: { status: string; label: string }[] = [
  { status: 'new', label: 'تم طلب الشفت / الخدمة' },
  { status: 'in_progress', label: 'قيد التنفيذ' },
  { status: 'awaiting_customer_confirmation', label: 'تم الإنجاز والتسليم' },
  { status: 'completed', label: 'مكتمل والمبلغ مودع' },
];

function extractEvidencePath(rawUrlOrPath: string): string {
  const marker = '/dispute-evidence/';
  const idx = rawUrlOrPath.indexOf(marker);
  if (idx !== -1) {
    return decodeURIComponent(rawUrlOrPath.slice(idx + marker.length).split('?')[0]);
  }
  return rawUrlOrPath;
}

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuth();
  const navigate = useNavigate();

  const [order, setOrder] = useState<Order | null>(null);
  const [logs, setLogs] = useState<OrderLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [signedEvidenceUrl, setSignedEvidenceUrl] = useState<string | null>(null);

  // Modals state
  const [showDisputeModal, setShowDisputeModal] = useState(false);
  const [showDeliverModal, setShowDeliverModal] = useState(false);
  const [showClientConfirmModal, setShowClientConfirmModal] = useState(false);

  const [disputeReason, setDisputeReason] = useState('عدم التزام الطرف الآخر بمواعيد وتفاصيل الشفت أو الخدمة');
  const [disputeDetails, setDisputeDetails] = useState('');
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [evidencePreview, setEvidencePreview] = useState<string | null>(null);
  const [deliverNote, setDeliverNote] = useState('');

  const fetchOrderData = useCallback(async () => {
    if (!id) return;
    try {
      const { data: orderData, error: orderErr } = await supabase
        .from('orders')
        .select('*, listing:listings(*), dispute:disputes(*)')
        .eq('id', id)
        .single();

      if (orderErr) throw orderErr;

      const rawOrder = orderData as unknown as Order;

      const profileIds = Array.from(
        new Set([rawOrder.client_id, rawOrder.provider_id].filter((v): v is string => Boolean(v)))
      );

      if (profileIds.length > 0) {
        const { data: publicProfilesData } = await supabase
          .from('public_profiles')
          .select('*')
          .in('id', profileIds);

        const profilesMap = new Map(
          (publicProfilesData || []).map((p: Record<string, unknown>) => [p.id as string, p])
        );

        setOrder({
          ...rawOrder,
          client: (profilesMap.get(rawOrder.client_id) as Order['client']) || undefined,
          provider: (profilesMap.get(rawOrder.provider_id) as Order['provider']) || undefined,
        });
      } else {
        setOrder(rawOrder);
      }

      const { data: logsData } = await supabase
        .from('order_logs')
        .select('*')
        .eq('order_id', id)
        .order('created_at', { ascending: true });

      setLogs((logsData as OrderLog[]) || []);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'تعذر تحميل تفاصيل الطلب';
      console.error('Error loading order detail:', message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchOrderData();
    if (!id) return;

    const channel = supabase
      .channel(`realtime-order-${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${id}` }, () => fetchOrderData())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'order_logs', filter: `order_id=eq.${id}` }, () => fetchOrderData())
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, fetchOrderData]);

  const activeDispute = order
    ? Array.isArray(order.dispute)
      ? order.dispute[0]
      : (order.dispute as Record<string, string | undefined> | undefined)
    : undefined;

  const rawEvidenceUrl = activeDispute?.evidence_url;

  useEffect(() => {
    let isMounted = true;

    async function loadSignedEvidence() {
      if (!rawEvidenceUrl) {
        setSignedEvidenceUrl(null);
        return;
      }

      const filePath = extractEvidencePath(rawEvidenceUrl);
      const { data, error } = await supabase.storage
        .from('dispute-evidence')
        .createSignedUrl(filePath, 3600);

      if (!isMounted) return;
      if (!error && data?.signedUrl) {
        setSignedEvidenceUrl(data.signedUrl);
      } else {
        setSignedEvidenceUrl(null);
      }
    }

    loadSignedEvidence();
    return () => {
      isMounted = false;
    };
  }, [rawEvidenceUrl]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-primary-600 mb-2" />
        <p className="text-slate-500 font-bold">جاري تحميل تفاصيل الطلب...</p>
      </div>
    );
  }

  if (!order || !profile) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <XCircle className="mx-auto h-16 w-16 text-error-500 mb-4" />
        <h2 className="text-xl font-black text-slate-800">الطلب غير موجود</h2>
        <Link to="/orders" className="btn-primary mt-4">العودة للطلبات</Link>
      </div>
    );
  }

  const isClient = profile.id === order.client_id;
  const isProvider = profile.id === order.provider_id;
  const isAdmin = profile.is_admin === true;

  const orderAny = order as unknown as {
    payment_status?: string | null;
    payment_reference?: string | null;
    completion_note?: string | null;
  };

  const isPendingPayment = order.status === 'pending_payment' && orderAny.payment_status !== 'paid';
  const isPaidAndReady = ['new', 'paid', 'waiting_for_provider'].includes(order.status) && !isPendingPayment;
  const isInProgress = ['in_progress', 'accepted'].includes(order.status);
  const isAwaitingConfirmation = ['awaiting_customer_confirmation', 'provider_completed'].includes(order.status);
  const isCompleted = ['completed', 'protection_period', 'confirmation_expired', 'completed_by_customer', 'resolved'].includes(order.status);
  const hasSubmittedPayment = Boolean(orderAny.payment_reference);

  const getNormalizedStatus = (status: string) => {
    if (['new', 'pending', 'idle', 'pending_payment', 'paid', 'waiting_for_provider'].includes(status)) return 'new';
    if (['accepted', 'in_progress'].includes(status)) return 'in_progress';
    if (['provider_completed', 'awaiting_customer_confirmation'].includes(status)) return 'awaiting_customer_confirmation';
    if (['completed', 'protection_period', 'confirmation_expired', 'completed_by_customer', 'resolved'].includes(status)) return 'completed';
    return status;
  };

  const getStepStatus = (stepStatus: string) => {
    if (order.status === 'cancelled' || order.status === 'disputed' || order.status === 'refunded') return 'disabled';
    const orderStatusOrder = ['new', 'in_progress', 'awaiting_customer_confirmation', 'completed'];
    const currentNorm = getNormalizedStatus(order.status);
    const stepNorm = getNormalizedStatus(stepStatus);
    const currentIndex = orderStatusOrder.indexOf(currentNorm);
    const stepIndex = orderStatusOrder.indexOf(stepNorm);

    if (currentNorm === 'completed' || currentIndex > stepIndex) return 'completed';
    if (currentIndex === stepIndex) return 'current';
    return 'upcoming';
  };

  // --- دوال التنفيذ (RPC) ---

  const handlePayFromWallet = async () => {
    setActionLoading(true);
    setActionError(null);
    const { error } = await supabase.rpc('pay_order_from_wallet', { p_order_id: order.id });
    setActionLoading(false);
    if (error) {
      setActionError(error.message);
      return;
    }
    fetchOrderData();
  };

  const handleStartOrder = async () => {
    setActionLoading(true);
    setActionError(null);
    const { error } = await supabase.rpc('start_order', { p_order_id: order.id });
    setActionLoading(false);
    if (error) {
      setActionError(error.message);
      return;
    }
    fetchOrderData();
  };

  const handleDeliverOrder = async () => {
    setActionLoading(true);
    setActionError(null);
    const { error } = await supabase.rpc('deliver_order', {
      p_order_id: order.id,
      p_note: deliverNote.trim() || null,
    });
    setActionLoading(false);
    if (error) {
      setActionError(error.message);
      return;
    }
    setShowDeliverModal(false);
    setDeliverNote('');
    fetchOrderData();
  };

  const handleConfirmCompletion = async () => {
    setActionLoading(true);
    setActionError(null);
    const { error } = await supabase.rpc('accept_order', { p_order_id: order.id });
    setActionLoading(false);
    if (error) {
      setActionError(error.message);
      return;
    }
    fetchOrderData();
  };

  const handleEvidenceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setActionError('صيغة الملف غير مدعومة. يرجى اختيار صورة بصيغة JPG أو PNG أو WebP');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setActionError('حجم الصورة يجب ألا يتجاوز 5 ميجابايت');
      return;
    }

    if (evidencePreview) {
      URL.revokeObjectURL(evidencePreview);
    }
    setActionError(null);
    setEvidenceFile(file);
    setEvidencePreview(URL.createObjectURL(file));
  };

  const closeDisputeModal = () => {
    if (actionLoading) return;
    if (evidencePreview) {
      URL.revokeObjectURL(evidencePreview);
    }
    setShowDisputeModal(false);
    setDisputeDetails('');
    setEvidenceFile(null);
    setEvidencePreview(null);
    setActionError(null);
  };

  const handleOpenDispute = async () => {
    const finalReason = disputeReason.trim() || 'عدم التزام الطرف الآخر بمواعيد وتفاصيل الشفت أو الخدمة';
    if (!disputeDetails.trim()) {
      setActionError('يرجى كتابة تفاصيل النزاع والمشكلة');
      return;
    }

    setActionLoading(true);
    setActionError(null);

    try {
      let evidencePath: string | null = null;

      if (evidenceFile) {
        const fileExt = evidenceFile.name.split('.').pop()?.toLowerCase() || 'jpg';
        const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${fileExt}`;
        const filePath = `${order.id}/${profile.id}/${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from('dispute-evidence')
          .upload(filePath, evidenceFile, { upsert: false });

        if (uploadError) {
          throw new Error('فشل رفع الصورة: ' + uploadError.message);
        }

        evidencePath = filePath;
      }

      const { error } = await supabase.rpc('dispute_order', {
        p_order_id: order.id,
        p_reason: finalReason,
        p_details: disputeDetails.trim(),
        p_evidence_url: evidencePath,
      });

      if (error) throw error;

      if (evidencePreview) {
        URL.revokeObjectURL(evidencePreview);
      }
      setShowDisputeModal(false);
      setDisputeDetails('');
      setEvidenceFile(null);
      setEvidencePreview(null);
      await fetchOrderData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'حدث خطأ أثناء فتح النزاع';
      setActionError(message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!window.confirm('هل أنت متأكد من رفض/إلغاء هذا الطلب واسترداد المبلغ المحجوز؟')) return;
    setActionLoading(true);
    setActionError(null);
    const { error } = await supabase.rpc('cancel_order', {
      p_order_id: order.id,
      p_reason: isProvider ? 'رفض الكادر / مقدم الخدمة الطلب' : 'ألغت المنشأة / العميل الطلب',
    });
    setActionLoading(false);
    if (error) {
      setActionError(error.message);
      return;
    }
    fetchOrderData();
  };

  const handleContact = async () => {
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

    const otherId = isClient ? order.provider_id : order.client_id;
    const { data: newConv } = await supabase
      .from('conversations')
      .insert({ listing_id: order.listing_id, user1_id: profile.id, user2_id: otherId })
      .select('id')
      .single();

    if (newConv) navigate(`/messages?conv=${newConv.id}`);
  };

  const otherParty = isClient ? order.provider : order.client;
  const otherPartyDisplayName =
    (otherParty as unknown as { business_name?: string | null })?.business_name ||
    otherParty?.full_name;
  const completionNote = orderAny.completion_note;

  return (
    <div className="pb-24 pt-6 max-w-4xl mx-auto px-4">
      <div className="flex items-center justify-between mb-6">
        <Link to="/orders" className="flex items-center gap-1.5 text-sm font-bold text-slate-500 hover:text-slate-800 transition-colors">
          <ArrowRight size={18} /> العودة لجميع الطلبات
        </Link>
        <div className="flex items-center gap-2">
          <span className={`text-xs font-bold px-3 py-1.5 rounded-full ${
            isProvider ? 'bg-indigo-50 text-indigo-700' : 'bg-emerald-50 text-emerald-700'
          }`}>
            {isProvider ? 'أنت: الكادر / مقدم الخدمة' : isClient ? 'أنت: الجهة الطالبة' : 'عرض الإدارة'}
          </span>
          <span className="text-xs font-mono font-bold text-slate-400 bg-slate-100 px-3 py-1.5 rounded-full">
            طلب #{order.id.slice(0, 8)}
          </span>
        </div>
      </div>

      {/* تنبيه حالة الدفع */}
      {isPendingPayment && (
        <div className="mb-6 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 flex items-start gap-3 border border-amber-200">
          <CreditCard size={20} className="shrink-0 mt-0.5 text-amber-600" />
          <div>
            <h4 className="font-black text-sm">
              {hasSubmittedPayment
                ? 'تم إرسال بيانات الدفع — بانتظار التفعيل'
                : 'الطلب بانتظار إتمام عملية الدفع'}
            </h4>
            <p className="text-xs text-amber-800 mt-1 leading-relaxed">
              {isClient
                ? 'اضغط على "دفع الآن من المحفظة" بالأسفل لتحويل المبلغ إلى ضمان مِهرة وتفعيل الطلب عند الكادر فوراً.'
                : 'بانتظار إتمام المنشأة أو العميل للدفع وحجز المبلغ في الضمان قبل بدء التنفيذ.'}
            </p>
          </div>
        </div>
      )}

      {actionError && !showDisputeModal && !showDeliverModal && (
        <div className="mb-6 rounded-2xl bg-error-50 p-4 text-sm text-error-700 flex items-center justify-between border border-error-200">
          <div className="flex items-center gap-2">
            <AlertTriangle size={18} className="shrink-0" />
            <span>{actionError}</span>
          </div>
          <button onClick={() => setActionError(null)} className="font-bold text-xs underline">تجاهل</button>
        </div>
      )}

      {/* Main Order Header Card */}
      <div className="card p-6 mb-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-slate-100">
          <div className="flex items-start gap-4">
            <div className="h-16 w-16 rounded-2xl bg-primary-50 text-primary-600 flex items-center justify-center shrink-0 font-bold text-2xl border border-primary-100">
              {otherParty?.avatar_url ? (
                <img src={otherParty.avatar_url} alt={otherPartyDisplayName || 'طرف الطلب'} className="h-full w-full object-cover rounded-2xl" />
              ) : (
                otherPartyDisplayName?.charAt(0) || '?'
              )}
            </div>
            <div>
              <span className="text-xs font-bold text-primary-600 bg-primary-50 px-2.5 py-1 rounded-md mb-2 inline-block">
                {isClient ? 'الكادر / مقدم الخدمة' : 'الجهة الطالبة'}
              </span>
              <Link to={`/listing/${order.listing_id}`} className="block text-xl font-black text-slate-800 hover:text-primary-600 transition-colors">
                {order.listing?.service_name || 'خدمة / شفت مِهرة'}
              </Link>
              <p className="text-sm font-bold text-slate-500 flex items-center gap-1.5 mt-1">
                <User size={14} /> {otherPartyDisplayName}
              </p>
            </div>
          </div>

          <div className="flex flex-col md:items-end justify-center bg-slate-50 md:bg-transparent p-4 md:p-0 rounded-2xl">
            <span className="text-xs text-slate-400 font-bold mb-1">
              {isClient ? 'المبلغ الإجمالي المحجوز' : 'صافي مستحقاتك من الطلب'}
            </span>
            <div className="text-2xl font-black text-primary-600">
              {formatYER(isClient ? order.customer_total : order.provider_net)}{' '}
              <span className="text-xs text-slate-400 font-bold">ر.ي</span>
            </div>
          </div>
        </div>

        {completionNote && (
          <div className="mt-5 rounded-2xl bg-primary-50/70 border border-primary-100 p-4">
            <p className="text-xs font-black text-primary-800 flex items-center gap-1.5 mb-1">
              <FileText size={14} /> ملاحظات التسليم من الكادر / مقدم الخدمة:
            </p>
            <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{completionNote}</p>
          </div>
        )}

        {/* Stepper Progress Bar */}
        {order.status !== 'cancelled' && order.status !== 'disputed' && order.status !== 'refunded' ? (
          <div className="pt-6">
            <h3 className="text-xs font-bold text-slate-400 mb-4">مراحل تقدم الطلب</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {PROGRESS_STEPS.map((step, idx) => {
                const state = getStepStatus(step.status);
                return (
                  <div
                    key={step.status}
                    className={`p-3 rounded-2xl border flex flex-col justify-between transition-all ${
                      state === 'completed'
                        ? 'bg-success-50/50 border-success-200 text-success-800'
                        : state === 'current'
                        ? 'bg-primary-50 border-primary-300 text-primary-900 shadow-sm'
                        : 'bg-slate-50 border-slate-200 text-slate-400 opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-black">المرحلة {idx + 1}</span>
                      {state === 'completed' ? (
                        <CheckCircle2 size={16} className="text-success-600" />
                      ) : state === 'current' ? (
                        <Loader2 size={16} className="animate-spin text-primary-600" />
                      ) : (
                        <Clock size={16} />
                      )}
                    </div>
                    <span className="text-xs font-bold leading-snug">{step.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className={`mt-6 p-4 rounded-2xl space-y-3 ${
            order.status === 'cancelled' || order.status === 'refunded'
              ? 'bg-error-50 text-error-700'
              : 'bg-orange-50 text-orange-800 border border-orange-200'
          }`}>
            <div className="flex items-center gap-3">
              <AlertCircle className="shrink-0" size={24} />
              <div>
                <h4 className="font-bold text-sm">
                  {order.status === 'cancelled' || order.status === 'refunded'
                    ? 'الطلب ملغي'
                    : `الطلب قيد مراجعة النزاع (رقم النزاع: #${order.id.slice(0, 8)})`}
                </h4>
                <p className="text-xs opacity-90">
                  {order.status === 'cancelled' || order.status === 'refunded'
                    ? 'تم إلغاء هذا الطلب وإعادة الأموال المحجوزة.'
                    : 'تم إيقاف تحويل الأموال وتجري الآن مراجعة المشكلة من إدارة مِهرة.'}
                </p>
              </div>
            </div>

            {order.status === 'disputed' && activeDispute && (
              <div className="rounded-xl bg-white/80 p-3 text-xs space-y-1.5 border border-orange-200/70">
                <p><strong className="text-slate-700">السبب:</strong> {activeDispute.reason}</p>
                {activeDispute.details && <p><strong className="text-slate-700">التفاصيل:</strong> {activeDispute.details}</p>}
                {signedEvidenceUrl && (
                  <div className="pt-1">
                    <p className="font-bold text-slate-700 mb-1">الصورة المرفقة:</p>
                    <a href={signedEvidenceUrl} target="_blank" rel="noopener noreferrer">
                      <img
                        src={signedEvidenceUrl}
                        alt="دليل النزاع"
                        className="max-h-48 rounded-lg border border-slate-200 object-contain"
                      />
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* ================================================================
1. لوحة أزرار وإجراءات الكادر / مقدم الخدمة (تظهر لمقدم الخدمة فقط)
             ================================================================ */}
          {isProvider && (
            <div className="card p-6 bg-gradient-to-br from-white to-indigo-50/30 border border-indigo-100">
              <h2 className="text-base font-black text-slate-800 mb-4 flex items-center gap-2">
                <Shield size={18} className="text-indigo-600" /> إجراءات الكادر / مقدم الخدمة
              </h2>

              <div className="space-y-4">
                {isPendingPayment && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs font-bold text-amber-800 flex items-center gap-2">
                    <Clock size={16} className="shrink-0 text-amber-600" />
                    <span>بانتظار إتمام الجهة الطالبة للدفع حتى يظهر لك زر تأكيد البدء بالتنفيذ.</span>
                  </div>
                )}

                {isPaidAndReady && (
                  <div className="rounded-xl bg-success-50 border border-success-200 p-3.5 text-xs font-bold text-success-800 flex items-center gap-2">
                    <CheckCircle2 size={16} className="shrink-0 text-success-600" />
                    <span>تم تحويل المبلغ إلى محفظة مِهرة وحجزه في الضمان. اضغط على «تأكيد القبول وبدء التنفيذ» للبدء.</span>
                  </div>
                )}

                {isAwaitingConfirmation && (
                  <div className="rounded-xl bg-primary-50 border border-primary-200 p-3.5 text-xs font-bold text-primary-800 flex items-center gap-2">
                    <Clock size={16} className="shrink-0 text-primary-600" />
                    <span>تم تسجيل إنجاز العمل بنجاح. بانتظار تأكيد الطرف الطالب لإيداع المبلغ في محفظتك.</span>
                  </div>
                )}

                {isCompleted && (
                  <div className="rounded-xl bg-success-50 border border-success-200 p-3.5 text-xs font-bold text-success-800 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <CheckCircle2 size={16} className="shrink-0 text-success-600" />
                      تم تأكيد الاستلام وإيداع مستحقاتك في المحفظة.
                    </span>
                    <Link to="/wallet" className="inline-flex items-center gap-1 underline text-success-900">
                      <Wallet size={14} /> المحفظة
                    </Link>
                  </div>
                )}

                <div className="flex flex-wrap gap-3">
                  {/* المرحلة 1 بعد الدفع: تأكيد القبول وبدء التنفيذ أو رفض */}
                  {isPaidAndReady && (
                    <>
                      <button onClick={handleStartOrder} disabled={actionLoading} className="btn-primary flex-1 sm:flex-none">
                        {actionLoading ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                        تأكيد القبول وبدء التنفيذ
                      </button>
                      <button onClick={handleCancelOrder} disabled={actionLoading} className="btn-ghost !bg-error-50 !text-error-600 flex-1 sm:flex-none">
                        رفض الطلب
                      </button>
                    </>
                  )}

                  {/* قبل الدفع: إتاحة رفض الطلب فقط */}
                  {isPendingPayment && (
                    <button onClick={handleCancelOrder} disabled={actionLoading} className="btn-ghost !bg-error-50 !text-error-600">
                      رفض الطلب
                    </button>
                  )}

                  {/* المرحلة 2 أثناء التنفيذ: تسليم / إنهاء الشفت أو فتح نزاع */}
                  {isInProgress && (
                    <>
                      <button
                        onClick={() => {
                          setActionError(null);
                          setDeliverNote('');
                          setShowDeliverModal(true);
                        }}
                        disabled={actionLoading}
                        className="btn-primary !bg-success-600 flex-1 sm:flex-none"
                      >
                        <CheckCircle2 size={16} /> تسليم / إنهاء الشفت
                      </button>
                      <button
                        onClick={() => {
                          setActionError(null);
                          setDisputeReason('مشكلة أثناء تنفيذ الشفت أو الخدمة');
                          setShowDisputeModal(true);
                        }}
                        disabled={actionLoading}
                        className="btn-ghost !bg-error-50 !text-error-600"
                      >
                        <ShieldAlert size={16} /> فتح نزاع
                      </button>
                    </>
                  )}

                  {/* زر مراسلة الطرف الطالب متاح دائماً */}
                  <button
                    onClick={handleContact}
                    className="btn-ghost !bg-slate-100 !text-slate-700 hover:!bg-slate-200"
                  >
                    <MessageSquare size={16} /> مراسلة الجهة الطالبة
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
2. لوحة أزرار وإجراءات الجهة الطالبة / العميل (تظهر لصاحب الطلب فقط)
             ================================================================ */}
          {isClient && (
            <div className="card p-6 bg-gradient-to-br from-white to-emerald-50/30 border border-emerald-100">
              <h2 className="text-base font-black text-slate-800 mb-4 flex items-center gap-2">
                <Shield size={18} className="text-emerald-600" /> إجراءات الجهة الطالبة
              </h2>

              <div className="space-y-4">
                {isPaidAndReady && (
                  <div className="rounded-xl bg-primary-50 border border-primary-200 p-3.5 text-xs font-bold text-primary-800 flex items-center gap-2">
                    <Clock size={16} className="shrink-0 text-primary-600" />
                    <span>المبلغ محجوز بأمان في الضمان. بانتظار تأكيد الكادر / مقدم الخدمة للقبول وبدء التنفيذ.</span>
                  </div>
                )}

                {isInProgress && (
                  <div className="rounded-xl bg-primary-50 border border-primary-200 p-3.5 text-xs font-bold text-primary-800 flex items-center gap-2">
                    <Loader2 size={16} className="shrink-0 animate-spin text-primary-600" />
                    <span>الكادر / مقدم الخدمة يعمل على طلبك حالياً. عند انتهائه سيصلك إشعار لتأكيد الإنجاز.</span>
                  </div>
                )}

                {isAwaitingConfirmation && (
                  <div className="rounded-xl bg-success-50 border border-success-200 p-3.5 text-xs font-bold text-success-800 flex items-center gap-2">
                    <CheckCircle2 size={16} className="shrink-0 text-success-600" />
                    <span>أنهى الكادر / مقدم الخدمة العمل! يرجى المراجعة والضغط على "تأكيد الإنجاز والاستلام" لتحويل المبلغ له.</span>
                  </div>
                )}

                {isCompleted && (
                  <div className="rounded-xl bg-success-50 border border-success-200 p-3.5 text-xs font-bold text-success-800 flex items-center gap-2">
                    <CheckCircle2 size={16} className="shrink-0 text-success-600" />
                    <span>تم تأكيد إنجاز الشفت / الخدمة واكتمال الطلب بنجاح.</span>
                  </div>
                )}

                <div className="flex flex-wrap gap-3">
                  {/* المرحلة 3 بعد التسليم: تأكيد الاستلام أو فتح نزاع */}
                  {isAwaitingConfirmation && (
                    <>
                      <button
                        onClick={() => setShowClientConfirmModal(true)}
                        disabled={actionLoading}
                        className="btn-primary !bg-success-600 w-full sm:w-auto"
                      >
                        <CheckCircle2 size={16} /> تأكيد الإنجاز والاستلام
                      </button>
                      <button
                        onClick={() => {
                          setActionError(null);
                          setDisputeReason('عدم مطابقة التنفيذ للاتفاق');
                          setShowDisputeModal(true);
                        }}
                        disabled={actionLoading}
                        className="btn-ghost !bg-error-50 !text-error-600"
                      >
                        <ShieldAlert size={16} /> لم يتم الإنجاز / فتح نزاع
                      </button>
                    </>
                  )}

                  {/* أثناء التنفيذ: إمكانية فتح نزاع عند وجود مشكلة */}
                  {isInProgress && (
                    <button
                      onClick={() => {
                        setActionError(null);
                        setDisputeReason('تأخر أو مشكلة في تنفيذ الشفت أو الخدمة');
                        setShowDisputeModal(true);
                      }}
                      disabled={actionLoading}
                      className="btn-ghost !bg-error-50 !text-error-600"
                    >
                      <ShieldAlert size={16} /> فتح نزاع
                    </button>
                  )}

                  {/* الدفع المباشر من المحفظة لأي طلب معلق */}
                  {isPendingPayment && (
                    <button
                      onClick={handlePayFromWallet}
                      disabled={actionLoading}
                      className="btn-primary !bg-success-600"
                    >
                      {actionLoading ? <Loader2 size={16} className="animate-spin" /> : <Wallet size={16} />}
                      دفع الآن من المحفظة
                    </button>
                  )}

                  {/* قبل بدء العمل: إمكانية إلغاء الطلب */}
                  {(isPendingPayment || isPaidAndReady) && (
                    <button onClick={handleCancelOrder} disabled={actionLoading} className="btn-ghost !bg-error-50 !text-error-600">
                      {isPaidAndReady ? 'إلغاء الطلب واسترداد المبلغ' : 'إلغاء الطلب'}
                    </button>
                  )}

                  {/* زر مراسلة الكادر / مقدم الخدمة متاح دائماً */}
                  <button
                    onClick={handleContact}
                    className="btn-ghost !bg-slate-100 !text-slate-700 hover:!bg-slate-200"
                  >
                    <MessageSquare size={16} /> مراسلة الكادر
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
3. لوحة تحكم الإدارة (تظهر للأدمن فقط إذا لم يكن طرفاً في الطلب)
             ================================================================ */}
          {isAdmin && !isClient && !isProvider && (
            <div className="card p-6 bg-slate-50 border border-slate-200">
              <h2 className="text-base font-black text-slate-800 mb-4 flex items-center gap-2">
                <Shield size={18} className="text-primary-600" /> إجراءات الإدارة
              </h2>
              <div className="flex flex-wrap gap-3">
                {isPaidAndReady && (
                  <button onClick={handleStartOrder} disabled={actionLoading} className="btn-primary">
                    بدء التنفيذ (إدارة)
                  </button>
                )}
                {isInProgress && (
                  <button onClick={() => setShowDeliverModal(true)} disabled={actionLoading} className="btn-primary !bg-success-600">
                    تسليم العمل (إدارة)
                  </button>
                )}
                {isAwaitingConfirmation && (
                  <button onClick={handleConfirmCompletion} disabled={actionLoading} className="btn-primary !bg-success-600">
                    اعتماد التسليم وإيداع المبلغ (إدارة)
                  </button>
                )}
                {(isPendingPayment || isPaidAndReady) && (
                  <button onClick={handleCancelOrder} disabled={actionLoading} className="btn-ghost !bg-error-50 !text-error-600">
                    إلغاء الطلب
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Timeline Logs */}
          <div className="card p-6">
            <h2 className="text-base font-black text-slate-800 mb-6 flex items-center gap-2">
              <Calendar size={18} className="text-primary-600" /> السجل الزمني للتحديثات
            </h2>

            <div className="relative border-r-2 border-slate-100 pr-6 mr-3 space-y-6">
              <div className="relative">
                <div className="absolute -right-[31px] top-0 h-4 w-4 rounded-full bg-primary-600 ring-4 ring-white" />
                <div>
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-slate-800">طلب جديد</h4>
                    <span className="text-[10px] text-slate-400 dir-ltr font-mono">
                      {new Date(order.created_at).toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">تم إرسال الطلب وحجز المبلغ.</p>
                </div>
              </div>

              {logs.map((log) => (
                <div key={log.id} className="relative">
                  <div className="absolute -right-[31px] top-0 h-4 w-4 rounded-full bg-primary-600 ring-4 ring-white" />
                  <div>
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold text-slate-800">{log.title}</h4>
                      <span className="text-[10px] text-slate-400 dir-ltr font-mono">
                        {new Date(log.created_at).toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    {log.description && <p className="text-xs text-slate-500 mt-1">{log.description}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Financial Info */}
        <div className="space-y-6">
          <div className="card p-6 bg-slate-50 border border-slate-200/60">
            <h3 className="text-xs font-bold text-slate-400 mb-2 flex items-center gap-1.5">
              <Shield size={14} /> حماية الأمانة في مِهرة
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed font-bold">
              لا يتم تحويل المبلغ إلى الكادر أو مقدم الخدمة إلا بعد تأكيد الجهة الطالبة إنجاز الشفت أو الخدمة. وفي حال وجود أي خلاف، يمكنك فتح نزاع لتعليق المبلغ ومراجعته.
            </p>
          </div>
        </div>
      </div>

      {/* 1. Modal: Client Confirmation */}
      {showClientConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => !actionLoading && setShowClientConfirmModal(false)}>
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl animate-scale-up text-center" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary-50 mb-4">
              <CheckCircle2 size={32} className="text-primary-600" />
            </div>
            <h3 className="text-xl font-black text-slate-800 mb-2">تأكيد الإنجاز والاستلام</h3>
            <p className="text-base font-bold text-slate-700 mb-8">هل تم إنجاز الشفت أو الخدمة المطلوبة؟ بتأكيدك سيتم تحويل المستحقات لمحفظة الكادر.</p>

            <div className="flex flex-col gap-3">
              <button
                onClick={() => {
                  setShowClientConfirmModal(false);
                  handleConfirmCompletion();
                }}
                disabled={actionLoading}
                className="btn-primary w-full !bg-success-600 !h-12 !text-base"
              >
                {actionLoading ? <Loader2 size={18} className="animate-spin" /> : 'نعم، تم الإنجاز بنجاح'}
              </button>

              <button
                onClick={() => {
                  setShowClientConfirmModal(false);
                  setDisputeReason('عدم التزام الطرف الآخر بمواعيد وتفاصيل الشفت أو الخدمة');
                  setShowDisputeModal(true);
                }}
                disabled={actionLoading}
                className="btn-ghost w-full !bg-error-50 !text-error-700 !h-12 !text-base"
              >
                لا، لم يتم الإنجاز / فتح نزاع
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Modal: Deliver Work (For Provider) */}
      {showDeliverModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => !actionLoading && setShowDeliverModal(false)}>
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl animate-scale-up" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-black text-slate-800 mb-2">تسليم / إنهاء الشفت</h3>
            <p className="text-xs text-slate-500 mb-4">بمجرد التأكيد، سيصل إشعار للجهة الطالبة لمراجعة الإنجاز وتأكيد الاستلام لتحويل رصيدك.</p>

            <div className="mb-4">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">ملاحظات التسليم (اختياري)</label>
              <textarea
                value={deliverNote}
                onChange={(e) => setDeliverNote(e.target.value)}
                placeholder="اكتب ملاحظاتك حول إتمام الشفت أو الخدمة..."
                rows={3}
                className="w-full rounded-2xl border border-slate-200 p-3 text-xs focus:ring-2 focus:ring-primary-500 outline-none resize-none"
              />
            </div>

            {actionError && <p className="mb-3 text-xs text-error-600 bg-error-50 rounded-xl p-2.5">{actionError}</p>}

            <div className="flex gap-2 mt-4">
              <button onClick={() => setShowDeliverModal(false)} disabled={actionLoading} className="btn-ghost flex-1 !bg-slate-100">إلغاء</button>
              <button onClick={handleDeliverOrder} disabled={actionLoading} className="btn-primary flex-1 !bg-success-600">
                {actionLoading ? <Loader2 size={16} className="animate-spin" /> : 'تأكيد التسليم'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Modal: Open Dispute */}
      {showDisputeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={closeDisputeModal}>
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl animate-scale-up max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 mb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-error-100 text-error-600 shrink-0">
                <ShieldAlert size={20} />
              </div>
              <div>
                <h3 className="text-lg font-black text-slate-800">فتح نزاع حول الطلب</h3>
                <p className="text-xs text-slate-500">رقم الطلب والنزاع: <span className="font-mono font-bold">#{order.id.slice(0, 8)}</span></p>
              </div>
            </div>

            <div className="space-y-3 mb-4">
              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">عنوان / سبب النزاع *</label>
                <input
                  type="text"
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                  placeholder="مثال: عدم الالتزام بمواعيد الشفت"
                  className="w-full rounded-2xl border border-slate-200 px-3 py-2.5 text-xs focus:ring-2 focus:ring-primary-500 outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">تفاصيل المشكلة *</label>
                <textarea
                  value={disputeDetails}
                  onChange={(e) => setDisputeDetails(e.target.value)}
                  placeholder="اشرح المشكلة بالتفصيل لمساعدة إدارة مِهرة في حل النزاع..."
                  className="w-full rounded-2xl border border-slate-200 p-3 text-xs focus:ring-2 focus:ring-primary-500 outline-none h-28 resize-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">
                  إرفاق صورة توضيحية / دليل (اختياري - بحد أقصى 5MB)
                </label>
                {!evidencePreview ? (
                  <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 p-4 text-center hover:border-primary-400 hover:bg-primary-50/30 transition-colors">
                    <ImagePlus size={22} className="text-slate-400 mb-1" />
                    <span className="text-xs font-bold text-slate-600">اضغط لاختيار صورة من جهازك</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleEvidenceChange}
                      className="hidden"
                    />
                  </label>
                ) : (
                  <div className="relative rounded-2xl border border-slate-200 p-2 bg-slate-50">
                    <img
                      src={evidencePreview}
                      alt="معاينة الصورة"
                      className="max-h-40 w-full rounded-xl object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (evidencePreview) URL.revokeObjectURL(evidencePreview);
                        setEvidenceFile(null);
                        setEvidencePreview(null);
                      }}
                      className="absolute top-3 left-3 flex h-7 w-7 items-center justify-center rounded-full bg-error-600 text-white shadow"
                      title="إزالة الصورة"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {actionError && <p className="mb-3 text-xs text-error-600 bg-error-50 rounded-xl p-2.5">{actionError}</p>}

            <div className="flex gap-2">
              <button onClick={closeDisputeModal} disabled={actionLoading} className="btn-ghost flex-1 !bg-slate-100">تراجع</button>
              <button onClick={handleOpenDispute} disabled={actionLoading || !disputeDetails.trim()} className="btn-primary flex-1 !bg-error-600 disabled:opacity-50">
                {actionLoading ? <Loader2 size={16} className="animate-spin" /> : 'تأكيد فتح النزاع'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}