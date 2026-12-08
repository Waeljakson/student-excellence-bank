-- 2026-12-08
-- Read-only report endpoint for previously closed Behavioral Excellence cycles.

CREATE OR REPLACE FUNCTION public.api_behavioral_cycle_report(p_cycle_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public','pg_temp'
AS $function$
DECLARE
  v_auth uuid;
  v_user uuid;
  v_school uuid;
  v_allowed boolean:=false;
  v_cycle public.behavioral_excellence_cycles%ROWTYPE;
BEGIN
  v_auth:=NULLIF(auth.user_id(),'')::uuid;
  SELECT id,school_id INTO v_user,v_school
  FROM public.app_users
  WHERE auth_user_id=v_auth AND is_active=true
  LIMIT 1;

  IF v_user IS NULL THEN
    RAISE EXCEPTION 'APP_USER_REQUIRED';
  END IF;

  SELECT EXISTS(
    SELECT 1 FROM public.user_roles
    WHERE user_id=v_user
      AND role IN ('GUIDANCE_COUNSELOR','SUPER_ADMIN','SCHOOL_ADMIN')
  ) INTO v_allowed;

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'BEHAVIORAL_REPORT_FORBIDDEN';
  END IF;

  SELECT * INTO v_cycle
  FROM public.behavioral_excellence_cycles
  WHERE id=p_cycle_id
    AND school_id=v_school
    AND status='CLOSED'
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'BEHAVIORAL_CLOSED_CYCLE_NOT_FOUND';
  END IF;

  RETURN jsonb_build_object(
    'cycle',jsonb_build_object(
      'id',v_cycle.id,
      'title_ar',v_cycle.title_ar,
      'description_ar',v_cycle.description_ar,
      'starts_at',v_cycle.starts_at,
      'ends_at',v_cycle.ends_at,
      'status',v_cycle.status,
      'activated_at',v_cycle.activated_at,
      'closed_at',v_cycle.closed_at,
      'winners_published_at',v_cycle.winners_published_at,
      'winners_count',(SELECT count(*)::int FROM public.behavioral_excellence_winners w WHERE w.cycle_id=v_cycle.id)
    ),
    'leaderboard',COALESCE((
      SELECT jsonb_agg(to_jsonb(x) ORDER BY x.grade_name,x.grade_rank,x.student_name)
      FROM (
        SELECT
          s.id AS student_id,
          s.full_name_ar AS student_name,
          s.student_no,
          g.name_ar AS grade_name,
          c.name_ar AS class_name,
          count(*)::int AS nomination_count,
          rank() OVER(
            PARTITION BY c.grade_id
            ORDER BY count(*) DESC
          )::int AS grade_rank,
          row_number() OVER(
            PARTITION BY c.grade_id
            ORDER BY count(*) DESC,s.full_name_ar,s.id
          )::int AS pick_order
        FROM public.behavioral_excellence_nominations n
        JOIN public.students s ON s.id=n.student_id
        JOIN public.classes c ON c.id=s.class_id
        JOIN public.grades g ON g.id=c.grade_id
        WHERE n.cycle_id=v_cycle.id
        GROUP BY s.id,s.full_name_ar,s.student_no,c.grade_id,g.name_ar,c.name_ar
      ) x
      WHERE x.pick_order<=5
    ),'[]'::jsonb)
  );
END
$function$;

NOTIFY pgrst, 'reload schema';
SELECT pg_notify('pgrst','reload schema');
