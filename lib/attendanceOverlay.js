// منظومة عَون — إظهار العمليات المحفوظة محليًا فوق نسخة الخادم.
// نسخة الخادم (Snapshot) تبقى كما هي دون تعديل؛ تُحسب النسخة المعروضة عند كل قراءة بتطبيق العمليات
// التي لم يؤكدها الخادم بعد. بهذا لا تُستبدل تعديلات المعلم المحلية ببيانات قديمة عند إعادة فتح الصفحة
// أو عند وصول بيانات جديدة من الخادم، وتختفي تلقائيًا من الطبقة المحلية حين يؤكد الخادم حفظها.

const VISIBLE = new Set(["pending", "syncing", "failed"]);
const sameCell = (r, classId, studentId, date) => r.class_id === classId && r.student_id === studentId && r.attendance_date === date;

export function applyPendingOverlay(data, operations) {
  if (!data) return data;
  const ops = (operations || []).filter(o => VISIBLE.has(o.status)).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  if (!ops.length) return data;
  let attendance = data.attendance || [], memorization = data.memorization || [], notes = data.notes || [];
  const upsert = (classId, studentId, date, status, opId, notesText = null) => {
    attendance = attendance.filter(r => !sameCell(r, classId, studentId, date));
    if (status) attendance.push({ id: `local:${opId}:${date}:${studentId}`, class_id: classId, student_id: studentId, attendance_date: date, status, notes: notesText, _local: true });
  };
  for (const op of ops) {
    const p = op.payload || {};
    if (op.operation === "attendance_month_save") {
      for (const day of p.days || []) for (const row of day.rows || []) {
        if (row.status === "delete") upsert(p.class_id, row.student_id, day.attendance_date, null, op.operationId);
        else upsert(p.class_id, row.student_id, day.attendance_date, row.status === "present" ? "present" : "absent", op.operationId);
      }
    } else if (op.operation === "attendance_batch") {
      for (const row of p.rows || []) upsert(p.class_id, row.student_id, p.attendance_date, row.present === true ? "present" : "absent", op.operationId, row.notes || null);
    } else if (op.operation === "attendance") {
      if (p.student_id && p.class_id && p.attendance_date && p.status) upsert(p.class_id, p.student_id, p.attendance_date, p.status, op.operationId, p.notes || null);
    } else if (op.operation === "note") {
      notes = [{ id: `local:${op.operationId}`, class_id: p.class_id, student_id: p.student_id, note: p.note, note_date: p.note_date, _local: true }, ...notes];
    } else if (op.operation === "memorization") {
      memorization = [{ id: `local:${op.operationId}`, ...p, _local: true }, ...memorization];
    }
  }
  return { ...data, attendance, memorization, notes };
}

// عدد العناصر المعروضة محليًا فقط (لم يؤكدها الخادم بعد).
export const countLocalRows = data => (data?.attendance || []).filter(r => r._local).length;
