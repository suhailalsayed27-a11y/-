import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera, RotateCcw, CheckCircle2, ShieldCheck, ArrowRight,
  Loader2, AlertCircle, IdCard, BookOpen, UserCheck, SwitchCamera
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';

type DocType = 'national_id' | 'passport';
type CaptureStep = 'front' | 'back' | 'selfie';

interface CapturedPhoto {
  blob: Blob;
  previewUrl: string;
}

export default function VerifyIdentityPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();

  const [docType, setDocType] = useState<DocType>('national_id');
  const [activeStep, setActiveStep] = useState<CaptureStep | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);

  const [photos, setPhotos] = useState<Record<CaptureStep, CapturedPhoto | null>>({
    front: null,
    back: null,
    selfie: null,
  });

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const docLabel = docType === 'national_id' ? 'البطاقة الشخصية' : 'جواز السفر';

  const stepMeta: Record<CaptureStep, { title: string; hint: string; defaultFacing: 'environment' | 'user' }> = {
    front: {
      title: `1. الوجه الأمامي لـ ${docLabel}`,
      hint: `ضع الوجه الأمامي لـ ${docLabel} داخل الإطار بوضوح وإضاءة جيدة.`,
      defaultFacing: 'environment',
    },
    back: {
      title: `2. الوجه الخلفي لـ ${docLabel}`,
      hint:
        docType === 'national_id'
          ? 'اقلب البطاقة الشخصية وصوّر الوجه الخلفي بوضوح كامل.'
          : 'صوّر الصفحة الخلفية / صفحة البيانات الإضافية في جواز السفر بوضوح.',
      defaultFacing: 'environment',
    },
    selfie: {
      title: `3. صورة شخصية (سيلفي) مع ${docLabel}`,
      hint: `امسك ${docLabel} بيدك بجانب وجهك بحيث يظهر وجهك وبيانات الوثيقة بوضوح في نفس الصورة.`,
      defaultFacing: 'user',
    },
  };

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopCamera();
      setCameraError(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('متصفحك لا يدعم فتح الكاميرا المباشرة. يرجى استخدام متصفح حديث مثل Chrome أو Safari.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraReady(true);
        }
      } catch {
        setCameraError('تعذر الوصول إلى الكاميرا. يرجى السماح بصلاحية الكاميرا للموقع من إعدادات المتصفح ثم المحاولة مرة أخرى.');
      }
    },
    [stopCamera]
  );

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const openCameraForStep = (step: CaptureStep) => {
    const preferredMode = stepMeta[step].defaultFacing;
    setActiveStep(step);
    setFacingMode(preferredMode);
    setTimeout(() => {
      startCamera(preferredMode);
    }, 50);
  };

  const toggleCameraFacing = () => {
    const nextMode = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextMode);
    startCamera(nextMode);
  };

  const captureFrame = () => {
    if (!videoRef.current || !canvasRef.current || !activeStep) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;

    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // عكس الصورة أفقياً إذا كانت الكاميرا الأمامية حتى تظهر البيانات مقروءة بشكل طبيعي
    if (facingMode === 'user') {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }

    ctx.drawImage(video, 0, 0, width, height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const previewUrl = URL.createObjectURL(blob);

        setPhotos((prev) => {
          if (prev[activeStep]?.previewUrl) {
            URL.revokeObjectURL(prev[activeStep]!.previewUrl);
          }
          return {
            ...prev,
            [activeStep]: { blob, previewUrl },
          };
        });

        stopCamera();
        setActiveStep(null);
      },
      'image/jpeg',
      0.88
    );
  };

  const allCaptured = Boolean(photos.front && photos.back && photos.selfie);

  const handleSubmitVerification = async () => {
    if (!profile || !photos.front || !photos.back || !photos.selfie) return;

    setSubmitting(true);
    setSubmitError(null);

    try {
      const { data: authData, error: authErr } = await supabase.auth.getUser();
      const authUid = authData?.user?.id || profile.auth_user_id;

      if (authErr || !authUid) {
        throw new Error('تعذر التحقق من جلسة المستخدم. يرجى تسجيل الدخول مجدداً.');
      }

      const timestamp = Date.now();
      const frontPath = `${authUid}/${docType}_front_${timestamp}.jpg`;
      const backPath = `${authUid}/${docType}_back_${timestamp}.jpg`;
      const selfiePath = `${authUid}/${docType}_selfie_${timestamp}.jpg`;

      const [frontUpload, backUpload, selfieUpload] = await Promise.all([
        supabase.storage.from('identity_documents').upload(frontPath, photos.front.blob, {
          contentType: 'image/jpeg',
          upsert: true,
        }),
        supabase.storage.from('identity_documents').upload(backPath, photos.back.blob, {
          contentType: 'image/jpeg',
          upsert: true,
        }),
        supabase.storage.from('identity_documents').upload(selfiePath, photos.selfie.blob, {
          contentType: 'image/jpeg',
          upsert: true,
        }),
      ]);

      if (frontUpload.error) throw new Error('فشل رفع الوجه الأمامي: ' + frontUpload.error.message);
      if (backUpload.error) throw new Error('فشل رفع الوجه الخلفي: ' + backUpload.error.message);
      if (selfieUpload.error) throw new Error('فشل رفع صورة السيلفي: ' + selfieUpload.error.message);

      const { error: updateErr } = await supabase
        .from('profiles')
        .update({
          id_document_type: docType,
          id_front_url: frontPath,
          id_back_url: backPath,
          id_selfie_url: selfiePath,
          verification_status: 'pending',
          verification_rejection_reason: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', profile.id);

      if (updateErr) throw new Error('فشل حفظ بيانات التوثيق: ' + updateErr.message);

      setSubmittedSuccess(true);
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : 'حدث خطأ أثناء إرسال طلب التوثيق');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedSuccess) {
    return (
      <div className="min-h-[80vh] bg-[#F8FAFC] flex items-center justify-center px-4 py-10" dir="rtl">
        <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200/85 p-7 text-center shadow-xs space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <CheckCircle2 size={36} />
          </div>
          <h2 className="text-xl font-black text-slate-900">تم إرسال طلب التوثيق بنجاح!</h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            شكراً لك! تم حفظ صور <strong>{docLabel}</strong> وصورتك الشخصية بسرية تامة، وهي الآن قيد المراجعة من قبل إدارة منصة <strong>«مِهره»</strong>. سيصلك إشعار فور اعتمادها.
          </p>
          <button
            type="button"
            onClick={() => navigate('/jobs')}
            style={{ background: 'linear-gradient(270deg, #3730A3 0%, #0D9488 100%)' }}
            className="w-full py-3.5 rounded-2xl text-white text-sm font-extrabold shadow-sm"
          >
            العودة إلى صفحة الشفتات
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] py-6 px-4 pb-24" dir="rtl">
      <div className="mx-auto max-w-2xl space-y-5">
        <button
          type="button"
          onClick={() => {
            stopCamera();
            navigate(-1);
          }}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-[#312E81]"
        >
          <ArrowRight size={16} />
          <span>رجوع</span>
        </button>

        {/* الترويسة */}
        <div className="bg-white rounded-3xl border border-slate-200/85 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EEF2FF] text-[#312E81]">
              <ShieldCheck size={26} />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-black text-slate-900">توثيق الهوية بالكاميرا المباشرة</h1>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                التصوير متاح عبر الكاميرا المباشرة فقط لضمان الأمان وحفظ حقوقك. جميع الصور مشفّرة ومحمية ولا يطلع عليها أي طرف خارجي.
              </p>
            </div>
          </div>

          {/* اختيار نوع الوثيقة */}
          <div className="space-y-2 pt-1">
            <label className="block text-xs font-extrabold text-slate-700">
              اختر نوع الوثيقة التي ستقوم بتصويرها:
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setDocType('national_id');
                  setPhotos({ front: null, back: null, selfie: null });
                }}
                className={`flex items-center justify-center gap-2 rounded-2xl border p-3.5 text-xs sm:text-sm font-extrabold transition-all ${
                  docType === 'national_id'
                    ? 'border-[#312E81] bg-[#EEF2FF] text-[#312E81] shadow-2xs'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <IdCard size={18} />
                <span>البطاقة الشخصية</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDocType('passport');
                  setPhotos({ front: null, back: null, selfie: null });
                }}
                className={`flex items-center justify-center gap-2 rounded-2xl border p-3.5 text-xs sm:text-sm font-extrabold transition-all ${
                  docType === 'passport'
                    ? 'border-[#312E81] bg-[#EEF2FF] text-[#312E81] shadow-2xs'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <BookOpen size={18} />
                <span>جواز السفر</span>
              </button>
            </div>
          </div>
        </div>

        {/* بطاقات خطوات التصوير الثلاث */}
        <div className="space-y-3">
          {(['front', 'back', 'selfie'] as CaptureStep[]).map((stepKey) => {
            const photo = photos[stepKey];
            const meta = stepMeta[stepKey];
            const StepIcon = stepKey === 'selfie' ? UserCheck : IdCard;

            return (
              <div
                key={stepKey}
                className="bg-white rounded-3xl border border-slate-200/85 p-4 sm:p-5 shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        photo ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {photo ? <CheckCircle2 size={20} /> : <StepIcon size={20} />}
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">{meta.title}</h3>
                      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{meta.hint}</p>
                    </div>
                  </div>

                  {photo && (
                    <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                      تم الالتقاط ✓
                    </span>
                  )}
                </div>

                {photo ? (
                  <div className="space-y-2.5">
                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-900">
                      <img
                        src={photo.previewUrl}
                        alt={meta.title}
                        className="w-full max-h-64 object-contain mx-auto"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => openCameraForStep(stepKey)}
                      className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw size={15} />
                      <span>إعادة التصوير بالكاميرا</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => openCameraForStep(stepKey)}
                    className="w-full py-3 rounded-2xl border-2 border-dashed border-[#312E81]/30 bg-[#EEF2FF]/40 hover:bg-[#EEF2FF]/80 text-[#312E81] text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-colors"
                  >
                    <Camera size={18} />
                    <span>فتح الكاميرا والتقاط الصورة</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {submitError && (
          <div className="rounded-2xl bg-error-50 border border-error-200 p-4 flex items-center gap-2.5 text-xs font-bold text-error-700">
            <AlertCircle size={18} className="shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        {/* زر الإرسال النهائي */}
        <button
          type="button"
          disabled={!allCaptured || submitting}
          onClick={handleSubmitVerification}
          style={
            allCaptured
              ? { background: 'linear-gradient(270deg, #3730A3 0%, #0D9488 100%)' }
              : undefined
          }
          className={`w-full py-4 rounded-2xl text-sm font-extrabold shadow-sm flex items-center justify-center gap-2 transition-all ${
            allCaptured
              ? 'text-white hover:opacity-95 active:scale-[0.99]'
              : 'bg-slate-200 text-slate-400 cursor-not-allowed'
          }`}
        >
          {submitting ? (
            <>
              <Loader2 size={18} className="animate-spin" />
              <span>جاري تشفير ورفع الصور...</span>
            </>
          ) : (
            <>
              <ShieldCheck size={18} />
              <span>إرسال طلب توثيق الهوية للمراجعة</span>
            </>
          )}
        </button>
      </div>

      {/* نافذة الكاميرا المباشرة (بدون أي إمكانية للرفع من الألبوم) */}
      {activeStep && (
        <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col justify-between text-white">
          <div className="flex items-center justify-between px-4 py-3.5 bg-slate-900/90 border-b border-white/10">
            <div>
              <p className="text-sm font-extrabold">{stepMeta[activeStep].title}</p>
              <p className="text-[11px] text-slate-300 mt-0.5">{stepMeta[activeStep].hint}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                stopCamera();
                setActiveStep(null);
              }}
              className="rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20"
            >
              إغلاق
            </button>
          </div>

          <div className="relative flex-1 flex items-center justify-center overflow-hidden bg-black">
            {cameraError ? (
              <div className="max-w-sm mx-auto p-6 text-center space-y-3">
                <AlertCircle size={36} className="mx-auto text-amber-400" />
                <p className="text-xs sm:text-sm leading-relaxed text-slate-200">{cameraError}</p>
                <button
                  type="button"
                  onClick={() => startCamera(facingMode)}
                  className="rounded-xl bg-[#0D9488] px-4 py-2 text-xs font-bold text-white"
                >
                  إعادة المحاولة
                </button>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className={`h-full w-full object-cover ${facingMode === 'user' ? '-scale-x-100' : ''}`}
                />
                {/* إطار إرشادي لوضع الوثيقة أو الوجه */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
                  <div
                    className={`border-2 border-dashed border-teal-400/90 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)] ${
                      activeStep === 'selfie'
                        ? 'w-72 h-96 rounded-3xl'
                        : 'w-full max-w-md aspect-[1.58/1] rounded-2xl'
                    }`}
                  />
                </div>
              </>
            )}
          </div>

          <div className="px-6 py-5 bg-slate-900/95 border-t border-white/10 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={toggleCameraFacing}
              className="flex flex-col items-center gap-1 text-[11px] font-bold text-slate-300 hover:text-white"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10">
                <SwitchCamera size={20} />
              </span>
              <span>تبديل الكاميرا</span>
            </button>

            <button
              type="button"
              disabled={!cameraReady}
              onClick={captureFrame}
              aria-label="التقاط الصورة"
              className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-[#0D9488] shadow-lg active:scale-90 transition-transform disabled:opacity-40"
            >
              <Camera size={26} className="text-white" />
            </button>

            <div className="w-16 text-center text-[10px] text-slate-400">
              كاميرا مباشرة فقط
            </div>
          </div>

          <canvas ref={canvasRef} className="hidden" />
        </div>
      )}
    </div>
  );
}