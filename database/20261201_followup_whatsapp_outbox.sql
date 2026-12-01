-- Automated WhatsApp notification pipeline for student follow-up notes.
-- The Meta access token is NOT stored in Postgres or GitHub; it lives only in the Neon Function environment.

CREATE TABLE IF NOT EXISTS public.whatsapp_followup_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  note_id uuid NOT NULL UNIQUE REFERENCES public.student_followup_notes(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  guardian_id uuid REFERENCES public.guardians(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','PROCESSING','SENT','FAILED','SKIPPED')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_attempt_at timestamptz,
  sent_at timestamptz,
  meta_message_id text,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_whatsapp_followup_outbox_status ON public.whatsapp_followup_outbox(status,created_at);
REVOKE ALL ON TABLE public.whatsapp_followup_outbox FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.queue_followup_whatsapp()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public,pg_temp
AS $fn$
DECLARE
  v_guardian_id uuid;
  v_mobile text;
  v_token text;
  v_link_active boolean;
  v_status text := 'PENDING';
  v_error text := NULL;
BEGIN
  SELECT g.id,g.mobile INTO v_guardian_id,v_mobile
  FROM public.student_guardians sg
  JOIN public.guardians g ON g.id=sg.guardian_id
  WHERE sg.student_id=NEW.student_id
  ORDER BY sg.is_primary DESC,g.created_at
  LIMIT 1;

  IF v_guardian_id IS NULL THEN
    v_status := 'SKIPPED'; v_error := 'NO_GUARDIAN';
  ELSIF NULLIF(btrim(COALESCE(v_mobile,'')),'') IS NULL THEN
    v_status := 'SKIPPED'; v_error := 'NO_GUARDIAN_MOBILE';
  ELSE
    SELECT token,is_active INTO v_token,v_link_active
    FROM public.guardian_access_links WHERE guardian_id=v_guardian_id;
    IF NOT FOUND THEN
      v_token := replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
      INSERT INTO public.guardian_access_links(guardian_id,token,is_active,created_by,created_at,updated_at)
      VALUES(v_guardian_id,v_token,true,NEW.teacher_user_id,now(),now());
      v_link_active := true;
    ELSIF COALESCE(v_link_active,false)=false THEN
      v_status := 'SKIPPED'; v_error := 'PORTAL_LINK_DISABLED';
    END IF;
  END IF;

  INSERT INTO public.whatsapp_followup_outbox(note_id,student_id,guardian_id,status,last_error)
  VALUES(NEW.id,NEW.student_id,v_guardian_id,v_status,v_error)
  ON CONFLICT(note_id) DO NOTHING;
  RETURN NEW;
END
$fn$;

DROP TRIGGER IF EXISTS trg_queue_followup_whatsapp ON public.student_followup_notes;
CREATE TRIGGER trg_queue_followup_whatsapp AFTER INSERT ON public.student_followup_notes
FOR EACH ROW EXECUTE FUNCTION public.queue_followup_whatsapp();

CREATE OR REPLACE FUNCTION public.api_whatsapp_followup_claim(p_worker_secret text,p_limit integer DEFAULT 25)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public,pg_temp
AS $fn$
DECLARE v_rows jsonb;
BEGIN
  IF encode(digest(COALESCE(p_worker_secret,''),'sha256'),'hex') <> '0d7be4fd6a315e72f09dac65a318a7e333a80629e731665ba7076af4b8589629' THEN
    RAISE EXCEPTION 'WHATSAPP_WORKER_FORBIDDEN';
  END IF;
  WITH picked AS (
    SELECT o.id FROM public.whatsapp_followup_outbox o
    JOIN public.guardians g ON g.id=o.guardian_id
    JOIN public.students s ON s.id=o.student_id AND s.is_active=true
    JOIN public.guardian_access_links l ON l.guardian_id=o.guardian_id AND l.is_active=true
    WHERE (o.status='PENDING' OR (o.status='PROCESSING' AND o.last_attempt_at<now()-interval '5 minutes'))
      AND o.attempts<5 AND NULLIF(btrim(COALESCE(g.mobile,'')),'') IS NOT NULL
    ORDER BY o.created_at FOR UPDATE OF o SKIP LOCKED
    LIMIT GREATEST(1,LEAST(COALESCE(p_limit,25),100))
  ), claimed AS (
    UPDATE public.whatsapp_followup_outbox o
    SET status='PROCESSING',attempts=o.attempts+1,last_attempt_at=now(),updated_at=now()
    FROM picked p WHERE o.id=p.id RETURNING o.*
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id',c.id,'note_id',c.note_id,'phone',g.mobile,'student_name',s.full_name_ar,'portal_token',l.token
  ) ORDER BY c.created_at),'[]'::jsonb) INTO v_rows
  FROM claimed c
  JOIN public.guardians g ON g.id=c.guardian_id
  JOIN public.students s ON s.id=c.student_id
  JOIN public.guardian_access_links l ON l.guardian_id=c.guardian_id AND l.is_active=true;
  RETURN v_rows;
END
$fn$;

CREATE OR REPLACE FUNCTION public.api_whatsapp_followup_complete(
  p_worker_secret text,p_outbox_id uuid,p_success boolean,p_message_id text DEFAULT NULL,p_error text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public,pg_temp
AS $fn$
DECLARE v_row public.whatsapp_followup_outbox%ROWTYPE;
BEGIN
  IF encode(digest(COALESCE(p_worker_secret,''),'sha256'),'hex') <> '0d7be4fd6a315e72f09dac65a318a7e333a80629e731665ba7076af4b8589629' THEN
    RAISE EXCEPTION 'WHATSAPP_WORKER_FORBIDDEN';
  END IF;
  UPDATE public.whatsapp_followup_outbox o SET
    status=CASE WHEN p_success THEN 'SENT' WHEN o.attempts>=5 THEN 'FAILED' ELSE 'PENDING' END,
    sent_at=CASE WHEN p_success THEN now() ELSE o.sent_at END,
    meta_message_id=CASE WHEN p_success THEN NULLIF(p_message_id,'') ELSE o.meta_message_id END,
    last_error=CASE WHEN p_success THEN NULL ELSE left(COALESCE(p_error,'SEND_FAILED'),1200) END,
    updated_at=now()
  WHERE o.id=p_outbox_id RETURNING * INTO v_row;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'WHATSAPP_OUTBOX_NOT_FOUND'; END IF;
  RETURN jsonb_build_object('id',v_row.id,'status',v_row.status,'attempts',v_row.attempts);
END
$fn$;

GRANT EXECUTE ON FUNCTION public.api_whatsapp_followup_claim(text,integer) TO anonymous;
GRANT EXECUTE ON FUNCTION public.api_whatsapp_followup_complete(text,uuid,boolean,text,text) TO anonymous;
