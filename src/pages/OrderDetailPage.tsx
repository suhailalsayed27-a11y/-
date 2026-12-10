import { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  Clock, CheckCircle2, ShieldAlert, AlertTriangle, Loader2,
  ArrowRight, MessageSquare, Shield, Check, User,
  Calendar, AlertCircle, XCircle, ImagePlus, X, FileText,
  CreditCard, Wallet, Copy, Printer, BadgeCheck, MapPin,
  Download, Wrench, FileCheck2, Headphones, ArrowLeft, Briefcase,
  Search, Eye, Phone, MessageCircle
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { formatYER } from '@/lib/commission';
import { DEFAULT_CITY } from '@/types';
import type { Order, OrderLog } from '@/types';

const PROGRESS_STEPS: { status: string; label: string; sublabel: string }[] = [
  { status: 'new', label: 'تم استلام الطلب', sublabel: 'تأكيد الطلب وحجز المبلغ بالمحفظة' },
  { status: 'in_progress', label: 'قيد التنفيذ', sublabel: 'قبول الطلب والبدء بالعمل' },
  { status: 'awaiting_customer_confirmation', label: 'تم التسليم', sublabel: 'تسليم العمل ومراجعته معك' },
  { status: 'completed', label: 'مكتمل', sublabel: 'تأكيد الاستلام وتحويل المبلغ' },
];

const DELIVERY_IMAGES_MARKER = '[DELIVERY_IMAGES:';

function extractEvidencePath(rawUrlOrPath: string): string {
  const marker = '/dispute-evidence/';
  const idx = rawUrlOrPath.indexOf(marker);
  if (idx !== -1) {
    return decodeURIComponent(rawUrlOrPath.slice(idx + marker.length).split('?')[0]);
  }
  return rawUrlOrPath;
}

function parseDeliveryNote(rawNote?: string | null): { cleanNote: string; imagePaths: string[] } {
  if (!rawNote) return { cleanNote: '', imagePaths: [] };
  const markerIdx = rawNote.indexOf(DELIVERY_IMAGES_MARKER);
  if (markerIdx === -1) {
    return { cleanNote: rawNote.trim(), imagePaths: [] };
  }

  const cleanNote = rawNote.slice(0, markerIdx).trim();
  const afterMarker = rawNote.slice(markerIdx + DELIVERY_IMAGES_MARKER.length);
  const endBracketIdx = afterMarker.lastIndexOf(']');
  if (endBracketIdx === -1) {
    return { cleanNote, imagePaths: [] };
  }

  try {
    const parsed = JSON.parse(afterMarker.slice(0, endBracketIdx));
    const imagePaths = Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string' && item.length > 0)
      : [];
    return { cleanNote, imagePaths };
  } catch {
    return { cleanNote, imagePaths: [] };
  }
}

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { profile, session } = useAuth();
  const navigate = useNavigate();

  const [order, setOrder] = useState<Order | null>(null);
  const [logs, setLogs] = useState<OrderLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [insufficientBalance, setInsufficientBalance] = useState(false);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);

  const [signedEvidenceUrl, setSignedEvidenceUrl] = useState<string | null>(null);
  const [signedDeliveryUrls, setSignedDeliveryUrls] = useState<string[]>([]);
  const [previewLightboxUrl, setPreviewLightboxUrl] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  // Modals state
  const [showDisputeModal, setShowDisputeModal] = useState(false);
  const [showDeliverModal, setShowDeliverModal] = useState(false);
  const [showClientConfirmModal, setShowClientConfirmModal] = useState(false);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);

  const [disputeReason, setDisputeReason] = useState('عدم الالتزام بمواعيد وتفاصيل الشفت أو الخدمة');
  const [disputeDetails, setDisputeDetails] = useState('');
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [evidencePreview, setEvidencePreview] = useState<string | null>(null);

  // Deliver work state (note + multiple images)
  const [deliverNote, setDeliverNote] = useState('');
  const [deliveryFiles, setDeliveryFiles] = useState<File[]>([]);
  const [deliveryPreviews, setDeliveryPreviews] = useState<string[]>([]);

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
    fetchOrderData();
    fetchWalletBalance();
    if (!id) return;

    const channel = supabase
      .channel(`realtime-order-${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${id}` }, () => fetchOrderData())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'order_logs', filter: `order_id=eq.${id}` }, () => fetchOrderData())
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, fetchOrderData, fetchWalletBalance]);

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

  const rawCompletionNote = (order as unknown as { completion_note?: string | null } | null)?.completion_note;
  const parsedDelivery = parseDeliveryNote(rawCompletionNote);
  const deliveryPathsKey = parsedDelivery.imagePaths.join('|');

  useEffect(() => {
    let isMounted = true;

    async function loadSignedDeliveryImages() {
      if (!deliveryPathsKey) {
        setSignedDeliveryUrls([]);
        return;
      }

      const paths = deliveryPathsKey.split('|').filter(Boolean);
      const urls = await Promise.all(
        paths.map(async (rawPath) => {
          if (rawPath.startsWith('http://') || rawPath.startsWith('https://')) {
            return rawPath;
          }
          const filePath = extractEvidencePath(rawPath);
          const { data, error } = await supabase.storage
            .from('dispute-evidence')
            .createSignedUrl(filePath, 3600);
          return !error && data?.signedUrl ? data.signedUrl : null;
        })
      );

      if (!isMounted) return;
      setSignedDeliveryUrls(urls.filter((u): u is string => Boolean(u)));
    }

    loadSignedDeliveryImages();
    return () => {
      isMounted = false;
    };
  }, [deliveryPathsKey]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center bg-[#F8FAFC]">
        <Loader2 className="h-10 w-10 animate-spin text-[#312E81] mb-2" />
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
  const isCancelledOrRefunded = order.status === 'cancelled' || order.status === 'refunded';
  const isDisputed = order.status === 'disputed';
  const isEscrowSecured = !isPendingPayment && !isCancelledOrRefunded;
  const hasSubmittedPayment = Boolean(orderAny.payment_reference);

  const getNormalizedStatus = (status: string) => {
    if (['new', 'pending', 'idle', 'pending_payment', 'paid', 'waiting_for_provider'].includes(status)) return 'new';
    if (['accepted', 'in_progress'].includes(status)) return 'in_progress';
    if (['provider_completed', 'awaiting_customer_confirmation'].includes(status)) return 'awaiting_customer_confirmation';
    if (['completed', 'protection_period', 'confirmation_expired', 'completed_by_customer', 'resolved'].includes(status)) return 'completed';
    return status;
  };

  const getStepStatus = (stepStatus: string) => {
    if (isCancelledOrRefunded || isDisputed) return 'disabled';
    const orderStatusOrder = ['new', 'in_progress', 'awaiting_customer_confirmation', 'completed'];
    const currentNorm = getNormalizedStatus(order.status);
    const stepNorm = getNormalizedStatus(stepStatus);
    const currentIndex = orderStatusOrder.indexOf(currentNorm);
    const stepIndex = orderStatusOrder.indexOf(stepNorm);

    if (currentNorm === 'completed' || currentIndex > stepIndex) return 'completed';
    if (currentIndex === stepIndex) return 'current';
    return 'upcoming';
  };

  const getProgressPercentage = () => {
    if (isCancelledOrRefunded || isDisputed) return '0%';
    const currentNorm = getNormalizedStatus(order.status);
    if (currentNorm === 'completed') return '100%';
    if (currentNorm === 'awaiting_customer_confirmation') return '66.6%';
    if (currentNorm === 'in_progress') return '33.3%';
    return '0%';
  };

  const getStatusMeta = () => {
    if (isCancelledOrRefunded) {
      return {
        label: 'الطلب ملغي',
        badgeClass: 'bg-error-50 text-error-700 border-error-200',
        dotClass: 'bg-error-500',
        headline: 'تم إلغاء هذا الطلب وإرجاع المبلغ المحجوز',
        stepTitle: 'ملغي ومسترد',
        stepSub: 'تم إغلاق الطلب',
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
    if (isPendingPayment) {
      return {
        label: hasSubmittedPayment ? 'بانتظار تأكيد الدفع' : 'بانتظار الدفع',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        dotClass: 'bg-amber-500',
        headline: 'بانتظار إتمام الدفع وحجز المبلغ لبدء العمل',
        stepTitle: 'الخطوة 1 من 4',
        stepSub: 'بانتظار تأكيد الدفع',
      };
    }
    if (isPaidAndReady) {
      return {
        label: 'تم استلام الطلب',
        badgeClass: 'bg-[#EEF2FF] text-[#312E81] border-indigo-200',
        dotClass: 'bg-[#312E81]',
        headline: 'تم استلام الطلب وحجز المبلغ بالمحفظة بنجاح',
        stepTitle: 'الخطوة 1 من 4',
        stepSub: 'بانتظار بدء مقدم الخدمة',
      };
    }
    if (isInProgress) {
      return {
        label: 'قيد التنفيذ',
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
        dotClass: 'bg-amber-500',
        headline: 'يعمل مقدم الخدمة حالياً على تنفيذ طلبك وفق الاتفاق',
        stepTitle: 'الخطوة 2 من 4',
        stepSub: 'يسير وفق الجدول',
      };
    }
    if (isAwaitingConfirmation) {
      return {
        label: 'تم التسليم',
        badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
        dotClass: 'bg-[#0D9488]',
        headline: 'تم تسليم العمل وبانتظار تأكيد الاستلام وتحويل المبلغ',
        stepTitle: 'الخطوة 3 من 4',
        stepSub: 'جاهز للمراجعة والتأكيد',
      };
    }
    return {
      label: 'مكتمل',
      badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
      dotClass: 'bg-[#0D9488]',
      headline: 'تم إنجاز الطلب وتأكيد الاستلام بنجاح',
      stepTitle: 'مكتمل بنجاح ✓',
      stepSub: 'تم تحويل المبلغ لمقدم الخدمة',
    };
  };

  const formattedOrderCode = `#MHR-${order.id.slice(0, 8).toUpperCase()}`;
  const paymentRefCode = orderAny.payment_reference || `WAL-${order.id.slice(0, 6).toUpperCase()}`;

  const listingRecord = order.listing as unknown as {
    service_name?: string | null;
    description?: string | null;
    city?: string | null;
    category?: string | null;
    listing_type?: string | null;
  } | undefined;

  // إرسال إشعار فوري (داخل التطبيق + Push) للطرف الآخر عند تغير حالة الطلب
  const sendOrderStatusNotification = async (
    recipientId: string | undefined,
    title: string,
    body: string
  ) => {
    if (!recipientId || recipientId === profile.id) return;
    const link = `/orders/${order.id}`;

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

  // --- دوال التنفيذ (RPC) ---

  const handlePayFromWallet = async () => {
    setActionLoading(true);
    setActionError(null);
    setInsufficientBalance(false);

    if (walletBalance !== null && walletBalance < Number(order.customer_total || 0)) {
      setActionLoading(false);
      setInsufficientBalance(true);
      setActionError(
        `رصيد محفظتك المتاح (${formatYER(walletBalance)} ر.ي) غير كافٍ لسداد إجمالي الطلب (${formatYER(Number(order.customer_total || 0))} ر.ي).`
      );
      return;
    }

    const { error } = await supabase.rpc('pay_order_from_wallet', { p_order_id: order.id });
    setActionLoading(false);
    if (error) {
      if (error.message.includes('رصيد') || error.message.toLowerCase().includes('balance')) {
        setInsufficientBalance(true);
      }
      setActionError(error.message);
      return;
    }

    void sendOrderStatusNotification(
      order.provider_id,
      `طلب مدفوع وجاهز للبدء (${formattedOrderCode})`,
      `تم سداد وحجز مبلغ طلب "${listingRecord?.service_name || 'الخدمة'}" في المحفظة. يمكنك قبول الطلب وبدء التنفيذ الآن.`
    );

    fetchOrderData();
    fetchWalletBalance();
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

    void sendOrderStatusNotification(
      order.client_id,
      `تم قبول طلبك وبدء التنفيذ (${formattedOrderCode})`,
      `بدأ مقدم الخدمة العمل على طلب "${listingRecord?.service_name || 'الخدمة'}" الآن.`
    );

    fetchOrderData();
  };

  const handleDeliveryFilesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (!selectedFiles.length) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const remainingSlots = 5 - deliveryFiles.length;

    if (remainingSlots <= 0) {
      setActionError('الحد الأقصى لإرفاق صور التسليم هو 5 صور');
      return;
    }

    const validFiles: File[] = [];
    const newPreviews: string[] = [];

    for (const file of selectedFiles.slice(0, remainingSlots)) {
      if (!allowedTypes.includes(file.type)) {
        setActionError('صيغة الملف غير مدعومة. يرجى اختيار صور بصيغة JPG أو PNG أو WebP');
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        setActionError('حجم كل صورة يجب ألا يتجاوز 5 ميجابايت');
        continue;
      }
      validFiles.push(file);
      newPreviews.push(URL.createObjectURL(file));
    }

    if (validFiles.length > 0) {
      setActionError(null);
      setDeliveryFiles((prev) => [...prev, ...validFiles]);
      setDeliveryPreviews((prev) => [...prev, ...newPreviews]);
    }
    e.target.value = '';
  };

  const removeDeliveryImage = (index: number) => {
    setDeliveryPreviews((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target);
      return prev.filter((_, i) => i !== index);
    });
    setDeliveryFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const closeDeliverModal = () => {
    if (actionLoading) return;
    deliveryPreviews.forEach((url) => URL.revokeObjectURL(url));
    setDeliveryFiles([]);
    setDeliveryPreviews([]);
    setDeliverNote('');
    setActionError(null);
    setShowDeliverModal(false);
  };

  const handleDeliverOrder = async () => {
    setActionLoading(true);
    setActionError(null);

    try {
      const uploadedPaths: string[] = [];

      for (let i = 0; i < deliveryFiles.length; i++) {
        const file = deliveryFiles[i];
        const fileExt = file.name.split('.').pop()?.toLowerCase() || 'jpg';
        const fileName = `delivery-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}.${fileExt}`;
        const filePath = `${order.id}/${profile.id}/${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from('dispute-evidence')
          .upload(filePath, file, { upsert: false });

        if (uploadError) {
          throw new Error('فشل رفع صورة التسليم: ' + uploadError.message);
        }

        uploadedPaths.push(filePath);
      }

      const trimmedNote = deliverNote.trim();
      const noteWithAttachments =
        uploadedPaths.length > 0
          ? `${trimmedNote}${trimmedNote ? '\n\n' : ''}${DELIVERY_IMAGES_MARKER}${JSON.stringify(uploadedPaths)}]`
          : trimmedNote || null;

      const { error } = await supabase.rpc('deliver_order', {
        p_order_id: order.id,
        p_note: noteWithAttachments,
      });

      if (error) throw error;

      void sendOrderStatusNotification(
        order.client_id,
        `تم تسليم العمل — بانتظار تأكيدك (${formattedOrderCode})`,
        `أنهى مقدم الخدمة العمل على "${listingRecord?.service_name || 'الخدمة'}". يرجى المراجعة وتأكيد الاستلام.`
      );

      deliveryPreviews.forEach((url) => URL.revokeObjectURL(url));
      setDeliveryFiles([]);
      setDeliveryPreviews([]);
      setDeliverNote('');
      setShowDeliverModal(false);
      await fetchOrderData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'حدث خطأ أثناء تسليم العمل';
      setActionError(message);
    } finally {
      setActionLoading(false);
    }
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

    void sendOrderStatusNotification(
      order.provider_id,
      `اكتمل الطلب وتم تحويل مستحقاتك (${formattedOrderCode})`,
      `أكد صاحب الطلب استلام "${listingRecord?.service_name || 'الخدمة'}" وتم إيداع صافي المبلغ في محفظتك.`
    );

    fetchOrderData();
    fetchWalletBalance();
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
    const finalReason = disputeReason.trim() || 'عدم الالتزام بمواعيد وتفاصيل الشفت أو الخدمة';
    if (!disputeDetails.trim()) {
      setActionError('يرجى كتابة تفاصيل المشكلة');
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

      const otherUserId = isClient ? order.provider_id : order.client_id;
      void sendOrderStatusNotification(
        otherUserId,
        `تم فتح نزاع على الطلب (${formattedOrderCode})`,
        `تم تعليق الطلب مؤقتاً لمراجعة إدارة مِهرة. السبب: ${finalReason}`
      );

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
    if (!window.confirm('هل أنت متأكد من إلغاء هذا الطلب واسترداد المبلغ المحجوز؟')) return;
    setActionLoading(true);
    setActionError(null);
    const { error } = await supabase.rpc('cancel_order', {
      p_order_id: order.id,
      p_reason: isProvider ? 'رفض مقدم الخدمة الطلب' : 'ألغى صاحب الطلب الطلب',
    });
    setActionLoading(false);
    if (error) {
      setActionError(error.message);
      return;
    }

    const otherUserId = isClient ? order.provider_id : order.client_id;
    void sendOrderStatusNotification(
      otherUserId,
      `تم إلغاء الطلب (${formattedOrderCode})`,
      isProvider
        ? `اعتذر مقدم الخدمة عن تنفيذ طلب "${listingRecord?.service_name || 'الخدمة'}" وتم إرجاع المبلغ المحجوز.`
        : `قام صاحب الطلب بإلغاء طلب "${listingRecord?.service_name || 'الخدمة'}".`
    );

    fetchOrderData();
    fetchWalletBalance();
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

  const handleDownloadPdf = () => {
    setShowInvoiceModal(true);
    setTimeout(() => {
      window.print();
    }, 250);
  };

  const handleCopyOrderNumber = () => {
    navigator.clipboard.writeText(formattedOrderCode);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const otherParty = isClient ? order.provider : order.client;
  const otherPartyRecord = otherParty as unknown as {
    business_name?: string | null;
    is_verified?: boolean | null;
    provider_verified?: boolean | null;
    city?: string | null;
    district?: string | null;
    phone?: string | null;
    experience_years?: number | null;
    bio?: string | null;
  } | undefined;

  const otherPartyDisplayName =
    otherPartyRecord?.business_name || otherParty?.full_name || 'مستخدم مِهرة';
  const isOtherPartyVerified = Boolean(
    otherPartyRecord?.is_verified || otherPartyRecord?.provider_verified
  );

  const cleanPhone = (otherPartyRecord?.phone || '').replace(/[^0-9+]/g, '');
  const whatsappPhone = cleanPhone.startsWith('0') ? `967${cleanPhone.slice(1)}` : cleanPhone;

  const clientPartyRecord = order.client as unknown as {
    business_name?: string | null;
    full_name?: string | null;
    city?: string | null;
  } | undefined;
  const providerPartyRecord = order.provider as unknown as {
    business_name?: string | null;
    full_name?: string | null;
  } | undefined;

  const clientDisplayName =
    clientPartyRecord?.business_name || clientPartyRecord?.full_name || 'صاحب الطلب';
  const providerDisplayName =
    providerPartyRecord?.business_name || providerPartyRecord?.full_name || 'مقدم الخدمة';

  const completionNote = parsedDelivery.cleanNote;
  const statusMeta = getStatusMeta();

  const createdDateObj = new Date(order.created_at);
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

  const baseServiceAmount = order.provider_net || 0;
  const platformFeeAmount = Math.max(0, (order.customer_total || 0) - baseServiceAmount);

  const createdTimeStr = createdDateObj.toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' });
  const inProgressLog = logs.find((l) => l.title.includes('بدء') || l.title.includes('قبول') || l.title.includes('تنفيذ'));
  const deliveredLog = logs.find((l) => l.title.includes('تسليم') || l.title.includes('إنهاء'));
  const completedLog = logs.find((l) => l.title.includes('تأكيد') || l.title.includes('اكتمل') || l.title.includes('استلام'));

  const stepTimestamps = [
    createdTimeStr,
    inProgressLog
      ? new Date(inProgressLog.created_at).toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' })
      : isInProgress || isAwaitingConfirmation || isCompleted
      ? 'تم البدء'
      : '—',
    deliveredLog
      ? new Date(deliveredLog.created_at).toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' })
      : isAwaitingConfirmation || isCompleted
      ? 'تم التسليم'
      : 'قريباً',
    completedLog
      ? new Date(completedLog.created_at).toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' })
      : isCompleted
      ? 'مكتمل'
      : '—',
  ];

  const reversedLogs = [...logs].reverse();

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24 pt-6">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
        {/* =================================================================
1. شريط التنقل العلوي
           ================================================================= */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Link
              to="/orders"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-white border border-slate-200/85 hover:border-indigo-200 hover:text-[#312E81] text-xs font-extrabold text-slate-700 transition-colors shadow-2xs"
            >
              <ArrowRight size={15} />
              <span>جميع الطلبات</span>
            </Link>
            <Link
              to="/services"
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-white border border-slate-200/85 hover:border-indigo-200 hover:text-[#312E81] text-xs font-extrabold text-slate-700 transition-colors shadow-2xs"
            >
              <Search size={14} className="text-[#0D9488]" />
              <span>تصفح الخدمات</span>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`text-xs font-extrabold px-3.5 py-1.5 rounded-full border ${
                isProvider
                  ? 'bg-[#EEF2FF] text-[#312E81] border-indigo-200/80'
                  : isClient
                  ? 'bg-teal-50 text-teal-800 border-teal-200/80'
                  : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              {isProvider ? 'أنت: مقدم الخدمة' : isClient ? 'أنت: صاحب الطلب' : 'عرض الإدارة'}
            </span>
          </div>
        </div>

        {/* تنبيه حالة الدفع */}
        {isPendingPayment && (
          <div className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 flex items-start gap-3 border border-amber-200">
            <CreditCard size={20} className="shrink-0 mt-0.5 text-amber-600" />
            <div>
              <h4 className="font-black text-sm">
                {hasSubmittedPayment
                  ? 'تم إرسال بيانات الدفع — بانتظار التفعيل'
                  : 'الطلب بانتظار إتمام الدفع'}
              </h4>
              <p className="text-xs text-amber-800 mt-1 leading-relaxed">
                {isClient
                  ? 'اضغط على «دفع الآن من المحفظة» لحجز المبلغ بأمان وتفعيل الطلب عند مقدم الخدمة فوراً.'
                  : 'بانتظار إتمام صاحب الطلب للدفع وحجز المبلغ قبل بدء التنفيذ.'}
              </p>
            </div>
          </div>
        )}

        {/* تنبيه الأخطاء + رابط شحن المحفظة */}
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
                تاريخ تقديم الطلب: <span className="font-semibold text-slate-600">{formattedFullDateTime}</span>
              </p>
            </div>

            <div className="flex items-center justify-between lg:justify-end gap-4 bg-slate-50/90 border border-slate-200/80 rounded-2xl px-5 py-4 min-w-[240px]">
              <div className="text-right">
                <span className="text-[11px] font-bold text-slate-400 block mb-0.5">حالة مسار الطلب</span>
                <span className="text-base sm:text-lg font-black text-slate-900 block">{statusMeta.stepTitle}</span>
                <span className="text-xs font-bold text-[#0D9488] block mt-0.5">{statusMeta.stepSub}</span>
              </div>
              <div className="w-11 h-11 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center text-[#312E81] shrink-0 shadow-2xs">
                <Calendar size={20} />
              </div>
            </div>
          </div>

          {/* شريط التقدم الأفقي (4 مراحل) */}
          {!isCancelledOrRefunded && !isDisputed ? (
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
                isCancelledOrRefunded
                  ? 'bg-error-50 text-error-800 border border-error-200'
                  : 'bg-orange-50 text-orange-900 border border-orange-200'
              }`}
            >
              <div className="flex items-center gap-3">
                <AlertCircle className="shrink-0" size={24} />
                <div>
                  <h4 className="font-black text-sm">
                    {isCancelledOrRefunded
                      ? 'تم إلغاء هذا الطلب'
                      : `الطلب قيد مراجعة النزاع (${formattedOrderCode})`}
                  </h4>
                  <p className="text-xs opacity-90 mt-0.5">
                    {isCancelledOrRefunded
                      ? 'تم إلغاء الطلب وإرجاع المبلغ المحجوز.'
                      : 'تم إيقاف تحويل المبلغ مؤقتاً لحين مراجعة المشكلة من إدارة مِهرة.'}
                  </p>
                </div>
              </div>

              {isDisputed && activeDispute && (
                <div className="rounded-xl bg-white/90 p-3.5 text-xs space-y-1.5 border border-orange-200/80">
                  <p><strong className="text-slate-800">سبب النزاع:</strong> {activeDispute.reason}</p>
                  {activeDispute.details && <p><strong className="text-slate-800">التفاصيل:</strong> {activeDispute.details}</p>}
                  {signedEvidenceUrl && (
                    <div className="pt-1.5">
                      <p className="font-bold text-slate-700 mb-1.5">الصورة المرفقة:</p>
                      <a href={signedEvidenceUrl} target="_blank" rel="noopener noreferrer">
                        <img
                          src={signedEvidenceUrl}
                          alt="دليل النزاع"
                          className="max-h-48 rounded-xl border border-slate-200 object-contain"
                        />
                      </a>
                    </div>
                  )}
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
              العمود الأيمن (2/3): الإجراءات + تفاصيل الطلب والخدمة + مقدم الخدمة + سجل التحديثات
             ============================================================== */}
          <div className="lg:col-span-2 space-y-6">
            {/* لوحة الإجراءات التفاعلية لمقدم الخدمة */}
            {isProvider && (isPendingPayment || isPaidAndReady || isInProgress || isAwaitingConfirmation || isCompleted) && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200/85 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                    <Shield size={18} className="text-[#0D9488]" />
                    <span>إجراءات مقدم الخدمة</span>
                  </h2>
                </div>

                <div className="space-y-4">
                  {isPendingPayment && (
                    <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs font-bold text-amber-800 flex items-center gap-2">
                      <Clock size={16} className="shrink-0 text-amber-600" />
                      <span>بانتظار إتمام صاحب الطلب للدفع حتى يظهر لك زر بدء العمل.</span>
                    </div>
                  )}

                  {isPaidAndReady && (
                    <div className="rounded-2xl bg-teal-50/80 border border-teal-200 p-3.5 text-xs font-bold text-teal-900 flex items-center gap-2">
                      <CheckCircle2 size={16} className="shrink-0 text-[#0D9488]" />
                      <span>المبلغ محجوز بأمان في مِهرة. اضغط على «تأكيد القبول وبدء العمل» للبدء.</span>
                    </div>
                  )}

                  {isAwaitingConfirmation && (
                    <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-xs font-bold text-slate-700 flex items-center gap-2">
                      <Clock size={16} className="shrink-0 text-[#312E81]" />
                      <span>تم تسجيل التسليم بنجاح. بانتظار تأكيد صاحب الطلب لتحويل المبلغ إلى محفظتك.</span>
                    </div>
                  )}

                  {isCompleted && (
                    <div className="rounded-2xl bg-teal-50/80 border border-teal-200 p-3.5 text-xs font-bold text-teal-900 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <CheckCircle2 size={16} className="shrink-0 text-[#0D9488]" />
                        تم تأكيد الاستلام وإيداع المبلغ في محفظتك.
                      </span>
                      <Link to="/wallet" className="inline-flex items-center gap-1 underline text-[#312E81]">
                        <Wallet size={14} /> المحفظة
                      </Link>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-3">
                    {isPaidAndReady && (
                      <>
                        <button
                          type="button"
                          onClick={handleStartOrder}
                          disabled={actionLoading}
                          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-[#312E81] hover:bg-[#3730A3] text-white text-xs font-bold transition-colors flex-1 sm:flex-none"
                        >
                          {actionLoading ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                          <span>تأكيد القبول وبدء العمل</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelOrder}
                          disabled={actionLoading}
                          className="btn-ghost !bg-error-50 !text-error-600 flex-1 sm:flex-none"
                        >
                          رفض الطلب
                        </button>
                      </>
                    )}

                    {isPendingPayment && (
                      <button
                        type="button"
                        onClick={handleCancelOrder}
                        disabled={actionLoading}
                        className="btn-ghost !bg-error-50 !text-error-600"
                      >
                        رفض الطلب
                      </button>
                    )}

                    {isInProgress && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setActionError(null);
                            setDeliverNote('');
                            setDeliveryFiles([]);
                            setDeliveryPreviews([]);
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
                  </div>
                </div>
              </div>
            )}

            {/* لوحة الإجراءات التفاعلية لصاحب الطلب */}
            {isClient && (isPendingPayment || isPaidAndReady || isInProgress || isAwaitingConfirmation || isCompleted) && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200/85 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                    <Shield size={18} className="text-[#0D9488]" />
                    <span>إجراءات صاحب الطلب</span>
                  </h2>
                  {isPendingPayment && walletBalance !== null && (
                    <span className="text-xs font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
                      رصيد المحفظة: <strong className="text-slate-900">{formatYER(walletBalance)} ر.ي</strong>
                    </span>
                  )}
                </div>

                <div className="space-y-4">
                  {isPaidAndReady && (
                    <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-xs font-bold text-slate-700 flex items-center gap-2">
                      <Clock size={16} className="shrink-0 text-[#312E81]" />
                      <span>المبلغ محجوز بأمان في مِهرة. بانتظار قبول مقدم الخدمة وبدء العمل.</span>
                    </div>
                  )}

                  {isInProgress && (
                    <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-xs font-bold text-slate-700 flex items-center gap-2">
                      <Loader2 size={16} className="shrink-0 animate-spin text-[#312E81]" />
                      <span>مقدم الخدمة يعمل على طلبك حالياً. عند انتهائه سيصلك إشعار لتأكيد الاستلام.</span>
                    </div>
                  )}

                  {isAwaitingConfirmation && (
                    <div className="rounded-2xl bg-teal-50/80 border border-teal-200 p-3.5 text-xs font-bold text-teal-900 flex items-center gap-2">
                      <CheckCircle2 size={16} className="shrink-0 text-[#0D9488]" />
                      <span>أنهى مقدم الخدمة العمل! يرجى مراجعة الصور والملاحظات والضغط على «تأكيد الاستلام» لتحويل المبلغ له.</span>
                    </div>
                  )}

                  {isCompleted && (
                    <div className="rounded-2xl bg-teal-50/80 border border-teal-200 p-3.5 text-xs font-bold text-teal-900 flex items-center gap-2">
                      <CheckCircle2 size={16} className="shrink-0 text-[#0D9488]" />
                      <span>تم تأكيد إنجاز الشفت / الخدمة واكتمال الطلب بنجاح.</span>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-3">
                    {isAwaitingConfirmation && (
                      <>
                        <button
                          type="button"
                          onClick={() => setShowClientConfirmModal(true)}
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
                            setDisputeReason('عدم مطابقة العمل للاتفاق');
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
                          setDisputeReason('تأخر أو مشكلة في تنفيذ الشفت أو الخدمة');
                          setShowDisputeModal(true);
                        }}
                        disabled={actionLoading}
                        className="btn-ghost !bg-error-50 !text-error-600"
                      >
                        <ShieldAlert size={16} /> فتح نزاع
                      </button>
                    )}

                    {isPendingPayment && (
                      <button
                        type="button"
                        onClick={handlePayFromWallet}
                        disabled={actionLoading}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-l from-[#3730A3] to-[#0D9488] hover:opacity-95 text-white text-xs font-bold transition-all"
                      >
                        {actionLoading ? <Loader2 size={16} className="animate-spin" /> : <Wallet size={16} />}
                        <span>دفع الآن من المحفظة ({formatYER(Number(order.customer_total || 0))} ر.ي)</span>
                      </button>
                    )}

                    {(isPendingPayment || isPaidAndReady) && (
                      <button
                        type="button"
                        onClick={handleCancelOrder}
                        disabled={actionLoading}
                        className="btn-ghost !bg-error-50 !text-error-600"
                      >
                        {isPaidAndReady ? 'إلغاء الطلب واسترداد المبلغ' : 'إلغاء الطلب'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {isAdmin && !isClient && !isProvider && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs">
                <h2 className="text-base font-black text-slate-900 mb-4 flex items-center gap-2">
                  <Shield size={18} className="text-[#312E81]" /> إجراءات الإدارة
                </h2>
                <div className="flex flex-wrap gap-3">
                  {isPaidAndReady && (
                    <button type="button" onClick={handleStartOrder} disabled={actionLoading} className="btn-primary">
                      بدء العمل (إدارة)
                    </button>
                  )}
                  {isInProgress && (
                    <button type="button" onClick={() => setShowDeliverModal(true)} disabled={actionLoading} className="btn-primary !bg-[#0D9488]">
                      تسليم العمل (إدارة)
                    </button>
                  )}
                  {isAwaitingConfirmation && (
                    <button type="button" onClick={handleConfirmCompletion} disabled={actionLoading} className="btn-primary !bg-[#0D9488]">
                      تأكيد التسليم وتحويل المبلغ (إدارة)
                    </button>
                  )}
                  {(isPendingPayment || isPaidAndReady) && (
                    <button type="button" onClick={handleCancelOrder} disabled={actionLoading} className="btn-ghost !bg-error-50 !text-error-600">
                      إلغاء الطلب
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* ==============================================================
                بطاقة تفاصيل الطلب والخدمة + مرفقات وصور تسليم العمل
               ============================================================== */}
            <div className="bg-white rounded-3xl border border-slate-200/85 p-6 shadow-xs space-y-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-black text-slate-900">تفاصيل الطلب والخدمة</h2>
                <span className="px-3.5 py-1 rounded-full bg-[#EEF2FF] text-[#312E81] border border-indigo-200/70 text-xs font-bold">
                  {listingRecord?.category || 'مضمون عبر مِهرة'}
                </span>
              </div>

              <div className="rounded-2xl border border-slate-200/80 p-5 space-y-4">
                <div className="flex items-start gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#312E81] to-[#0D9488] text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Briefcase size={24} />
                  </div>

                  <div className="flex-1 min-w-0">
                    <span className="text-xs font-semibold text-slate-400 block mb-0.5">
                      {listingRecord?.category || 'خدمات وشفتات مِهرة'}
                    </span>
                    <Link
                      to={`/listing/${order.listing_id}`}
                      className="text-base sm:text-lg font-black text-slate-900 hover:text-[#312E81] transition-colors block"
                    >
                      {listingRecord?.service_name || 'خدمة / شفت مِهرة'}
                    </Link>
                    {listingRecord?.description && (
                      <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed line-clamp-3">
                        {listingRecord.description}
                      </p>
                    )}
                  </div>
                </div>

                {/* شارات التفاصيل السفلية داخل بطاقة الخدمة */}
                <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs font-bold text-slate-700">
                    <span className="w-2 h-2 rounded-full bg-[#0D9488]" />
                    <span>المدينة: {listingRecord?.city || DEFAULT_CITY}</span>
                  </span>

                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs font-bold text-slate-700">
                    <Shield size={13} className="text-[#0D9488]" />
                    <span>{isPendingPayment ? 'بانتظار الدفع' : 'مدفوع ومؤمّن'}</span>
                  </span>

                  {(completionNote || signedDeliveryUrls.length > 0) && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-50/80 border border-teal-200/70 text-xs font-bold text-teal-800">
                      <FileText size={13} />
                      <span>
                        {signedDeliveryUrls.length > 0
                          ? `مرفق ${signedDeliveryUrls.length} صور لتسليم العمل`
                          : 'مرفق ملاحظات التسليم'}
                      </span>
                    </span>
                  )}
                </div>

                {/* صندوق ملاحظات وصور تسليم العمل المرفقة من مقدم الخدمة */}
                {(completionNote || signedDeliveryUrls.length > 0) && (
                  <div className="rounded-2xl bg-teal-50/60 border border-teal-200/80 p-4 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs sm:text-sm font-black text-teal-950 flex items-center gap-1.5">
                        <CheckCircle2 size={16} className="text-[#0D9488] shrink-0" />
                        <span>مخرجات وصور تسليم العمل من مقدم الخدمة</span>
                      </p>
                      {signedDeliveryUrls.length > 0 && (
                        <span className="text-[11px] font-bold text-teal-800 bg-white px-2.5 py-0.5 rounded-full border border-teal-200">
                          {signedDeliveryUrls.length} صور مرفقة
                        </span>
                      )}
                    </div>

                    {completionNote && (
                      <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line bg-white/85 rounded-xl p-3 border border-teal-100">
                        {completionNote}
                      </p>
                    )}

                    {signedDeliveryUrls.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {signedDeliveryUrls.map((url, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setPreviewLightboxUrl(url)}
                            className="group relative aspect-video rounded-xl overflow-hidden border border-teal-200/90 bg-white shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                          >
                            <img
                              src={url}
                              alt={`صورة تسليم العمل ${idx + 1}`}
                              className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                            <div className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/35 transition-colors flex items-center justify-center">
                              <span className="opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/95 text-slate-900 text-[11px] font-bold shadow">
                                <Eye size={13} />
                                <span>معاينة</span>
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* ==============================================================
                بطاقة مقدم الخدمة / صاحب الطلب
               ============================================================== */}
            <div className="rounded-3xl border border-indigo-200/80 bg-gradient-to-l from-[#EEF2FF]/60 to-teal-50/40 p-5 sm:p-6 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="relative shrink-0">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#312E81] to-[#0D9488] text-white flex items-center justify-center font-black text-xl overflow-hidden shadow-xs">
                      {otherParty?.avatar_url ? (
                        <img
                          src={otherParty.avatar_url}
                          alt={otherPartyDisplayName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        otherPartyDisplayName.charAt(0)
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
                        {isClient ? 'مقدم الخدمة' : 'صاحب الطلب'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600">
                        <MapPin size={12} className="text-[#0D9488]" />
                        {otherPartyRecord?.city || listingRecord?.city || DEFAULT_CITY}
                      </span>
                    </div>

                    <h3 className="text-base sm:text-lg font-black text-slate-900">
                      {otherPartyDisplayName}
                    </h3>

                    <p className="text-xs text-slate-500 mt-0.5">
                      {Number(otherPartyRecord?.experience_years || 0) > 0
                        ? `خبرة ${otherPartyRecord?.experience_years} سنوات • حساب مسجل في مِهرة`
                        : isClient
                        ? 'مقدم خدمة معتمد في منصة مِهرة'
                        : 'صاحب طلب مسجل في منصة مِهرة'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center">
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

                  <Link
                    to={`/listing/${order.listing_id}`}
                    title="عرض تفاصيل الخدمة"
                    className="w-10 h-10 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 flex items-center justify-center transition-colors shadow-2xs"
                  >
                    <User size={16} />
                  </Link>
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
                {reversedLogs.map((log, index) => {
                  const cleanLogDesc = log.description
                    ? parseDeliveryNote(log.description).cleanNote
                    : '';
                  return (
                    <div key={log.id} className="flex items-start gap-3.5">
                      <span
                        className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${
                          index === 0 ? 'bg-[#0D9488] ring-4 ring-teal-500/15' : 'bg-slate-300'
                        }`}
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-slate-800">
                          {log.title}
                          {cleanLogDesc ? ` — ${cleanLogDesc}` : ''}
                        </p>
                        <span className="text-[11px] text-slate-400 font-mono mt-0.5 block" dir="ltr">
                          {new Date(log.created_at).toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </div>
                  );
                })}

                <div className="flex items-start gap-3.5">
                  <span
                    className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${
                      reversedLogs.length === 0 ? 'bg-[#0D9488] ring-4 ring-teal-500/15' : 'bg-slate-300'
                    }`}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-slate-800">
                      تم إنشاء الطلب وحجز المبلغ عبر محفظة مِهرة.
                    </p>
                    <span className="text-[11px] text-slate-400 font-mono mt-0.5 block" dir="ltr">
                      {createdTimeStr}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ================================================================
              العمود الأيسر (1/3): ملخص التكلفة والفاتورة + بطاقة صاحب الطلب
             ================================================================ */}
          <div className="space-y-6">
            <div className="bg-white rounded-3xl border border-slate-200/85 p-6 shadow-xs space-y-5">
              <h2 className="text-lg font-black text-slate-900">ملخص التكلفة والفاتورة</h2>

              <div className="rounded-2xl bg-slate-50/90 border border-slate-200/70 p-5 space-y-4">
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>قيمة الخدمة / الشفت</span>
                    <span className="font-bold text-slate-900">{formatYER(baseServiceAmount)} ر.ي</span>
                  </div>

                  {isClient && platformFeeAmount > 0 && (
                    <div className="flex items-center justify-between text-slate-600">
                      <span>رسوم الخدمة والضمان</span>
                      <span className="font-bold text-slate-900">{formatYER(platformFeeAmount)} ر.ي</span>
                    </div>
                  )}
                </div>

                <div className="pt-3.5 border-t border-slate-200/80 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-sm font-black text-slate-900 block">
                      {isClient ? 'الإجمالي المدفوع' : 'صافي المبلغ لك'}
                    </span>
                    <span className="text-[11px] text-slate-400 block mt-0.5">
                      {isCompleted ? 'تم تحويل المبلغ لمقدم الخدمة' : 'محفوظ في ضمان مِهرة حتى التسليم'}
                    </span>
                  </div>
                  <span className="text-xl font-black text-slate-900 shrink-0">
                    {formatYER(isClient ? order.customer_total : order.provider_net)} ر.ي
                  </span>
                </div>

                <div className="rounded-xl bg-teal-50/80 border border-teal-200/90 p-3.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-teal-100 text-[#0D9488] flex items-center justify-center shrink-0">
                      <Shield size={16} />
                    </div>
                    <div>
                      <p className="text-xs font-black text-teal-950">
                        {isPendingPayment ? 'بانتظار الدفع عبر المحفظة' : 'مدفوع بالكامل عبر محفظة مِهرة'}
                      </p>
                      <p className="text-[10px] text-teal-700 font-mono" dir="ltr">
                        رقم العملية: {paymentRefCode}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                      isPendingPayment
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-teal-100 text-teal-900'
                    }`}
                  >
                    {isPendingPayment ? 'معلّق' : 'مؤكد'}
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
                  <span className="text-slate-400 font-bold">صاحب الطلب</span>
                  <span className="font-black text-slate-800">{clientDisplayName}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400 font-bold">مقدم الخدمة</span>
                  <span className="font-bold text-slate-700">{providerDisplayName}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* =================================================================
4. شريط مركز مساعدة مِهرة بعرض الصفحة الكامل + واتساب الدعم الفني
           ================================================================= */}
        <section className="bg-white rounded-3xl border border-slate-200/85 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-200/70 text-[#0D9488] flex items-center justify-center shrink-0">
              <Headphones size={22} />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900">مركز مساعدة مِهرة</h3>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                هل لديك استفسار حول سير العمل أو مشكلة في الطلب؟ فريق ضمان الجودة جاهز لمساعدتك عبر واتساب.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            {(isInProgress || isAwaitingConfirmation) && !isDisputed && (
              <button
                type="button"
                onClick={() => {
                  setActionError(null);
                  setDisputeReason('مشكلة أو خلاف حول تنفيذ الطلب');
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
                `مرحباً فريق دعم مِهرة، أحتاج إلى مساعدة بخصوص الطلب رقم ${formattedOrderCode}`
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
          نافذة معاينة صورة التسليم بالحجم الكامل (Lightbox)
         ================================================================= */}
      {previewLightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewLightboxUrl(null)}
        >
          <div
            className="relative max-w-3xl w-full bg-white rounded-3xl p-3 shadow-2xl animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewLightboxUrl(null)}
              className="absolute top-5 left-5 z-10 w-9 h-9 rounded-full bg-slate-900/80 hover:bg-slate-900 text-white flex items-center justify-center shadow"
              title="إغلاق"
            >
              <X size={18} />
            </button>
            <img
              src={previewLightboxUrl}
              alt="معاينة صورة التسليم"
              className="w-full max-h-[80vh] object-contain rounded-2xl bg-slate-50"
            />
          </div>
        </div>
      )}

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
                  <h3 className="font-black text-lg text-slate-900">فاتورة وإيصال الطلب</h3>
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
                <span className="text-slate-400 font-bold block mb-0.5">صاحب الطلب:</span>
                <span className="font-black text-slate-900 block">{clientDisplayName}</span>
                <span className="text-slate-500">مقدم الخدمة: {providerDisplayName}</span>
              </div>
              <div className="sm:text-left">
                <span className="text-slate-400 font-bold block mb-0.5">طريقة الدفع:</span>
                <span className="font-black text-slate-900 block">محفظة مِهرة ({paymentRefCode})</span>
                <span className={`font-bold ${isPendingPayment ? 'text-amber-600' : 'text-[#0D9488]'}`}>
                  {isPendingPayment ? 'بانتظار الدفع' : 'مدفوع ومؤمّن'}
                </span>
              </div>
            </div>

            <table className="w-full text-xs text-right">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 font-bold">الخدمة</th>
                  <th className="py-2 font-bold text-left">المبلغ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-3 font-bold text-slate-800">
                    {listingRecord?.service_name || 'خدمة / شفت مِهرة'}
                  </td>
                  <td className="py-3 text-left font-bold">{formatYER(baseServiceAmount)} ر.ي</td>
                </tr>
                {isClient && platformFeeAmount > 0 && (
                  <tr>
                    <td className="py-3 font-medium text-slate-600">رسوم الخدمة والضمان</td>
                    <td className="py-3 text-left font-semibold">{formatYER(platformFeeAmount)} ر.ي</td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-900 font-black text-sm">
                  <td className="py-3 text-slate-900">
                    {isClient ? 'الإجمالي المدفوع' : 'صافي المبلغ'}
                  </td>
                  <td className="py-3 text-left text-[#312E81]">
                    {formatYER(isClient ? order.customer_total : order.provider_net)} ر.ي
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

      {/* 1. Modal: Client Confirmation */}
      {showClientConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => !actionLoading && setShowClientConfirmModal(false)}>
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl animate-scale-up text-center" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-teal-50 mb-4">
              <CheckCircle2 size={32} className="text-[#0D9488]" />
            </div>
            <h3 className="text-xl font-black text-slate-800 mb-2">تأكيد الاستلام والإنجاز</h3>
            <p className="text-sm font-bold text-slate-600 mb-5 leading-relaxed">
              هل تم إنجاز الشفت أو الخدمة المطلوبة؟ بتأكيدك سيتم تحويل المبلغ لمحفظة مقدم الخدمة.
            </p>

            {signedDeliveryUrls.length > 0 && (
              <div className="mb-5 rounded-2xl bg-slate-50 border border-slate-200/80 p-3 text-right">
                <span className="text-[11px] font-bold text-slate-500 block mb-2">
                  صور تسليم العمل المرفقة ({signedDeliveryUrls.length}):
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {signedDeliveryUrls.slice(0, 3).map((url, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setShowClientConfirmModal(false);
                        setPreviewLightboxUrl(url);
                      }}
                      className="aspect-square rounded-xl overflow-hidden border border-slate-200 bg-white"
                    >
                      <img src={url} alt={`تسليم ${idx + 1}`} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowClientConfirmModal(false);
                  handleConfirmCompletion();
                }}
                disabled={actionLoading}
                className="btn-primary w-full !bg-[#0D9488] hover:!bg-teal-700 !h-12 !text-sm"
              >
                {actionLoading ? <Loader2 size={18} className="animate-spin" /> : 'نعم، تم الإنجاز بنجاح'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowClientConfirmModal(false);
                  setDisputeReason('عدم الالتزام بمواعيد وتفاصيل الشفت أو الخدمة');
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

      {/* 2. Modal: Deliver Work (For Provider - مع إرفاق صور العمل) */}
      {showDeliverModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={closeDeliverModal}>
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl animate-scale-up max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-black text-slate-800 mb-1.5">تسليم العمل / إنهاء الشفت</h3>
            <p className="text-xs text-slate-500 mb-4 leading-relaxed">
              أرفق صوراً توثق إنجاز العمل أو الشفت ليتمكن صاحب الطلب من معاينتها وتأكيد الاستلام.
            </p>

            <div className="space-y-4 mb-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">ملاحظات التسليم (اختياري)</label>
                <textarea
                  value={deliverNote}
                  onChange={(e) => setDeliverNote(e.target.value)}
                  placeholder="اكتب ملاحظاتك حول إتمام الشفت أو الخدمة..."
                  rows={3}
                  className="w-full rounded-2xl border border-slate-200 p-3 text-xs focus:ring-2 focus:ring-[#312E81] outline-none resize-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-700">
                    صور إثبات إنجاز العمل (اختياري - حتى 5 صور)
                  </label>
                  <span className="text-[11px] font-bold text-slate-400">
                    {deliveryFiles.length} / 5
                  </span>
                </div>

                {deliveryPreviews.length > 0 && (
                  <div className="grid grid-cols-3 gap-2.5 mb-2.5">
                    {deliveryPreviews.map((src, idx) => (
                      <div key={idx} className="relative aspect-square rounded-2xl border border-slate-200 overflow-hidden bg-slate-50">
                        <img src={src} alt={`صورة ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => removeDeliveryImage(idx)}
                          disabled={actionLoading}
                          className="absolute top-1.5 left-1.5 w-6 h-6 rounded-full bg-error-600 text-white flex items-center justify-center shadow"
                          title="حذف الصورة"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {deliveryFiles.length < 5 && (
                  <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 p-4 text-center hover:border-[#0D9488] hover:bg-teal-50/30 transition-colors">
                    <ImagePlus size={22} className="text-[#0D9488] mb-1" />
                    <span className="text-xs font-bold text-slate-700">اضغط لإرفاق صور العمل المنجز</span>
                    <span className="text-[11px] text-slate-400 mt-0.5">JPG, PNG, WebP (بحد أقصى 5MB للصورة)</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      onChange={handleDeliveryFilesChange}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>

            {actionError && <p className="mb-3 text-xs text-error-600 bg-error-50 rounded-xl p-2.5">{actionError}</p>}

            <div className="flex gap-2 mt-4">
              <button type="button" onClick={closeDeliverModal} disabled={actionLoading} className="btn-ghost flex-1 !bg-slate-100">
                إلغاء
              </button>
              <button type="button" onClick={handleDeliverOrder} disabled={actionLoading} className="btn-primary flex-1 !bg-[#0D9488] hover:!bg-teal-700">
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
                  placeholder="مثال: عدم الالتزام بمواعيد الشفت"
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

              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">
                  إرفاق صورة توضيحية (اختياري - بحد أقصى 5MB)
                </label>
                {!evidencePreview ? (
                  <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 p-4 text-center hover:border-[#0D9488] hover:bg-teal-50/30 transition-colors">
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
              <button type="button" onClick={closeDisputeModal} disabled={actionLoading} className="btn-ghost flex-1 !bg-slate-100">تراجع</button>
              <button type="button" onClick={handleOpenDispute} disabled={actionLoading || !disputeDetails.trim()} className="btn-primary flex-1 !bg-error-600 disabled:opacity-50">
                {actionLoading ? <Loader2 size={16} className="animate-spin" /> : 'تأكيد فتح النزاع'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}