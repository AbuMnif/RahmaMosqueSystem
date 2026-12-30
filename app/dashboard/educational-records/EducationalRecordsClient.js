"use client";
import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import AppHeader from "../../components/AppHeader";
import DateField from "../../components/ui/DateField";
import { CheckIcon, CloseIcon, PlusIcon } from "../../components/ui/Icons";
import { useAppUI } from "../../components/AppUIProvider";
import { formatDate, formatDateTime, getCalendar, todayISO, WEEKDAYS_SHORT } from "../../../lib/dates";
import {
 saveEducationalSnapshot, readEducationalSnapshot,
 enqueueEducationalOperation, listAllEducationalOperations,
 readEducationalOfflineMeta, saveEducationalOfflineMeta,
 saveEducationalConflicts, readEducationalDraft, writeEducationalDraft
} from "../../../lib/educationalOfflineStore";
import { notifyQueueChanged } from "../../../lib/offlineSync";
import { applyPendingOverlay } from "../../../lib/attendanceOverlay";
import useOfflineSync from "../../components/useOfflineSync";
import OfflineSyncBar from "../../components/OfflineSyncBar";
import SyncReviewPanel from "./SyncReviewPanel";
import DailyEvaluationsClient from "../daily-evaluations/DailyEvaluationsClient";

