// منظومة عَون — تخطيط حفظ دفتر التحضير الشهري (منطق نقي بلا اتصال بقاعدة البيانات).
//
// يُحسب هنا ما يجب فعله لكل خانة (طالب × يوم) بمقارنة ثلاث قيم:
//   base    : القيمة التي رآها المعلم على جهازه قبل أن يعدّل (null = لا سجل).
//   current : القيمة الموجودة الآن في الخادم.
//   desired : ما يريده المعلم (present / absent / delete).
//
// السياسة:
//   • current == desired            → لا شيء (هذا ما يجعل إعادة إرسال العملية آمنة وidempotent).
//   • current == base               → تطبيق التعديل (لم يتغير السجل منذ أن رآه المعلم).
//   • current != base و current != desired → تعارض: يُحفظ سجل الخادم ولا يُستبدل،
//                                            وتُعاد الخانة للمعلم ضمن conflicts لمعالجتها.
//   • عملية قديمة بلا base (إصدار سابق من التطبيق) → تُطبَّق كما كانت تُطبَّق سابقًا.
//   • طالب لا يملك ارتباطًا بهذه الحلقة أصلًا → rejected ولا يؤثر على بقية الخانات.

export const MONTH_STATUS = ["present", "absent", "delete"];

export function planMonthSave({ operationId, days, classStudentIds, enrolledByDate, existing }) {
  const plan = { inserts: [], updates: [], deletes: [], conflicts: [], rejected: [], unchanged: 0 };
  for (const day of days) {
    const date = day.attendance_date;
    const allowedStudents = classStudentIds || enrolledByDate?.get(date) || new Set();
    const seen = new Set();
    for (const item of day.rows) {
      const studentId = String(item.student_id || "");
      const desired = ["present", "absent", "excused"].includes(item.status) ? item.status : item.status === "delete" ? "delete" : "absent";
      if (!studentId || seen.has(studentId)) continue; // تجاهل التكرار داخل اليوم نفسه
      seen.add(studentId);
      if (!allowedStudents.has(studentId)) { plan.rejected.push({ date, student_id: studentId, reason: "not_in_class" }); continue; }
      const row = existing.get(date + "|" + studentId) || null;
      const current = row ? row.status : null;
      const hasBase = Object.prototype.hasOwnProperty.call(item, "base");
      const base = hasBase ? (item.base ?? null) : undefined;
      const conflict = () => plan.conflicts.push({
        conflictId: `${operationId}|${date}|${studentId}`, operationId, kind: "attendance_month_cell",
        class_id: day.class_id, attendance_date: date, student_id: studentId,
        server_status: current, client_status: desired === "delete" ? null : desired, base,
      });
      if (desired === "delete") {
        if (!row) { plan.unchanged++; continue; }
        if (hasBase && base !== current) { conflict(); continue; }
        plan.deletes.push({ id: row.id, student_id: studentId, attendance_date: date });
        continue;
      }
      if (current === desired) { plan.unchanged++; continue; }
      if (hasBase && base !== current) { conflict(); continue; }
      if (!row) plan.inserts.push({ student_id: studentId, attendance_date: date, status: desired });
      else plan.updates.push({ id: row.id, student_id: studentId, attendance_date: date, status: desired });
    }
  }
  return plan;
}

// معرّف ثابت للعملية؛ إن لم يرسله العميل (عملية قديمة) تُعامل كعملية جديدة دائمًا.
export const isUuid = value => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value || ""));
