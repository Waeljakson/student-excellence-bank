-- Medical excuses: guardians upload, the stage's vice principal reviews, the guidance counselor follows.
-- Enabled for MISHKAT (الشعلة) only. Documents are readable by scoped staff only, and every view is logged.
CREATE TABLE IF NOT EXISTS public.medical_excuses(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  starts_on date NOT NULL,
  days smallint NOT NULL CHECK(days BETWEEN 1 AND 60),
  status text NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','ACCEPTED','REJECTED')),
  review_note text,
  reviewed_by uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS medical_excuses_school_idx ON public.medical_excuses(school_id,created_at DESC);
CREATE INDEX IF NOT EXISTS medical_excuses_student_idx ON public.medical_excuses(student_id,created_at DESC);
CREATE TABLE IF NOT EXISTS public.medical_excuse_files(
  excuse_id uuid PRIMARY KEY REFERENCES public.medical_excuses(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  mime_type text NOT NULL CHECK(mime_type IN ('application/pdf','image/jpeg','image/png')),
  content bytea NOT NULL CHECK(octet_length(content) BETWEEN 100 AND 3145728)
);
REVOKE ALL ON TABLE public.medical_excuses, public.medical_excuse_files FROM PUBLIC, anonymous, authenticated;

-- Resolves a child the caller may act for as guardian; NULL when there is no such link.
CREATE OR REPLACE FUNCTION public.guardian_child(p_student_id uuid, p_student_no text, p_school_code text, p_token text)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $function$
DECLARE v_auth uuid; v_id uuid;
BEGIN
  IF NULLIF(trim(COALESCE(p_token,'')),'') IS NOT NULL THEN
    SELECT s.id INTO v_id FROM guardian_access_links l
    JOIN student_guardians sg ON sg.guardian_id=l.guardian_id JOIN students s ON s.id=sg.student_id AND s.is_active
    WHERE l.token=p_token AND l.is_active AND s.id=p_student_id;
  ELSIF NULLIF(trim(COALESCE(p_student_no,'')),'') IS NOT NULL THEN
    SELECT s.id INTO v_id FROM students s JOIN schools sc ON sc.id=s.school_id
    WHERE s.id=p_student_id AND s.is_active AND s.student_no=trim(p_student_no) AND upper(sc.code)=upper(trim(COALESCE(p_school_code,'')));
  ELSE
    v_auth:=NULLIF(NULLIF(auth.user_id(),''),'anonymous')::uuid;
    SELECT s.id INTO v_id FROM guardians g
    JOIN student_guardians sg ON sg.guardian_id=g.id JOIN students s ON s.id=sg.student_id AND s.is_active
    WHERE v_auth IS NOT NULL AND g.auth_user_id=v_auth AND s.id=p_student_id;
  END IF;
  RETURN v_id;
END $function$;

CREATE OR REPLACE FUNCTION public.api_medical_excuse_submit(p_student_id uuid, p_starts_on date, p_days integer, p_file_name text, p_file_base64 text, p_student_no text DEFAULT NULL, p_school_code text DEFAULT NULL, p_token text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $function$
DECLARE
  v_student students%ROWTYPE; v_file bytea; v_mime text; v_id uuid;
  v_today date:=(now() AT TIME ZONE 'Asia/Riyadh')::date;
BEGIN
  SELECT s.* INTO v_student FROM students s JOIN schools sc ON sc.id=s.school_id AND sc.code='MISHKAT'
  WHERE s.id=guardian_child(p_student_id,p_student_no,p_school_code,p_token) FOR UPDATE OF s;
  IF NOT FOUND THEN RAISE EXCEPTION 'GUARDIAN_REQUIRED'; END IF;
  IF p_starts_on IS NULL OR p_starts_on<v_today-30 OR p_starts_on>v_today+7 THEN RAISE EXCEPTION 'EXCUSE_DATE_INVALID'; END IF;
  IF p_days IS NULL OR p_days NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'EXCUSE_DAYS_INVALID'; END IF;
  IF COALESCE(p_file_base64,'')='' THEN RAISE EXCEPTION 'EXCUSE_FILE_REQUIRED'; END IF;
  IF length(p_file_base64)>4200000 THEN RAISE EXCEPTION 'EXCUSE_FILE_TOO_LARGE'; END IF;
  BEGIN v_file:=decode(p_file_base64,'base64'); EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'EXCUSE_FILE_INVALID'; END;
  IF octet_length(v_file)>3145728 THEN RAISE EXCEPTION 'EXCUSE_FILE_TOO_LARGE'; END IF;
  -- The type comes from the bytes themselves, never from the name or the browser.
  v_mime:=CASE WHEN octet_length(v_file)<100 THEN NULL
    WHEN substring(v_file from 1 for 5)='\x255044462d'::bytea THEN 'application/pdf'
    WHEN substring(v_file from 1 for 3)='\xffd8ff'::bytea THEN 'image/jpeg'
    WHEN substring(v_file from 1 for 8)='\x89504e470d0a1a0a'::bytea THEN 'image/png' END;
  IF v_mime IS NULL THEN RAISE EXCEPTION 'EXCUSE_FILE_INVALID'; END IF;
  IF (SELECT count(*) FROM medical_excuses WHERE student_id=v_student.id AND created_at>now()-interval '24 hours')>=3 THEN RAISE EXCEPTION 'EXCUSE_DAILY_LIMIT'; END IF;
  IF EXISTS(SELECT 1 FROM medical_excuses WHERE student_id=v_student.id AND status<>'REJECTED'
    AND starts_on<=p_starts_on+p_days-1 AND starts_on+days-1>=p_starts_on) THEN RAISE EXCEPTION 'EXCUSE_OVERLAP'; END IF;

  INSERT INTO medical_excuses(school_id,student_id,starts_on,days) VALUES(v_student.school_id,v_student.id,p_starts_on,p_days) RETURNING id INTO v_id;
  INSERT INTO medical_excuse_files(excuse_id,file_name,mime_type,content)
  VALUES(v_id,COALESCE(NULLIF(left(regexp_replace(COALESCE(p_file_name,''),'[\\/:*?"<>|[:cntrl:]]','','g'),80),''),'document'),v_mime,v_file);

  INSERT INTO notifications(school_id,recipient_user_id,title_ar,body_ar,type)
  SELECT v_student.school_id,u.id,'عذر طبي جديد','رفع ولي أمر الطالب '||v_student.full_name_ar||' عذرًا طبيًا يبدأ '||to_char(p_starts_on,'YYYY/MM/DD')||' لمدة '||p_days||' يوم. راجعه من قسم الأعذار الطبية.','MEDICAL_EXCUSE'
  FROM app_users u WHERE u.school_id=v_student.school_id AND u.is_active AND medical_excuse_access(u.id,v_student.class_id) IS NOT NULL;
  RETURN jsonb_build_object('ok',true,'id',v_id);
END $function$;

-- REVIEW for the vice principal assigned to the class, VIEW for the guidance counselor, NULL for everyone else.
CREATE OR REPLACE FUNCTION public.medical_excuse_access(p_user uuid, p_class uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $function$
  WITH job AS (SELECT (SELECT job_title_ar FROM staff_directory WHERE linked_app_user_id=p_user AND is_active ORDER BY updated_at DESC NULLS LAST LIMIT 1) t),
  r AS (SELECT
    CASE WHEN t IS NOT NULL THEN t LIKE '%وكيل%' ELSE EXISTS(SELECT 1 FROM user_roles WHERE user_id=p_user AND role='VICE_PRINCIPAL') END vice,
    CASE WHEN t IS NOT NULL THEN t='الموجه الطلابي' ELSE EXISTS(SELECT 1 FROM user_roles WHERE user_id=p_user AND role='GUIDANCE_COUNSELOR') END guide FROM job)
  SELECT CASE
    WHEN vice AND EXISTS(SELECT 1 FROM teacher_class_assignments WHERE user_id=p_user AND class_id=p_class AND is_active) THEN 'REVIEW'
    WHEN guide THEN 'VIEW' END FROM r
$function$;

CREATE OR REPLACE FUNCTION public.api_medical_excuses_guardian(p_student_id uuid, p_student_no text DEFAULT NULL, p_school_code text DEFAULT NULL, p_token text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $function$
DECLARE v_id uuid:=guardian_child(p_student_id,p_student_no,p_school_code,p_token);
BEGIN
  IF v_id IS NULL THEN RAISE EXCEPTION 'GUARDIAN_REQUIRED'; END IF;
  RETURN COALESCE((SELECT jsonb_agg(jsonb_build_object('id',id,'starts_on',starts_on,'days',days,'status',status,'note',review_note,'created_at',created_at) ORDER BY created_at DESC)
    FROM medical_excuses WHERE student_id=v_id),'[]'::jsonb);
END $function$;

CREATE OR REPLACE FUNCTION public.api_medical_excuses_staff()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $function$
DECLARE v_user uuid; v_school uuid;
BEGIN
  SELECT id,school_id INTO v_user,v_school FROM app_users WHERE auth_user_id=NULLIF(NULLIF(auth.user_id(),''),'anonymous')::uuid AND is_active LIMIT 1;
  IF v_user IS NULL THEN RAISE EXCEPTION 'APP_USER_REQUIRED'; END IF;
  RETURN COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'id',e.id,'starts_on',e.starts_on,'days',e.days,'status',e.status,'note',e.review_note,'created_at',e.created_at,
      'reviewed_at',e.reviewed_at,'reviewer',rv.full_name_ar,'can_review',a.level='REVIEW',
      'student_name',s.full_name_ar,'student_no',s.student_no,'stage',d.name_ar,'grade_name',g.name_ar,'class_name',c.name_ar,
      'mime',f.mime_type,
      'guardian_mobile',(SELECT gu.mobile FROM student_guardians sg JOIN guardians gu ON gu.id=sg.guardian_id WHERE sg.student_id=s.id ORDER BY sg.is_primary DESC LIMIT 1)
    ) ORDER BY (e.status='PENDING') DESC,e.created_at DESC)
    FROM medical_excuses e JOIN students s ON s.id=e.student_id JOIN classes c ON c.id=s.class_id
    JOIN grades g ON g.id=c.grade_id JOIN departments d ON d.id=g.department_id
    JOIN medical_excuse_files f ON f.excuse_id=e.id LEFT JOIN app_users rv ON rv.id=e.reviewed_by
    CROSS JOIN LATERAL (SELECT medical_excuse_access(v_user,s.class_id) level) a
    WHERE e.school_id=v_school AND a.level IS NOT NULL),'[]'::jsonb);
END $function$;

CREATE OR REPLACE FUNCTION public.api_medical_excuse_file(p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $function$
DECLARE v_user uuid; v_school uuid; v_out jsonb;
BEGIN
  SELECT id,school_id INTO v_user,v_school FROM app_users WHERE auth_user_id=NULLIF(NULLIF(auth.user_id(),''),'anonymous')::uuid AND is_active LIMIT 1;
  IF v_user IS NULL THEN RAISE EXCEPTION 'APP_USER_REQUIRED'; END IF;
  SELECT jsonb_build_object('name',f.file_name,'mime',f.mime_type,'base64',translate(encode(f.content,'base64'),E'\n','')) INTO v_out
  FROM medical_excuses e JOIN students s ON s.id=e.student_id JOIN medical_excuse_files f ON f.excuse_id=e.id
  WHERE e.id=p_id AND e.school_id=v_school AND medical_excuse_access(v_user,s.class_id) IS NOT NULL;
  IF v_out IS NULL THEN RAISE EXCEPTION 'EXCUSE_ACCESS_DENIED'; END IF;
  INSERT INTO audit_logs(school_id,actor_user_id,action,entity_type,entity_id) VALUES(v_school,v_user,'VIEW_MEDICAL_EXCUSE_FILE','medical_excuse',p_id::text);
  RETURN v_out;
END $function$;

CREATE OR REPLACE FUNCTION public.api_medical_excuse_review(p_id uuid, p_status text, p_note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $function$
DECLARE v_user uuid; v_school uuid; v_old text; v_note text:=NULLIF(left(btrim(COALESCE(p_note,'')),300),'');
BEGIN
  SELECT id,school_id INTO v_user,v_school FROM app_users WHERE auth_user_id=NULLIF(NULLIF(auth.user_id(),''),'anonymous')::uuid AND is_active LIMIT 1;
  IF v_user IS NULL THEN RAISE EXCEPTION 'APP_USER_REQUIRED'; END IF;
  IF p_status IS NULL OR p_status NOT IN ('ACCEPTED','REJECTED') THEN RAISE EXCEPTION 'EXCUSE_STATUS_INVALID'; END IF;
  IF p_status='REJECTED' AND v_note IS NULL THEN RAISE EXCEPTION 'EXCUSE_REASON_REQUIRED'; END IF;
  SELECT e.status INTO v_old FROM medical_excuses e JOIN students s ON s.id=e.student_id
  WHERE e.id=p_id AND e.school_id=v_school AND medical_excuse_access(v_user,s.class_id)='REVIEW' FOR UPDATE OF e;
  IF NOT FOUND THEN RAISE EXCEPTION 'EXCUSE_ACCESS_DENIED'; END IF;
  UPDATE medical_excuses SET status=p_status,review_note=v_note,reviewed_by=v_user,reviewed_at=now() WHERE id=p_id;
  INSERT INTO audit_logs(school_id,actor_user_id,action,entity_type,entity_id,before_json,after_json)
  VALUES(v_school,v_user,'REVIEW_MEDICAL_EXCUSE','medical_excuse',p_id::text,jsonb_build_object('status',v_old),jsonb_build_object('status',p_status));
  RETURN jsonb_build_object('ok',true,'status',p_status);
END $function$;

REVOKE ALL ON FUNCTION public.guardian_child(uuid,text,text,text), public.medical_excuse_access(uuid,uuid) FROM PUBLIC, anonymous, authenticated;
REVOKE ALL ON FUNCTION public.api_medical_excuse_submit(uuid,date,integer,text,text,text,text,text), public.api_medical_excuses_guardian(uuid,text,text,text), public.api_medical_excuses_staff(), public.api_medical_excuse_file(uuid), public.api_medical_excuse_review(uuid,text,text) FROM PUBLIC, anonymous;
GRANT EXECUTE ON FUNCTION public.api_medical_excuse_submit(uuid,date,integer,text,text,text,text,text), public.api_medical_excuses_guardian(uuid,text,text,text) TO anonymous, authenticated;
GRANT EXECUTE ON FUNCTION public.api_medical_excuses_staff(), public.api_medical_excuse_file(uuid), public.api_medical_excuse_review(uuid,text,text) TO authenticated;
