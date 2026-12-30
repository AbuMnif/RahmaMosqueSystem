import { NextResponse } from "next/server";
import { rejectPreviewWrite } from "../../../lib/previewAccess";
import { randomUUID } from "crypto";
import { createSupabaseServer } from "../../../lib/supabaseServer";
import { createSupabaseAdmin } from "../../../lib/supabaseAdmin";
import { fetchAllRows } from "../../../lib/fetchAll";
import { resolvePreviewTarget } from "../../../lib/previewAccess";
import { applyMonthSave } from "../../../lib/attendanceMonthApply";
import { getCalendar, todayISO } from "../../../lib/dates";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function getContext() {
  const sb = await createSupabaseServer();
  const { data: { user }, error } = await sb.auth.getUser();
  if (error || !user) return { error: "انتهت جلسة الدخول. اتصل بالإنترنت وسجّل الدخول مجددًا.", status: 401 };
  const admin = createSupabaseAdmin();
  const { data: profile, error: pe } = await admin.from("profiles").select("id,username,full_name,role,is_active").eq("id", user.id).maybeSingle();
  if (pe || !profile?.is_active) return { error: "الحساب غير نشط أو لا يملك صلاحية الوصول.", status: 403 };
  return { admin, sb, profile };
}
async function getScope(admin, profile) {
  if (["admin", "supervisor", "platform_supervisor"].includes(profile.role)) return { classIds: null, studentIds: null };
  if (profile.role === "teacher") {
    const { data, error } = await admin.from("class_teachers").select("class_id").eq("teacher_id", profile.id);
    if (error) throw error;
    const classIds = [...new Set((data || []).map(x => x.class_id))];
    const enrollments = classIds.length ? await admin.from("student_enrollments").select("student_id").in("class_id", classIds) : { data: [], error: null };
    if (enrollments.error) throw enrollments.error;
    return { classIds, studentIds: [...new Set((enrollments.data || []).map(x => x.student_id))] };
  }
  if (profile.role === "guardian") {
    const { data, error } = await admin.from("students").select("id").eq("guardian_id", profile.id).eq("is_active", true);
    if (error) throw error;
    const studentIds = (data || []).map(x => x.id);
    const enrolled = studentIds.length ? await admin.from("student_enrollments").select("class_id").in("student_id", studentIds).is("end_date", null) : { data: [], error: null };
    if (enrolled.error) throw enrolled.error;
    return { classIds: [...new Set((enrolled.data || []).map(x => x.class_id))], studentIds };
  }
  return { classIds: [], studentIds: [] };
}
const safeIds = ids => ids?.length ? ids : ["00000000-0000-0000-0000-000000000000"];

const attendanceValues = {
  "حاضر": "present", "غائب": "absent", "متأخر": "late", "مستأذن": "excused",
  present: "present", absent: "absent", late: "late", excused: "excused",
};
const recordTypeValues = {
  "حفظ": "new_memorization", "مراجعة": "revision",
  new_memorization: "new_memorization", revision: "revision",
};
const ratingValues = {
  "متقن": "excellent", "جيد جدًا": "very_good", "جيد": "good",
  "مقبول": "acceptable", "يحتاج إلى مراجعة": "needs_improvement",
  excellent: "excellent", very_good: "very_good", good: "good",
  acceptable: "acceptable", needs_improvement: "needs_improvement",
};
const weekDayValues = {
  "السبت": "saturday", "الأحد": "sunday", "الإثنين": "monday",
  "الثلاثاء": "tuesday", "الأربعاء": "wednesday", "الخميس": "thursday",
  "الجمعة": "friday",
  saturday:"saturday", sunday:"sunday", monday:"monday", tuesday:"tuesday",
  wednesday:"wednesday", thursday:"thursday", friday:"friday",
};