const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`};
const nameOf=s=>[s?.first_name,s?.middle_name,s?.last_name].filter(Boolean).join(" ");
const id=()=>crypto.randomUUID();
const surahNames=["الفاتحة","البقرة","آل عمران","النساء","المائدة","الأنعام","الأعراف","الأنفال","التوبة","يونس","هود","يوسف","الرعد","إبراهيم","الحجر","النحل","الإسراء","الكهف","مريم","طه","الأنبياء","الحج","المؤمنون","النور","الفرقان","الشعراء","النمل","القصص","العنكبوت","الروم","لقمان","السجدة","الأحزاب","سبأ","فاطر","يس","الصافات","ص","الزمر","غافر","فصلت","الشورى","الزخرف","الدخان","الجاثية","الأحقاف","محمد","الفتح","الحجرات","ق","الذاريات","الطور","النجم","القمر","الرحمن","الواقعة","الحديد","المجادلة","الحشر","الممتحنة","الصف","الجمعة","المنافقون","التغابن","الطلاق","التحريم","الملك","القلم","الحاقة","المعارج","نوح","الجن","المزمل","المدثر","القيامة","الإنسان","المرسلات","النبأ","النازعات","عبس","التكوير","الانفطار","المطففين","الانشقاق","البروج","الطارق","الأعلى","الغاشية","الفجر","البلد","الشمس","الليل","الضحى","الشرح","التين","العلق","القدر","البينة","الزلزلة","العاديات","القارعة","التكاثر","العصر","الهمزة","الفيل","قريش","الماعون","الكوثر","الكافرون","النصر","المسد","الإخلاص","الفلق","الناس"];
const surahName=n=>surahNames[Number(n)-1]||"—";
const attendanceLabels={present:"حاضر",absent:"غائب",late:"متأخر",excused:"مستأذن"};
const memorizationLabels={new_memorization:"حفظ جديد",revision:"مراجعة"};
const ratingLabels={excellent:"متقن",very_good:"جيد جدًا",good:"جيد",acceptable:"مقبول",needs_improvement:"يحتاج إلى تحسين"};
const empty={classes:[],students:[],attendance:[],memorization:[],exams:[],notes:[],enrollments:[],assignments:[],examResults:[],dailyEvaluations:[],auditLogs:[]};

async function warmEducationalShell(){
 if(!("serviceWorker" in navigator))throw new Error("هذا المتصفح لا يدعم تجهيز الصفحة للعمل دون إنترنت.");
 await navigator.serviceWorker.register("/educational-sw.js",{scope:"/"});
 const registration=await Promise.race([
  navigator.serviceWorker.ready,
  new Promise((_,reject)=>setTimeout(()=>reject(new Error("انتهت مهلة تجهيز التطبيق دون إنترنت.")),12000))
 ]);
 const worker=registration.active||navigator.serviceWorker.controller;
 if(!worker)throw new Error("لم يبدأ مكوّن العمل دون إنترنت بعد.");
 const channel=new MessageChannel();
 const result=await Promise.race([
  new Promise((resolve,reject)=>{
   channel.port1.onmessage=event=>event.data?.success?resolve(true):reject(new Error(event.data?.error||"تعذر تخزين صفحة السجل التعليمي."));
   worker.postMessage({type:"CACHE_EDUCATIONAL_SHELL"},[channel.port2]);
  }),
  new Promise((_,reject)=>setTimeout(()=>reject(new Error("لم يكتمل تجهيز صفحة السجل التعليمي.")),15000))
 ]);
 return result===true;
}


export default function EducationalRecordsClient({profile,previewReadOnly=false}){
 const ui=useAppUI();
 const exportLock=useRef(false);
 const [rawData,setData]=useState(empty),[localOps,setLocalOps]=useState([]),[loading,setLoading]=useState(true),[loadError,setLoadError]=useState(""),[notice,setNotice]=useState(""),[tab,setTab]=useState("overview"),[classFilter,setClassFilter]=useState("all"),[studentFilter,setStudentFilter]=useState("all"),[from,setFrom]=useState(""),[to,setTo]=useState(""),[modal,setModal]=useState(""),[form,setForm]=useState({class_id:"",student_id:"",attendance_date:today(),status:"present",record_date:today(),record_type:"new_memorization",surah_number:"1",from_ayah:"1",to_ayah:"1",verbal_rating:"excellent",note_date:today(),note:"",exam_date:today(),title:"",description:"",exam_id:"",score:"",notes:""}),[prepClass,setPrepClass]=useState(""),[prepDate,setPrepDate]=useState(today()),[attendanceMarks,setAttendanceMarks]=useState({}),[savingSheet,setSavingSheet]=useState(false),[savingRecord,setSavingRecord]=useState(false),[prepExportClasses,setPrepExportClasses]=useState([]);
 const saveLock=useRef(false);
 // نسخة الخادم تبقى كما هي؛ ما لم يؤكده الخادم بعد يُعرض فوقها من الطابور المحلي.
 const data=useMemo(()=>applyPendingOverlay(rawData,localOps),[rawData,localOps]);
 useEffect(()=>{const params=new URLSearchParams(window.location.search);const selected=params.get("student");if(selected)setStudentFilter(selected)},[profile.role]);
 const canWrite=!previewReadOnly&&["admin","supervisor","teacher"].includes(profile.role);
 const canSeeDailyEvaluations=["admin","supervisor","teacher","platform_supervisor"].includes(profile.role);
 const isReadOnly=previewReadOnly||["platform_supervisor","guardian"].includes(profile.role);
 const studentMap=useMemo(()=>Object.fromEntries(data.students.map(s=>[s.id,nameOf(s)])),[data.students]);
 const classMap=useMemo(()=>Object.fromEntries(data.classes.map(c=>[c.id,c.name])),[data.classes]);
 const filtered=(rows,dateKey)=>rows.filter(r=>(classFilter==="all"||r.class_id===classFilter)&&(studentFilter==="all"||r.student_id===studentFilter)&&(!from||r[dateKey]>=from)&&(!to||r[dateKey]<=to));
 const attendance=filtered(data.attendance,"attendance_date"),memorization=filtered(data.memorization,"record_date"),notes=filtered(data.notes,"note_date");
 const examsFiltered=data.exams.filter(x=>(classFilter==="all"||x.class_id===classFilter)&&(!from||x.exam_date>=from)&&(!to||x.exam_date<=to)&&(studentFilter==="all"||data.examResults.some(r=>r.exam_id===x.id&&r.student_id===studentFilter)));
 const resultsFiltered=data.examResults.filter(x=>(studentFilter==="all"||x.student_id===studentFilter)&&(()=>{const ex=data.exams.find(e=>e.id===x.exam_id);return ex&&(classFilter==="all"||ex.class_id===classFilter)&&(!from||ex.exam_date>=from)&&(!to||ex.exam_date<=to)})());
 const scopedStudents=useMemo(()=>data.students.filter(s=>classFilter==="all"||data.enrollments.some(e=>e.student_id===s.id&&e.class_id===classFilter&&(!e.end_date||e.end_date>=today()))),[data.students,data.enrollments,classFilter]);
 const calendar=getCalendar();
 const selectedHijri=calendar.fromISO(prepDate)||calendar.fromISO(todayISO());
 const monthGrid=selectedHijri?calendar.grid(selectedHijri.year,selectedHijri.month):{days:[],lead:0};
 const monthLabel=selectedHijri?calendar.months[selectedHijri.month-1]+" "+selectedHijri.year+" "+calendar.suffix:"";
 const monthChoices=useMemo(()=>{if(!selectedHijri)return[];const out=[];for(let delta=-24;delta<=12;delta++){const n=selectedHijri.year*12+selectedHijri.month-1+delta,y=Math.floor(n/12),m=((n%12)+12)%12+1,g=calendar.grid(y,m);if(g.days.length)out.push({value:g.days[0].iso,label:calendar.months[m-1]+" "+y+" "+calendar.suffix})}return out},[selectedHijri?.year,selectedHijri?.month]);
 const monthStart=monthGrid.days[0]?.iso||prepDate,monthEnd=monthGrid.days.at(-1)?.iso||prepDate;
 const markKey=(date,studentId)=>date+"|"+studentId;
 const rosterCutoff=todayISO();
 const prepStudents=useMemo(()=>data.students.filter(student=>data.enrollments.some(e=>e.student_id===student.id&&e.class_id===prepClass&&e.start_date<=rosterCutoff)),[data.students,data.enrollments,prepClass,rosterCutoff]);
 const monthAttendance=useMemo(()=>Object.fromEntries(data.attendance.filter(r=>r.class_id===prepClass&&r.attendance_date>=monthStart&&r.attendance_date<=monthEnd).map(r=>[markKey(r.attendance_date,r.student_id),r.status])),[data.attendance,prepClass,monthStart,monthEnd]);
 useEffect(()=>{if(!prepClass&&data.classes.length)setPrepClass(data.classes[0].id)},[data.classes,prepClass]);
 // مسودة دفتر التحضير: كل تعديل لم يُحفظ بعد يُخزَّن في IndexedDB فلا يضيع بتحديث الصفحة أو إغلاق التطبيق.
 const draftKey=prepClass?prepClass+"|"+monthStart:"";
 const [draftCells,setDraftCells]=useState({}),[draftLoadedKey,setDraftLoadedKey]=useState("");
 useEffect(()=>{
  let alive=true;setDraftLoadedKey("");
  if(!draftKey||previewReadOnly){setDraftCells({});return undefined}
  readEducationalDraft(profile.id,draftKey).then(draft=>{if(!alive)return;setDraftCells(draft?.cells||{});setDraftLoadedKey(draftKey)}).catch(()=>{if(alive){setDraftCells({});setDraftLoadedKey(draftKey)}});
  return()=>{alive=false};
 },[draftKey,profile.id,previewReadOnly]);
 useEffect(()=>{setAttendanceMarks({...monthAttendance,...Object.fromEntries(Object.entries(draftCells).map(([key,entry])=>[key,entry.mark]))})},[monthAttendance,draftCells]);
 useEffect(()=>{
  if(!draftKey||draftLoadedKey!==draftKey||previewReadOnly)return undefined;
  const timer=setTimeout(()=>{writeEducationalDraft(profile.id,draftKey,{cells:draftCells}).catch(error=>console.error("Draft save failed:",error))},350);
  return()=>clearTimeout(timer);
 },[draftCells,draftKey,draftLoadedKey,profile.id,previewReadOnly]);
 function moveAttendanceMonth(delta){if(!selectedHijri)return;const n=selectedHijri.year*12+selectedHijri.month-1+delta,y=Math.floor(n/12),m=((n%12)+12)%12+1,g=calendar.grid(y,m);if(g.days.length)setPrepDate(g.days[0].iso)}
 function cycleAttendance(date,studentId){
  if(!canWrite)return;
  const key=markKey(date,studentId),current=attendanceMarks[key];
  const next=current==="present"?"absent":current==="absent"?"excused":current==="excused"?"deleted":"present";
  setDraftCells(cells=>{
   const base=cells[key]?cells[key].base:(monthAttendance[key]??null);
   const effective=next==="deleted"?null:next;
   const out={...cells};
   if(effective===base)delete out[key];else out[key]={mark:next,base};
   return out;
  });
 }
 const refreshOps=useCallback(async()=>{try{setLocalOps(await listAllEducationalOperations(profile.id))}catch(error){console.error("Local queue read failed:",error)}},[profile.id]);
 const reload=useCallback(async options=>{
  const silent=options?.silent===true;
  if(!silent)setLoading(true);setLoadError("");
  try{
   if(typeof navigator!=="undefined"&&!navigator.onLine) throw new Error("offline");
   const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),25000);
   let response;try{response=await fetch("/api/educational-records",{cache:"no-store",signal:controller.signal})}finally{clearTimeout(timeout)}
   const result=await response.json().catch(()=>({}));
   if(!response.ok||result.success!==true)throw new Error(result.error||`تعذر تحميل السجلات (HTTP ${response.status}).`);
   const fresh=result.data||empty;
   setData(fresh);setLoadError("");
   const verifiedAt=new Date().toISOString();
   await saveEducationalSnapshot(profile.id,fresh,{role:profile.role,lastVerifiedAt:verifiedAt});
   const prior=await readEducationalOfflineMeta(profile.id);
   const shellFresh=prior?.shellReadyAt&&prior.shellVersion==="v8"&&prior.role===profile.role&&Date.now()-Date.parse(prior.shellReadyAt)<30*60*1000;
   if(shellFresh){
    await saveEducationalOfflineMeta(profile.id,{role:profile.role,lastVerifiedAt:verifiedAt});
   }else try{
    await warmEducationalShell();
    await saveEducationalOfflineMeta(profile.id,{role:profile.role,lastVerifiedAt:verifiedAt,shellReadyAt:new Date().toISOString(),shellVersion:"v8"});
   }catch(preparationError){
    await saveEducationalOfflineMeta(profile.id,{role:profile.role,lastVerifiedAt:verifiedAt,shellReadyAt:null,shellVersion:null});
    setNotice(preparationError.message||"حُفظت البيانات، لكن تجهيز الصفحة دون إنترنت لم يكتمل.");
   }
  }catch(error){
   try{
    const meta=await readEducationalOfflineMeta(profile.id);
    const verified=meta?.lastVerifiedAt?new Date(meta.lastVerifiedAt).getTime():0;
    const shellReady=Boolean(meta?.shellReadyAt)&&meta.shellVersion==="v8";
    const valid=verified>0&&Date.now()>=verified&&Date.now()-verified<=48*60*60*1000&&meta.role===profile.role&&shellReady;
    if(!valid)throw new Error("انتهت صلاحية العمل دون اتصال أو لم يسبق التحقق من هذا الحساب على هذا الجهاز. اتصل بالإنترنت لتسجيل الدخول والتحقق.");
    const cached=await readEducationalSnapshot(profile.id);
    if(!cached?.data)throw new Error("لا توجد نسخة تعليمية محفوظة لهذا الحساب على هذا الجهاز.");
    setData(cached.data);setLoadError("");
    setNotice("أنت تعمل دون اتصال. البيانات المعروضة آخر نسخة تم التحقق منها، وستُزامن السجلات الجديدة عند عودة الإنترنت.");
   }catch(localError){setLoadError(localError.message||"تعذر تحميل البيانات المحلية.");}
  }finally{setLoading(false);refreshOps()}
 },[profile.id,profile.role,refreshOps]);
 useEffect(()=>{reload()},[reload]);
 // المزامنة التلقائية: عند عودة الاتصال، وفتح التطبيق، واستعادته من الخلفية، ووجود عمليات معلقة، وبعد كل نجاح إن بقي غيره.
 const syncStatus=useOfflineSync(profile.id,{enabled:!previewReadOnly,onSynced:()=>{reload({silent:true})}});
 useEffect(()=>{refreshOps()},[syncStatus.pending,syncStatus.needsReview,syncStatus.failed,syncStatus.state,refreshOps]);
 async function save(operation,payload){
  if(saveLock.current)return;
  saveLock.current=true;setSavingRecord(true);setNotice("");
  const item={operation,payload:{...payload,client_operation_id:id()}};
  const queue=async message=>{
   await enqueueEducationalOperation({accountId:profile.id,operationId:item.payload.client_operation_id,operation,payload:item.payload});
   setModal("");setNotice(message);await refreshOps();notifyQueueChanged(profile.id);
  };
  try{
   if(typeof navigator!=="undefined"&&!navigator.onLine){
    await queue("تم حفظ السجل على هذا الجهاز، وهو بانتظار المزامنة عند عودة الإنترنت.");
    return;
   }
   const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),20000);
   let response;try{response=await fetch("/api/educational-records",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(item),cache:"no-store",signal:controller.signal})}finally{clearTimeout(timeout)}
   const result=await response.json().catch(()=>({}));
   if(!response.ok||result.success!==true){
    const failure=new Error(result.error||"لم يؤكد الخادم حفظ السجل.");
    failure.queueable=response.status>=500||[401,408,429].includes(response.status);
    throw failure;
   }
   setModal("");setNotice("تم حفظ السجل بنجاح.");await reload({silent:true});
  }catch(error){
   if(error instanceof TypeError||error?.name==="AbortError"||error?.queueable||(typeof navigator!=="undefined"&&!navigator.onLine)){
    try{await queue("تعذر تأكيد الحفظ من الخادم؛ تم الاحتفاظ بالسجل على هذا الجهاز وسيُزامن تلقائيًا.");}
    catch(queueError){setNotice(queueError.message||"تعذر حفظ السجل محليًا.");}
   }else setNotice(error.message||"تعذر حفظ السجل.");
  }
  finally{saveLock.current=false;setSavingRecord(false)}
 }
 async function saveAttendanceSheet(){
  if(savingSheet||!prepClass||!prepStudents.length||!canWrite)return;
  setSavingSheet(true);setNotice("");
  const operationId=id();
  const enrolledOn=(studentId,iso)=>data.enrollments.some(e=>e.student_id===studentId&&e.class_id===prepClass&&e.start_date<=iso&&(!e.end_date||e.end_date>=iso));
  // نرسل الخانات التي تغيّرت فقط، ومع كل خانة القيمة التي رآها المعلم (base) ليكشف الخادم أي تعديل أحدث من جهاز آخر.
  const days=monthGrid.days.filter(d=>d.iso<=todayISO()).map(day=>({attendance_date:day.iso,rows:prepStudents.map(st=>{
   const key=markKey(day.iso,st.id),mark=attendanceMarks[key],entry=draftCells[key];
   const base=entry?entry.base:(monthAttendance[key]??null);
   // قبل تاريخ تسجيل الطالب: لا نحوّل الخانة الفارغة إلى غياب تلقائيًا؛ لا تُحفظ إلا إذا حدّد المعلم حالتها.
   if(!enrolledOn(st.id,day.iso)&&!entry)return null;
   if(!entry&&base&&base!=="present"&&base!=="absent"&&base!=="excused")return null; // الحالات الأخرى لا تُغيَّر دون إجراء من المعلم
   const desired=mark==="present"?"present":mark==="absent"?"absent":mark==="excused"?"excused":"delete";
   if((desired==="present"&&base==="present")||(desired==="absent"&&base==="absent")||(desired==="excused"&&base==="excused")||(desired==="delete"&&base===null))return null;
   return {student_id:st.id,status:desired,base};
  }).filter(Boolean)})).filter(d=>d.rows.length);
  if(!days.length){setNotice("لا توجد تغييرات لحفظها في هذا الشهر.");setSavingSheet(false);return;}
  const payload={class_id:prepClass,days,client_operation_id:operationId};
  const queueLocally=async message=>{
   await enqueueEducationalOperation({accountId:profile.id,operationId,operation:"attendance_month_save",payload,dependencyKey:"month:"+prepClass});
   setDraftCells({});await refreshOps();setNotice(message);notifyQueueChanged(profile.id);
  };
  try{
   if(typeof navigator!=="undefined"&&!navigator.onLine){
    await queueLocally("حُفظ دفتر الشهر على هذا الجهاز، وستتم مزامنته تلقائيًا عند عودة الإنترنت.");
    return;
   }
   const controller=new AbortController();
   const timeout=setTimeout(()=>controller.abort(),20000);
   let response;
   try{
    response=await fetch("/api/educational-records",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({operation:"attendance_month_save",payload}),cache:"no-store",signal:controller.signal});
   }finally{clearTimeout(timeout)}
   const result=await response.json().catch(()=>({}));
   if(response.ok&&result.success===true){
    setDraftCells({});
    if(result.conflicts?.length)await saveEducationalConflicts(profile.id,result.conflicts);
    const extra=(result.conflicts?.length?" · "+result.conflicts.length+" خانة تعارضت مع تعديل أحدث ولم تُستبدل (راجعها من «عناصر تحتاج مراجعة»)":"")+(result.rejected?.length?" · "+result.rejected.length+" خانة لطلاب غير مرتبطين بهذه الحلقة لم تُحفظ":"");
    setNotice("تم حفظ دفتر "+monthLabel+" على السيرفر بنجاح؛ الخانات الفارغة داخل فترة تسجيل الطالب سُجلت غيابًا."+extra);
    await reload({silent:true});
    return;
   }
   if(response.status>=500||[401,408,429].includes(response.status)){
    await queueLocally(response.status===401?"انتهت جلسة الدخول؛ حُفظ دفتر الشهر على هذا الجهاز وسيُزامن بعد تسجيل الدخول من جديد.":"تعذر تأكيد الحفظ من الخادم مؤقتًا؛ حُفظ دفتر الشهر على هذا الجهاز وستُعاد المزامنة تلقائيًا.");
    return;
   }
   throw new Error(result.error||"تعذر تأكيد حفظ دفتر التحضير.");
  }catch(error){
   const connectionLost=(typeof navigator!=="undefined"&&!navigator.onLine)||error instanceof TypeError||error?.name==="AbortError";
   if(connectionLost){
    try{
     await queueLocally("انقطع الاتصال قبل تأكيد الحفظ؛ احتُفظ بدفتر الشهر على هذا الجهاز وسيُرسل تلقائيًا عند عودة الإنترنت.");
    }catch(queueError){
     setNotice("فشل الاتصال بالسيرفر، وتعذر حفظ نسخة محلية: "+(queueError?.message||"خطأ في التخزين المحلي.")+" تعديلاتك ما زالت محفوظة كمسودة على الجهاز.");
    }
   }else{
    setNotice(error?.message||"تعذر حفظ دفتر التحضير.");
   }
  }finally{setSavingSheet(false)}
 }
 async function exportPreparation(format){
  const selectedClasses=data.classes.filter(item=>prepExportClasses.includes(item.id));
  if(!selectedClasses.length){setNotice("حدد حلقة واحدة على الأقل، أو اختر جميع الحلقات.");return}
  const report=selectedClasses.map(cls=>{
   const records=new Map(data.attendance.filter(row=>row.class_id===cls.id&&row.attendance_date===prepDate).map(row=>[row.student_id,row]));
   const students=data.students.filter(student=>records.has(student.id)||data.enrollments.some(enrollment=>enrollment.student_id===student.id&&enrollment.class_id===cls.id&&enrollment.start_date<=prepDate&&(!enrollment.end_date||enrollment.end_date>=prepDate)));
   return {className:cls.name,students:students.map((student,index)=>{const record=records.get(student.id);return {number:index+1,name:nameOf(student)||"—",status:record?(attendanceLabels[record.status]||record.status):"غير مسجل",notes:record?.notes||""}})};
  });
  const total=report.reduce((sum,item)=>sum+item.students.length,0);
  if(!total){setNotice("لا يوجد طلاب مسجلون في الحلقات المحددة بتاريخ التحضير.");return}
  const done=format==="pdf"?ui.busy("جارٍ تجهيز دفاتر التحضير..."):()=>{};
  try{
   if(format==="excel"){
    const ExcelJS=(await import("exceljs")).default;const wb=new ExcelJS.Workbook();wb.creator="منظومة عَون الإدارية";wb.title="كشف تحضير الطلاب";wb.created=new Date();
    for(const item of report){
     const ws=wb.addWorksheet(item.className.slice(0,31),{views:[{rightToLeft:true,state:"frozen",ySplit:4}]});
     ws.mergeCells("A1:E1");ws.getCell("A1").value="منظومة عَون الإدارية · مسجد التراحم";ws.getCell("A1").font={bold:true,size:16,color:{argb:"FF174C35"}};
     ws.mergeCells("A2:E2");ws.getCell("A2").value="كشف تحضير الطلاب — "+item.className;ws.getCell("A2").font={bold:true,size:14};
     ws.mergeCells("A3:E3");ws.getCell("A3").value="تاريخ التحضير: "+prepDate+" | عدد الطلاب: "+item.students.length;
     ws.addRow(["م","اسم الطالب","الحالة","ملاحظات","توقيع"]);
     item.students.forEach(student=>ws.addRow([student.number,student.name,student.status,student.notes,""]));
     ws.columns=[{width:8},{width:34},{width:18},{width:32},{width:22}];
     ws.getRow(4).height=28;ws.getRow(4).eachCell(cell=>{cell.font={bold:true,color:{argb:"FFFFFFFF"}};cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF174C35"}};cell.alignment={horizontal:"center",vertical:"middle"}});
     for(let row=5;row<=ws.rowCount;row++){ws.getRow(row).height=25;ws.getRow(row).eachCell(cell=>{cell.alignment={horizontal:"right",vertical:"middle",wrapText:true};cell.border={bottom:{style:"thin",color:{argb:"FFDCE6D8"}}};if(row%2===0)cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFF5F8F3"}}})}
     ws.autoFilter={from:"A4",to:"E"+Math.max(4,ws.rowCount)};ws.pageSetup={orientation:"portrait",paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0};
    }
    const blob=new Blob([await wb.xlsx.writeBuffer()],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="كشوف-تحضير-الطلاب-"+prepDate+".xlsx";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
   }else{
    const esc=value=>String(value??"—").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
    const calendar=getCalendar(),pages=[];
    for(const cls of selectedClasses){
     const classRecords=attendance.filter(row=>row.class_id===cls.id);
     const monthMap=new Map();
     classRecords.forEach(row=>{const h=calendar.fromISO(row.attendance_date);if(!h)return;const key=h.year+"-"+String(h.month).padStart(2,"0");if(!monthMap.has(key))monthMap.set(key,{year:h.year,month:h.month,label:calendar.months[h.month-1]+" "+h.year+" "+calendar.suffix})});
     const months=[...monthMap.values()].sort((a,b)=>(b.year*12+b.month)-(a.year*12+a.month));
     for(const month of months){
      const grid=calendar.grid(month.year,month.month),days=grid.days.filter(day=>(!from||day.iso>=from)&&(!to||day.iso<=to));
      if(!days.length)continue;
      const first=grid.days[0]?.iso,last=grid.days.at(-1)?.iso;
      const students=scopedStudents.filter(student=>data.enrollments.some(enrollment=>enrollment.student_id===student.id&&enrollment.class_id===cls.id&&enrollment.start_date<=last&&(!enrollment.end_date||enrollment.end_date>=first)));
      if(!students.length)continue;
      const marks=new Map(classRecords.filter(row=>row.attendance_date>=first&&row.attendance_date<=last).map(row=>[row.attendance_date+"|"+row.student_id,row.status]));
      pages.push(`<article class="sheet"><header><b>منظومة عَون الإدارية · مسجد التراحم</b><h1>دفتر التحضير الشهري</h1><div class="meta"><strong>المستوى / الحلقة: ${esc(cls.name)}</strong><strong>الشهر: ${esc(month.label)}</strong></div></header><table><thead><tr><th class="number">م</th><th class="name">اسم الطالب</th>${days.map(day=>`<th>${day.day}</th>`).join("")}</tr><tr><th></th><th></th>${days.map(day=>`<th>${WEEKDAYS_SHORT[(new Date(day.iso+"T00:00:00Z").getUTCDay()+1)%7]}</th>`).join("")}</tr></thead><tbody>${students.map((student,index)=>`<tr><td>${index+1}</td><td class="name">${esc(nameOf(student))}</td>${days.map(day=>{const status=marks.get(day.iso+"|"+student.id);return `<td>${day.iso>todayISO()?"":status==="present"?"✓":status==="absent"?"غ":status?(attendanceLabels[status]||status):""}</td>`}).join("")}</tr>`).join("")}</tbody></table><footer>منظومة عَون الإدارية · مسجد التراحم</footer></article>`);
     }
    }
    if(!pages.length){setNotice("لا توجد دفاتر حضور ضمن الحلقات والفلاتر المحددة.");return}
    const root=document.createElement("div");root.dir="rtl";root.style.cssText="position:fixed;left:-20000px;top:0;width:1100px;background:#fff";
    root.innerHTML=`<style>@page{size:A4 landscape;margin:8mm}*{box-sizing:border-box}.sheet{width:1100px;min-height:760px;padding:24px;background:#fff;color:#202820;direction:rtl;font-family:Arial,Tahoma,sans-serif;display:flex;flex-direction:column;page-break-after:always}.sheet header{border-bottom:4px solid #42c82d;padding-bottom:12px;margin-bottom:16px}.sheet header b{color:#279a25;font-size:15px}.sheet h1{color:#174c35;font-size:25px;margin:8px 0}.meta{display:flex;gap:30px;color:#174c35;font-size:16px}.sheet table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:10px}.sheet th{background:#174c35;color:white;padding:7px 2px;border:1px solid #174c35}.sheet td{padding:5px 1px;border:1px solid #dce5dc;text-align:center;height:27px}.sheet tr:nth-child(even){background:#f5f8f3}.sheet th.name,.sheet td.name{width:150px;text-align:right;padding-right:8px;font-weight:bold}.sheet th.number,.sheet td:first-child{width:28px}.sheet footer{margin-top:auto;padding-top:10px;border-top:1px solid #dce6d8;text-align:center;color:#68756c;font-size:11px}</style>${pages.join("")}`;
    document.body.appendChild(root);
    try{const [{default:html2canvas},{jsPDF}]=await Promise.all([import("html2canvas"),import("jspdf")]);const pdf=new jsPDF({orientation:"landscape",unit:"mm",format:"a4",compress:true}),nodes=[...root.querySelectorAll(".sheet")];for(let i=0;i<nodes.length;i++){const canvas=await html2canvas(nodes[i],{scale:1.5,backgroundColor:"#fff",logging:false});if(i)pdf.addPage("a4","landscape");pdf.addImage(canvas.toDataURL("image/jpeg",.94),"JPEG",0,0,297,210,undefined,"FAST")}pdf.save("دفاتر-التحضير-"+today()+".pdf");setNotice(`تم تصدير ${nodes.length} دفترًا شهريًا للحلقات المحددة بالترتيب.`)}finally{root.remove()}

   }
   setNotice(`تم تصدير ${report.length} كشفًا لـ ${total} طالبًا.`);
  }catch(error){console.error("Preparation export failed",error);setNotice("تعذر إنشاء ملف التحضير. حاول مرة أخرى.")}finally{done()}
 }
 function openForm(kind){setForm(f=>({...f,class_id:"",student_id:"",exam_id:"",attendance_date:today(),record_date:today(),note_date:today(),exam_date:today()}));setModal(kind)}
 async function submit(e){e.preventDefault();let op=modal,p={...form};if(op==="attendance")delete p.record_date;if(op==="memorization")delete p.attendance_date;if(op==="note")delete p.attendance_date;if(op==="exam")delete p.student_id;if(op==="exam_result"){const selectedExam=data.exams.find(x=>x.id===p.exam_id);if(!selectedExam){setNotice("اختر اختبارًا صحيحًا أولًا.");return}p.class_id=selectedExam.class_id;}await save(op,p)}
 function exportRows(){
  const rows=(arr,cols)=>arr.map(x=>Object.fromEntries(cols.map(([k,label,fn])=>[label,fn?fn(x):x[k]??""])));
  const stats=scopedStudents.map(s=>{const a=attendance.filter(r=>r.student_id===s.id),m=memorization.filter(r=>r.student_id===s.id),scores=resultsFiltered.filter(r=>r.student_id===s.id);return {"الطالب":nameOf(s)||"اسم غير مضاف","الحضور":a.filter(r=>r.status==="present").length,"الغياب":a.filter(r=>r.status==="absent").length,"نسبة الحضور":a.length?Math.round(a.filter(r=>r.status==="present").length/a.length*100)+"%":"—","الحفظ والمراجعة":m.length,"متوسط الاختبارات":scores.length?Math.round(scores.reduce((n,r)=>n+Number(r.score||0),0)/scores.length*10)/10:"—","يحتاج متابعة":m.some(r=>r.verbal_rating==="needs_improvement")||Boolean(a.length&&a.filter(r=>r.status==="absent").length/a.length>=.3)?"نعم":"لا"}});
  return [
   {name:"بيانات التقرير",rows:[{"البيان":"نوع الملف","القيمة":"تقرير شامل للسجلات التعليمية"},{"البيان":"الحلقات المشمولة","القيمة":classFilter==="all"?"جميع الحلقات":classMap[classFilter]||"—"},{"البيان":"الطلاب المشمولون","القيمة":studentFilter==="all"?"جميع الطلاب":studentMap[studentFilter]||"—"},{"البيان":"من تاريخ","القيمة":from?formatDate(from):"بداية السجلات"},{"البيان":"إلى تاريخ","القيمة":to?formatDate(to):"حتى تاريخ التصدير"},{"البيان":"تاريخ إنشاء الملف","القيمة":formatDate(today())}]},
   {name:"الملخص",rows:[{"المؤشر":"عدد الطلاب","القيمة":scopedStudents.length},{"المؤشر":"سجلات الحضور","القيمة":attendance.length},{"المؤشر":"الحضور","القيمة":attendance.filter(x=>x.status==="present").length},{"المؤشر":"الغياب","القيمة":attendance.filter(x=>x.status==="absent").length},{"المؤشر":"نسبة الحضور","القيمة":attendanceRate+"%"},{"المؤشر":"الحفظ والمراجعة","القيمة":memorization.length},{"المؤشر":"الاختبارات","القيمة":examsFiltered.length},{"المؤشر":"نتائج الاختبارات","القيمة":resultsFiltered.length},{"المؤشر":"متوسط الدرجات","القيمة":averageScore+"%"},{"المؤشر":"حالات تحتاج متابعة","القيمة":followUpStudents.length},{"المؤشر":"ملاحظات المعلمين","القيمة":notes.length}]},
   {name:"مؤشرات الطلاب",rows:stats},
   {name:"الطلاب",rows:rows(scopedStudents,[["id","معرّف الطالب"],["first_name","الاسم الأول"],["middle_name","الاسم الأوسط"],["last_name","اسم العائلة"],["birth_date","تاريخ الميلاد"],["gender","الجنس",x=>x.gender==="male"?"ذكر":x.gender==="female"?"أنثى":"غير محدد"]])},
   {name:"الحضور",rows:rows(attendance,[["attendance_date","التاريخ"],["student_id","الطالب",x=>studentMap[x.student_id]||"—"],["class_id","الحلقة",x=>classMap[x.class_id]||"—"],["status","الحالة",x=>attendanceLabels[x.status]||x.status],["notes","ملاحظات"]])},
   {name:"الحفظ والمراجعة",rows:rows(memorization,[["record_date","التاريخ"],["student_id","الطالب",x=>studentMap[x.student_id]||"—"],["class_id","الحلقة",x=>classMap[x.class_id]||"—"],["record_type","النوع",x=>memorizationLabels[x.record_type]||x.record_type],["surah_number","السورة",x=>surahName(x.surah_number)],["from_ayah","من آية"],["to_ayah","إلى آية"],["verbal_rating","الإتقان",x=>ratingLabels[x.verbal_rating]||x.verbal_rating],["notes","ملاحظات"]])},
   {name:"الاختبارات",rows:rows(examsFiltered,[["exam_date","التاريخ"],["title","الاختبار"],["class_id","الحلقة",x=>classMap[x.class_id]||"—"],["description","الوصف"]])},
   {name:"النتائج",rows:resultsFiltered.map(r=>({"الاختبار":data.exams.find(e=>e.id===r.exam_id)?.title||"—","الطالب":studentMap[r.student_id]||"—","الدرجة":Number(r.score||0),"ملاحظات":r.notes||""}))},
   {name:"ملاحظات المعلمين",rows:rows(notes,[["note_date","التاريخ"],["student_id","الطالب",x=>studentMap[x.student_id]||"—"],["class_id","الحلقة",x=>classMap[x.class_id]||"—"],["note","الملاحظة"]])},
   {name:"سجل التدقيق",rows:rows(data.auditLogs||[],[["created_at","وقت العملية"],["record_table","نوع السجل"],["record_id","معرّف السجل"],["action","العملية"],["changed_by_name","بواسطة"]])}
  ];
 }
 async function exportAttendancePdf(){
  if(!prepClass){setNotice("اختر الحلقة أولًا من دفتر التحضير الشهري.");return}
  if(exportLock.current)return;exportLock.current=true;const done=ui.busy("جارٍ تجهيز كشف الحضور...");let root=null;
  try{
   const cls=data.classes.find(x=>x.id===prepClass);if(!cls)throw new Error("الحلقة المحددة غير موجودة.");
   const calendar=getCalendar(),records=data.attendance.filter(r=>r.class_id===prepClass),monthsMap=new Map();
   for(const r of records){const h=calendar.fromISO(r.attendance_date);if(h){const k=h.year+"-"+String(h.month).padStart(2,"0");monthsMap.set(k,{year:h.year,month:h.month,label:calendar.months[h.month-1]+" "+h.year+" "+calendar.suffix})}}
   const months=[...monthsMap.entries()].sort((a,b)=>b[0].localeCompare(a[0])).map(x=>x[1]);if(!months.length)throw new Error("لا توجد سجلات تحضير لهذه الحلقة.");
   const students=data.students.filter(st=>data.enrollments.some(e=>e.student_id===st.id&&e.class_id===prepClass));
   const esc=v=>String(v??"—").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
   const pages=months.map(month=>{const grid=calendar.grid(month.year,month.month),start=grid.days[0]?.iso,end=grid.days.at(-1)?.iso,eligible=students.filter(st=>data.enrollments.some(e=>e.student_id===st.id&&e.class_id===prepClass&&e.start_date<=end&&(!e.end_date||e.end_date>=start))),marks=new Map(records.filter(r=>r.attendance_date>=start&&r.attendance_date<=end).map(r=>[r.attendance_date+"|"+r.student_id,r.status]));return `<article class="sheet"><header><b>منظومة عَون الإدارية · مسجد التراحم</b><h1>كشف الحضور</h1><div class="meta"><strong>الحلقة: ${esc(cls.name)}</strong><strong>الشهر: ${esc(month.label)}</strong></div></header><table><thead><tr><th class="name">اسم الطالب</th>${grid.days.map(d=>`<th>${d.day}</th>`).join("")}<th>الحضور</th></tr></thead><tbody>${eligible.map(st=>{const count=grid.days.filter(d=>d.iso<=todayISO()&&marks.get(d.iso+"|"+st.id)==="present").length;return `<tr><td class="name">${esc(nameOf(st))}</td>${grid.days.map(d=>{const v=marks.get(d.iso+"|"+st.id);return `<td>${d.iso>todayISO()?"—":v==="present"?"✓":v==="absent"?"غ":""}</td>`}).join("")}<td>${count} / ${grid.days.filter(d=>d.iso<=todayISO()).length}</td></tr>`}).join("")}</tbody></table><footer>منظومة عَون الإدارية · مسجد التراحم</footer></article>`}).join("");
   root=document.createElement("div");root.dir="rtl";root.style.cssText="position:fixed;left:-30000px;top:0;width:1100px;background:#fff";
   root.innerHTML=`<style>@page{size:A4 landscape;margin:8mm}*{box-sizing:border-box}.sheet{width:1100px;min-height:760px;padding:24px;background:#fff;color:#202820;direction:rtl;font-family:Arial,Tahoma,sans-serif;display:flex;flex-direction:column;page-break-after:always}.sheet header{border-bottom:4px solid #42c82d;padding-bottom:12px;margin-bottom:16px}.sheet header b{color:#279a25;font-size:15px}.sheet h1{color:#174c35;font-size:25px;margin:8px 0}.meta{display:flex;gap:30px;color:#174c35;font-size:16px}.sheet table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:10px}.sheet th{background:#174c35;color:white;padding:7px 2px;border:1px solid #174c35}.sheet td{padding:5px 1px;border:1px solid #dce5dc;text-align:center;height:27px}.sheet tr:nth-child(even){background:#f5f8f3}.sheet th.name,.sheet td.name{width:150px;text-align:right;padding-right:8px;font-weight:bold}.sheet footer{margin-top:auto;padding-top:10px;border-top:1px solid #dce6d8;text-align:center;color:#68756c;font-size:11px}</style>${pages}`;
   document.body.appendChild(root);const [{default:html2canvas},{jsPDF}]=await Promise.all([import("html2canvas"),import("jspdf")]);const pdf=new jsPDF({orientation:"landscape",unit:"mm",format:"a4",compress:true}),nodes=[...root.querySelectorAll(".sheet")];
   for(let i=0;i<nodes.length;i++){const canvas=await html2canvas(nodes[i],{scale:1.5,backgroundColor:"#fff",logging:false});if(i)pdf.addPage("a4","landscape");pdf.addImage(canvas.toDataURL("image/jpeg",.94),"JPEG",0,0,297,210,undefined,"FAST")}
   pdf.save("كشف-الحضور-"+cls.name+".pdf");setNotice("تم تصدير كشف حضور "+cls.name+" لعدد "+months.length+" شهرًا، من الأحدث إلى الأقدم.");
  }catch(error){console.error("Attendance PDF export",error);setNotice(error.message||"تعذر إنشاء كشف الحضور.");}
  finally{root?.remove();done();exportLock.current=false}
 }
 async function exportPdf(){
  if(exportLock.current)return;exportLock.current=true;const done=ui.busy("جارٍ تجهيز ملف PDF...");
  try{await exportPdfInner()}finally{done();exportLock.current=false}
 }
 async function exportPdfInner(){
  let root=null;
  try{
   const esc=v=>String(v??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
   const sheets=exportRows(),summary=sheets[1].rows,pages=[];
   const head=(title,sub)=>`<header><b>منظومة عَون الإدارية · مسجد التراحم</b><h1>${esc(title)}</h1><p>${esc(sub)}</p></header>`;
   const meta=[["الحلقات",classFilter==="all"?"جميع الحلقات":classMap[classFilter]||"—"],["الطلاب",studentFilter==="all"?"جميع الطلاب":studentMap[studentFilter]||"—"],["من تاريخ",from?formatDate(from):"بداية السجلات"],["إلى تاريخ",to?formatDate(to):"حتى تاريخ التصدير"],["تاريخ الإنشاء",formatDate(today())]];
   pages.push(`<article class="p"><div>${head("تقرير السجل التعليمي","تقرير شامل وفق عوامل التصفية المحددة")}<div class="meta">${meta.map(([k,v])=>`<div><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join("")}</div><h2>ملخص المؤشرات</h2><div class="stats">${summary.map(x=>`<div><small>${esc(x["المؤشر"])}</small><strong>${esc(x["القيمة"])}</strong></div>`).join("")}</div></div><footer>منظومة عَون الإدارية · مسجد التراحم</footer></article>`);
   for(const sheet of sheets.slice(2)){
    if(sheet.name==="الحضور"){
     const calendar=getCalendar(),classes=data.classes.filter(cls=>classFilter==="all"||cls.id===classFilter);
     for(const cls of classes){
      const classRecords=attendance.filter(row=>row.class_id===cls.id);
      const monthMap=new Map();
      classRecords.forEach(row=>{const h=calendar.fromISO(row.attendance_date);if(h){const key=h.year+"-"+String(h.month).padStart(2,"0");if(!monthMap.has(key))monthMap.set(key,{year:h.year,month:h.month,label:calendar.months[h.month-1]+" "+h.year+" "+calendar.suffix})}});
      const months=[...monthMap.values()].sort((a,b)=>(b.year*12+b.month)-(a.year*12+a.month));
      for(const month of months){
       const grid=calendar.grid(month.year,month.month),days=grid.days.filter(day=>(!from||day.iso>=from)&&(!to||day.iso<=to));
       if(!days.length)continue;
       const first=grid.days[0]?.iso,last=grid.days.at(-1)?.iso;
       const students=scopedStudents.filter(student=>data.enrollments.some(enrollment=>enrollment.student_id===student.id&&enrollment.class_id===cls.id&&enrollment.start_date<=last&&(!enrollment.end_date||enrollment.end_date>=first)));
       if(!students.length)continue;
       const marks=new Map(classRecords.filter(row=>row.attendance_date>=first&&row.attendance_date<=last).map(row=>[row.attendance_date+"|"+row.student_id,row.status]));
       pages.push(`<article class="p attendance-book"><header><b>دفتر التحضير الشهري</b><h1>${esc(cls.name)}</h1><p>${esc(month.label)}</p></header><table><thead><tr><th class="book-number">م</th><th class="book-name">اسم الطالب</th>${days.map(day=>`<th>${day.day}</th>`).join("")}</tr><tr><th></th><th></th>${days.map(day=>`<th>${WEEKDAYS_SHORT[(new Date(day.iso+"T00:00:00Z").getUTCDay()+1)%7]}</th>`).join("")}</tr></thead><tbody>${students.map((student,index)=>`<tr><td>${index+1}</td><td class="book-name">${esc(nameOf(student))}</td>${days.map(day=>{const status=marks.get(day.iso+"|"+student.id);return `<td>${day.iso>todayISO()?"":status==="present"?"✓":status==="absent"?"غ":status?(attendanceLabels[status]||status):""}</td>`}).join("")}</tr>`).join("")}</tbody></table><footer>${esc(cls.name)} · ${esc(month.label)}</footer></article>`);
      }
     }
     continue;
    }
    const rows=sheet.rows||[],keys=rows.length?Object.keys(rows[0]):["البيان"],parts=rows.length?Array.from({length:Math.ceil(rows.length/12)},(_,i)=>rows.slice(i*12,(i+1)*12)):[[]];
    parts.forEach((part,i)=>pages.push(`<article class="p">${head(sheet.name+(parts.length>1?" · متابعة "+(i+1):""),"السجلات التفصيلية · إجمالي القسم: "+rows.length)}<table><thead><tr>${keys.map(k=>`<th>${esc(k)}</th>`).join("")}</tr></thead><tbody>${part.length?part.map(row=>`<tr>${keys.map(k=>`<td>${esc(row[k])}</td>`).join("")}</tr>`).join(""):`<tr><td colspan="${keys.length}">لا توجد بيانات ضمن النطاق المحدد</td></tr>`}</tbody></table><footer>منظومة عَون الإدارية · مسجد التراحم</footer></article>`));
   }
   root=document.createElement("div");root.dir="rtl";root.style.cssText="position:fixed;left:-20000px;top:0;width:1100px";
   root.innerHTML=`<style>.p{width:1100px;height:760px;box-sizing:border-box;padding:40px 46px;background:white;color:#202820;direction:rtl;font-family:Arial,Tahoma,sans-serif;display:flex;flex-direction:column;overflow:hidden}.p header{border-bottom:5px solid #42c82d;padding-bottom:18px;margin-bottom:20px}.p header b{font-size:19px;color:#279a25}.p h1{font-size:31px;color:#174c35;margin:10px 0 5px}.p header p{font-size:16px;color:#68756c;margin:0}.p .meta,.p .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:20px}.p .meta div,.p .stats div{background:#f1f6ef;border:1px solid #dce6d8;border-radius:9px;padding:13px}.p small{display:block;color:#68756c;font-size:14px;margin-bottom:7px}.p .meta b,.p .stats strong{font-size:17px;color:#174c35}.p h2{font-size:22px;color:#174c35;margin:4px 0 12px}.p table{width:100%;border-collapse:collapse;font-size:15px}.p th{background:#174c35;color:white;padding:13px 11px;text-align:right;border:1px solid #174c35}.p td{padding:12px 11px;border:1px solid #dce5dc;text-align:right;line-height:1.45;overflow-wrap:anywhere}.p tbody tr:nth-child(even){background:#f5f8f3}.p.attendance-book table{table-layout:fixed;font-size:9px}.p.attendance-book th,.p.attendance-book td{padding:5px 2px;text-align:center;line-height:1.2}.p.attendance-book th.book-name,.p.attendance-book td.book-name{width:145px;text-align:right;font-weight:bold}.p.attendance-book th.book-number,.p.attendance-book td:first-child{width:25px}.p footer{margin-top:auto;padding-top:12px;border-top:1px solid #dce6d8;text-align:center;color:#68756c;font-size:12px}</style>${pages.join("")}`;
   document.body.appendChild(root);const [{default:html2canvas},{jsPDF}]=await Promise.all([import("html2canvas"),import("jspdf")]);const pdf=new jsPDF({orientation:"landscape",unit:"mm",format:"a4",compress:true}),nodes=[...root.querySelectorAll(".p")];
   for(let i=0;i<nodes.length;i++){const c=await html2canvas(nodes[i],{scale:1.8,backgroundColor:"#fff",useCORS:true,logging:false});if(i)pdf.addPage("a4","landscape");pdf.addImage(c.toDataURL("image/jpeg",.96),"JPEG",0,0,297,210,undefined,"FAST")}
   pdf.save("تقرير-السجل-التعليمي-"+today()+".pdf");setNotice("تم إنشاء التقرير في "+nodes.length+" صفحات واضحة وتنزيله مباشرة.");
  }catch(e){console.error("PDF export",e);setNotice("تعذر إنشاء ملف PDF. حاول مرة أخرى.")}finally{root?.remove()}
 }
 const attendanceRate=attendance.length?Math.round(attendance.filter(x=>x.status==="present").length/attendance.length*100):0;
 const averageScore=resultsFiltered.length?Math.round((resultsFiltered.reduce((sum,row)=>sum+Number(row.score||0),0)/resultsFiltered.length)*10)/10:0;
 const followUpStudents=useMemo(()=>scopedStudents.map(student=>{
   const studentAttendance=attendance.filter(row=>row.student_id===student.id);
   const absent=studentAttendance.filter(row=>row.status==="absent").length;
   const studentMem=memorization.filter(row=>row.student_id===student.id);
   const needsReview=studentMem.some(row=>row.verbal_rating==="needs_improvement");
   const absentRate=studentAttendance.length?absent/studentAttendance.length:0;
   return {student,absent,attendanceCount:studentAttendance.length,needsReview,absentRate,memorizationCount:studentMem.length};
 }).filter(row=>row.needsReview||row.absentRate>=0.3).sort((a,b)=>Number(b.needsReview)-Number(a.needsReview)||b.absentRate-a.absentRate),[scopedStudents,attendance,memorization]);
 const topStudents=useMemo(()=>scopedStudents.map(student=>{
   const studentMem=memorization.filter(row=>row.student_id===student.id).length;
   const studentScores=resultsFiltered.filter(row=>row.student_id===student.id);
   const avg=studentScores.length?studentScores.reduce((sum,row)=>sum+Number(row.score||0),0)/studentScores.length:0;
   return {student,count:studentMem,average:avg};
 }).sort((a,b)=>b.count-a.count||b.average-a.average).slice(0,5),[scopedStudents,memorization,resultsFiltered]);
 const formActivityDate=modal==="attendance"?form.attendance_date:modal==="memorization"?form.record_date:modal==="note"?form.note_date:modal==="exam_result"?(data.exams.find(x=>x.id===form.exam_id)?.exam_date||today()):today();
 const formClassId=modal==="exam_result"?(data.exams.find(x=>x.id===form.exam_id)?.class_id||""):form.class_id;
 const guardianHijri=getCalendar().fromISO(todayISO());
 const guardianMonthDays=guardianHijri?getCalendar().grid(guardianHijri.year,guardianHijri.month).days:[];
 const guardianCurrentMonthStart=guardianMonthDays[0]?.iso||todayISO();
 const guardianCards=data.guardianEvaluationMonthStart===guardianCurrentMonthStart?(data.guardianEvaluationCards||[]):[];
 const studentOptions=useMemo(()=>data.students.filter(student=>data.enrollments.some(enrollment=>enrollment.student_id===student.id&&enrollment.class_id===formClassId&&enrollment.start_date<=formActivityDate&&(!enrollment.end_date||enrollment.end_date>=formActivityDate))),[data.students,data.enrollments,formClassId,formActivityDate]);
 if(profile.role==="guardian") return <main className="records-page guardian-evaluation-page" dir="rtl">
  <AppHeader profile={profile}/>
  <section className="guardian-evaluation-heading"><small>منظومة عَون · متابعة الأبناء</small><h1>إنجاز أبنائك هذا الشهر</h1><p>تظهر هنا نقاط أبنائك في التقييم التربوي للشهر الهجري الحالي فقط.</p><span className="guardian-month-chip">{data.guardianEvaluationMonth||"الشهر الحالي"}</span></section>
  {loading?<div className="records-empty">جارٍ تحميل نقاط الأبناء...</div>:loadError?<div className="records-empty">{loadError}<button type="button" className="records-retry" onClick={reload}>إعادة المحاولة</button></div>:
   <section className="guardian-evaluation-grid">
    {guardianCards.map(child=><article className={"guardian-child-card "+(child.isTopThree?"guardian-child-winner":"")} key={child.student_id}>
     {child.isTopThree&&<div className="guardian-award-art" aria-hidden="true"><svg viewBox="0 0 120 110" fill="none"><path d="M39 20h42v26c0 17-9 28-21 28S39 63 39 46V20Z" fill="#F4C85A" stroke="#B98524" strokeWidth="2.5"/><path d="M39 27H22v9c0 14 9 22 22 22M81 27h17v9c0 14-9 22-22 22" stroke="#D9A83D" strokeWidth="7" strokeLinecap="round"/><path d="M60 74v13M43 88h34M49 96h22" stroke="#B98524" strokeWidth="5" strokeLinecap="round"/><path d="m60 28 3.4 7 7.7 1.1-5.6 5.5 1.3 7.8-6.8-3.7-6.8 3.7 1.3-7.8-5.6-5.5 7.7-1.1Z" fill="#FFF5C9"/></svg></div>}
     <div className="guardian-child-card-head"><div><small>نتيجة التقييم التربوي</small><h2>{child.name}</h2></div>{child.isTopThree&&<span className="guardian-winner-star" aria-label="من الأوائل"><svg viewBox="0 0 24 24"><path d="m12 2 3 6.1 6.7 1-4.9 4.8 1.2 6.8-6-3.2-6 3.2 1.2-6.8-4.9-4.8 6.7-1Z"/></svg></span>}</div>
     {child.eligible?<><div className="guardian-points"><strong>{child.grade}</strong><span>نقطة من 100</span></div><div className="guardian-progress"><span style={{width:child.coverage+"%"}}/></div><small className="guardian-coverage">اكتمال التقييم {child.coverage}%</small>
      {child.isTopThree?<div className="guardian-congratulation"><strong>مبارك! ابنكم من الأوائل</strong><span>حصل على المركز {child.rank} هذا الشهر. نبارك له هذا التميز ونتمنى له دوام التوفيق.</span></div>:<p className="guardian-encouragement">واصلوا تشجيعه؛ كل خطوة في طريق التميز تستحق التقدير.</p>}
     </>:<div className="guardian-no-score">لم يكتمل تقييم هذا الشهر بعد. ستظهر النقاط والترتيب عند توفر تقييمات كافية.</div>}
    </article>)}
    {!guardianCards.length&&<div className="records-empty">لا توجد نتائج تقييم مسجلة لأبنائك في هذا الشهر حتى الآن.</div>}
   </section>}
  <p className="guardian-evaluation-note">تُحدَّث النتيجة خلال الشهر الحالي، وتُستبدل تلقائيًا بنتيجة الشهر الجديد عند بدايته.</p>
 </main>;
 return <main className="records-page" dir="rtl">
  {notice&&<div className="records-toast" role="status">{notice}<button onClick={()=>setNotice("")} aria-label="إغلاق"><CloseIcon size={16}/></button></div>}
  <AppHeader profile={profile} />
  <OfflineSyncBar status={syncStatus} onOpenReview={()=>{setTab("attendance");setTimeout(()=>document.getElementById("sync-review")?.scrollIntoView({behavior:"smooth"}),80)}}/>
  <section className="records-page-heading"><div><small>منظومة عَون · مسجد التراحم</small><h1>السجل التعليمي</h1><p>إدارة ومتابعة رحلة الطالب التعليمية</p></div><div className="records-export-group"><button className="records-export records-export-pdf" onClick={exportPdf}>تصدير شامل</button></div></section>
  <section className="records-status"><span className="status-dot"></span>{typeof navigator!=="undefined"&&!navigator.onLine?"وضع دون اتصال · السجلات الجديدة تحفظ محليًا":"متصل · يتم التحقق من الحساب ومزامنة السجلات"}<span>بانتظار المزامنة: {syncStatus.pending}</span>{syncStatus.needsReview>0&&<strong>تحتاج مراجعة: {syncStatus.needsReview}</strong>}{syncStatus.failed>0&&<strong>فشلت: {syncStatus.failed}</strong>}<button type="button" onClick={reload}>تحديث السجلات</button></section>
  {canWrite&&<SyncReviewPanel accountId={profile.id} studentMap={studentMap} classMap={classMap} readOnly={!canWrite}/>}
  <section className="records-filters"><label>الحلقة<select value={classFilter} onChange={e=>setClassFilter(e.target.value)}><option value="all">كل الحلقات</option>{data.classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>الطالب<select value={studentFilter} onChange={e=>setStudentFilter(e.target.value)}><option value="all">كل الطلاب</option>{scopedStudents.map(s=><option key={s.id} value={s.id}>{nameOf(s)}</option>)}</select></label><label>من تاريخ<DateField value={from} onChange={e=>setFrom(e.target.value)}/></label><label>إلى تاريخ<DateField value={to} onChange={e=>setTo(e.target.value)}/></label></section>
  <section className="records-kpis"><article><small>الطلاب</small><strong>{scopedStudents.length}</strong><span>ضمن النطاق المحدد</span></article><article><small>نسبة الحضور</small><strong>{attendanceRate}%</strong><span>{attendance.length} سجل حضور</span></article><article><small>الحفظ والمراجعة</small><strong>{memorization.length}</strong><span>سجل تعليمي</span></article><article><small>متوسط الاختبارات</small><strong>{averageScore}%</strong><span>{resultsFiltered.length} نتيجة مسجلة</span></article><article><small>يحتاجون متابعة</small><strong>{followUpStudents.length}</strong><span>حسب الحضور ومستوى الإتقان</span></article></section>
  <nav className="records-tabs">{[["overview","نظرة عامة"],["attendance","تحضير الطلاب"],...(canSeeDailyEvaluations?[["daily-evaluations","التقييم التربوي"]]:[]),["memorization","الحفظ والمراجعة"],["exams","الاختبارات والنتائج"],["notes","ملاحظات المعلمين"],["audit","سجل التغييرات"]].map(([k,v])=><button className={tab===k?"active":""} key={k} onClick={()=>setTab(k)}>{v}</button>)}</nav>
  {canWrite&&<div className="records-actions">{[["memorization","تسجيل حفظ / مراجعة"],["exam","إنشاء اختبار"],["exam_result","إضافة نتيجة"],["note","إضافة ملاحظة"]].map(([k,v])=><button key={k} onClick={()=>openForm(k)}><PlusIcon size={16}/> {v}</button>)}</div>}
  {loading?<div className="records-empty">جارٍ تحميل السجلات...</div>:loadError?<div className="records-empty">{loadError}<br/><button type="button" className="records-retry" onClick={reload}>إعادة المحاولة</button></div>:<>
   {tab==="overview"&&<section className="records-panel"><h2>ملخص الأداء التعليمي</h2><div className="records-overview-grid"><div><strong>{attendance.filter(x=>x.status==="present").length}</strong><span>حضور</span></div><div><strong>{attendance.filter(x=>x.status==="absent").length}</strong><span>غياب</span></div><div><strong>{memorization.filter(x=>x.record_type==="new_memorization").length}</strong><span>حفظ جديد</span></div><div><strong>{memorization.filter(x=>x.record_type==="revision").length}</strong><span>مراجعة</span></div></div><h3>آخر السجلات</h3><div className="records-table-wrap"><table><thead><tr><th>التاريخ</th><th>الطالب</th><th>الحلقة</th><th>النوع</th><th>التفاصيل</th></tr></thead><tbody>{[...attendance.map(x=>({...x,_date:x.attendance_date,_type:"حضور",_detail:attendanceLabels[x.status]||x.status})),...memorization.map(x=>({...x,_date:x.record_date,_type:memorizationLabels[x.record_type]||x.record_type,_detail:`سورة ${surahName(x.surah_number)} · الآيات ${x.from_ayah}-${x.to_ayah} · ${ratingLabels[x.verbal_rating]||x.verbal_rating}`})),...notes.map(x=>({...x,_date:x.note_date,_type:"ملاحظة",_detail:x.note}))].sort((a,b)=>(b._date||"").localeCompare(a._date||"")).slice(0,12).map((x,i)=><tr key={x.id||i}><td>{x._date}</td><td>{studentMap[x.student_id]||"—"}</td><td>{classMap[x.class_id]||"—"}</td><td>{x._type}</td><td>{x._detail}</td></tr>)}</tbody></table></div>
    <div className="records-analytics-grid">
     <section className="records-analytics-card"><h3>طلاب يحتاجون إلى متابعة</h3>{followUpStudents.length?<div className="records-analytics-list">{followUpStudents.slice(0,8).map(row=><div key={row.student.id}><strong>{nameOf(row.student)}</strong><span>{row.needsReview?"يحتاج إلى تحسين في الإتقان":`نسبة الغياب ${Math.round(row.absentRate*100)}%`}</span></div>)}</div>:<p className="records-analytics-empty">لا توجد حالات متابعة وفق المؤشرات الحالية.</p>}</section>
     <section className="records-analytics-card"><h3>مؤشرات تقدم الطلاب</h3>{topStudents.length?<div className="records-analytics-list">{topStudents.map(row=><div key={row.student.id}><strong>{nameOf(row.student)}</strong><span>{row.count} سجل حفظ ومراجعة · متوسط الاختبارات {row.average?`${Math.round(row.average*10)/10}%`:"—"}</span></div>)}</div>:<p className="records-analytics-empty">لا توجد بيانات كافية لعرض التقدم بعد.</p>}</section>
    </div>
   </section>}
   {tab==="attendance"&&<section className="records-panel records-attendance-panel">
    <div className="records-panel-heading"><div><h2>دفتر التحضير الشهري</h2></div><span className="records-roster-count">{prepStudents.length} طالب</span></div>
    <div className="records-roster-controls"><label>الحلقة<select value={prepClass} onChange={e=>setPrepClass(e.target.value)}><option value="">اختر الحلقة</option>{data.classes.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><div className="records-month-nav"><button type="button" onClick={()=>moveAttendanceMonth(-1)}>‹</button><select aria-label="اختيار شهر التحضير" value={monthStart} onChange={e=>setPrepDate(e.target.value)}>{monthChoices.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select><button type="button" onClick={()=>moveAttendanceMonth(1)}>›</button></div></div>
    {!prepStudents.length?<div className="records-empty">لا يوجد طلاب مرتبطون بهذه الحلقة حتى الآن.</div>:<>
     <div className="records-month-wrap" dir="rtl"><table className="records-month-table"><thead><tr><th className="records-month-number" rowSpan="2">م</th><th className="records-month-student" rowSpan="2">اسم الطالب</th>{monthGrid.days.map(d=><th key={d.iso} className={d.iso===todayISO()?"is-today":""}>{d.day}</th>)}</tr><tr>{monthGrid.days.map(d=><th key={d.iso} className={d.iso===todayISO()?"is-today":""}>{WEEKDAYS_SHORT[(new Date(d.iso+"T00:00:00Z").getUTCDay()+1)%7]}</th>)}</tr></thead><tbody>{prepStudents.map((st,i)=><tr key={st.id}><td className="records-month-number">{i+1}</td><td className="records-month-student">{nameOf(st)}</td>{monthGrid.days.map(d=>{const key=markKey(d.iso,st.id),mark=attendanceMarks[key];return <td key={d.iso} className={d.iso===todayISO()?"is-today":""}>{d.iso>todayISO()?"-":<button type="button" disabled={!canWrite} className={"records-month-cell "+(mark==="present"?"is-present":mark==="absent"?"is-absent":mark==="excused"?"is-excused":"")} onClick={()=>cycleAttendance(d.iso,st.id)}>{mark==="present"?"✓":mark==="absent"?"غ":mark==="excused"?"مـ":""}</button>}</td>})}</tr>)}</tbody></table></div>
     <p className="records-month-hint">الخانات الفارغة داخل فترة تسجيل الطالب تتحول إلى غ عند الحفظ. أما الأيام السابقة لتاريخ إضافته للنظام فتظل فارغة حتى تحدد حالتها بنفسك. الأيام المستقبلية تظهر (-) ولا تقبل التحضير.</p>
     <button className="records-submit records-roster-save" type="button" disabled={savingSheet||!canWrite} onClick={saveAttendanceSheet}>{savingSheet?"جارٍ الحفظ...":"حفظ دفتر الشهر"}</button>
    </>}
    <div className="records-prep-export"><div className="records-prep-export-heading"><div><strong>تصدير كشوف التحضير</strong><small>حدد الحلقات المطلوبة لتصدير التحضير فقط.</small></div><button type="button" onClick={()=>setPrepExportClasses(prepExportClasses.length===data.classes.length?[]:data.classes.map(x=>x.id))}>{prepExportClasses.length===data.classes.length?"إلغاء تحديد الجميع":"اختيار جميع الحلقات"}</button></div><div className="records-prep-class-options">{data.classes.map(item=><label key={item.id}><input type="checkbox" checked={prepExportClasses.includes(item.id)} onChange={event=>setPrepExportClasses(current=>event.target.checked?[...current,item.id]:current.filter(value=>value!==item.id))}/><span>{item.name}</span></label>)}</div><div className="records-prep-export-footer"><span>تم تحديد {prepExportClasses.length} من {data.classes.length} حلقات</span><div className="records-export-group"><button className="records-export" type="button" onClick={()=>exportPreparation("excel")}>تصدير التحضير Excel</button><button className="records-export records-export-pdf" type="button" onClick={()=>exportPreparation("pdf")}>تصدير التحضير PDF</button></div></div></div>
    

   </section>}
   {tab==="memorization"&&<RecordsTable title="سجل الحفظ والمراجعة" rows={memorization} cols={[["record_date","التاريخ"],["student_id","الطالب",x=>studentMap[x.student_id]],["class_id","الحلقة",x=>classMap[x.class_id]],["record_type","النوع",x=>memorizationLabels[x.record_type]||x.record_type],["surah_number","السورة",x=>surahName(x.surah_number)],["from_ayah","من آية"],["to_ayah","إلى آية"],["verbal_rating","الإتقان",x=>ratingLabels[x.verbal_rating]||x.verbal_rating],["notes","ملاحظات"]]}/>}
   {tab==="exams"&&<><RecordsTable title="الاختبارات" rows={examsFiltered} cols={[["exam_date","التاريخ"],["title","الاختبار"],["class_id","الحلقة",x=>classMap[x.class_id]],["description","الوصف"]]}/><RecordsTable title="نتائج الاختبارات" rows={resultsFiltered} cols={[["student_id","الطالب",x=>studentMap[x.student_id]],["exam_id","الاختبار",x=>data.exams.find(e=>e.id===x.exam_id)?.title||"—"],["score","الدرجة"],["notes","ملاحظات"]]}/></>}
   {tab==="notes"&&<RecordsTable title="ملاحظات المعلمين" rows={notes} cols={[["note_date","التاريخ"],["student_id","الطالب",x=>studentMap[x.student_id]],["class_id","الحلقة",x=>classMap[x.class_id]],["note","الملاحظة"]]}/>}
   {tab==="audit"&&<RecordsTable title="سجل تدقيق العمليات" rows={data.auditLogs||[]} cols={[["created_at","وقت العملية",x=>formatDateTime(x.created_at)],["record_table","نوع السجل"],["action","العملية"],["changed_by_name","بواسطة"],["record_id","معرّف السجل"]]}/>}
   {tab==="daily-evaluations"&&canSeeDailyEvaluations&&<DailyEvaluationsClient profile={profile} initialData={data} onRefresh={()=>reload({silent:true})}/>}
  </>}
  {modal&&<div className="records-modal-backdrop" onClick={()=>!savingRecord&&setModal("")}><form className="records-modal" onSubmit={submit} onClick={e=>e.stopPropagation()}><button type="button" className="modal-close" disabled={savingRecord} onClick={()=>setModal("")} aria-label="إغلاق"><CloseIcon size={18}/></button><h2>{{attendance:"تسجيل الحضور والغياب",memorization:"تسجيل الحفظ والمراجعة",exam:"إنشاء اختبار",exam_result:"إضافة نتيجة اختبار",note:"إضافة ملاحظة تعليمية"}[modal]}</h2>
   {modal!=="exam"&&modal!=="exam_result"&&<label>الحلقة<select required value={form.class_id} onChange={e=>setForm({...form,class_id:e.target.value,student_id:""})}><option value="">اختر الحلقة أولًا</option>{data.classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
   {modal!=="exam"&&<label>الطالب<select required value={form.student_id} disabled={!formClassId||studentOptions.length===0} onChange={e=>setForm({...form,student_id:e.target.value})}><option value="">{!formClassId?"اختر الحلقة أولًا":studentOptions.length?"اختر الطالب":"لا يوجد طلاب مسجلون في هذه الحلقة بهذا التاريخ"}</option>{studentOptions.map(student=><option key={student.id} value={student.id}>{nameOf(student)}</option>)}</select></label>}
   {modal==="attendance"&&<><label>التاريخ<DateField required value={form.attendance_date} onChange={e=>setForm({...form,attendance_date:e.target.value})}/></label><label>الحالة<select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}>{[["present","حاضر"],["absent","غائب"],["late","متأخر"],["excused","مستأذن"]].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label></>}
   {modal==="memorization"&&<><label>التاريخ<DateField required value={form.record_date} onChange={e=>setForm({...form,record_date:e.target.value})}/></label><label>نوع السجل<select value={form.record_type} onChange={e=>setForm({...form,record_type:e.target.value})}><option value="new_memorization">حفظ جديد</option><option value="revision">مراجعة</option></select></label><label>اسم السورة<select required value={form.surah_number} onChange={e=>setForm({...form,surah_number:e.target.value})}>{surahNames.map((name,index)=><option key={name} value={String(index+1)}>{name}</option>)}</select></label><div className="records-two-fields"><label>من آية<input type="number" min="1" required value={form.from_ayah} onChange={e=>setForm({...form,from_ayah:e.target.value})}/></label><label>إلى آية<input type="number" min="1" required value={form.to_ayah} onChange={e=>setForm({...form,to_ayah:e.target.value})}/></label></div><label>مستوى الإتقان<select value={form.verbal_rating} onChange={e=>setForm({...form,verbal_rating:e.target.value})}>{[["excellent","متقن"],["very_good","جيد جدًا"],["good","جيد"],["acceptable","مقبول"],["needs_improvement","يحتاج إلى تحسين"]].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label></>}
   {modal==="note"&&<><label>التاريخ<DateField required value={form.note_date} onChange={e=>setForm({...form,note_date:e.target.value})}/></label><label>الملاحظة<textarea required value={form.note} onChange={e=>setForm({...form,note:e.target.value})}/></label></>}
   {modal==="exam"&&<><label>عنوان الاختبار<input required value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label><label>تاريخ الاختبار<DateField required value={form.exam_date} onChange={e=>setForm({...form,exam_date:e.target.value})}/></label><label>الوصف<textarea value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label></>}
   {modal==="exam_result"&&<><label>الاختبار<select required value={form.exam_id} onChange={e=>setForm({...form,exam_id:e.target.value})}><option value="">اختر الاختبار</option>{data.exams.map(x=><option key={x.id} value={x.id}>{x.title} — {classMap[x.class_id]}</option>)}</select></label><label>الدرجة<input type="number" min="0" step="0.01" required value={form.score} onChange={e=>setForm({...form,score:e.target.value})}/></label></>}
   {!["note"].includes(modal)&&modal!=="exam"&&<label>ملاحظات إضافية<textarea value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></label>}
   <button className="records-submit" type="submit" disabled={savingRecord}>{savingRecord?"جارٍ الحفظ...":"حفظ السجل"}</button></form></div>}
 </main>;
}
function RecordsTable({title,rows,cols}){return <section className="records-panel"><h2>{title}</h2><div className="records-table-wrap"><table><thead><tr>{cols.map(c=><th key={c[0]}>{c[1]}</th>)}</tr></thead><tbody>{rows.length?rows.map((r,i)=><tr key={r.id||i}>{cols.map(c=><td key={c[0]}>{c[2]?c[2](r):/_date$/.test(c[0])?formatDate(r[c[0]]):r[c[0]]??"—"}</td>)}</tr>):<tr><td colSpan={cols.length}>لا توجد سجلات ضمن التصفية الحالية.</td></tr>}</tbody></table></div></section>}