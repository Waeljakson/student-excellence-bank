-- Final exams tab (committees, seat numbers, schedule). Applied to Neon 2026-12-27.
-- Student data and exam instructions are NOT stored in this public repository.
CREATE TABLE IF NOT EXISTS public.final_exam_terms(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  academic_year text NOT NULL,
  semester smallint NOT NULL CHECK(semester IN (1,2)),
  instructions jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(school_id,academic_year,semester)
);
CREATE TABLE IF NOT EXISTS public.final_exam_seats(
  term_id uuid NOT NULL REFERENCES public.final_exam_terms(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  seat_no text NOT NULL,
  committee_no smallint NOT NULL CHECK(committee_no>0),
  room_ar text NOT NULL,
  PRIMARY KEY(term_id,student_id),
  UNIQUE(term_id,seat_no)
);
CREATE INDEX IF NOT EXISTS final_exam_seats_student_idx ON public.final_exam_seats(student_id);
CREATE TABLE IF NOT EXISTS public.final_exam_schedule(
  term_id uuid NOT NULL REFERENCES public.final_exam_terms(id) ON DELETE CASCADE,
  grade_id uuid NOT NULL REFERENCES public.grades(id) ON DELETE CASCADE,
  exam_date date NOT NULL,
  period_no smallint NOT NULL DEFAULT 1,
  hijri_ar text NOT NULL,
  subject_ar text NOT NULL,
  is_central boolean NOT NULL DEFAULT false,
  starts_at time NOT NULL,
  ends_at time NOT NULL,
  CHECK(ends_at>starts_at),
  PRIMARY KEY(term_id,grade_id,exam_date,period_no)
);
-- Overrides final_exam_terms.instructions for one grade.
CREATE TABLE IF NOT EXISTS public.final_exam_grade_instructions(
  term_id uuid NOT NULL REFERENCES public.final_exam_terms(id) ON DELETE CASCADE,
  grade_id uuid NOT NULL REFERENCES public.grades(id) ON DELETE CASCADE,
  instructions jsonb NOT NULL,
  PRIMARY KEY(term_id,grade_id)
);
REVOKE ALL ON TABLE public.final_exam_terms, public.final_exam_seats, public.final_exam_schedule, public.final_exam_grade_instructions FROM PUBLIC, anonymous, authenticated;

CREATE OR REPLACE FUNCTION public.api_final_exams(p_student_id uuid DEFAULT NULL, p_student_no text DEFAULT NULL, p_school_code text DEFAULT NULL, p_token text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $function$
DECLARE
  v_auth uuid;
  v_student uuid;
BEGIN
  IF NULLIF(trim(COALESCE(p_token,'')),'') IS NOT NULL THEN
    SELECT sg.student_id INTO v_student
    FROM guardian_access_links l JOIN student_guardians sg ON sg.guardian_id=l.guardian_id
    WHERE l.token=p_token AND l.is_active AND sg.student_id=p_student_id;
  ELSIF NULLIF(trim(COALESCE(p_student_no,'')),'') IS NOT NULL THEN
    SELECT s.id INTO v_student
    FROM students s JOIN schools sc ON sc.id=s.school_id
    WHERE s.id=p_student_id AND s.student_no=trim(p_student_no) AND upper(sc.code)=upper(trim(COALESCE(p_school_code,'')));
  ELSE
    v_auth:=NULLIF(NULLIF(auth.user_id(),''),'anonymous')::uuid;
    IF v_auth IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
    SELECT s.id INTO v_student FROM students s
    WHERE s.auth_user_id=v_auth AND (p_student_id IS NULL OR s.id=p_student_id);
    IF v_student IS NULL THEN
      SELECT sg.student_id INTO v_student
      FROM guardians g JOIN student_guardians sg ON sg.guardian_id=g.id
      WHERE g.auth_user_id=v_auth AND sg.student_id=p_student_id;
    END IF;
  END IF;
  IF v_student IS NULL THEN RAISE EXCEPTION 'STUDENT_NOT_FOUND'; END IF;

  RETURN (
    SELECT jsonb_build_object(
      'student',jsonb_build_object('name',s.full_name_ar,'grade_name',g.name_ar,'class_name',c.name_ar),
      'school_name',sc.name_ar,
      'terms',COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'semester',t.semester,'academic_year',t.academic_year,'instructions',COALESCE((SELECT gi.instructions FROM final_exam_grade_instructions gi WHERE gi.term_id=t.id AND gi.grade_id=g.id),t.instructions),
          'seat',(SELECT jsonb_build_object('seat_no',x.seat_no,'committee_no',x.committee_no,'room',x.room_ar)
                  FROM final_exam_seats x WHERE x.term_id=t.id AND x.student_id=s.id),
          'schedule',COALESCE((SELECT jsonb_agg(jsonb_build_object(
              'date',e.exam_date,'hijri',e.hijri_ar,'subject',e.subject_ar,'central',e.is_central,
              'from',to_char(e.starts_at,'HH24:MI'),'to',to_char(e.ends_at,'HH24:MI')) ORDER BY e.exam_date,e.period_no)
            FROM final_exam_schedule e WHERE e.term_id=t.id AND e.grade_id=g.id),'[]'::jsonb)
        ) ORDER BY t.semester)
        FROM final_exam_terms t
        JOIN academic_years ay ON ay.school_id=t.school_id AND ay.is_current AND ay.name=t.academic_year
        WHERE t.school_id=s.school_id AND t.is_published),'[]'::jsonb))
    FROM students s JOIN schools sc ON sc.id=s.school_id
    JOIN classes c ON c.id=s.class_id JOIN grades g ON g.id=c.grade_id
    WHERE s.id=v_student AND s.is_active);
END $function$;
REVOKE ALL ON FUNCTION public.api_final_exams(uuid,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.api_final_exams(uuid,text,text,text) TO anonymous, authenticated;
