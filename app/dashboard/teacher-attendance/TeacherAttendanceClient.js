"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import { exportWorkbook } from "../../../lib/exportUtils";
import AppHeader from "../../components/AppHeader";
import DateField from "../../components/ui/DateField";
import { CheckIcon } from "../../components/ui/Icons";
import { SkeletonTable } from "../../components/ui/Loaders";
import { useAppUI } from "../../components/AppUIProvider";
import { formatDate as sharedFormatDate } from "../../../lib/dates";
import {enqueueEducationalOperation,listEducationalOperations,acknowledgeEducationalOperations,updateEducationalOperationStatus,readEducationalOfflineMeta,saveEducationalOfflineMeta} from "../../../lib/educationalOfflineStore";
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`},formatDate=value=>{if(!value)return "—";const [y,m,d]=String(value).slice(0,10).split("-");return y&&m&&d?`${d}/${m}/${y}`:String(value)},uid=()=>crypto.randomUUID(),key=id=>`awn-teacher-attendance-v1:${id}`;
async function warm(){
 await navigator.serviceWorker.register("/educational-sw.js",{scope:"/"});const reg=await navigator.serviceWorker.ready,w=reg.active||navigator.serviceWorker.controller;if(!w)throw Error("تعذر تشغيل مكوّن العمل دون اتصال.");
 const ch=new MessageChannel();await Promise.race([new Promise((ok,no)=>{ch.port1.onmessage=e=>e.data?.success?ok():no(Error(e.data?.error||"تعذر تجهيز الصفحات"));w.postMessage({type:"CACHE_EDUCATIONAL_SHELL"},[ch.port2])}),new Promise((_,no)=>setTimeout(()=>no(Error("انتهت مهلة تجهيز الصفحات")),20000))]);
}
export default function TeacherAttendanceClient({profile}){
 const ui=useAppUI(),exportLock=useRef(false);
 const [teachers,T]=useState([]),[records,R]=useState([]),[date,D]=useState(today()),[marks,M]=useState({}),[notes,N]=useState({}),[loading,L]=useState(true),[saving,S]=useState(false),[error,E]=useState(""),[notice,Q]=useState(""),[ready,V]=useState(false),[queue,B]=useState({pending:0,needs_review:0,failed:0}),[from,F]=useState(""),[to,U]=useState("");
 const filteredRecords=useMemo(()=>records.filter(x=>(!from||x.attendance_date>=from)&&(!to||x.attendance_date<=to)),[records,from,to]);
 const existing=useMemo(()=>Object.fromEntries(records.filter(x=>x.attendance_date===date).map(x=>[x.teacher_id,x])),[records,date]);
 const refreshQueue=useCallback(async()=>{const [p,r,f]=await Promise.all(["pending","needs_review","failed"].map(s=>listEducationalOperations(profile.id,s)));B({pending:p.filter(x=>x.operation==="teacher_attendance").length,needs_review:r.filter(x=>x.operation==="teacher_attendance").length,failed:f.filter(x=>x.operation==="teacher_attendance").length})},[profile.id]);
 const load=useCallback(async()=>{
  L(true);E("");
  try{
   if(!navigator.onLine)throw Error("offline");
   const res=await fetch("/api/teacher-attendance",{cache:"no-store"}),j=await res.json().catch(()=>({}));if(!res.ok||!j.success)throw Error(j.error||"تعذر تحميل التحضير.");
   const data=j.data||{teachers:[],records:[]};T(data.teachers);R(data.records);localStorage.setItem(key(profile.id),JSON.stringify({data}));
   const stamp=new Date().toISOString();await saveEducationalOfflineMeta(profile.id,{role:profile.role,lastVerifiedAt:stamp});
   try{await warm();await saveEducationalOfflineMeta(profile.id,{role:profile.role,lastVerifiedAt:stamp,shellReadyAt:new Date().toISOString()});V(true)}catch(e){V(false);Q(e.message)}
  }catch(e){
   try{const meta=await readEducationalOfflineMeta(profile.id),stamp=Date.parse(meta?.lastVerifiedAt||"");if(!stamp||Date.now()<stamp||Date.now()-stamp>48*3600000||meta.role!==profile.role||!meta.shellReadyAt)throw Error("يلزم الاتصال بالإنترنت وإعادة التحقق قبل استخدام التحضير دون اتصال.");
    const cached=JSON.parse(localStorage.getItem(key(profile.id))||"null");if(!cached?.data)throw Error("لا توجد نسخة محلية لتحضير المعلمين.");T(cached.data.teachers||[]);R(cached.data.records||[]);V(true);Q("تعمل دون اتصال باستخدام آخر نسخة تم التحقق منها.");
   }catch(local){E(local.message)}
  }finally{L(false);refreshQueue().catch(()=>{})}
 },[profile.id,profile.role,refreshQueue]);
 useEffect(()=>{load()},[load]);
 useEffect(()=>{M(Object.fromEntries(teachers.map(t=>[t.id,existing[t.id]?.status!=="absent"])));N(Object.fromEntries(teachers.map(t=>[t.id,existing[t.id]?.notes||""])))},[teachers,date,existing]);
 useEffect(()=>{
  let active=true,running=false;const sync=async()=>{if(running||!navigator.onLine)return;running=true;let syncedCount=0;try{
   const interrupted=await listEducationalOperations(profile.id,"syncing");for(const x of interrupted.filter(x=>x.operation==="teacher_attendance"))await updateEducationalOperationStatus(x.operationId,"pending","استُعيدت العملية بعد إغلاق التطبيق.");
   const pending=await listEducationalOperations(profile.id,"pending");
   for(const x of pending.filter(x=>x.operation==="teacher_attendance")){await updateEducationalOperationStatus(x.operationId,"syncing");try{
    const res=await fetch("/api/educational-records",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({operation:"teacher_attendance",payload:x.payload})}),j=await res.json().catch(()=>({}));
    if(res.ok&&j.success){await acknowledgeEducationalOperations(profile.id,[x.operationId]);syncedCount+=1}else if([400,403,404,409].includes(res.status))await updateEducationalOperationStatus(x.operationId,"needs_review",j.error);else{await updateEducationalOperationStatus(x.operationId,"pending",j.error);break}
   }catch(e){await updateEducationalOperationStatus(x.operationId,"pending",e.message);break}}
   if(active){await refreshQueue();if(navigator.onLine&&syncedCount>0)await load()}
  }finally{running=false}};window.addEventListener("online",sync);const timer=setInterval(sync,20000);return()=>{active=false;window.removeEventListener("online",sync);clearInterval(timer)}
 },[profile.id,load,refreshQueue]);
 async function save(){
  if(saving)return;const targets=teachers.filter(t=>!existing[t.id]);if(!targets.length){Q("تم تسجيل جميع المعلمين لهذا التاريخ.");return}S(true);E("");Q("");
  try{for(const t of targets){const p={teacher_id:t.id,attendance_date:date,status:marks[t.id]===false?"absent":"present",notes:notes[t.id]||"",client_operation_id:uid()};
   if(!navigator.onLine){await enqueueEducationalOperation({accountId:profile.id,operationId:p.client_operation_id,operation:"teacher_attendance",payload:p});R(rows=>[...rows,{...p,id:p.client_operation_id,teacher_name:t.full_name}]);continue}
   const res=await fetch("/api/teacher-attendance",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(p)}),j=await res.json().catch(()=>({}));if(!res.ok||!j.success)throw Error(j.error||"تعذر حفظ سجل أحد المعلمين.");
  }Q(navigator.onLine?"تم حفظ تحضير المعلمين.":"حُفظ التحضير محليًا وسيُزامن عند عودة الاتصال.");if(navigator.onLine)await load();else await refreshQueue()
  }catch(e){E(e.message)}finally{S(false)}
 }
 async function exportExcel(){
  if(exportLock.current)return;exportLock.current=true;const done=ui.busy("جارٍ تجهيز ملف Excel...");
  try{await exportExcelInner()}finally{done();exportLock.current=false}
 }
 async function exportExcelInner(){
  const rows=[...filteredRecords].sort((a,b)=>String(b.attendance_date).localeCompare(String(a.attendance_date)));
  const detail=rows.map(r=>({date:r.attendance_date,teacher:r.teacher_name||teachers.find(t=>t.id===r.teacher_id)?.full_name||"—",status:r.status==="present"?"حاضر":"غائب",notes:r.notes||"—"}));
  const summary=[{label:"إجمالي سجلات التحضير",value:rows.length},{label:"عدد المعلمين",value:teachers.length},{label:"الحضور",value:rows.filter(x=>x.status==="present").length},{label:"الغياب",value:rows.filter(x=>x.status==="absent").length},{label:"تاريخ التصدير",value:sharedFormatDate(today())}];
  try{await exportWorkbook({filename:"تحضير-المعلمين",title:"تحضير المعلمين",sheets:[
   {name:"سجلات التحضير",title:"سجلات تحضير المعلمين",columns:[{header:"التاريخ",key:"date",type:"date"},{header:"اسم المعلم",key:"teacher"},{header:"الحالة",key:"status"},{header:"الملاحظات",key:"notes"}],rows:detail},
   {name:"الملخص",title:"ملخص تحضير المعلمين",columns:[{header:"البيان",key:"label"},{header:"العدد / القيمة",key:"value"}],rows:summary}
  ]});Q("تم تنزيل ملف Excel كامل ومنسق.");}catch(e){console.error("Excel export",e);Q("تعذر إنشاء ملف Excel.");}
 }
 async function exportPdf(){
  if(exportLock.current)return;exportLock.current=true;const done=ui.busy("جارٍ تجهيز ملف PDF...");
  try{await exportPdfInner()}finally{done();exportLock.current=false}
 }
 async function exportPdfInner(){
  const rows=[...filteredRecords].sort((a,b)=>String(b.attendance_date).localeCompare(String(a.attendance_date)));
  if(!rows.length){Q("لا توجد سجلات ضمن الفترة المحددة لتصديرها.");return}
  let root=null;
  try{
   const esc=v=>String(v??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
   const present=rows.filter(x=>x.status==="present").length,absent=rows.length-present;
   const head=(title,sub)=>`<header><b>منظومة عَون الإدارية · مسجد التراحم</b><h1>${esc(title)}</h1><p>${esc(sub)}</p></header>`;
   const pages=[`<article class="p"><div>${head("كشف تحضير المعلمين","ملخص سجلات الحضور والغياب")}<div class="meta">${[["من تاريخ",from?sharedFormatDate(from):"بداية السجلات"],["إلى تاريخ",to?sharedFormatDate(to):"حتى تاريخ التصدير"],["عدد المعلمين",new Set(rows.map(x=>x.teacher_id)).size],["تاريخ الإنشاء",sharedFormatDate(today())]].map(([k,v])=>`<div><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join("")}</div><div class="stats">${[["إجمالي السجلات",rows.length],["الحضور",present],["الغياب",absent]].map(([k,v])=>`<div><small>${k}</small><strong>${v}</strong></div>`).join("")}</div></div><footer>منظومة عَون الإدارية · مسجد التراحم</footer></article>`];
   for(let i=0;i<rows.length;i+=14){const part=rows.slice(i,i+14);pages.push(`<article class="p">${head("تفاصيل تحضير المعلمين",`السجلات ${i+1} إلى ${i+part.length} من ${rows.length}`)}<table><thead><tr><th>التاريخ</th><th>اسم المعلم</th><th>الحالة</th><th>الملاحظات</th></tr></thead><tbody>${part.map(x=>`<tr><td>${esc(sharedFormatDate(x.attendance_date))}</td><td>${esc(x.teacher_name||teachers.find(t=>t.id===x.teacher_id)?.full_name||"—")}</td><td>${x.status==="present"?"حاضر":"غائب"}</td><td>${esc(x.notes||"—")}</td></tr>`).join("")}</tbody></table><footer>منظومة عَون الإدارية · مسجد التراحم</footer></article>`)}
   root=document.createElement("div");root.dir="rtl";root.style.cssText="position:fixed;left:-20000px;top:0;width:1100px";
   root.innerHTML=`<style>.p{width:1100px;height:760px;box-sizing:border-box;padding:40px 46px;background:white;color:#202820;direction:rtl;font-family:Arial,Tahoma,sans-serif;display:flex;flex-direction:column;overflow:hidden}.p header{border-bottom:5px solid #42c82d;padding-bottom:18px;margin-bottom:22px}.p header b{font-size:19px;color:#279a25}.p h1{font-size:31px;color:#174c35;margin:10px 0 5px}.p header p{font-size:16px;color:#68756c;margin:0}.p .meta{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-bottom:22px}.p .meta div,.p .stats div{background:#f1f6ef;border:1px solid #dce6d8;border-radius:9px;padding:14px}.p small{display:block;color:#68756c;font-size:14px;margin-bottom:7px}.p .meta b,.p .stats strong{font-size:21px;color:#174c35}.p .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.p table{width:100%;border-collapse:collapse;font-size:16px}.p th{background:#174c35;color:white;padding:13px;text-align:right;border:1px solid #174c35}.p td{padding:13px;border:1px solid #dce5dc;text-align:right;line-height:1.5}.p tbody tr:nth-child(even){background:#f5f8f3}.p footer{margin-top:auto;padding-top:12px;border-top:1px solid #dce6d8;text-align:center;color:#68756c;font-size:12px}</style>${pages.join("")}`;
   document.body.appendChild(root);
   const [{default:html2canvas},{jsPDF}]=await Promise.all([import("html2canvas"),import("jspdf")]);
   const pdf=new jsPDF({orientation:"landscape",unit:"mm",format:"a4",compress:true}),nodes=[...root.querySelectorAll(".p")];
   for(let i=0;i<nodes.length;i++){const c=await html2canvas(nodes[i],{scale:1.8,backgroundColor:"#fff",useCORS:true,logging:false});if(i)pdf.addPage("a4","landscape");pdf.addImage(c.toDataURL("image/jpeg",.96),"JPEG",0,0,297,210,undefined,"FAST")}
   pdf.save("تحضير-المعلمين-"+today()+".pdf");Q("تم تنزيل تقرير منسق في "+nodes.length+" صفحات.");
  }catch(e){console.error("PDF export",e);Q("تعذر إنشاء ملف PDF. حاول مرة أخرى.")}finally{root?.remove()}
 }
 function downloadFile(blob,name){const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 const present=teachers.filter(t=>existing[t.id]?.status==="present").length,absent=teachers.filter(t=>existing[t.id]?.status==="absent").length;
 return <main className="teacher-attendance-page" dir="rtl">
  <AppHeader profile={profile} />
  <div className="ta-page-heading"><div><small>منظومة عَون · مسجد التراحم</small><h1>تحضير المعلمين</h1><p>قسم مستقل لتسجيل حضور المعلمين وغيابهم وملاحظاتهم.</p></div><button className="ta-header-refresh" onClick={load} disabled={loading}>تحديث</button></div>
  <section className="ta-export-toolbar" aria-label="تصدير تحضير المعلمين"><div><strong>تصدير السجلات</strong><small>اختر صيغة التقرير المطلوبة</small></div><div className="ta-export-buttons"><button className="ta-export-excel" onClick={exportExcel} disabled={!filteredRecords.length}>تصدير Excel</button><button className="ta-export-pdf" onClick={exportPdf} disabled={!filteredRecords.length}>تصدير PDF</button></div></section>
  <section className="ta-status"><span>{typeof navigator!=="undefined"&&navigator.onLine?"متصل":"دون اتصال"}</span><span>بانتظار المزامنة: {queue.pending}</span>{queue.needs_review>0&&<span>تحتاج مراجعة: {queue.needs_review}</span>}{queue.failed>0&&<span>فشلت: {queue.failed}</span>}</section>
  {notice&&<p className="ta-notice">{notice}</p>}{error&&<p className="ta-error">{error}<button onClick={load}>إعادة المحاولة</button></p>}
  <section className="ta-panel"><div className="ta-title"><div><h2>كشف التحضير اليومي</h2><p>حدد التاريخ وسجل حالة كل معلم.</p></div><b>{teachers.length} معلم</b></div>
   <div className="ta-export-filters"><label>التقرير من تاريخ<DateField value={from} onChange={e=>F(e.target.value)}/></label><label>إلى تاريخ<DateField value={to} onChange={e=>U(e.target.value)}/></label><span>عدد السجلات ضمن الفترة: {filteredRecords.length}</span></div>
   <label className="ta-date">تاريخ التحضير<DateField value={date} onChange={e=>D(e.target.value)}/></label>
   <div className="ta-summary"><span>حضور <b>{present}</b></span><span>غياب <b>{absent}</b></span><span>غير مسجل <b>{teachers.length-present-absent}</b></span></div>
   {loading?<SkeletonTable rows={5} cols={4} label="جارٍ تحميل المعلمين"/>:!teachers.length?<p className="ta-empty">لا توجد حسابات معلمين نشطة.</p>:<div className="ta-list"><div className="ta-head"><span>م</span><span>اسم المعلم</span><span>حاضر</span><span>ملاحظات</span></div>{teachers.map((t,i)=>{const saved=existing[t.id];return <div className="ta-row" key={t.id}><span>{i+1}</span><strong>{t.full_name}</strong><label className="ta-check"><input type="checkbox" disabled={!!saved} checked={saved?saved.status==="present":marks[t.id]!==false} onChange={e=>M(v=>({...v,[t.id]:e.target.checked}))}/><b>{(saved?saved.status==="present":marks[t.id]!==false)?<CheckIcon size={16}/>:null}</b></label><input className="ta-note" disabled={!!saved} placeholder="ملاحظة..." value={saved?saved.notes||"":notes[t.id]||""} onChange={e=>N(v=>({...v,[t.id]:e.target.value}))}/>{saved&&<small className="ta-saved">مسجل مسبقًا</small>}</div>})}</div>}
   <button className="ta-save" disabled={saving||loading||teachers.every(t=>!!existing[t.id])} onClick={save}>{saving?"جارٍ الحفظ...":"حفظ تحضير المعلمين"}</button>
  </section>
  <section className="ta-panel"><h2>السجلات السابقة</h2><div className="ta-table"><table><thead><tr><th>التاريخ</th><th>المعلم</th><th>الحالة</th><th>ملاحظات</th></tr></thead><tbody>{filteredRecords.length?filteredRecords.map(r=><tr key={r.id}><td dir="ltr" className="ta-date-cell">{sharedFormatDate(r.attendance_date)}</td><td>{r.teacher_name}</td><td>{r.status==="present"?"حاضر":"غائب"}</td><td>{r.notes||"—"}</td></tr>):<tr><td colSpan="4">لا توجد سجلات سابقة.</td></tr>}</tbody></table></div></section>
 </main>
}