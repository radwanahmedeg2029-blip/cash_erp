-- ============================================================
-- قاعدة بيانات نظام "خزينة الميدان" على Supabase (PostgreSQL)
-- الصق هذا الملف بالكامل في Supabase SQL Editor ثم اضغط Run
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. جدول إعدادات الخزينة والرصيد الافتتاحي
CREATE TABLE IF NOT EXISTS public.treasury_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  opening_balance NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (opening_balance >= 0),
  currency TEXT NOT NULL DEFAULT 'ج.م',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.treasury_settings (id, opening_balance, currency)
VALUES (1, 0.00, 'ج.م')
ON CONFLICT (id) DO NOTHING;

-- 2. جدول مستخدمي النظام ومصفوفة الصلاحيات
CREATE TABLE IF NOT EXISTS public.app_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'treasurer', 'rep')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),

  view_rep_report BOOLEAN NOT NULL DEFAULT FALSE,
  view_customer_report BOOLEAN NOT NULL DEFAULT FALSE,
  view_treasury_report BOOLEAN NOT NULL DEFAULT FALSE,
  export_pdf BOOLEAN NOT NULL DEFAULT FALSE,
  share_whatsapp BOOLEAN NOT NULL DEFAULT FALSE,
  share_email BOOLEAN NOT NULL DEFAULT FALSE,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- إنشاء حساب مدير النظام الافتراضي (admin / 123) بكلمة مرور مشفرة
INSERT INTO public.app_users (
  full_name, username, password_hash, role, status,
  view_rep_report, view_customer_report, view_treasury_report,
  export_pdf, share_whatsapp, share_email
)
VALUES (
  'مدير النظام',
  'admin',
  crypt('123', gen_salt('bf')),
  'admin',
  'active',
  TRUE, TRUE, TRUE, TRUE, TRUE, TRUE
)
ON CONFLICT (username) DO NOTHING;

-- 3. جدول تحصيلات المناديب
CREATE TABLE IF NOT EXISTS public.collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rep_id UUID NOT NULL REFERENCES public.app_users(id) ON DELETE RESTRICT,
  rep_name TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  reported_amount NUMERIC(14, 2) NOT NULL CHECK (reported_amount > 0),
  actual_amount NUMERIC(14, 2) CHECK (actual_amount IS NULL OR actual_amount > 0),
  difference NUMERIC(14, 2) GENERATED ALWAYS AS (
    CASE
      WHEN actual_amount IS NOT NULL THEN actual_amount - reported_amount
      ELSE NULL
    END
  ) STORED,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'transfer')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed')),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  confirmed_at TIMESTAMPTZ,
  confirmed_by_id UUID REFERENCES public.app_users(id) ON DELETE SET NULL,
  confirmed_by_name TEXT,
  confirmation_notes TEXT NOT NULL DEFAULT ''
);

-- 4. جدول حركات الصرف والدفعات الخارجة من الخزينة
CREATE TABLE IF NOT EXISTS public.disbursements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  beneficiary TEXT NOT NULL,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  category TEXT NOT NULL CHECK (
    category IN (
      'مصروفات تشغيلية',
      'دفعات موردين',
      'رواتب وعهد',
      'إيجارات ومرافق',
      'نقل وشحن',
      'أخرى'
    )
  ),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by_id UUID NOT NULL REFERENCES public.app_users(id) ON DELETE RESTRICT,
  created_by_name TEXT NOT NULL
);

