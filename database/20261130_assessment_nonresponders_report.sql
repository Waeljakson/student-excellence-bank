-- 2026-11-30: printable report of students who have not submitted an assessment.
-- Live function deployed to Neon; this file keeps repository schema history aligned.

CREATE OR REPLACE FUNCTION public.api_assessment_nonresponders(p_scale_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_auth uuid;
  v_user uuid;
  v_school uuid;
  v_scale uuid;
  v_allowed boolean:=false;
BEGIN
  v_auth:=NULLIF(NULLIF(auth.user_id(),''),'anonymous')::uuid;
  IF v_auth IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;

  SELECT id,school_id INTO v_user,v_school
  FROM public.app_users
  WHERE auth_user_id=v_auth AND is_active=true
  LIMIT 1;

  IF v_user IS NULL THEN RAISE EXCEPTION 'APP_USER_REQUIRED'; END IF;

  v_allowed:=EXISTS(
    SELECT 1 FROM public.user_roles
    WHERE user_id=v_user
      AND role IN ('SUPER_ADMIN','SCHOOL_ADMIN','PRINCIPAL','GUIDANCE_COUNSELOR')
  );
  IF NOT v_allowed THEN RAISE EXCEPTION 'ASSESSMENT_ADMIN_REQUIRED'; END IF;

  SELECT id INTO v_scale
  FROM public.student_assessment_scales
  WHERE id=p_scale_id AND school_id=v_school;

  IF v_scale IS NULL THEN RAISE EXCEPTION 'ASSESSMENT_SCALE_NOT_FOUND'; END IF;

  RETURN (
    WITH target AS (
      SELECT st.id,st.student_no,st.full_name_ar student_name,
             g.name_ar grade_name,g.sort_order grade_order,
             c.id class_id,c.name_ar class_name
      FROM public.students st
      JOIN public.classes c ON c.id=st.class_id
      JOIN public.grades g ON g.id=c.grade_id
      WHERE st.school_id=v_school AND st.is_active=true
    ),
    submitted AS (
      SELECT DISTINCT r.student_id
      FROM public.student_assessment_responses r
      WHERE r.scale_id=v_scale AND r.status='SUBMITTED'
    ),
    remaining AS (
      SELECT t.*
      FROM target t
      LEFT JOIN submitted s ON s.student_id=t.id
      WHERE s.student_id IS NULL
    )
    SELECT jsonb_build_object(
      'scale_id',v_scale,
      'generated_at',now(),
      'eligible_count',(SELECT count(*) FROM target),
      'submitted_count',(SELECT count(*) FROM submitted),
      'remaining_count',(SELECT count(*) FROM remaining),
      'completion_pct',CASE WHEN (SELECT count(*) FROM target)>0
        THEN round((SELECT count(*) FROM submitted)::numeric*100/(SELECT count(*) FROM target),2)
        ELSE 0 END,
      'class_summary',COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'grade_name',x.grade_name,
          'class_name',x.class_name,
          'eligible',x.eligible,
          'submitted',x.submitted,
          'remaining',x.remaining,
          'completion_pct',x.completion_pct
        ) ORDER BY x.grade_order,x.class_name)
        FROM (
          SELECT t.grade_name,t.grade_order,t.class_name,
                 count(*)::int eligible,
                 count(*) FILTER(WHERE s.student_id IS NOT NULL)::int submitted,
                 count(*) FILTER(WHERE s.student_id IS NULL)::int remaining,
                 round(count(*) FILTER(WHERE s.student_id IS NOT NULL)::numeric*100/count(*),2) completion_pct
          FROM target t
          LEFT JOIN submitted s ON s.student_id=t.id
          GROUP BY t.grade_name,t.grade_order,t.class_name
        ) x
      ),'[]'::jsonb),
      'students',COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'student_id',r.id,
          'student_no',r.student_no,
          'student_name',r.student_name,
          'grade_name',r.grade_name,
          'class_name',r.class_name
        ) ORDER BY r.grade_order,r.class_name,r.student_name)
        FROM remaining r
      ),'[]'::jsonb)
    )
  );
END
$function$
;
