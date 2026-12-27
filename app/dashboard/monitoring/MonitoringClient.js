"use client";
import {useCallback,useEffect,useMemo,useState} from "react";
const labels={students:"الطلاب",student_enrollments:"تسجيلات الطلاب",attendance_records:"الحضور",memorization_records:"الحفظ والمراجعة",exams:"الاختبارات",exam_results:"نتائج الاختبارات",teacher_notes:"ملاحظات المعلمين",teacher_attendance:"تحضير المعلمين",activities:"الأنشطة",activity_responses:"موافقات الأنشطة"};
const actions={insert:"إضافة",update:"تعديل",delete:"حذف"};
const dt=v=>v?new Date(v).toLocaleString("ar-YE",{dateStyle:"medium",timeStyle:"short"}):"—";
const who=x=>x?.profiles?.full_name||x?.profiles?.username||"مستخدم غير معروف";
export default function MonitoringClient(){
 const [data,setData]=useState(null),[days,setDays]=useState("30"),[query,setQuery]=useState(""),[tab,setTab]=useState("online"),[status,setStatus]=useState("loading"),[error,setError]=useState("");
 const load=useCallback(async quiet=>{if(!navigator.onLine){setData(null);setStatus("offline");setError("مركز المراقبة يحتاج إلى اتصال بالإنترنت.");return;}if(!quiet)setStatus("loading");try{const r=await fetch("/api/monitoring?days="+days,{cache:"no-store"}),j=await r.json();if(!r.ok||!j.success)throw Error(j.error||"تعذر تحميل البيانات.");setData(j);setError("");setStatus("ready");}catch(e){setError(e.message);setStatus("error");}},[days]);
 useEffect(()=>{load();const t=setInterval(()=>load(true),20000),online=()=>load();window.addEventListener("online",online);window.addEventListener("offline",online);return()=>{clearInterval(t);window.removeEventListener("online",online);window.removeEventListener("offline",online);};},[load]);
 const q=query.trim().toLocaleLowerCase();
 const sessions=useMemo(()=>(data?.sessions||[]).filter(x=>!q||[who(x),x.profiles?.username,x.profiles?.role,x.user_agent].join(" ").toLocaleLowerCase().includes(q)),[data,q]);
 const events=useMemo(()=>(data?.events||[]).filter(x=>!q||[who(x),x.profiles?.username,x.page_path,x.event_type].join(" ").toLocaleLowerCase().includes(q)),[data,q]);
 const activity=useMemo(()=>(data?.activity||[]).filter(x=>!q||[who(x),x.profiles?.username,labels[x.table_name]||x.table_name,actions[x.action]].join(" ").toLocaleLowerCase().includes(q)),[data,q]);
 const online=sessions.filter(x=>!x.ended_at&&Date.now()-Date.parse(x.last_seen_at)<=90000);
 return <section className="awn-monitoring">
  <div className="awn-monitoring-heading"><div><span className="awn-monitoring-kicker">إدارة المنظومة</span><h1>مركز المراقبة والتحليلات</h1><p>متابعة الجلسات والحركة والعمليات المسجلة مباشرة.</p></div><button onClick={()=>load(false)} disabled={status==="loading"}>تحديث البيانات</button></div>
  {status==="offline"&&<div className="awn-monitoring-alert">لا يوجد اتصال بالإنترنت. المركز متوقف حتى عودة الاتصال.</div>}
  {status==="error"&&<div className="awn-monitoring-alert">{error}</div>}
  <div className="awn-monitoring-toolbar"><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="ابحث باسم المستخدم أو الصفحة أو العملية…"/><select value={days} onChange={e=>setDays(e.target.value)}><option value="7">آخر 7 أيام</option><option value="30">آخر 30 يومًا</option><option value="90">آخر 90 يومًا</option></select></div>
  <div className="awn-monitoring-stats">{[["متصلون الآن",data?.summary?.online,"نشاط آخر 90 ثانية"],["تسجيلات الدخول",data?.summary?.logins,"خلال الفترة المحددة"],["مشاهدات الصفحات",data?.summary?.page_views,"تنقلات مسجلة"],["العمليات",data?.summary?.operations,"إضافة وتعديل وحذف"]].map(([a,b,c])=><article key={a}><span>{a}</span><strong>{b??"—"}</strong><small>{c}</small></article>)}</div>
  <nav className="awn-monitoring-tabs">{[["online","المتصلون الآن"],["sessions","الجلسات والدخول"],["activity","سجل العمليات"],["pages","مشاهدات الصفحات"]].map(([k,v])=><button key={k} className={tab===k?"active":""} onClick={()=>setTab(k)}>{v}</button>)}</nav>
  {status==="loading"&&!data?<div className="awn-monitoring-empty">جارٍ تحميل البيانات…</div>:<>
   {tab==="online"&&<div className="awn-monitoring-list">{!online.length&&<div className="awn-monitoring-empty">لا يوجد مستخدمون نشطون الآن.</div>}{online.map(s=><article key={s.id}><i className="awn-online-dot"/><div><strong>{who(s)}</strong><small>{s.profiles?.username} · {s.profiles?.role}</small></div><time>آخر نشاط: {dt(s.last_seen_at)}</time></article>)}</div>}
   {tab==="sessions"&&<div className="awn-monitoring-table-wrap"><table><thead><tr><th>المستخدم</th><th>بداية الجلسة</th><th>آخر نشاط</th><th>الحالة</th><th>المتصفح</th></tr></thead><tbody>{sessions.map(s=><tr key={s.id}><td>{who(s)}<small>{s.profiles?.username}</small></td><td>{dt(s.started_at)}</td><td>{dt(s.last_seen_at)}</td><td>{!s.ended_at&&Date.now()-Date.parse(s.last_seen_at)<=90000?"متصل":s.ended_at?"خرج":"انتهى النشاط"}</td><td>{s.user_agent||"غير متاح"}</td></tr>)}{!sessions.length&&<tr><td colSpan="5">لا توجد جلسات.</td></tr>}</tbody></table></div>}
   {tab==="activity"&&<div className="awn-monitoring-table-wrap"><table><thead><tr><th>المستخدم</th><th>العملية</th><th>القسم</th><th>معرّف السجل</th><th>التاريخ</th></tr></thead><tbody>{activity.map(a=><tr key={a.id}><td>{who(a)}<small>{a.profiles?.username}</small></td><td>{actions[a.action]||a.action}</td><td>{labels[a.table_name]||a.table_name}</td><td><code>{a.record_id||"—"}</code></td><td>{dt(a.created_at)}</td></tr>)}{!activity.length&&<tr><td colSpan="5">لا توجد عمليات.</td></tr>}</tbody></table></div>}
   {tab==="pages"&&<div className="awn-monitoring-table-wrap"><table><thead><tr><th>المستخدم</th><th>الصفحة</th><th>التاريخ</th></tr></thead><tbody>{events.filter(e=>e.event_type==="page_view").map(e=><tr key={e.id}><td>{who(e)}<small>{e.profiles?.username}</small></td><td dir="ltr">{e.page_path}</td><td>{dt(e.created_at)}</td></tr>)}{!events.some(e=>e.event_type==="page_view")&&<tr><td colSpan="3">لا توجد مشاهدات صفحات.</td></tr>}</tbody></table></div>}
  </>}
  <footer className="awn-monitoring-footer">آخر تحديث: {dt(data?.generated_at)} · تحديث تلقائي كل 20 ثانية.</footer>
 </section>;
}