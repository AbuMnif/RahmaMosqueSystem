import { NextResponse } from "next/server";
import { createSupabaseServer } from "../../../../lib/supabaseServer";

const allowedRoles = ["admin", "supervisor", "platform_supervisor"];
const targetRoles = ["teacher", "guardian"];

export async function GET(request) {
  const supabase = await createSupabaseServer();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 });

  const { data: actor } = await supabase.from("profiles").select("id,role,is_active").eq("id", user.id).single();
  if (!actor?.is_active || !allowedRoles.includes(actor.role)) {
    return NextResponse.json({ error: "ليست لديك صلاحية المعاينة." }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const targetId = searchParams.get("account");
  const role = searchParams.get("role");
  if (!targetId || !targetRoles.includes(role)) {
    return NextResponse.json({ error: "بيانات الحساب غير مكتملة." }, { status: 400 });
  }

  const { data: target, error: targetError } = await supabase
    .from("profiles").select("id,username,full_name,role,is_active").eq("id", targetId).eq("role", role).eq("is_active", true).maybeSingle();
  if (targetError || !target) return NextResponse.json({ error: "الحساب غير موجود أو غير نشط أو لا يمكن الاطلاع عليه." }, { status: 404 });

  let studentsQuery = supabase.from("students")
    .select("id,first_name,middle_name,last_name,birth_date,gender,notes,is_active,student_enrollments(id,start_date,end_date,classes(id,name))")
    .eq("is_active", true);

  if (role === "guardian") studentsQuery = studentsQuery.eq("guardian_id", targetId);
  else {
    const { data: assignments, error: assignmentError } = await supabase.from("class_teachers").select("class_id").eq("teacher_id", targetId);
    if (assignmentError) return NextResponse.json({ error: "تعذر قراءة حلقات المعلم: " + assignmentError.message }, { status: 500 });
    const classIds = (assignments || []).map(row => row.class_id);
    if (!classIds.length) return NextResponse.json({ target, data: { students: [], classes: [], attendance: [], memorization: [], exams: [], notes: [], activities: [], responses: [] } });
    const { data: enrollments, error: enrollmentError } = await supabase.from("student_enrollments").select("student_id").in("class_id", classIds).is("end_date", null);
    if (enrollmentError) return NextResponse.json({ error: enrollmentError.message }, { status: 500 });
    const studentIds = [...new Set((enrollments || []).map(row => row.student_id))];
    if (!studentIds.length) return NextResponse.json({ target, data: { students: [], classes: [], attendance: [], memorization: [], exams: [], notes: [], activities: [], responses: [] } });
    studentsQuery = studentsQuery.in("id", studentIds);
  }

  const { data: students, error: studentsError } = await studentsQuery.order("first_name");
  if (studentsError) return NextResponse.json({ error: "تعذر قراءة الطلاب: " + studentsError.message }, { status: 500 });
  const studentIds = (students || []).map(s => s.id);
  const activeEnrollments = (students || []).flatMap(s => (s.student_enrollments || []).filter(e => !e.end_date).map(e => ({ student_id: s.id, class_id: e.classes?.id, class_name: e.classes?.name })));
  const classIds = [...new Set(activeEnrollments.map(e => e.class_id).filter(Boolean))];

  async function rows(table, columns, column, ids) {
    if (!ids.length) return [];
    const { data, error } = await supabase.from(table).select(columns).in(column, ids).order("created_at", { ascending: false }).limit(500);
    if (error) throw new Error(error.message);
    return data || [];
  }

  try {
    const [attendance, memorization, notes, exams, activities] = await Promise.all([
      rows("attendance_records", "id,student_id,class_id,attendance_date,status,notes,created_at", "student_id", studentIds),
      rows("memorization_records", "id,student_id,class_id,record_type,surah_number,from_ayah,to_ayah,verbal_rating,notes,record_date,created_at", "student_id", studentIds),
      rows("teacher_notes", "id,student_id,class_id,note,note_date,created_at", "student_id", studentIds),
      rows("exam_results", "id,student_id,exam_id,score,notes,created_at,exams(title,exam_date)", "student_id", studentIds),
      role === "guardian" ? supabase.from("activities").select("id,title,activity_type,activity_date,start_time,end_time,location,details,status,activity_responses(id,student_id,decision,responded_at,signed_at)").eq("status","published").order("activity_date",{ascending:false}).limit(100) : Promise.resolve({data:[],error:null})
    ]);
    if (activities.error) throw new Error(activities.error.message);
    const activityIds = (activities.data || []).map(a => a.id);
    let responses = [];
    if (role === "guardian" && activityIds.length) {
      const { data, error } = await supabase.from("activity_responses").select("id,activity_id,student_id,decision,responded_at,signed_at").eq("guardian_id", targetId).in("activity_id", activityIds);
      if (error) throw new Error(error.message);
      responses = data || [];
    }
    return NextResponse.json({ target, data: {
      students: (students || []).map(({student_enrollments,...student}) => student),
      classes: activeEnrollments,
      attendance, memorization, notes, exams,
      activities: activities.data || [], responses
    }});
  } catch (error) {
    return NextResponse.json({ error: "تعذر تحميل بيانات الحساب: " + error.message }, { status: 500 });
  }
}
