import { NextResponse } from "next/server";
import { createSupabaseServer } from "../../../lib/supabaseServer";
import { createSupabaseAdmin } from "../../../lib/supabaseAdmin";
import { fetchAllRows } from "../../../lib/fetchAll";
import { rejectPreviewWrite } from "../../../lib/previewAccess";

export const dynamic = "force-dynamic";
const DATE = /^\d{4}-\d{2}-\d{2}$/;\nconst validDate = value => { if (!DATE.test(value)) return false; const parsed = new Date(value + "T00:00:00.000Z"); return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10) === value; };
const SCORE_KEYS = ["punctuality", "behavior", "memorization", "appearance", "prayer"];
const FIELD = {
  punctuality: "punctuality_score",
  behavior: "behavior_score",
  memorization: "memorization_score",
  appearance: "appearance_score",
  prayer: "prayer_score",
};
const EXCUSED = {
  punctuality: "punctuality_excused",
  behavior: "behavior_excused",
  memorization: "memorization_excused",
  appearance: "appearance_excused",
  prayer: "prayer_excused",
};
const safeIds = ids => ids?.length ? ids : ["00000000-0000-0000-0000-000000000000"];

async function context() {
  const sb = await createSupabaseServer();
  const { data: { user }, error } = await sb.auth.getUser();
  if (error || !user) return { error: "انتهت جلسة الدخول. سجّل الدخول مجددًا.", status: 401 };
  const admin = createSupabaseAdmin();
  const { data: profile, error: pe } = await admin.from("profiles")
    .select("id,full_name,role,is_active").eq("id", user.id).maybeSingle();
  if (pe || !profile?.is_active) return { error: "الحساب غير نشط أو لا يملك صلاحية الوصول.", status: 403 };
  if (!["admin", "supervisor", "teacher", "platform_supervisor"].includes(profile.role))
    return { error: "ليس لديك صلاحية الوصول إلى التقييم التربوي.", status: 403 };
  return { admin, profile };
}

async function scopeFor(admin, profile) {
  if (["admin", "supervisor", "platform_supervisor"].includes(profile.role)) return null;
  const { data, error } = await admin.from("class_teachers").select("class_id").eq("teacher_id", profile.id);
  if (error) throw error;
  return [...new Set((data || []).map(x => x.class_id))];
}

