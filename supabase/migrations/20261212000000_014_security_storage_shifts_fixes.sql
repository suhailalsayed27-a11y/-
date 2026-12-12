BEGIN;

-- ============================================================================
-- 1. إغلاق كشف البيانات الحساسة في جدول profiles (الهاتف، البريد، صور الهوية)
-- ============================================================================
DROP POLICY IF EXISTS "Public can view profiles" ON public.profiles;

-- ضمان استمرار قراءة العرض العام الآمن public_profiles للزوار والمسجلين
GRANT SELECT ON public.public_profiles TO anon, authenticated;

-- ============================================================================
-- 2. إضافة الأعمدة الناقصة في جدول الخدمات (listings)
-- ============================================================================
ALTER TABLE public.listings
  ADD COLUMN IF NOT EXISTS district text,
  ADD COLUMN IF NOT EXISTS shift_type text;

-- ============================================================================
-- 3. إصلاح سلات التخزين (Storage Buckets) وإنشاء سلة avatars المفقودة
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'avatars',
  'avatars',
  true,
  2097152, -- 2 MB
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 2097152,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

UPDATE storage.buckets
SET
  file_size_limit = 5242880, -- 5 MB
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'listing-images';

UPDATE storage.buckets
SET
  public = false,
  file_size_limit = 5242880, -- 5 MB
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
WHERE id = 'identity_documents';

-- ============================================================================
-- 4. إغلاق ثغرات سياسات storage.objects
-- ============================================================================
-- حذف السياسة التي تسمح لأي مسجل بتعديل صور خدمات الآخرين
DROP POLICY IF EXISTS "Authenticated update own listing images" ON storage.objects;

CREATE POLICY "listing_images_owner_update"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'listing-images' AND owner = auth.uid())
WITH CHECK (bucket_id = 'listing-images' AND owner = auth.uid());

CREATE POLICY "listing_images_owner_delete"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'listing-images' AND owner = auth.uid());

-- حذف السياسة الفضفاضة المكررة على أدلة النزاعات والإبقاء على السياسة الصارمة
DROP POLICY IF EXISTS "Authenticated users can upload dispute evidence" ON storage.objects;