export async function GET(request) {
  try {
    const ctx = await getContext();
    if (ctx.error) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
    const { admin, sb, profile: actor } = ctx;
    // معاينة حساب معلم/ولي أمر (قراءة فقط): النطاق يُحسب لحساب الهدف، بينما تبقى الجلسة جلسة المدير.
    const previewTarget = await resolvePreviewTarget(admin, actor, request);
    if (previewTarget?.error) return NextResponse.json({ error: previewTarget.error }, { status: previewTarget.status });
    const profile = previewTarget?.profile || actor;
    const scope = await getScope(admin, profile);
    const [classRows, studentRows] = await Promise.all([
      fetchAllRows(() => admin.from("classes").select("id,name,is_active").eq("is_active", true).order("name").order("id"), null),
      fetchAllRows(() => admin.from("students").select("id,first_name,middle_name,last_name,birth_date,guardian_id,is_active").eq("is_active", true).order("first_name").order("id"), null),
    ]);
    const cr = { data: scope.classIds ? classRows.filter(x => scope.classIds.includes(x.id)) : classRows };
    const sr = { data: scope.studentIds ? studentRows.filter(x => scope.studentIds.includes(x.id)) : studentRows };
    const classIds = cr.data.map(x => x.id), studentIds = sr.data.map(x => x.id);
    const studentNameById = new Map(studentRows.map(student => [student.id, [student.first_name,student.middle_name,student.last_name].filter(Boolean).join(" ")]));
    const currentCalendar=getCalendar();
    const currentHijri=currentCalendar.fromISO(todayISO());
    const currentMonthDays=currentHijri?currentCalendar.grid(currentHijri.year,currentHijri.month).days:[];
    const currentMonthStart=currentMonthDays[0]?.iso||todayISO();
    const currentMonthEnd=currentMonthDays.at(-1)?.iso||todayISO();
    const currentMonthLabel=currentHijri?currentCalendar.months[currentHijri.month-1]+" "+currentHijri.year+" "+currentCalendar.suffix:"الشهر الحالي";
    const [a,m,e,n,en,as,dailyEvaluations] = await Promise.all([
      fetchAllRows(chunk => admin.from("attendance_records").select("*").in("student_id", chunk).order("attendance_date", { ascending:false }).order("id"), safeIds(studentIds), { sortKey:"attendance_date" }),
      fetchAllRows(chunk => admin.from("memorization_records").select("*").in("student_id", chunk).order("record_date", { ascending:false }).order("id"), safeIds(studentIds), { sortKey:"record_date" }),
      fetchAllRows(chunk => admin.from("exams").select("*").in("class_id", chunk).order("exam_date", { ascending:false }).order("id"), safeIds(classIds), { sortKey:"exam_date" }),
      fetchAllRows(chunk => admin.from("teacher_notes").select("*").in("student_id", chunk).order("note_date", { ascending:false }).order("id"), safeIds(studentIds), { sortKey:"note_date" }),
      fetchAllRows(chunk => admin.from("student_enrollments").select("*").in("student_id", chunk).order("id"), safeIds(studentIds)),
      fetchAllRows(chunk => admin.from("class_teachers").select("class_id,teacher_id,teaching_days").in("class_id", chunk).order("id"), safeIds(classIds)),
      profile.role === "guardian" ? fetchAllRows(chunk => admin.from("daily_student_evaluations").select("*").in("class_id", chunk).gte("evaluation_date", currentMonthStart).lte("evaluation_date", currentMonthEnd).order("evaluation_date", { ascending:false }).order("id"), safeIds(classIds), { sortKey:"evaluation_date" }) : fetchAllRows(chunk => admin.from("daily_student_evaluations").select("*").in("class_id", chunk).in("student_id", safeIds(studentIds)).order("evaluation_date", { ascending:false }).order("id"), safeIds(classIds), { sortKey:"evaluation_date" }),
    ]);
    let guardianEvaluationCards=[];
    if(profile.role==="guardian"&&studentIds.length&&classIds.length){
      const allMonthEnrollments=await fetchAllRows(()=>admin.from("student_enrollments").select("student_id,class_id,start_date,end_date").in("class_id",safeIds(classIds)).lte("start_date",currentMonthEnd).or(`end_date.is.null,end_date.gte.${currentMonthStart}`).order("id"),null);
      const criteria=[
        {key:"punctuality",score:"punctuality_score",excused:"punctuality_excused"},
        {key:"behavior",score:"behavior_score",excused:"behavior_excused"},
        {key:"memorization",score:"memorization_score",excused:"memorization_excused"},
        {key:"appearance",score:"appearance_score",excused:"appearance_excused"},
        {key:"prayer",score:"prayer_score",excused:"prayer_excused"},
      ];
      const summaries=[];
      for(const classId of classIds){
        const classRecords=dailyEvaluations.filter(row=>row.class_id===classId);
        const dates=[...new Set(classRecords.map(row=>row.evaluation_date))].sort();
        const enrollments=allMonthEnrollments.filter(row=>row.class_id===classId&&row.start_date<=currentMonthEnd&&(!row.end_date||row.end_date>=currentMonthStart));
        const enrolledStudentIds=[...new Set(enrollments.map(row=>row.student_id))];
        const rows=enrolledStudentIds.map(studentId=>{
          const relevantDates=dates.filter(date=>enrollments.some(enrollment=>enrollment.student_id===studentId&&enrollment.start_date<=date&&(!enrollment.end_date||enrollment.end_date>=date)));
          const studentRecords=classRecords.filter(row=>row.student_id===studentId&&relevantDates.includes(row.evaluation_date));
          const byDate=new Map(studentRecords.map(row=>[row.evaluation_date,row]));
          let expected=0,covered=0,scored=0;
          const stats=Object.fromEntries(criteria.map(item=>[item.key,{earned:0,count:0}]));
          for(const date of relevantDates){
            const sameDay=classRecords.find(row=>row.evaluation_date===date);
            const prayerApplies=sameDay?.prayer_applicable!==false;
            const record=byDate.get(date);
            for(const item of criteria){
              if(item.key==="prayer"&&!prayerApplies)continue;
              expected++;
              if(!record)continue;
              const score=record[item.score],excused=record[item.excused];
              if(score!==null&&score!==undefined){covered++;scored++;stats[item.key].earned+=Number(score);stats[item.key].count++;}
              else if(excused)covered++;
            }
          }
          const coverage=expected?Math.round(covered/expected*1000)/10:0;
          const grades=criteria.map(item=>stats[item.key].count?stats[item.key].earned/(stats[item.key].count*2)*100:null).filter(value=>value!==null);
          const grade=grades.length?Math.round(grades.reduce((sum,value)=>sum+value,0)/grades.length*10)/10:0;
          return {student_id:studentId,expected,scored,coverage,grade,
            memorization:stats.memorization.count?stats.memorization.earned/stats.memorization.count:-1,
            punctuality:stats.punctuality.count?stats.punctuality.earned/stats.punctuality.count:-1};
        });
        const ranked=rows.filter(row=>row.expected>0&&row.scored>0&&row.coverage>=80)
          .sort((a,b)=>b.grade-a.grade||b.memorization-a.memorization||b.punctuality-a.punctuality||
            (studentNameById.get(a.student_id)||"").localeCompare(studentNameById.get(b.student_id)||"","ar"))
          .map((row,index,array)=>({...row,rank:index>0&&row.grade===array[index-1].grade&&row.memorization===array[index-1].memorization&&row.punctuality===array[index-1].punctuality?array[index-1].rank:index+1}));
        for(const row of rows.filter(item=>studentIds.includes(item.student_id))){
          const placed=ranked.find(item=>item.student_id===row.student_id);
          summaries.push({student_id:row.student_id,name:studentNameById.get(row.student_id)||"—",grade:row.grade,coverage:row.coverage,rank:placed?.rank??null,isTopThree:Boolean(placed&&placed.rank<=3),eligible:Boolean(placed)});
        }
      }
      const byStudent=new Map();
      for(const item of summaries){const old=byStudent.get(item.student_id);if(!old||item.eligible&&!old.eligible)byStudent.set(item.student_id,item);}
      guardianEvaluationCards=[...byStudent.values()];
    }
    const examIds = e.map(x => x.id);
    const rr = profile.role==="guardian" ? [] : await fetchAllRows(chunk => admin.from("exam_results").select("*").in("exam_id", chunk).order("id"), safeIds(examIds));
    const teacherIds = [...new Set(as.map(x => x.teacher_id))];
    const tr = teacherIds.length ? await fetchAllRows(chunk => admin.from("profiles").select("id,full_name").in("id", chunk).order("id"), teacherIds) : [];
    // Audit details contain before/after record data and are not exposed to guardians.
    let audit = [];
    let changers = [];
    if (profile.role !== "guardian") {
      const recordIds = [...a, ...m, ...e, ...n, ...rr].map(x=>x.id);
      audit = recordIds.length ? await fetchAllRows(chunk => admin.from("record_audit_logs").select("id,record_table,record_id,action,changed_by,old_data,new_data,created_at").in("record_id", chunk).order("created_at",{ascending:false}).order("id"), recordIds, {sortKey:"created_at",limit:3000}) : [];
      const changerIds=[...new Set(audit.map(x=>x.changed_by).filter(Boolean))];
      changers=changerIds.length?await fetchAllRows(chunk => admin.from("profiles").select("id,full_name").in("id",chunk).order("id"),changerIds):[];
    }
    return NextResponse.json({ success:true, data:{ profile, readOnly:Boolean(previewTarget)||["platform_supervisor","guardian"].includes(profile.role), classes:profile.role==="guardian"?[]:cr.data||[], students:sr.data||[], attendance:profile.role==="guardian"?[]:a||[], memorization:profile.role==="guardian"?[]:m||[], exams:profile.role==="guardian"?[]:e||[], notes:profile.role==="guardian"?[]:n||[], enrollments:profile.role==="guardian"?[]:en||[], assignments:profile.role==="guardian"?[]:as||[], examResults:rr||[], dailyEvaluations:profile.role==="guardian"?[]:(dailyEvaluations||[]).map(x=>({...x,student_name:studentNameById.get(x.student_id)||"—"})), guardianEvaluationCards, guardianEvaluationMonth:profile.role==="guardian"?currentMonthLabel:null, guardianEvaluationMonthStart:profile.role==="guardian"?currentMonthStart:null, auditLogs:(audit||[]).map(x=>({...x,changed_by_name:changers?.find(p=>p.id===x.changed_by)?.full_name||"النظام"})), fetchedAt:new Date().toISOString() } });
  } catch (e) { console.error("Educational records GET", e); return NextResponse.json({ error:"تعذر تحميل بيانات السجل التعليمي." }, { status:500 }); }
}
export async function POST(request) {
  { const previewBlocked = rejectPreviewWrite(request); if (previewBlocked) return previewBlocked; }
  try {
    const ctx = await getContext();
    if (ctx.error) return NextResponse.json({ error:ctx.error }, { status:ctx.status });
    const { admin, sb, profile } = ctx;
    if (!["admin","supervisor","teacher"].includes(profile.role)) return NextResponse.json({ error:"ليس لديك صلاحية إضافة السجلات." }, { status:403 });
    const { operation, payload={} } = await request.json();

    if (operation === "teacher_attendance") {
      if(!["admin","supervisor"].includes(profile.role)) return NextResponse.json({error:"تسجيل حضور المعلمين متاح للإدارة والمشرف فقط."},{status:403});
      const teacherId=String(payload.teacher_id||"");
      const date=String(payload.attendance_date||"");
      const status=attendanceValues[payload.status];
      if(!teacherId||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!["present","absent"].includes(status)) return NextResponse.json({error:"تحقق من بيانات حضور المعلم."},{status:400});
      const teacher=await admin.from("profiles").select("id").eq("id",teacherId).eq("role","teacher").eq("is_active",true).maybeSingle();
      if(teacher.error||!teacher.data)return NextResponse.json({error:"حساب المعلم غير موجود أو غير نشط."},{status:404});
      const clientId=payload.client_operation_id||randomUUID();
      const duplicate=await admin.from("teacher_attendance").select("id").eq("client_operation_id",clientId).maybeSingle();
      if(duplicate.data)return NextResponse.json({success:true,duplicate:true,id:duplicate.data.id});
      const existing=await admin.from("teacher_attendance").select("id").eq("teacher_id",teacherId).eq("attendance_date",date).maybeSingle();
      if(existing.error)throw existing.error;
      if(existing.data)return NextResponse.json({error:"يوجد تحضير محفوظ لهذا المعلم في التاريخ المحدد. لم يتم استبداله."},{status:409});
      const saved=await admin.from("teacher_attendance").insert({client_operation_id:clientId,teacher_id:teacherId,attendance_date:date,status,notes:String(payload.notes||"").trim()||null,created_by:profile.id}).select("id").single();
      if(saved.error){if(saved.error.code==="23505")return NextResponse.json({error:"يوجد تحضير سابق لهذا المعلم في التاريخ المحدد."},{status:409});throw saved.error;}
      return NextResponse.json({success:true,id:saved.data.id});
    }
    if (operation === "attendance_month_save") {
      const classId=String(payload.class_id||"");
      if(profile.role==="teacher"){
        const assigned=await admin.from("class_teachers").select("id").eq("class_id",classId).eq("teacher_id",profile.id).maybeSingle();
        if(assigned.error)throw assigned.error;
        if(!assigned.data)return NextResponse.json({error:"هذه الحلقة غير مسندة إلى حسابك."},{status:403});
      }
      const db={
        async ledgerGet(id){const r=await admin.from("attendance_sync_operations").select("result,actor_id").eq("client_operation_id",id).maybeSingle();if(r.error){if(r.error.code==="42P01"||r.error.code==="PGRST205")throw {code:"LEDGER_MISSING"};throw r.error;}return r.data;},
        async ledgerPut(id,actorId,cls,result){const r=await admin.from("attendance_sync_operations").insert({client_operation_id:id,actor_id:actorId,class_id:cls,result});if(r.error&&r.error.code!=="23505")console.error("attendance_sync_operations insert failed",r.error);},
        loadEnrollments:(cls)=>fetchAllRows(()=>admin.from("student_enrollments").select("student_id,start_date,end_date").eq("class_id",cls).order("id"),null),
        loadExisting:(cls,minDate,maxDate)=>fetchAllRows(()=>admin.from("attendance_records").select("id,student_id,attendance_date,status").eq("class_id",cls).gte("attendance_date",minDate).lte("attendance_date",maxDate).order("id"),null),
        // استخدم جلسة المستخدم المصادق عليه في عمليات السجلات التعليمية حتى ترى
        // دوال الحماية auth.uid() الصحيح؛ لا تستخدم service-role في كتابة هذه الجداول.
        async insertRows(rows){const r=await sb.from("attendance_records").insert(rows);return r.error||null;},
        async updateStatus(ids,status,actorId){const r=await sb.from("attendance_records").update({status,created_by:actorId}).in("id",ids);if(r.error)throw r.error;},
        async deleteRows(ids){const r=await sb.from("attendance_records").delete().in("id",ids);if(r.error)throw r.error;},
      };
      const outcome=await applyMonthSave({db,actorId:profile.id,payload,newId:randomUUID});
      return NextResponse.json(outcome.body,{status:outcome.status});
    }

    if (operation === "attendance_batch") {
      const classId = String(payload.class_id || "");
      const attendanceDate = String(payload.attendance_date || "");
      const rows = Array.isArray(payload.rows) ? payload.rows : [];
      if (!classId || !/^\d{4}-\d{2}-\d{2}$/.test(attendanceDate) || !rows.length || rows.length > 500) {
        return NextResponse.json({ error: "تحقق من بيانات كشف التحضير." }, { status: 400 });
      }
      if (profile.role === "teacher") {
        const assigned = await admin.from("class_teachers").select("id").eq("class_id", classId).eq("teacher_id", profile.id).maybeSingle();
        if (assigned.error || !assigned.data) return NextResponse.json({ error: "هذه الحلقة غير مسندة إلى حسابك." }, { status: 403 });
      }
      const enrollmentResult = await admin.from("student_enrollments").select("student_id").eq("class_id", classId).lte("start_date", attendanceDate).or(`end_date.is.null,end_date.gte.${attendanceDate}`);
      if (enrollmentResult.error) throw enrollmentResult.error;
      const enrolledIds = new Set((enrollmentResult.data || []).map(x => x.student_id));
      const operationIds = rows.map(item => item.client_operation_id).filter(Boolean);
      const alreadySaved = operationIds.length
        ? await admin.from("attendance_records").select("client_operation_id").in("client_operation_id", operationIds)
        : { data: [], error: null };
      if (alreadySaved.error) throw alreadySaved.error;
      const savedOperationIds = new Set((alreadySaved.data || []).map(item => item.client_operation_id));
      const normalized = [];
      for (const item of rows) {
        const studentId = String(item.student_id || "");
        if (!enrolledIds.has(studentId)) {
          return NextResponse.json({ error: "يوجد طالب غير مسجل في الحلقة بالتاريخ المحدد." }, { status: 403 });
        }
        if (item.client_operation_id && savedOperationIds.has(item.client_operation_id)) continue;
        const status = item.present === true ? "present" : "absent";
        normalized.push({
          id: randomUUID(),
          client_operation_id: item.client_operation_id || randomUUID(),
          student_id: studentId,
          class_id: classId,
          created_by: profile.id,
          attendance_date: attendanceDate,
          status,
          notes: item.notes || null,
        });
      }
      if (!normalized.length) {
        return NextResponse.json({ success: true, duplicate: true, saved: [], count: 0 });
      }
      // Never overwrite a previously recorded attendance entry. Existing entries
      // must be reviewed/changed through the approved correction workflow.
      const existing = await admin.from("attendance_records")
        .select("id,student_id,client_operation_id")
        .eq("class_id", classId)
        .eq("attendance_date", attendanceDate)
        .in("student_id", safeIds(normalized.map(x => x.student_id)));
      if (existing.error) throw existing.error;
      const conflicts = (existing.data || []).filter(row => !normalized.some(item =>
        item.student_id === row.student_id && item.client_operation_id === row.client_operation_id
      ));
      if (conflicts.length) {
        return NextResponse.json({
          error: "يوجد تحضير محفوظ مسبقًا لبعض الطلاب في هذا اليوم. لم يتم استبدال أي سجل؛ راجع السجلات أو أرسل طلب تعديل.",
          conflict: true,
          conflictStudentIds: conflicts.map(x => x.student_id),
        }, { status: 409 });
      }
      const saved = await sb.from("attendance_records").insert(normalized)
        .select("id,student_id,status,attendance_date,class_id,client_operation_id");
      if (saved.error) {
        if (saved.error.code === "23505") {
          return NextResponse.json({ error: "حدث تعارض أثناء حفظ التحضير؛ لم يتم استبدال السجلات الموجودة.", conflict: true }, { status: 409 });
        }
        throw saved.error;
      }
      return NextResponse.json({ success: true, saved: saved.data || [], count: (saved.data || []).length });
    }

    const tables = { attendance:"attendance_records", memorization:"memorization_records", note:"teacher_notes", exam:"exams", exam_result:"exam_results" };
    const table = tables[operation]; if (!table) return NextResponse.json({ error:"نوع العملية غير مدعوم." }, { status:400 });
    const clientId = payload.client_operation_id || randomUUID();
    const dup = await admin.from(table).select("id").eq("client_operation_id", clientId).maybeSingle();
    if (dup.data) return NextResponse.json({ success:true, duplicate:true, id:dup.data.id });
    const { class_id:classId, student_id:studentId } = payload;
    if (!classId) return NextResponse.json({ error:"الحلقة مطلوبة." }, { status:400 });
    if (profile.role === "teacher") {
      const assignment = await admin.from("class_teachers").select("id").eq("class_id",classId).eq("teacher_id",profile.id).maybeSingle();
      if (assignment.error || !assignment.data) return NextResponse.json({ error:"هذه الحلقة غير مسندة إلى حسابك." }, { status:403 });
    }
    if (studentId && operation !== "exam_result") {
      const activityDate = operation === "attendance" ? payload.attendance_date : operation === "memorization" ? payload.record_date : payload.note_date;
      if (!activityDate) return NextResponse.json({ error:"تاريخ السجل مطلوب." }, { status:400 });
      const enrolled = await admin.from("student_enrollments").select("id").eq("class_id",classId).eq("student_id",studentId).lte("start_date",activityDate).or(`end_date.is.null,end_date.gte.${activityDate}`).maybeSingle();
      if (enrolled.error || !enrolled.data) return NextResponse.json({ error:"الطالب غير مسجل في هذه الحلقة في التاريخ المحدد." }, { status:403 });
    }
    let row;
    if (operation === "attendance") {
      const status = attendanceValues[payload.status];
      if (!studentId || !classId || !payload.attendance_date || !status) return NextResponse.json({ error:"تحقق من بيانات الحضور." }, { status:400 });
      row={client_operation_id:clientId,student_id:studentId,class_id:classId,created_by:profile.id,attendance_date:payload.attendance_date,status,notes:payload.notes||null};
    } else if (operation === "memorization") {
      const sn=Number(payload.surah_number), fa=Number(payload.from_ayah), ta=Number(payload.to_ayah);
      const recordType = recordTypeValues[payload.record_type];
      const verbalRating = ratingValues[payload.verbal_rating];
      if (!studentId||!classId||!payload.record_date||!recordType||!verbalRating||!Number.isInteger(sn)||sn<1||sn>114||!Number.isInteger(fa)||fa<1||!Number.isInteger(ta)||ta<fa) return NextResponse.json({error:"تحقق من بيانات الحفظ والمراجعة."},{status:400});
      row={client_operation_id:clientId,student_id:studentId,class_id:classId,created_by:profile.id,record_type:recordType,surah_number:sn,from_ayah:fa,to_ayah:ta,verbal_rating:verbalRating,notes:payload.notes||null,record_date:payload.record_date};
    } else if (operation === "note") {
      if(!studentId||!classId||!payload.note?.trim()||!payload.note_date) return NextResponse.json({error:"اكتب الملاحظة وحدد تاريخها."},{status:400});
      row={client_operation_id:clientId,student_id:studentId,class_id:classId,created_by:profile.id,note:payload.note.trim(),note_date:payload.note_date};
    } else if (operation === "exam") {
      if(!classId||!payload.title?.trim()||!payload.exam_date) return NextResponse.json({error:"عنوان الاختبار وتاريخه والحلقة مطلوبة."},{status:400});
      row={client_operation_id:clientId,class_id:classId,created_by:profile.id,title:payload.title.trim(),description:payload.description||null,exam_date:payload.exam_date};
    } else {
      if(!payload.exam_id||!studentId||!Number.isFinite(Number(payload.score))||Number(payload.score)<0||Number(payload.score)>100) return NextResponse.json({error:"تحقق من نتيجة الاختبار."},{status:400});
      const er=await admin.from("exams").select("id,class_id,exam_date").eq("id",payload.exam_id).maybeSingle();
      if(er.error||!er.data) return NextResponse.json({error:"الاختبار غير موجود."},{status:404});
      if(profile.role==="teacher"){
        const ar=await admin.from("class_teachers").select("id").eq("class_id",er.data.class_id).eq("teacher_id",profile.id).maybeSingle();
        if(ar.error||!ar.data)return NextResponse.json({error:"لا تملك صلاحية هذا الاختبار."},{status:403});
        const enrollment=await admin.from("student_enrollments").select("id").eq("class_id",er.data.class_id).eq("student_id",studentId).lte("start_date",er.data.exam_date).or(`end_date.is.null,end_date.gte.${er.data.exam_date}`).maybeSingle();
        if(enrollment.error||!enrollment.data)return NextResponse.json({error:"الطالب غير مسجل في حلقة الاختبار."},{status:403});
      }
      row={client_operation_id:clientId,exam_id:payload.exam_id,student_id:studentId,created_by:profile.id,score:Number(payload.score),notes:payload.notes||null};
    }
    const saved=await sb.from(table).insert(row).select("*").single();
    if(saved.error){
      if(saved.error.code==="23505"){
        const sameOperation=await admin.from(table).select("id").eq("client_operation_id",clientId).maybeSingle();
        if(sameOperation.data)return NextResponse.json({success:true,duplicate:true,id:sameOperation.data.id});
        return NextResponse.json({error:"يوجد سجل سابق يتعارض مع هذه العملية. لم يتم استبداله؛ راجع السجل أو أرسل طلب تعديل.",conflict:true},{status:409});
      }
      throw saved.error;
    }
    return NextResponse.json({success:true,row:saved.data});
  } catch(e){console.error("Educational records POST",e);return NextResponse.json({error:"تعذر حفظ السجل. تحقق من البيانات والاتصال."},{status:500});}
}
