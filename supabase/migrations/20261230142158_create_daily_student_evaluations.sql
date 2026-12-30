create table if not exists public.daily_student_evaluations (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete restrict,
  student_id uuid not null references public.students(id) on delete restrict,
  evaluation_date date not null,
  punctuality_score smallint null check (punctuality_score between 0 and 2),
  behavior_score smallint null check (behavior_score between 0 and 2),
  memorization_score smallint null check (memorization_score between 0 and 2),
  appearance_score smallint null check (appearance_score between 0 and 2),
  prayer_score smallint null check (prayer_score between 0 and 2),
  prayer_applicable boolean not null default true,
  note text null check (char_length(coalesce(note,'')) <= 1000),
  evaluated_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint daily_student_evaluations_unique_day unique (class_id, student_id, evaluation_date),
  constraint daily_student_evaluations_prayer_applicable check (
    (prayer_applicable = true) or prayer_score is null
  )
);
create index if not exists daily_student_evaluations_class_date_idx
  on public.daily_student_evaluations(class_id, evaluation_date desc);
create index if not exists daily_student_evaluations_student_date_idx
  on public.daily_student_evaluations(student_id, evaluation_date desc);

alter table public.daily_student_evaluations enable row level security;
revoke all on table public.daily_student_evaluations from anon, authenticated;
grant select, insert, update on table public.daily_student_evaluations to authenticated;
grant all on table public.daily_student_evaluations to service_role;

drop policy if exists daily_evaluations_select on public.daily_student_evaluations;
create policy daily_evaluations_select
on public.daily_student_evaluations for select to authenticated
using (is_admin_or_supervisor() or can_access_class(class_id));

drop policy if exists daily_evaluations_insert on public.daily_student_evaluations;
create policy daily_evaluations_insert
on public.daily_student_evaluations for insert to authenticated
with check (
  evaluated_by = (select auth.uid())
  and (
    is_admin_or_supervisor()
    or (
      is_teacher_for_class(class_id)
      and is_student_enrolled_on_date(student_id, class_id, evaluation_date)
    )
  )
);

drop policy if exists daily_evaluations_update on public.daily_student_evaluations;
create policy daily_evaluations_update
on public.daily_student_evaluations for update to authenticated
using (
  is_admin_or_supervisor()
  or (evaluated_by = (select auth.uid()) and is_teacher_for_class(class_id))
)
with check (
  evaluated_by = (select auth.uid())
  and (
    is_admin_or_supervisor()
    or (
      is_teacher_for_class(class_id)
      and is_student_enrolled_on_date(student_id, class_id, evaluation_date)
    )
  )
);
