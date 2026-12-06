create table if not exists public.student_management_audit_log (
  id bigint generated always as identity primary key,
  student_id uuid null,
  student_name text not null,
  actor_id uuid not null references public.profiles(id) on delete restrict,
  actor_name text not null,
  actor_role text not null,
  action text not null check (action in ('create','update','delete','archive','transfer')),
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);
create index if not exists student_management_audit_log_created_at_idx
  on public.student_management_audit_log (created_at desc);
create index if not exists student_management_audit_log_student_id_idx
  on public.student_management_audit_log (student_id);
alter table public.student_management_audit_log enable row level security;
revoke all on public.student_management_audit_log from anon, authenticated;
grant all on public.student_management_audit_log to service_role;