-- سياسات سلة الصور الشخصية avatars
DROP POLICY IF EXISTS "avatars_public_read" ON storage.objects;
CREATE POLICY "avatars_public_read"
ON storage.objects FOR SELECT TO public
USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "avatars_owner_insert" ON storage.objects;
CREATE POLICY "avatars_owner_insert"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "avatars_owner_update" ON storage.objects;
CREATE POLICY "avatars_owner_update"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = auth.uid()::text
)
WITH CHECK (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "avatars_owner_delete" ON storage.objects;
CREATE POLICY "avatars_owner_delete"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- ============================================================================
-- 5. تأمين اشتراكات الإشعارات push_subscriptions وتنظيف commission_settings
-- ============================================================================
DROP POLICY IF EXISTS "Allow authenticated upsert push subscriptions" ON public.push_subscriptions;

CREATE POLICY "push_subscriptions_owner_all"
ON public.push_subscriptions FOR ALL TO authenticated
USING (user_id IN (auth.uid(), public.current_profile_id()))
WITH CHECK (user_id IN (auth.uid(), public.current_profile_id()));

DROP POLICY IF EXISTS "Admin by Email" ON public.commission_settings;

-- ============================================================================
-- 6. دالة آمنة لإرسال الإشعارات بين المستخدمين (بدلاً من insert المباشر)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.send_user_notification(
  p_user_id uuid,
  p_type text,
  p_title text,
  p_body text DEFAULT NULL,
  p_link text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sender_profile_id uuid;
  v_notif_id uuid;
BEGIN
  v_sender_profile_id := public.current_profile_id();
  IF v_sender_profile_id IS NULL THEN
    RAISE EXCEPTION 'غير مصرح بإرسال الإشعارات';
  END IF;

  INSERT INTO public.notifications (user_id, type, title, body, link)
  VALUES (
    p_user_id,
    COALESCE(NULLIF(p_type, ''), 'system'),
    p_title,
    p_body,
    p_link
  )
  RETURNING id INTO v_notif_id;

  RETURN v_notif_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.send_user_notification(uuid, text, text, text, text) TO authenticated;

-- ============================================================================
-- 7. دوال RPC محمية لدورة حياة الشفتات والمستحقات المالية (Job Applications)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.pay_and_accept_job_application(
  p_application_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_app record;
  v_job record;
  v_amount numeric;
  v_cust_fee_pct numeric := 0;
  v_min_cust_fee numeric := 0;
  v_customer_fee numeric := 0;
  v_total_hold numeric := 0;
  v_biz_wallet_id uuid;
  v_biz_avail numeric;
BEGIN
  v_actor_id := public.current_profile_id();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول أولاً';
  END IF;

  SELECT * INTO v_app FROM public.job_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'طلب التوظيف غير موجود';
  END IF;

  SELECT * INTO v_job FROM public.jobs WHERE id = v_app.job_id;
  IF v_job.business_id <> v_actor_id AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'غير مصرح لك بقبول هذا الطلب';
  END IF;

  IF v_app.status NOT IN ('pending', 'shortlisted') THEN
    RAISE EXCEPTION 'لا يمكن قبول الطلب في حالته الحالية (%)', v_app.status;
  END IF;

  v_amount := COALESCE(v_job.salary_max, v_job.salary_min, 0);

  SELECT
    COALESCE(customer_fee_percentage, 0),
    COALESCE(minimum_customer_fee, 0)
  INTO v_cust_fee_pct, v_min_cust_fee
  FROM public.commission_settings
  LIMIT 1;

  IF v_amount > 0 THEN
    v_customer_fee := GREATEST(ROUND(v_amount * (v_cust_fee_pct / 100.0), 2), v_min_cust_fee);
  END IF;
  v_total_hold := v_amount + v_customer_fee;

  PERFORM public.ensure_wallet(v_job.business_id);

  SELECT id, available_balance INTO v_biz_wallet_id, v_biz_avail
  FROM public.wallet_accounts
  WHERE profile_id = v_job.business_id
  FOR UPDATE;

  IF COALESCE(v_biz_avail, 0) < v_total_hold THEN
    RAISE EXCEPTION 'رصيد المحفظة غير كافٍ لتغطية قيمة الشفت والعمولة (المطلوب: %)', v_total_hold;
  END IF;

  IF v_total_hold > 0 THEN
    UPDATE public.wallet_accounts
    SET
      available_balance = available_balance - v_total_hold,
      pending_balance = pending_balance + v_total_hold,
      updated_at = now()
    WHERE id = v_biz_wallet_id;

    INSERT INTO public.wallet_transactions (
      wallet_account_id, type, amount, status, reference_id, description
    ) VALUES (
      v_biz_wallet_id,
      'escrow_hold',
      -v_total_hold,
      'completed',
      p_application_id::text,
      'حجز مستحقات شفت: ' || COALESCE(v_job.title, '')
    );
  END IF;

  UPDATE public.job_applications
  SET
    status = 'accepted',
    accepted_at = now(),
    paid_at = now(),
    payment_method = 'wallet',
    updated_at = now()
  WHERE id = p_application_id;

  INSERT INTO public.notifications (user_id, type, title, body, link)
  VALUES (
    v_app.applicant_id,
    'order_update',
    'تم قبولك وحجز مستحقات الشفت!',
    'تم قبول طلبك في "' || COALESCE(v_job.title, 'شفت عمل') || '" وتأمين المستحقات في المحفظة.',
    '/job-orders/' || p_application_id::text
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.pay_and_accept_job_application(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.complete_job_application(
  p_application_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_app record;
  v_job record;
  v_amount numeric;
  v_cust_fee_pct numeric := 0;
  v_min_cust_fee numeric := 0;
  v_prov_fee_pct numeric := 0;
  v_min_prov_fee numeric := 0;
  v_customer_fee numeric := 0;
  v_provider_fee numeric := 0;
  v_total_hold numeric := 0;
  v_worker_net numeric := 0;
  v_biz_wallet_id uuid;
  v_worker_wallet_id uuid;
BEGIN
  v_actor_id := public.current_profile_id();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول أولاً';
  END IF;

  SELECT * INTO v_app FROM public.job_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'طلب التوظيف غير موجود';
  END IF;

  SELECT * INTO v_job FROM public.jobs WHERE id = v_app.job_id;
  IF v_job.business_id <> v_actor_id AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'غير مصرح لك بتأكيد إتمام هذا الشفت';
  END IF;

  IF v_app.status IN ('completed', 'cancelled', 'rejected', 'withdrawn') THEN
    RAISE EXCEPTION 'هذا الطلب مغلق بالفعل (%)', v_app.status;
  END IF;

  v_amount := COALESCE(v_job.salary_max, v_job.salary_min, 0);

  SELECT
    COALESCE(customer_fee_percentage, 0),
    COALESCE(minimum_customer_fee, 0),
    COALESCE(provider_fee_percentage, 0),
    COALESCE(minimum_provider_fee, 0)
  INTO v_cust_fee_pct, v_min_cust_fee, v_prov_fee_pct, v_min_prov_fee
  FROM public.commission_settings
  LIMIT 1;

  IF v_amount > 0 THEN
    v_customer_fee := GREATEST(ROUND(v_amount * (v_cust_fee_pct / 100.0), 2), v_min_cust_fee);
    v_provider_fee := GREATEST(ROUND(v_amount * (v_prov_fee_pct / 100.0), 2), v_min_prov_fee);
  END IF;

  v_total_hold := v_amount + v_customer_fee;
  v_worker_net := GREATEST(v_amount - v_provider_fee, 0);

  PERFORM public.ensure_wallet(v_job.business_id);
  PERFORM public.ensure_wallet(v_app.applicant_id);

  SELECT id INTO v_biz_wallet_id FROM public.wallet_accounts WHERE profile_id = v_job.business_id FOR UPDATE;
  SELECT id INTO v_worker_wallet_id FROM public.wallet_accounts WHERE profile_id = v_app.applicant_id FOR UPDATE;

  IF v_total_hold > 0 THEN
    UPDATE public.wallet_accounts
    SET
      pending_balance = GREATEST(pending_balance - v_total_hold, 0),
      total_paid = total_paid + v_total_hold,
      total_fees = total_fees + v_customer_fee,
      updated_at = now()
    WHERE id = v_biz_wallet_id;

    UPDATE public.wallet_accounts
    SET
      available_balance = available_balance + v_worker_net,
      total_earnings = total_earnings + v_worker_net,
      total_fees = total_fees + v_provider_fee,
      updated_at = now()
    WHERE id = v_worker_wallet_id;

    INSERT INTO public.wallet_transactions (
      wallet_account_id, type, amount, status, reference_id, description
    ) VALUES (
      v_worker_wallet_id,
      'earning',
      v_worker_net,
      'completed',
      p_application_id::text,
      'مستحقات إتمام شفت: ' || COALESCE(v_job.title, '')
    );
  END IF;

  UPDATE public.job_applications
  SET
    status = 'completed',
    confirmed_at = now(),
    completed_at = COALESCE(completed_at, now()),
    updated_at = now()
  WHERE id = p_application_id;

  INSERT INTO public.notifications (user_id, type, title, body, link)
  VALUES (
    v_app.applicant_id,
    'order_update',
    'تم تحويل مستحقات الشفت إلى محفظتك!',
    'تم تأكيد إتمام "' || COALESCE(v_job.title, 'شفت عمل') || '" وإضافة ' || v_worker_net || ' إلى رصيدك المتاح.',
    '/wallet'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.complete_job_application(uuid) TO authenticated;

COMMIT;