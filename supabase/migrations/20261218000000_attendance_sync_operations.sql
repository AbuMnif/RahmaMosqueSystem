-- منظومة عَون: سجل عمليات مزامنة التحضير (لمنع التكرار عند إعادة إرسال عملية دفتر الشهر).
-- السبب: عملية "حفظ دفتر الشهر" تعدّل سجلات موجودة (تحديث/حذف) ولا تنشئ صفًا واحدًا ثابتًا، فلا يكفي
-- قيد UNIQUE على الصفوف نفسها لتمييز عملية أُعيد إرسالها. هذا الجدول يحفظ نتيجة كل عملية معتمدة.
-- الجدول جديد ولا يغيّر أي جدول موجود ولا سياسات RLS الحالية. الوصول له من الخادم فقط (service role).
-- الكود يعمل حتى لو لم يُنفَّذ هذا الملف بعد (يعتمد حينها على مقارنة الحالة فقط)، لكن يُنصح بتنفيذه.
create table if not exists public.attendance_sync_operations (
 client_operation_id uuid primary key,
 actor_id uuid not null references public.profiles(id) on delete restrict,
 class_id uuid not null,
 result jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index if not exists attendance_sync_operations_class_idx on public.attendance_sync_operations(class_id, created_at desc);
alter table public.attendance_sync_operations enable row level security;
revoke all on public.attendance_sync_operations from anon, authenticated;
