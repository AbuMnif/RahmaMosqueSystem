// منظومة عَون — تنفيذ حفظ دفتر الشهر على الخادم، مفصولًا عن Supabase عبر واجهة `db` بسيطة
// حتى يُختبر المسار الفعلي نفسه (التحقق + التخطيط + التنفيذ + سجل العمليات) دون قاعدة بيانات حقيقية.
//
// واجهة db:
//   ledgerGet(operationId) -> {result, actor_id} | null   (يرمي {code:"LEDGER_MISSING"} إن لم يوجد الجدول)
//   ledgerPut(operationId, actorId, classId, result)
//   loadEnrollments(classId, maxDate) -> [{student_id,start_date,end_date}]
//   loadExisting(classId, minDate, maxDate) -> [{id,student_id,attendance_date,status}]
//   insertRows(rows) / updateStatus(ids, status, actorId) / deleteRows(ids)
import { planMonthSave, isUuid } from "./attendanceMonthPlan";

const chunks = (list, size) => { const out = []; for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size)); return out; };
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function applyMonthSave({ db, actorId, payload, newId }) {
  const classId = String(payload?.class_id || "");
  const days = Array.isArray(payload?.days) ? payload.days : [];
  const operationId = isUuid(payload?.client_operation_id) ? String(payload.client_operation_id) : null;
  if (!classId || !days.length || days.length > 31) return { status: 400, body: { error: "بيانات دفتر الشهر غير صحيحة." } };

  let ledgerAvailable = Boolean(operationId);
  if (operationId) {
    try {
      const done = await db.ledgerGet(operationId);
      if (done) {
        if (done.actor_id !== actorId) return { status: 409, body: { error: "معرّف العملية مستخدم مسبقًا." } };
        return { status: 200, body: { ...(done.result || {}), success: true, duplicate: true } };
      }
    } catch (error) {
      if (error?.code === "LEDGER_MISSING") ledgerAvailable = false; else throw error;
    }
  }

  const cleanDays = [];
  for (const day of days) {
    const date = String(day.attendance_date || "");
    const rows = Array.isArray(day.rows) ? day.rows : [];
    if (!DATE.test(date) || rows.length > 500) return { status: 400, body: { error: "تاريخ أو عدد طلاب غير صالح." } };
    cleanDays.push({ attendance_date: date, class_id: classId, rows: rows.map(r => { const item = { student_id: String(r.student_id || ""), status: r.status }; if (Object.prototype.hasOwnProperty.call(r, "base")) item.base = r.base ?? null; return item; }) });
  }
  const dates = cleanDays.map(d => d.attendance_date).sort();
  const minDate = dates[0], maxDate = dates[dates.length - 1];
  const [enrollRows, existingRows] = await Promise.all([db.loadEnrollments(classId, maxDate), db.loadExisting(classId, minDate, maxDate)]);
  const enrolledByDate = new Map();
  for (const date of dates) enrolledByDate.set(date, new Set(enrollRows.filter(e => e.start_date <= date && (!e.end_date || e.end_date >= date)).map(e => e.student_id)));
  const existing = new Map(existingRows.map(r => [r.attendance_date + "|" + r.student_id, r]));
  const classStudentIds = new Set(enrollRows.map(row => row.student_id));
  const plan = planMonthSave({ operationId: operationId || newId(), days: cleanDays, classStudentIds, existing });

  for (const part of chunks(plan.inserts, 200)) {
    const failure = await db.insertRows(part.map(x => ({ client_operation_id: newId(), student_id: x.student_id, class_id: classId, created_by: actorId, attendance_date: x.attendance_date, status: x.status, notes: null })));
    // 23505: أنشأ جهاز آخر السجل بين القراءة والكتابة. لا نستبدله؛ يُطلب إعادة المحاولة فيظهر كتعارض صريح.
    if (failure) return failure.code === "23505" ? { status: 503, body: { error: "تغيّرت بيانات الحلقة أثناء الحفظ؛ ستُعاد المحاولة تلقائيًا." } } : (() => { throw failure; })();
  }
  for (const status of ["present", "absent"]) {
    for (const part of chunks(plan.updates.filter(x => x.status === status).map(x => x.id), 100)) await db.updateStatus(part, status, actorId);
  }
  for (const part of chunks(plan.deletes.map(x => x.id), 100)) await db.deleteRows(part);

  const result = { count: plan.inserts.length + plan.updates.length + plan.unchanged, applied: plan.inserts.length + plan.updates.length, deleted: plan.deletes.length, unchanged: plan.unchanged, conflicts: plan.conflicts, rejected: plan.rejected };
  if (operationId && ledgerAvailable) await db.ledgerPut(operationId, actorId, classId, result);
  return { status: 200, body: { success: true, ...result } };
}
