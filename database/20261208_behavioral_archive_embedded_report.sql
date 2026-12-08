-- 2026-12-08
-- Embed closed-cycle top-five results in the existing behavioral excellence RPC.

CREATE OR REPLACE FUNCTION public.api_behavioral_excellence()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_auth uuid;
  v_user uuid;
  v_school uuid;
  v_teacher boolean:=false;
  v_guidance boolean:=false;
  v_super boolean:=false;
  v_cycle public.behavioral_excellence_cycles%ROWTYPE;
  v_visible boolean:=false;
BEGIN
  v_auth:=NULLIF(auth.user_id(),'')::uuid;
  SELECT id,school_id INTO v_user,v_school
  FROM public.app_users
  WHERE auth_user_id=v_auth AND is_active=true
  LIMIT 1;
  IF v_user IS NULL THEN RAISE EXCEPTION 'APP_USER_REQUIRED'; END IF;

  SELECT
    EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=v_user AND role='TEACHER'),
    EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=v_user AND role='GUIDANCE_COUNSELOR'),
    EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=v_user AND role IN ('SUPER_ADMIN','SCHOOL_ADMIN'))
  INTO v_teacher,v_guidance,v_super;

  SELECT * INTO v_cycle
  FROM public.behavioral_excellence_cycles
  WHERE school_id=v_school
  ORDER BY
    CASE WHEN status='ACTIVE' AND now() BETWEEN starts_at AND ends_at THEN 0
         WHEN status='SCHEDULED' THEN 1
         WHEN status='ACTIVE' THEN 2 ELSE 3 END,
    CASE WHEN status IN ('ACTIVE','SCHEDULED') THEN starts_at END ASC NULLS LAST,
    created_at DESC
  LIMIT 1;

  IF FOUND THEN
    v_visible:=v_cycle.status='ACTIVE' AND now()>=v_cycle.starts_at AND now()<=v_cycle.ends_at;
  END IF;

  RETURN jsonb_build_object(
    'is_teacher',v_teacher,
    'can_activate',v_guidance,
    'can_manage',v_super,
    'visible_to_teacher',v_visible,
    'cycle',CASE WHEN v_cycle.id IS NULL THEN NULL ELSE jsonb_build_object(
      'id',v_cycle.id,'title_ar',v_cycle.title_ar,'description_ar',v_cycle.description_ar,
      'starts_at',v_cycle.starts_at,'ends_at',v_cycle.ends_at,'status',v_cycle.status,
      'activated_at',v_cycle.activated_at,'closed_at',v_cycle.closed_at,'winners_published_at',v_cycle.winners_published_at,'winners_count',(SELECT count(*)::int FROM public.behavioral_excellence_winners w WHERE w.cycle_id=v_cycle.id)
    ) END,
    'cycles',CASE WHEN v_super OR v_guidance THEN COALESCE((
      SELECT jsonb_agg(to_jsonb(x) ORDER BY x.starts_at DESC)
      FROM (
        SELECT
          bc.id,bc.title_ar,bc.description_ar,bc.starts_at,bc.ends_at,bc.status,bc.activated_at,bc.closed_at,bc.winners_published_at,
          (SELECT count(*)::int FROM public.behavioral_excellence_winners w WHERE w.cycle_id=bc.id) AS winners_count,
          CASE WHEN bc.status='CLOSED' THEN COALESCE((
            SELECT jsonb_agg(to_jsonb(t) ORDER BY t.grade_order,t.pick_order)
            FROM (
              SELECT
                s.id AS student_id,
                s.full_name_ar AS student_name,
                s.student_no,
                g.name_ar AS grade_name,
                g.sort_order AS grade_order,
                c.name_ar AS class_name,
                count(*)::int AS nomination_count,
                rank() OVER(PARTITION BY c.grade_id ORDER BY count(*) DESC)::int AS grade_rank,
                row_number() OVER(PARTITION BY c.grade_id ORDER BY count(*) DESC,s.full_name_ar,s.id)::int AS pick_order
              FROM public.behavioral_excellence_nominations n
              JOIN public.students s ON s.id=n.student_id
              JOIN public.classes c ON c.id=s.class_id
              JOIN public.grades g ON g.id=c.grade_id
              WHERE n.cycle_id=bc.id
              GROUP BY s.id,s.full_name_ar,s.student_no,c.grade_id,g.name_ar,g.sort_order,c.name_ar
            ) t
            WHERE t.pick_order<=5
          ),'[]'::jsonb) ELSE '[]'::jsonb END AS archived_top_five
        FROM public.behavioral_excellence_cycles bc
        WHERE bc.school_id=v_school
        ORDER BY starts_at DESC
        LIMIT 20
      ) x
    ),'[]'::jsonb) ELSE '[]'::jsonb END,
    'assigned_class_ids',CASE WHEN v_teacher THEN COALESCE((
      SELECT jsonb_agg(class_id)
      FROM public.teacher_class_assignments
      WHERE user_id=v_user AND school_id=v_school AND is_active=true
    ),'[]'::jsonb) ELSE '[]'::jsonb END,
    'my_nominations',CASE WHEN v_cycle.id IS NOT NULL AND v_teacher THEN COALESCE((
      SELECT jsonb_agg(to_jsonb(x))
      FROM (
        SELECT n.class_id,jsonb_agg(n.student_id ORDER BY s.full_name_ar) AS student_ids
        FROM public.behavioral_excellence_nominations n
        JOIN public.students s ON s.id=n.student_id
        WHERE n.cycle_id=v_cycle.id AND n.teacher_user_id=v_user
        GROUP BY n.class_id
      ) x
    ),'[]'::jsonb) ELSE '[]'::jsonb END,
    'leaderboard',CASE WHEN v_cycle.id IS NOT NULL THEN COALESCE((
      SELECT jsonb_agg(to_jsonb(x) ORDER BY x.nomination_count DESC,x.student_name)
      FROM (
        SELECT s.id AS student_id,s.full_name_ar AS student_name,s.student_no,
               g.name_ar AS grade_name,c.name_ar AS class_name,count(*)::int AS nomination_count,
               dense_rank() OVER (ORDER BY count(*) DESC)::int AS rank
        FROM public.behavioral_excellence_nominations n
        JOIN public.students s ON s.id=n.student_id
        JOIN public.classes c ON c.id=s.class_id
        JOIN public.grades g ON g.id=c.grade_id
        WHERE n.cycle_id=v_cycle.id
        GROUP BY s.id,s.full_name_ar,s.student_no,g.name_ar,c.name_ar
      ) x
    ),'[]'::jsonb) ELSE '[]'::jsonb END,
    'teacher_participation',CASE
      WHEN v_cycle.id IS NOT NULL AND (v_guidance OR v_super) AND v_cycle.status IN ('ACTIVE','CLOSED') THEN COALESCE((
        SELECT jsonb_agg(to_jsonb(r) ORDER BY r.status_order,r.teacher_name)
        FROM (
          SELECT
            sd.id AS staff_id,
            sd.full_name_ar AS teacher_name,
            sd.teaching_subject_ar AS subject_name,
            sd.linked_app_user_id AS user_id,
            (sd.linked_app_user_id IS NOT NULL AND COALESCE(au.is_active,false)) AS account_ready,
            COALESCE(cs.assigned_classes,0)::int AS assigned_classes,
            COALESCE(cs.started_classes,0)::int AS started_classes,
            COALESCE(cs.completed_classes,0)::int AS completed_classes,
            GREATEST(COALESCE(cs.assigned_classes,0)-COALESCE(cs.completed_classes,0),0)::int AS remaining_classes,
            COALESCE(cs.nomination_count,0)::int AS nomination_count,
            COALESCE(cs.class_details,'[]'::jsonb) AS classes,
            CASE
              WHEN sd.linked_app_user_id IS NULL OR NOT COALESCE(au.is_active,false) THEN 'NO_ACCOUNT'
              WHEN COALESCE(cs.assigned_classes,0)=0 THEN 'NO_CLASSES'
              WHEN COALESCE(cs.nomination_count,0)=0 THEN 'NOT_NOMINATED'
              WHEN COALESCE(cs.completed_classes,0)>=COALESCE(cs.assigned_classes,0) THEN 'COMPLETE'
              ELSE 'PARTIAL'
            END AS status,
            CASE
              WHEN sd.linked_app_user_id IS NULL OR NOT COALESCE(au.is_active,false) THEN 4
              WHEN COALESCE(cs.assigned_classes,0)=0 THEN 5
              WHEN COALESCE(cs.nomination_count,0)=0 THEN 1
              WHEN COALESCE(cs.completed_classes,0)<COALESCE(cs.assigned_classes,0) THEN 2
              ELSE 3
            END AS status_order
          FROM public.staff_directory sd
          LEFT JOIN public.app_users au ON au.id=sd.linked_app_user_id AND au.school_id=v_school
          LEFT JOIN LATERAL (
            SELECT
              count(*)::int AS assigned_classes,
              count(*) FILTER (WHERE z.nomination_count>0)::int AS started_classes,
              count(*) FILTER (WHERE z.nomination_count>=3)::int AS completed_classes,
              COALESCE(sum(z.nomination_count),0)::int AS nomination_count,
              COALESCE(jsonb_agg(jsonb_build_object(
                'class_id',z.class_id,
                'grade_name',z.grade_name,
                'class_name',z.class_name,
                'nomination_count',z.nomination_count,
                'complete',(z.nomination_count>=3)
              ) ORDER BY z.grade_order,z.class_name),'[]'::jsonb) AS class_details
            FROM (
              SELECT sca.class_id,g.name_ar AS grade_name,g.sort_order AS grade_order,c.name_ar AS class_name,
                     (SELECT count(*)::int
                      FROM public.behavioral_excellence_nominations n
                      WHERE n.cycle_id=v_cycle.id
                        AND n.teacher_user_id=sd.linked_app_user_id
                        AND n.class_id=sca.class_id) AS nomination_count
              FROM public.staff_class_assignments sca
              JOIN public.classes c ON c.id=sca.class_id
              JOIN public.grades g ON g.id=c.grade_id
              WHERE sca.staff_id=sd.id AND sca.is_active=true
            ) z
          ) cs ON true
          WHERE sd.school_id=v_school AND sd.is_active=true AND sd.job_title_ar='معلم'
        ) r
      ),'[]'::jsonb)
      ELSE '[]'::jsonb
    END
  );
END
$function$


NOTIFY pgrst, 'reload schema';
SELECT pg_notify('pgrst','reload schema');