-- 5. فهارس الأداء
CREATE INDEX IF NOT EXISTS idx_collections_rep_id ON public.collections(rep_id);
CREATE INDEX IF NOT EXISTS idx_collections_status ON public.collections(status);
CREATE INDEX IF NOT EXISTS idx_collections_customer_name ON public.collections(customer_name);
CREATE INDEX IF NOT EXISTS idx_collections_created_at ON public.collections(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_disbursements_created_at ON public.disbursements(created_at DESC);

-- 6. عرض محاسبي موحد لحركة الخزينة (مدين / دائن)
CREATE OR REPLACE VIEW public.treasury_ledger AS
SELECT
  c.id AS source_id,
  'inflow'::TEXT AS movement_type,
  COALESCE(c.confirmed_at, c.created_at) AS movement_date,
  ('تحصيل مؤكد — ' || c.customer_name) AS title,
  c.rep_name AS actor_name,
  COALESCE(c.actual_amount, c.reported_amount) AS debit,
  0.00::NUMERIC(14, 2) AS credit,
  COALESCE(NULLIF(c.confirmation_notes, ''), c.notes) AS notes
FROM public.collections c
WHERE c.status = 'confirmed'
UNION ALL
SELECT
  d.id AS source_id,
  'outflow'::TEXT AS movement_type,
  d.created_at AS movement_date,
  d.beneficiary AS title,
  d.created_by_name AS actor_name,
  0.00::NUMERIC(14, 2) AS debit,
  d.amount AS credit,
  d.notes AS notes
FROM public.disbursements d
ORDER BY movement_date ASC;

-- 7. دالة آمنة لتسجيل الدخول (تتحقق من التشفير ولا تُرجع password_hash)
CREATE OR REPLACE FUNCTION public.authenticate_app_user(
  p_username TEXT,
  p_password TEXT
)
RETURNS TABLE (
  id UUID,
  full_name TEXT,
  username TEXT,
  role TEXT,
  status TEXT,
  view_rep_report BOOLEAN,
  view_customer_report BOOLEAN,
  view_treasury_report BOOLEAN,
  export_pdf BOOLEAN,
  share_whatsapp BOOLEAN,
  share_email BOOLEAN,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT
    u.id, u.full_name, u.username, u.role, u.status,
    u.view_rep_report, u.view_customer_report, u.view_treasury_report,
    u.export_pdf, u.share_whatsapp, u.share_email, u.created_at
  FROM public.app_users u
  WHERE LOWER(u.username) = LOWER(TRIM(p_username))
    AND u.password_hash = crypt(p_password, u.password_hash);
END;
$$;

-- 8. دالة آمنة لإنشاء مستخدم جديد مع تشفير كلمة المرور تلقائياً
CREATE OR REPLACE FUNCTION public.create_app_user(
  p_full_name TEXT,
  p_username TEXT,
  p_password TEXT,
  p_role TEXT,
  p_status TEXT,
  p_view_rep_report BOOLEAN,
  p_view_customer_report BOOLEAN,
  p_view_treasury_report BOOLEAN,
  p_export_pdf BOOLEAN,
  p_share_whatsapp BOOLEAN,
  p_share_email BOOLEAN
)
RETURNS TABLE (
  id UUID,
  full_name TEXT,
  username TEXT,
  role TEXT,
  status TEXT,
  view_rep_report BOOLEAN,
  view_customer_report BOOLEAN,
  view_treasury_report BOOLEAN,
  export_pdf BOOLEAN,
  share_whatsapp BOOLEAN,
  share_email BOOLEAN,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO public.app_users (
    full_name, username, password_hash, role, status,
    view_rep_report, view_customer_report, view_treasury_report,
    export_pdf, share_whatsapp, share_email
  )
  VALUES (
    TRIM(p_full_name),
    TRIM(p_username),
    crypt(p_password, gen_salt('bf')),
    p_role,
    p_status,
    p_view_rep_report,
    p_view_customer_report,
    CASE WHEN p_role = 'rep' THEN FALSE ELSE p_view_treasury_report END,
    p_export_pdf,
    p_share_whatsapp,
    p_share_email
  )
  RETURNING app_users.id INTO v_id;

  RETURN QUERY
  SELECT
    u.id, u.full_name, u.username, u.role, u.status,
    u.view_rep_report, u.view_customer_report, u.view_treasury_report,
    u.export_pdf, u.share_whatsapp, u.share_email, u.created_at
  FROM public.app_users u
  WHERE u.id = v_id;
END;
$$;

-- 9. دالة آمنة لتعديل مستخدم وصلاحياته (وتحديث كلمة المرور فقط عند إدخالها)
CREATE OR REPLACE FUNCTION public.update_app_user(
  p_id UUID,
  p_full_name TEXT,
  p_username TEXT,
  p_password TEXT,
  p_role TEXT,
  p_status TEXT,
  p_view_rep_report BOOLEAN,
  p_view_customer_report BOOLEAN,
  p_view_treasury_report BOOLEAN,
  p_export_pdf BOOLEAN,
  p_share_whatsapp BOOLEAN,
  p_share_email BOOLEAN
)
RETURNS TABLE (
  id UUID,
  full_name TEXT,
  username TEXT,
  role TEXT,
  status TEXT,
  view_rep_report BOOLEAN,
  view_customer_report BOOLEAN,
  view_treasury_report BOOLEAN,
  export_pdf BOOLEAN,
  share_whatsapp BOOLEAN,
  share_email BOOLEAN,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE public.app_users
  SET
    full_name = TRIM(p_full_name),
    username = TRIM(p_username),
    password_hash = CASE
      WHEN p_password IS NOT NULL AND LENGTH(TRIM(p_password)) > 0
      THEN crypt(p_password, gen_salt('bf'))
      ELSE password_hash
    END,
    role = p_role,
    status = p_status,
    view_rep_report = p_view_rep_report,
    view_customer_report = p_view_customer_report,
    view_treasury_report = CASE WHEN p_role = 'rep' THEN FALSE ELSE p_view_treasury_report END,
    export_pdf = p_export_pdf,
    share_whatsapp = p_share_whatsapp,
    share_email = p_share_email
  WHERE app_users.id = p_id;

  UPDATE public.collections
  SET rep_name = TRIM(p_full_name)
  WHERE rep_id = p_id;

  RETURN QUERY
  SELECT
    u.id, u.full_name, u.username, u.role, u.status,
    u.view_rep_report, u.view_customer_report, u.view_treasury_report,
    u.export_pdf, u.share_whatsapp, u.share_email, u.created_at
  FROM public.app_users u
  WHERE u.id = p_id;
END;
$$;

-- 10. تفعيل التحديث اللحظي (Supabase Realtime) لجميع الجداول
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE
    public.treasury_settings,
    public.app_users,
    public.collections,
    public.disbursements;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 11. صلاحيات الوصول الآمنة (منع قراءة password_hash والسماح بعمل الجداول والدوال)
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- حماية عمود password_hash من القراءة المباشرة
REVOKE ALL ON public.app_users FROM anon, authenticated;
GRANT SELECT (
  id, full_name, username, role, status,
  view_rep_report, view_customer_report, view_treasury_report,
  export_pdf, share_whatsapp, share_email, created_at
) ON public.app_users TO anon, authenticated;
GRANT DELETE ON public.app_users TO anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.treasury_settings TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.collections TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.disbursements TO anon, authenticated;
GRANT SELECT ON public.treasury_ledger TO anon, authenticated;

GRANT EXECUTE ON FUNCTION public.authenticate_app_user(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_app_user(TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_app_user(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN) TO anon, authenticated;

-- تفعيل RLS مع سياسات واضحة تمنع الحجب الصامت للجداول
ALTER TABLE public.treasury_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disbursements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "allow_app_access_treasury_settings" ON public.treasury_settings;
CREATE POLICY "allow_app_access_treasury_settings" ON public.treasury_settings
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "allow_app_access_app_users" ON public.app_users;
CREATE POLICY "allow_app_access_app_users" ON public.app_users
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "allow_app_access_collections" ON public.collections;
CREATE POLICY "allow_app_access_collections" ON public.collections
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "allow_app_access_disbursements" ON public.disbursements;
CREATE POLICY "allow_app_access_disbursements" ON public.disbursements
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

