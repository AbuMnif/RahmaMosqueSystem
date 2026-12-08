"use client";
import { useMemo, useState } from "react";
import AppHeader from "../../components/AppHeader";
import "./page.css";

const roleLabels = { teacher: "المعلم", guardian: "ولي الأمر" };
const fullName = s => [s.first_name,s.middle_name,s.last_name].filter(Boolean).join(" ") || "بدون اسم";
const date = value => value ? new Date(value + (String(value).length===10 ? "T00:00:00":"")).toLocaleDateString("ar") : "—";
const status = {present:"حاضر",absent:"غائب",late:"متأخر",excused:"مستأذن",new_memorization:"حفظ جديد",revision:"مراجعة",excellent:"ممتاز",very_good:"جيد جدًا",good:"جيد",acceptable:"مقبول",needs_improvement:"يحتاج متابعة",accepted:"موافق",declined:"غير موافق"};

function DataTable({ title, rows, columns, empty }) {
  return <section className="awn-real-panel"><div className="awn-real-panel-head"><h2>{title}</h2><span>{rows.length.toLocaleString("ar")} سجل</span></div>
    {rows.length ? <div className="awn-real-table-scroll"><table><thead><tr>{columns.map(c=><th key={c.label}>{c.label}</th>)}</tr></thead><tbody>{rows.map((row,i)=><tr key={row.id || i}>{columns.map(c=><td key={c.label}>{c.render(row) ?? "—"}</td>)}</tr>)}</tbody></table></div> : <div className="awn-real-empty">{empty || "لا توجد سجلات فعلية لهذا الحساب."}</div>}
  </section>;
}

