alter table public.daily_student_evaluations
  add column if not exists punctuality_excused boolean not null default false,
  add column if not exists behavior_excused boolean not null default false,
  add column if not exists memorization_excused boolean not null default false,
  add column if not exists appearance_excused boolean not null default false,
  add column if not exists prayer_excused boolean not null default false;

alter table public.daily_student_evaluations
  drop constraint if exists daily_eval_punctuality_excused_check,
  drop constraint if exists daily_eval_behavior_excused_check,
  drop constraint if exists daily_eval_memorization_excused_check,
  drop constraint if exists daily_eval_appearance_excused_check,
  drop constraint if exists daily_eval_prayer_excused_check;

alter table public.daily_student_evaluations
  add constraint daily_eval_punctuality_excused_check check (not punctuality_excused or punctuality_score is null),
  add constraint daily_eval_behavior_excused_check check (not behavior_excused or behavior_score is null),
  add constraint daily_eval_memorization_excused_check check (not memorization_excused or memorization_score is null),
  add constraint daily_eval_appearance_excused_check check (not appearance_excused or appearance_score is null),
  add constraint daily_eval_prayer_excused_check check (not prayer_excused or (prayer_score is null and prayer_applicable));
