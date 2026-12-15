-- 2026-12-15: New-student behavioral/academic evaluation report
create table if not exists public.new_student_evaluation_cohort (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  academic_year text not null default '1448',
  created_by uuid references public.app_users(id),
  created_at timestamptz not null default now(),
  unique(school_id,student_id,academic_year)
);

create index if not exists idx_new_student_eval_cohort_school_year
on public.new_student_evaluation_cohort(school_id,academic_year,created_at desc);

-- Runtime functions are deployed in Neon:
-- api_create_new_student_evaluation_report(uuid,text)
-- api_new_student_evaluation_report(text)
