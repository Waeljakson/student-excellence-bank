-- 2026-12-08
-- Guardian WhatsApp notification audit report.
-- Access: school management and guidance roles only.

CREATE OR REPLACE FUNCTION public.api_guardian_whatsapp_report()
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO public,neon_auth,pg_temp
AS $fn$
DECLARE
  au uuid;
  uid uuid;
  sid uuid;
  school_code text;
  rows_json jsonb;
  total_count int;
  sent_count int;
  pending_count int;
  failed_count int;
BEGIN
  au:=NULLIF(NULLIF(auth.user_id(),''),'anonymous')::uuid;
  IF au IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;

  SELECT au2.id,au2.school_id,sc.code
  INTO uid,sid,school_code
  FROM public.app_users au2
  JOIN public.schools sc ON sc.id=au2.school_id
  WHERE au2.auth_user_id=au AND au2.is_active
  LIMIT 1;

  IF school_code IS DISTINCT FROM 'MISHKAT' THEN
    RAISE EXCEPTION 'GUARDIAN_NOTIFICATION_REPORT_SCHOOL_NOT_ALLOWED';
  END IF;

  IF uid IS NULL OR NOT EXISTS(
    SELECT 1 FROM public.user_roles
    WHERE user_id=uid
      AND role::text IN ('SUPER_ADMIN','SCHOOL_ADMIN','PRINCIPAL','VICE_PRINCIPAL','GUIDANCE_COUNSELOR')
  ) THEN
    RAISE EXCEPTION 'GUARDIAN_NOTIFICATION_REPORT_ACCESS_DENIED';
  END IF;

  SELECT
    count(*)::int,
    count(*) FILTER (WHERE o.status='SENT')::int,
    count(*) FILTER (WHERE o.status IN ('PENDING','PROCESSING'))::int,
    count(*) FILTER (WHERE o.status IN ('FAILED','SKIPPED'))::int
  INTO total_count,sent_count,pending_count,failed_count
  FROM public.whatsapp_followup_outbox o
  JOIN public.students s ON s.id=o.student_id
  WHERE s.school_id=sid;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id',x.id,
    'student_name',x.student_name,
    'student_no',x.student_no,
    'grade_name',x.grade_name,
    'class_name',x.class_name,
    'guardian_name',x.guardian_name,
    'guardian_mobile',x.guardian_mobile,
    'note_kind',x.note_kind,
    'category_ar',x.category_ar,
    'subject_ar',x.subject_ar,
    'note_text',x.note_text,
    'note_date',x.note_date,
    'status',x.status,
    'attempts',x.attempts,
    'created_at',x.created_at,
    'last_attempt_at',x.last_attempt_at,
    'sent_at',x.sent_at,
    'meta_message_id',x.meta_message_id,
    'last_error',x.last_error,
    'template_name','student_followup_notice',
    'message_text',
      'ولي الأمر الكريم،' || E'\n\n' ||
      'تم إضافة ملاحظة جديدة في دفتر متابعة الطالب ' || x.student_name || ' على منصة بنك التميز.' || E'\n\n' ||
      'يمكنكم الاطلاع على تفاصيل الملاحظة ومتابعة الطالب من خلال بوابة ولي الأمر.' || E'\n\n' ||
      'متوسطة وثانوية مشكاة الشعلة الأهلية'
  ) ORDER BY x.created_at DESC),'[]'::jsonb)
  INTO rows_json
  FROM (
    SELECT
      o.id,o.status,o.attempts,o.created_at,o.last_attempt_at,o.sent_at,o.meta_message_id,o.last_error,
      s.full_name_ar student_name,s.student_no,
      gr.name_ar grade_name,c.name_ar class_name,
      COALESCE(g.full_name_ar,'ولي أمر الطالب') guardian_name,g.mobile guardian_mobile,
      n.note_kind,n.category_ar,n.subject_ar,n.note_text,n.note_date
    FROM public.whatsapp_followup_outbox o
    JOIN public.student_followup_notes n ON n.id=o.note_id
    JOIN public.students s ON s.id=o.student_id
    LEFT JOIN public.classes c ON c.id=s.class_id
    LEFT JOIN public.grades gr ON gr.id=c.grade_id
    LEFT JOIN public.guardians g ON g.id=o.guardian_id
    WHERE s.school_id=sid
    ORDER BY o.created_at DESC
    LIMIT 500
  ) x;

  RETURN jsonb_build_object(
    'generated_at',now(),
    'summary',jsonb_build_object(
      'total',COALESCE(total_count,0),
      'sent',COALESCE(sent_count,0),
      'pending',COALESCE(pending_count,0),
      'failed',COALESCE(failed_count,0)
    ),
    'rows',rows_json
  );
END
$fn$;

GRANT EXECUTE ON FUNCTION public.api_guardian_whatsapp_report() TO anonymous;

NOTIFY pgrst, 'reload schema';
SELECT pg_notify('pgrst','reload schema');
