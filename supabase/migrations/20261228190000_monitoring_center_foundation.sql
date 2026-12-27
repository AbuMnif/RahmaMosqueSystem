-- Online monitoring center foundation.
create table if not exists public.monitoring_sessions (
 id uuid primary key,
 user_id uuid not null references public.profiles(id) on delete cascade,
 started_at timestamptz not null default now(),
 last_seen_at timestamptz not null default now(),
 ended_at timestamptz,
 user_agent text
);
create index if not exists monitoring_sessions_last_seen_idx on public.monitoring_sessions(last_seen_at desc);
create index if not exists monitoring_sessions_user_started_idx on public.monitoring_sessions(user_id,started_at desc);
create table if not exists public.monitoring_events (
 id bigint generated always as identity primary key,
 session_id uuid references public.monitoring_sessions(id) on delete set null,
 user_id uuid not null references public.profiles(id) on delete cascade,
 event_type text not null check(event_type in ('login','logout','page_view')),
 page_path text,
 created_at timestamptz not null default now()
);
create index if not exists monitoring_events_created_idx on public.monitoring_events(created_at desc);
create index if not exists monitoring_events_user_idx on public.monitoring_events(user_id,created_at desc);
create table if not exists public.monitoring_activity (
 id bigint generated always as identity primary key,
 actor_id uuid references public.profiles(id) on delete set null,
 table_name text not null,
 action text not null check(action in ('insert','update','delete')),
 record_id text,
 created_at timestamptz not null default now()
);
create index if not exists monitoring_activity_created_idx on public.monitoring_activity(created_at desc);
create index if not exists monitoring_activity_actor_idx on public.monitoring_activity(actor_id,created_at desc);
alter table public.monitoring_sessions enable row level security;
alter table public.monitoring_events enable row level security;
alter table public.monitoring_activity enable row level security;
revoke all on public.monitoring_sessions,public.monitoring_events,public.monitoring_activity from anon,authenticated;
create or replace function public.capture_monitoring_activity()
returns trigger language plpgsql security definer set search_path=public as $$
declare row_data jsonb; actor uuid;
begin
 row_data:=case when TG_OP='DELETE' then to_jsonb(OLD) else to_jsonb(NEW) end;
 actor:=auth.uid();
 if actor is null and row_data ? 'created_by' then
  begin actor:=nullif(row_data->>'created_by','')::uuid; exception when others then actor:=null; end;
 end if;
 if actor is null and row_data ? 'actor_id' then
  begin actor:=nullif(row_data->>'actor_id','')::uuid; exception when others then actor:=null; end;
 end if;
 insert into public.monitoring_activity(actor_id,table_name,action,record_id)
 values(actor,TG_TABLE_NAME,lower(TG_OP),coalesce(row_data->>'id',row_data->>'client_operation_id'));
 if TG_OP='DELETE' then return OLD; end if;
 return NEW;
end $$;
do $$ declare t text; begin
 foreach t in array array['students','student_enrollments','attendance_records','memorization_records','exams','exam_results','teacher_notes','teacher_attendance','activities','activity_responses'] loop
  execute format('drop trigger if exists monitoring_audit_trigger on public.%I',t);
  execute format('create trigger monitoring_audit_trigger after insert or update or delete on public.%I for each row execute function public.capture_monitoring_activity()',t);
 end loop;
end $$;