async function allowedClass(admin, profile, classId) {
  if (["admin", "supervisor"].includes(profile.role)) return true;
  if (profile.role !== "teacher") return false;
  const { data, error } = await admin.from("class_teachers").select("id")
    .eq("class_id", classId).eq("teacher_id", profile.id).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function GET(request) {
  try {
    const c = await context();
    if (c.error) return NextResponse.json({ error: c.error }, { status: c.status });
    const { admin, profile } = c;
    const url = new URL(request.url);
    const from = url.searchParams.get("from") || new Date().toISOString().slice(0, 10);
    const to = url.searchParams.get("to") || from;
    const selectedClass = url.searchParams.get("class_id") || "";
    if (!validDate(from) || !validDate(to) || from > to)
      return NextResponse.json({ error: "نطاق التاريخ غير صحيح." }, { status: 400 });

    const scope = await scopeFor(admin, profile);
    let classQuery = admin.from("classes").select("id,name,is_active").eq("is_active", true).order("name");
    if (scope) classQuery = scope.length ? classQuery.in("id", scope) : classQuery.eq("id", "00000000-0000-0000-0000-000000000000");
    if (selectedClass) classQuery = classQuery.eq("id", selectedClass);
    const { data: classes, error: ce } = await classQuery;
    if (ce) throw ce;
    const classIds = (classes || []).map(x => x.id);
    if (selectedClass && !classIds.includes(selectedClass))
      return NextResponse.json({ error: "هذه الحلقة غير متاحة لحسابك." }, { status: 403 });

    const enrollments = classIds.length ? await fetchAllRows(
      () => admin.from("student_enrollments").select("student_id,class_id,start_date,end_date")
        .in("class_id", classIds).lte("start_date", to)
        .or(`end_date.is.null,end_date.gte.${from}`).order("id"), null
    ) : [];
    const studentIds = [...new Set(enrollments.map(x => x.student_id))];
    const students = studentIds.length ? await fetchAllRows(
      chunk => admin.from("students").select("id,first_name,middle_name,last_name,is_active")
        .in("id", chunk).eq("is_active", true).order("first_name").order("id"), studentIds
    ) : [];
    const names = new Map(students.map(s => [s.id, [s.first_name,s.middle_name,s.last_name].filter(Boolean).join(" ")]));
    const activeEnrollments = enrollments.filter(e => names.has(e.student_id));
    const records = classIds.length ? await fetchAllRows(
      () => {
        let q = admin.from("daily_student_evaluations").select("*")
          .gte("evaluation_date", from).lte("evaluation_date", to).in("class_id", classIds)
          .order("evaluation_date").order("student_id");
        if (selectedClass) q = q.eq("class_id", selectedClass);
        return q;
      }, null
    ) : [];
    return NextResponse.json({ success: true, data: {
      classes: classes || [],
      students: students.map(s => ({ ...s, full_name: names.get(s.id) })),
      enrollments: activeEnrollments,
      records: records.map(r => ({ ...r, student_name: names.get(r.student_id) || "—" })),
      readOnly: profile.role === "platform_supervisor",
      from, to
    }});
  } catch (error) {
    console.error("Daily evaluations GET", error);
    return NextResponse.json({ error: "تعذر تحميل بيانات التقييم التربوي." }, { status: 500 });
  }
}

export async function POST(request) {
  const blocked = rejectPreviewWrite(request);
  if (blocked) return blocked;
  try {
    const c = await context();
    if (c.error) return NextResponse.json({ error: c.error }, { status: c.status });
    const { admin, profile } = c;
    if (!["admin", "supervisor", "teacher"].includes(profile.role))
      return NextResponse.json({ error: "هذا الحساب للقراءة فقط." }, { status: 403 });
    const payload = await request.json();
    const classId = String(payload.class_id || "");
    const date = String(payload.evaluation_date || "");
    const prayerApplicable = payload.prayer_applicable !== false;
    const inputRows = Array.isArray(payload.rows) ? payload.rows : [];
    if (!classId || !validDate(date) || !inputRows.length || inputRows.length > 500)
      return NextResponse.json({ error: "تحقق من الحلقة والتاريخ وقائمة الطلاب." }, { status: 400 });
    if (!(await allowedClass(admin, profile, classId)))
      return NextResponse.json({ error: "هذه الحلقة غير مسندة إلى حسابك." }, { status: 403 });

    const classResult = await admin.from("classes").select("id").eq("id", classId).eq("is_active", true).maybeSingle();
    if (classResult.error) throw classResult.error;
    if (!classResult.data) return NextResponse.json({ error: "الحلقة غير موجودة أو غير نشطة." }, { status: 404 });

    const enrollResult = await admin.from("student_enrollments").select("student_id")
      .eq("class_id", classId).lte("start_date", date).or(`end_date.is.null,end_date.gte.${date}`);
    if (enrollResult.error) throw enrollResult.error;
    const enrolled = new Set((enrollResult.data || []).map(x => x.student_id));
    const submittedIds = [...new Set(inputRows.map(item => String(item.student_id || "")).filter(Boolean))];
    const activeStudents = submittedIds.length ? await admin.from("students").select("id").in("id", submittedIds).eq("is_active", true) : { data: [], error: null };
    if (activeStudents.error) throw activeStudents.error;
    const activeIds = new Set((activeStudents.data || []).map(x => x.id));
    const seen = new Set();
    const rows = [];
    for (const item of inputRows) {
      const studentId = String(item.student_id || "");
      if (!studentId || seen.has(studentId) || !enrolled.has(studentId) || !activeIds.has(studentId))
        return NextResponse.json({ error: "توجد بيانات طالب مكررة أو طالب غير مسجل في الحلقة بتاريخ التقييم." }, { status: 400 });
      seen.add(studentId);
      const scores = item.scores || {};
      const excused = item.excused || {};
      const row = {
        class_id: classId, student_id: studentId, evaluation_date: date,
        prayer_applicable: prayerApplicable,
        note: String(item.note || "").trim().slice(0, 1000) || null,
        evaluated_by: profile.id, updated_at: new Date().toISOString()
      };
      for (const key of SCORE_KEYS) {
        const raw = scores[key];
        const isExcused = excused[key] === true;
        if (key === "prayer" && !prayerApplicable && (raw !== null && raw !== undefined || isExcused))
          return NextResponse.json({ error: "الصلاة جماعة غير منطبقة في هذا اليوم." }, { status: 400 });
        if (isExcused && raw !== null && raw !== undefined && raw !== "")
          return NextResponse.json({ error: "لا يمكن تسجيل درجة وعذر للمعيار نفسه." }, { status: 400 });
        if (raw === null || raw === undefined || raw === "") {
          row[FIELD[key]] = null;
        } else {
          const value = Number(raw);
          if (![0,1,2].includes(value)) return NextResponse.json({ error: "النقاط يجب أن تكون 0 أو 1 أو 2." }, { status: 400 });
          row[FIELD[key]] = value;
        }
        row[EXCUSED[key]] = isExcused;
      }
      if (!Object.values(FIELD).some(field => row[field] !== null) &&
          !Object.values(EXCUSED).some(field => row[field]) && !row.note) continue;
      rows.push(row);
    }
    if (!rows.length) return NextResponse.json({ error: "لم تُدخل أي تقييم أو ملاحظة للحفظ." }, { status: 400 });
    const { data, error } = await admin.from("daily_student_evaluations")
      .upsert(rows, { onConflict: "class_id,student_id,evaluation_date" })
      .select("id,student_id,evaluation_date,updated_at");
    if (error) throw error;
    return NextResponse.json({ success: true, saved: data?.length || rows.length });
  } catch (error) {
    console.error("Daily evaluations POST", error);
    return NextResponse.json({ error: "تعذر حفظ التقييمات. تحقق من الاتصال ثم أعد المحاولة." }, { status: 500 });
  }
}