export default function PreviewClient({profile,accounts}) {
  const [role,setRole]=useState("guardian");
  const [account,setAccount]=useState("");
  const [payload,setPayload]=useState(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [tab,setTab]=useState("students");
  const candidates=useMemo(()=>accounts.filter(a=>a.role===role),[accounts,role]);
  const selected=payload?.target;
  const data=payload?.data;
  async function load(e) {
    e.preventDefault(); if(!account) return;
    setLoading(true);setError("");setPayload(null);
    try {
      const response=await fetch(`/api/role-preview?role=${role}&account=${encodeURIComponent(account)}`,{cache:"no-store"});
      const result=await response.json();
      if(!response.ok) throw new Error(result.error || "تعذر تحميل البيانات.");
      setPayload(result);setTab("students");
    } catch(err){setError(err.message || "حدث خطأ غير متوقع.");}
    finally{setLoading(false);}
  }
  const tabs = role==="guardian" ? [["students","الأبناء"],["attendance","الحضور"],["memorization","الحفظ والمراجعة"],["notes","ملاحظات المعلمين"],["activities","الأنشطة والموافقات"]] : [["students","الطلاب"],["classes","الحلقات"],["attendance","الحضور"],["memorization","الحفظ والمراجعة"],["exams","الاختبارات"],["notes","الملاحظات"]];
  const currentStudents=data?.students||[];
  const studentName=id=>fullName(currentStudents.find(s=>s.id===id)||{});
  const classes=data?.classes||[];
  const className=id=>classes.find(c=>c.class_id===id)?.class_name||"—";
  return <main className="awn-preview" dir="rtl">
    <AppHeader profile={profile}/>
    <div className="awn-preview-banner"><div><strong>معاينة بيانات الحسابات الحقيقية</strong><span>قراءة فقط — لا يتم تعديل أو حفظ أي بيانات في حساب الشخص المعروض.</span></div><a href="/dashboard">العودة إلى حسابي</a></div>
    <div className="awn-preview-content">
      <section className="awn-preview-hero"><span>معاينة آمنة بصلاحيات الحساب</span><h1>استعراض واجهة المعلم أو ولي الأمر</h1><p>اختر حسابًا نشطًا لعرض بياناته الفعلية المسجلة في منظومة عَون.</p>
        <form className="awn-real-select" onSubmit={load}>
          <label>نوع الحساب<select value={role} onChange={e=>{setRole(e.target.value);setAccount("");setPayload(null);setError("");}}><option value="guardian">ولي الأمر</option><option value="teacher">المعلم</option></select></label>
          <label>الحساب<select value={account} onChange={e=>setAccount(e.target.value)} required><option value="">اختر الحساب</option>{candidates.map(a=><option key={a.id} value={a.id}>{a.full_name} — {a.username}</option>)}</select></label>
          <button type="submit" disabled={!account||loading}>{loading?"جارٍ تحميل البيانات…":"عرض الحساب الحقيقي"}</button>
        </form>
        {!candidates.length&&<p className="awn-real-hint">لا توجد حسابات نشطة من هذا النوع ضمن الحسابات المتاحة.</p>}
      </section>
      {error&&<div className="awn-real-error" role="alert">{error}</div>}
      {loading&&<div className="awn-real-loading">جارٍ جلب بيانات الحساب من قاعدة البيانات…</div>}
      {selected&&data&&<>
        <section className="awn-real-account"><div><small>الحساب المعروض</small><h2>{selected.full_name}</h2><p>{roleLabels[selected.role]} · اسم المستخدم: {selected.username}</p></div><span>وضع القراءة فقط</span></section>
        <nav className="awn-real-tabs" aria-label="أقسام بيانات الحساب">{tabs.map(([key,label])=><button key={key} className={tab===key?"active":""} onClick={()=>setTab(key)}>{label}</button>)}</nav>
        {tab==="students"&&<DataTable title={role==="guardian"?"أبنائي":"طلاب الحلقات المسندة"} rows={currentStudents} empty="لا يوجد طلاب مرتبطون بهذا الحساب." columns={[{label:"اسم الطالب",render:s=>fullName(s)},{label:"الحلقة",render:s=>classes.filter(c=>c.student_id===s.id).map(c=>c.class_name).join("، ")||"—"},{label:"تاريخ الميلاد",render:s=>date(s.birth_date)},{label:"الحالة",render:s=>s.is_active?"نشط":"غير نشط"}]}/>}
        {tab==="classes"&&<DataTable title="الحلقات المسندة للمعلم" rows={classes} columns={[{label:"الحلقة",render:r=>r.class_name},{label:"الطالب المرتبط",render:r=>studentName(r.student_id)}]}/>}
        {tab==="attendance"&&<DataTable title="سجل الحضور الفعلي" rows={data.attendance} columns={[{label:"الطالب",render:r=>studentName(r.student_id)},{label:"التاريخ",render:r=>date(r.attendance_date)},{label:"الحالة",render:r=>status[r.status]||r.status},{label:"ملاحظات",render:r=>r.notes}]}/>}
        {tab==="memorization"&&<DataTable title="الحفظ والمراجعة" rows={data.memorization} columns={[{label:"الطالب",render:r=>studentName(r.student_id)},{label:"النوع",render:r=>status[r.record_type]||r.record_type},{label:"السورة",render:r=>r.surah_number},{label:"من آية",render:r=>r.from_ayah},{label:"إلى آية",render:r=>r.to_ayah},{label:"التقييم",render:r=>status[r.verbal_rating]||r.verbal_rating},{label:"التاريخ",render:r=>date(r.record_date)}]}/>}
        {tab==="notes"&&<DataTable title="ملاحظات المعلمين" rows={data.notes} columns={[{label:"الطالب",render:r=>studentName(r.student_id)},{label:"الملاحظة",render:r=>r.note},{label:"التاريخ",render:r=>date(r.note_date)}]}/>}
        {tab==="exams"&&<DataTable title="نتائج الاختبارات" rows={data.exams} columns={[{label:"الطالب",render:r=>studentName(r.student_id)},{label:"الاختبار",render:r=>r.exams?.title},{label:"الدرجة",render:r=>r.score},{label:"التاريخ",render:r=>date(r.exams?.exam_date)},{label:"ملاحظات",render:r=>r.notes}]}/>}
        {tab==="activities"&&<DataTable title="الأنشطة والموافقات" rows={data.activities} columns={[{label:"النشاط",render:r=>r.title},{label:"النوع",render:r=>r.activity_type},{label:"التاريخ",render:r=>date(r.activity_date)},{label:"الموقع",render:r=>r.location},{label:"حالة الموافقة",render:r=>(data.responses.find(x=>x.activity_id===r.id)?.decision && status[data.responses.find(x=>x.activity_id===r.id).decision])||"بانتظار الرد"}]}/>}
      </>}
      <p className="awn-preview-note">المعروض مستخرج مباشرة من قاعدة بيانات المنظومة. هذه شاشة استعراض مستقلة للقراءة فقط، ولا تنشئ جلسة دخول بديلة ولا تنفذ أي عملية كتابة.</p>
      <footer className="dashboard-footer"><strong>منظومة عَون</strong><span>رقم الإصدار : 1.25</span><span>تم التطوير والبرمجة بواسطة محمد حلمي العريفي</span><span>صُنع في مسجد التراحم ، مدينة الشعب</span></footer>
    </div>
  </main>;
}
