create table if not exists public.daily_student_evaluation_audit (
  id bigint generated always as identity primary key,
  evaluation_id uuid not null references public.daily_student_evaluations(id) on delete restrict,
  class_id uuid not null references public.classes(id) on delete restrict,
  student_id uuid not null references public.students(id) on delete restrict,
  evaluation_date date not null,
  action text not null check (action in ('created','updated')),
  changed_by uuid not null references public.profiles(id) on delete restrict,
  old_data jsonb,
  new_data jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists daily_student_evaluation_audit_record_idx
  on public.daily_student_evaluation_audit(evaluation_id, created_at desc);
create index if not exists daily_student_evaluation_audit_class_date_idx
  on public.daily_student_evaluation_audit(class_id, evaluation_date desc);

alter table public.daily_student_evaluation_audit enable row level security;
revoke all on table public.daily_student_evaluation_audit from anon, authenticated;
grant select on table public.daily_student_evaluation_audit to authenticated;
grant all on table public.daily_student_evaluation_audit to service_role;

drop policy if exists daily_evaluation_audit_select on public.daily_student_evaluation_audit;
create policy daily_evaluation_audit_select
on public.daily_student_evaluation_audit for select to authenticated
using (is_admin_or_supervisor() or can_access_class(class_id));

create or replace function public.log_daily_student_evaluation_change()
returns trigger
language plpgsql
as $$
begin
  if TG_OP = 'INSERT' then
    insert into public.daily_student_evaluation_audit
      (evaluation_id,class_id,student_id,evaluation_date,action,changed_by,old_data,new_data)
    values
      (NEW.id,NEW.class_id,NEW.student_id,NEW.evaluation_date,'created',NEW.evaluated_by,null,to_jsonb(NEW));
    return NEW;
  end if;

  if TG_OP = 'UPDATE' then
    if (to_jsonb(OLD) - 'updated_at') is distinct from (to_jsonb(NEW) - 'updated_at') then
      insert into public.daily_student_evaluation_audit
        (evaluation_id,class_id,student_id,evaluation_date,action,changed_by,old_data,new_data)
      values
        (NEW.id,NEW.class_id,NEW.student_id,NEW.evaluation_date,'updated',NEW.evaluated_by,to_jsonb(OLD),to_jsonb(NEW));
    end if;
    return NEW;
  end if;
  return null;
end;
$$;
revoke all on function public.log_daily_student_evaluation_change() from public, anon, authenticated;
drop trigger if exists daily_student_evaluation_audit_trigger on public.daily_student_evaluations;
create trigger daily_student_evaluation_audit_trigger
after insert or update on public.daily_student_evaluations
for each row execute function public.log_daily_student_evaluation_change();
