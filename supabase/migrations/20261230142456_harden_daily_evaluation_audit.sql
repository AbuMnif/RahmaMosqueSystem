create index if not exists daily_student_evaluations_evaluated_by_idx
  on public.daily_student_evaluations(evaluated_by);
create index if not exists daily_student_evaluation_audit_student_idx
  on public.daily_student_evaluation_audit(student_id);
create index if not exists daily_student_evaluation_audit_changed_by_idx
  on public.daily_student_evaluation_audit(changed_by);

create or replace function public.log_daily_student_evaluation_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if TG_OP = 'INSERT' then
    insert into public.daily_student_evaluation_audit
      (evaluation_id,class_id,student_id,evaluation_date,action,changed_by,old_data,new_data)
    values
      (NEW.id,NEW.class_id,NEW.student_id,NEW.evaluation_date,'created',NEW.evaluated_by,null,pg_catalog.to_jsonb(NEW));
    return NEW;
  end if;
  if TG_OP = 'UPDATE' then
    if (pg_catalog.to_jsonb(OLD) - 'updated_at') is distinct from (pg_catalog.to_jsonb(NEW) - 'updated_at') then
      insert into public.daily_student_evaluation_audit
        (evaluation_id,class_id,student_id,evaluation_date,action,changed_by,old_data,new_data)
      values
        (NEW.id,NEW.class_id,NEW.student_id,NEW.evaluation_date,'updated',NEW.evaluated_by,pg_catalog.to_jsonb(OLD),pg_catalog.to_jsonb(NEW));
    end if;
    return NEW;
  end if;
  return null;
end;
$$;
revoke all on function public.log_daily_student_evaluation_change() from public, anon, authenticated;
