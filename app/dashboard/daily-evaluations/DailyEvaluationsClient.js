"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import EvaluationEntry from "./EvaluationEntry";
import DateField from "../../components/ui/DateField";
import { getCalendar, todayISO } from "../../../lib/dates";
import { exportWorkbook } from "../../../lib/exportUtils";
import { enqueueEducationalOperation, listAllEducationalOperations, readEducationalDraft, writeEducationalDraft } from "../../../lib/educationalOfflineStore";
import { notifyQueueChanged } from "../../../lib/offlineSync";

const today = todayISO();
const criteria = [
  { key: "punctuality", label: "الحضور المبكر", score: "punctuality_score", excused: "punctuality_excused" },
  { key: "behavior", label: "الأدب والسلوك", score: "behavior_score", excused: "behavior_excused" },
  { key: "memorization", label: "تسميع المقرر", score: "memorization_score", excused: "memorization_excused" },
  { key: "appearance", label: "اللبس والنظافة", score: "appearance_score", excused: "appearance_excused" },
  { key: "prayer", label: "الصلاة جماعة", score: "prayer_score", excused: "prayer_excused" },
];
const nameOf = s => s?.full_name || [s?.first_name,s?.middle_name,s?.last_name].filter(Boolean).join(" ") || "—";
const emptyMark = () => ({ scores: { punctuality:"", behavior:"", memorization:"", appearance:"", prayer:"" }, note:"" });
const asValue = (score, excused) => excused ? "excused" : score === null || score === undefined ? "" : String(score);
const percent = n => Number.isFinite(n) ? Math.round(n * 10) / 10 : 0;
function AwardArt({kind="cup"}) {
 return <svg viewBox="0 0 120 110" fill="none" aria-hidden="true">
  <path d="M39 20h42v26c0 17-9 28-21 28S39 63 39 46V20Z" fill="#F4C85A" stroke="#B98524" strokeWidth="2.5"/>
  <path d="M39 27H22v9c0 14 9 22 22 22M81 27h17v9c0 14-9 22-22 22" stroke="#D9A83D" strokeWidth="7" strokeLinecap="round"/>
  <path d="M60 74v14M43 92h34" stroke="#B98524" strokeWidth="5" strokeLinecap="round"/>
  <path d="m60 30 3.8 7.7 8.5 1.2-6.2 6 1.5 8.5-7.6-4-7.6 4 1.5-8.5-6.2-6 8.5-1.2L60 30Z" fill="#FFF7D9"/>
  <path d="m20 13 2.2 4.5 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7L20 13ZM99 8l2 4 4.5.7-3.2 3.1.8 4.5-4.1-2.1-4.1 2.1.8-4.5-3.2-3.1 4.5-.7 2-4Z" fill="#E7B849"/>
  <path d="M13 79h94" stroke="#DCE9DE" strokeWidth="2" strokeLinecap="round"/>
 </svg>;
}

async function applyPendingEvaluations(base, accountId, from, to) {
  let operations = [];
  try { operations = await listAllEducationalOperations(accountId); } catch { return base; }
  const records = [...(base.records || [])];
  for (const operation of operations) {
    if (!["pending","syncing","failed"].includes(operation.status) || operation.operation !== "daily_evaluation_batch") continue;
    const payload = operation.payload || {};
    if (payload.evaluation_date < from || payload.evaluation_date > to) continue;
    for (const item of payload.rows || []) {
      const hasMark = criteria.some(c => item.scores?.[c.key] !== null && item.scores?.[c.key] !== undefined || item.excused?.[c.key] === true) || Boolean(item.note);
      if (!hasMark) continue;
      const row = {
        id: "local-" + operation.operationId + "-" + item.student_id,
        class_id: payload.class_id, student_id: item.student_id,
        evaluation_date: payload.evaluation_date, prayer_applicable: payload.prayer_applicable !== false,
        note: item.note || null, evaluated_by: accountId, updated_at: operation.updatedAt || operation.createdAt,
        student_name: "—"
      };
      for (const c of criteria) {
        const value = item.scores?.[c.key];
        row[c.score] = value === null || value === undefined ? null : Number(value);
        row[c.excused] = item.excused?.[c.key] === true;
      }
      const index = records.findIndex(r => r.class_id === row.class_id && r.student_id === row.student_id && r.evaluation_date === row.evaluation_date);
      if (index >= 0) records[index] = { ...records[index], ...row, student_name: records[index].student_name };
      else records.push(row);
    }
  }
  return { ...base, records };
}

export default function DailyEvaluationsClient({ profile, initialData, onRefresh }) {
  const calendar = getCalendar();
  const [date, setDate] = useState(today);
  const [data, setData] = useState({ classes:[], students:[], enrollments:[], records:[], readOnly:false });
  const [classId, setClassId] = useState("");
  const [drafts, setDrafts] = useState({});
  const [prayerApplicable, setPrayerApplicable] = useState(true);
  const [tab, setTab] = useState("daily");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const hijri = calendar.fromISO(date);
  const grid = hijri ? calendar.grid(hijri.year,hijri.month) : {days:[]};
  const monthStart = grid.days[0]?.iso || date;
  const monthEnd = grid.days.at(-1)?.iso || date;
  const monthLabel = hijri ? calendar.months[hijri.month-1] + " " + hijri.year + " " + calendar.suffix : date;
  const monthChoices = useMemo(() => {
    if (!hijri) return [];
    const out=[];
    for(let delta=-18;delta<=6;delta++){
      const n=hijri.year*12+hijri.month-1+delta,y=Math.floor(n/12),m=((n%12)+12)%12+1,g=calendar.grid(y,m);
      if(g.days.length) out.push({value:g.days[0].iso,label:calendar.months[m-1]+" "+y+" "+calendar.suffix});
    }
    return out;
  },[hijri?.year,hijri?.month]);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const base = {
        classes: initialData?.classes || [],
        students: initialData?.students || [],
        enrollments: initialData?.enrollments || [],
        records: initialData?.dailyEvaluations || [],
        readOnly: Boolean(initialData?.readOnly) || profile.role === "platform_supervisor"
      };
      const visible = await applyPendingEvaluations(base, profile.id, monthStart, monthEnd);
      setData(visible);
      setClassId(current => current && visible.classes.some(x => x.id === current) ? current : visible.classes?.[0]?.id || "");
      setNotice(typeof navigator !== "undefined" && !navigator.onLine
        ? "تعمل دون اتصال من النسخة الموثّقة للسجلات التعليمية. ستُزامن التقييمات المحلية عند عودة الإنترنت."
        : "");
    } catch(e) {
      setError(e.message || "تعذر تجهيز بيانات التقييم.");
    } finally { setLoading(false); }
  },[initialData,monthStart,monthEnd,profile.id,profile.role]);
  useEffect(()=>{load()},[load]);

  const draftKey = classId ? "daily-evaluation|" + classId + "|" + date : "";
  const [draftLoadedKey, setDraftLoadedKey] = useState("");
  const [undo, setUndo] = useState(null);


  const classInfo = data.classes.find(x=>x.id===classId);
  const studentsById = useMemo(()=>new Map(data.students.map(s=>[s.id,s])),[data.students]);
  const roster = useMemo(()=>data.enrollments
    .filter(e=>e.class_id===classId && e.start_date<=date && (!e.end_date || e.end_date>=date))
    .map(e=>studentsById.get(e.student_id)).filter(Boolean)
    .sort((a,b)=>nameOf(a).localeCompare(nameOf(b),"ar")),
  [data.enrollments,classId,date,studentsById]);
  const dailyRecords = useMemo(()=>data.records.filter(r=>r.class_id===classId && r.evaluation_date===date),[data.records,classId,date]);
  const dailyMap = useMemo(()=>new Map(dailyRecords.map(r=>[r.student_id,r])),[dailyRecords]);

  useEffect(()=>{
    let active=true;
    setDraftLoadedKey("");
    if(!classId){setDrafts({});return ()=>{active=false};}
    const existing = dailyRecords[0];
    setPrayerApplicable(existing ? existing.prayer_applicable : true);
    const next={};
    for(const student of roster){
      const r=dailyMap.get(student.id);
      if(!r){next[student.id]=emptyMark();continue;}
      const scores={},notes=r.note||"";
      for(const c of criteria) scores[c.key]=asValue(r[c.score],r[c.excused]);
      next[student.id]={scores,note:notes};
    }
    readEducationalDraft(profile.id,draftKey).then(saved=>{
      if(!active)return;
      setDrafts({...next,...(saved?.cells||{})});
      setDraftLoadedKey(draftKey);
    }).catch(()=>{
      if(!active)return;
      setDrafts(next);
      setDraftLoadedKey(draftKey);
    });
    return ()=>{active=false};
  },[classId,date,data.records,roster,dailyMap,profile.id,draftKey]);

  useEffect(()=>{
    if(!draftKey||draftLoadedKey!==draftKey||data.readOnly)return;
    const timer=setTimeout(()=>writeEducationalDraft(profile.id,draftKey,{cells:drafts}).catch(()=>{}),350);
    return ()=>clearTimeout(timer);
  },[drafts,draftKey,draftLoadedKey,profile.id,data.readOnly]);

  const filteredRoster = useMemo(()=>{
    const q=search.trim();
    return q ? roster.filter(s=>nameOf(s).includes(q)) : roster;
  },[roster,search]);

  const fillEmpty=()=>{
    setUndo({key:draftKey,drafts});
    setDrafts(prev=>{
      const next={...prev};
      roster.forEach(s=>{
        const mark=next[s.id]||emptyMark(),scores={...mark.scores};
        criteria.forEach(c=>{if((c.key!=="prayer"||prayerApplicable)&&(scores[c.key]??"")==="")scores[c.key]="2";});
        next[s.id]={...mark,scores};
      });
      return next;
    });
  };
  const updateMark=(studentId,key,value)=>{
    setUndo(null);
    setDrafts(prev=>({...prev,[studentId]:{...(prev[studentId]||emptyMark()),scores:{...(prev[studentId]?.scores||emptyMark().scores),[key]:value}}}));
  };
  const setAllExcellent=key=>{
    setUndo({key:draftKey,drafts});
    setDrafts(prev=>{
      const next={...prev};
      roster.forEach(s=>{next[s.id]={...(next[s.id]||emptyMark()),scores:{...(next[s.id]?.scores||emptyMark().scores),[key]:key==="prayer"&&!prayerApplicable?"":"2"}}});
      return next;
    });
  };
  const setAllExcused=key=>{
    setUndo({key:draftKey,drafts});
    setDrafts(prev=>{
      const next={...prev};
      roster.forEach(s=>{next[s.id]={...(next[s.id]||emptyMark()),scores:{...(next[s.id]?.scores||emptyMark().scores),[key]:key==="prayer"&&!prayerApplicable?"":"excused"}}});
      return next;
    });
  };

  const save = async()=>{
    if(saving||data.readOnly||draftLoadedKey!==draftKey||date>today||!classId||!roster.length)return;
    setSaving(true);setError("");setNotice("");
    try{
      const rows=roster.map(s=>{
        const mark=drafts[s.id]||emptyMark(),scores={},excused={};
        criteria.forEach(c=>{
          const v=mark.scores?.[c.key]??"";
          scores[c.key]=v==="2"?2:v==="1"?1:v==="0"?0:null;
          excused[c.key]=v==="excused";
        });
        if(!prayerApplicable){scores.prayer=null;excused.prayer=false;}
        return {student_id:s.id,scores,excused,note:mark.note||""};
      });
      const payload={class_id:classId,evaluation_date:date,prayer_applicable:prayerApplicable,rows};
      if(!navigator.onLine){
        await enqueueEducationalOperation({accountId:profile.id,operationId:crypto.randomUUID(),operation:"daily_evaluation_batch",payload});
        await writeEducationalDraft(profile.id,draftKey,{cells:{}});
        setNotice("تم حفظ تقييمات الحلقة على هذا الجهاز. ستُزامن تلقائيًا عند عودة الإنترنت.");
        await notifyQueueChanged(profile.id);
        await load();
        return;
      }
      const response=await fetch("/api/daily-evaluations",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
      const result=await response.json().catch(()=>({}));
      if(!response.ok||!result.success)throw new Error(result.error||"تعذر حفظ التقييم.");
      await writeEducationalDraft(profile.id,draftKey,{cells:{}});
      setNotice("تم حفظ تقييم "+result.saved+" طالبًا في "+classInfo?.name+" بتاريخ "+date+".");
      await onRefresh?.();
    }catch(e){setError(e.message||"تعذر الحفظ.");}
    finally{setSaving(false);}
  };

  const monthRecords = useMemo(()=>data.records.filter(r=>r.class_id===classId),[data.records,classId]);
  const monthDates = useMemo(()=>[...new Set(monthRecords.map(r=>r.evaluation_date))].sort(),[monthRecords]);
  const monthStudents = useMemo(()=>data.enrollments.filter(e=>e.class_id===classId && e.start_date<=monthEnd && (!e.end_date||e.end_date>=monthStart))
    .map(e=>studentsById.get(e.student_id)).filter(Boolean)
    .filter((s,i,a)=>a.findIndex(x=>x.id===s.id)===i)
    .sort((a,b)=>nameOf(a).localeCompare(nameOf(b),"ar")),[data.enrollments,classId,monthStart,monthEnd,studentsById]);
  const monthlyRows = useMemo(()=>monthStudents.map(student=>{
    const enrollment=data.enrollments.filter(e=>e.class_id===classId&&e.student_id===student.id&&e.start_date<=monthEnd&&(!e.end_date||e.end_date>=monthStart));
    const relevantDates=monthDates.filter(d=>enrollment.some(e=>e.start_date<=d&&(!e.end_date||e.end_date>=d)));
    const records=monthRecords.filter(r=>r.student_id===student.id&&relevantDates.includes(r.evaluation_date));
    const byDate=new Map(records.map(r=>[r.evaluation_date,r]));
    let expected=0,covered=0,earned=0,scored=0;
    const stats={punctuality:{earned:0,count:0},behavior:{earned:0,count:0},memorization:{earned:0,count:0},appearance:{earned:0,count:0},prayer:{earned:0,count:0}};
    for(const d of relevantDates){
      const sameDay=monthRecords.filter(r=>r.evaluation_date===d);
      const prayerApplies=sameDay[0]?.prayer_applicable!==false;
      const r=byDate.get(d);
      for(const c of criteria){
        if(c.key==="prayer"&&!prayerApplies)continue;
        expected++;
        if(!r)continue;
        const score=r[c.score],excused=r[c.excused];
        if(score!==null&&score!==undefined){covered++;scored++;earned+=score;stats[c.key].earned+=score;stats[c.key].count++;}
        else if(excused)covered++;
      }
    }
    const coverage=expected?covered/expected*100:0;
    const criterionGrades=criteria.map(c=>stats[c.key].count?stats[c.key].earned/(stats[c.key].count*2)*100:null).filter(v=>v!==null);
    const grade=criterionGrades.length?criterionGrades.reduce((sum,v)=>sum+v,0)/criterionGrades.length:0;
    return {student_id:student.id,name:nameOf(student),expected,covered,coverage:percent(coverage),scored,earned,grade:percent(grade),
      memorization:stats.memorization.count?stats.memorization.earned/stats.memorization.count:-1,
      punctuality:stats.punctuality.count?stats.punctuality.earned/stats.punctuality.count:-1,records:records.length};
  }),[monthStudents,data.enrollments,classId,monthStart,monthEnd,monthDates,monthRecords]);
  const ranked = useMemo(()=>monthlyRows.filter(r=>r.expected>0&&r.scored>0&&r.coverage>=80)
    .sort((a,b)=>b.grade-a.grade||b.memorization-a.memorization||b.punctuality-a.punctuality||a.name.localeCompare(b.name,"ar"))
    .map((r,i,arr)=>({...r,rank:i>0&&r.grade===arr[i-1].grade&&r.memorization===arr[i-1].memorization&&r.punctuality===arr[i-1].punctuality?arr[i-1].rank:i+1})),
  [monthlyRows]);
  const incomplete = monthlyRows.filter(r=>r.expected>0&&r.coverage<80).length;
  const exportExcel=async()=>{
    if(!monthlyRows.length)return;
    const columns=[{header:"م",key:"number",width:7},{header:"اسم الطالب",key:"name",width:28},{header:"النسبة",key:"grade",width:12},{header:"اكتمال التقييم",key:"coverage",width:15},{header:"أيام التقييم",key:"records",width:13},{header:"الحضور المبكر",key:"punctuality",width:15},{header:"الأدب والسلوك",key:"behavior",width:15},{header:"التسميع",key:"memorization",width:13},{header:"اللبس والنظافة",key:"appearance",width:16},{header:"الصلاة جماعة",key:"prayer",width:15}];
    const rows=monthlyRows.map((r,i)=>{
      const byKey=Object.fromEntries(criteria.map(c=>[c.key,(()=>{let sum=0,count=0;monthRecords.filter(x=>x.student_id===r.student_id).forEach(x=>{if(x[c.score]!==null&&x[c.score]!==undefined){sum+=x[c.score];count++}});return count?percent(sum/count/2*100)+"%":"—"})()]));
      return {number:i+1,name:r.name,grade:r.scored? r.grade+"%":"—",coverage:r.coverage+"%",records:r.records,...Object.fromEntries(criteria.map(c=>[c.key,byKey[c.key]]))};
    });
    const detailColumns=[{header:"التاريخ",key:"date",width:14},{header:"اسم الطالب",key:"name",width:28},...criteria.map(c=>({header:c.label,key:c.key,width:17}))];
    const detailRows=monthRecords.slice().sort((a,b)=>a.evaluation_date.localeCompare(b.evaluation_date)||String(a.student_name).localeCompare(String(b.student_name),"ar")).map(r=>({
      date:r.evaluation_date,name:r.student_name,
      ...Object.fromEntries(criteria.map(c=>[c.key,c.key==="prayer"&&!r.prayer_applicable?"غير منطبق":r[c.excused]?"معذور":r[c.score]===null?"—":String(r[c.score])]))
    }));
    await exportWorkbook({filename:"التقييم-التربوي-"+monthLabel+"-"+(classInfo?.name||"الحلقة"),title:"كشف التقييم التربوي · "+monthLabel,sheets:[
      {name:"كشف الشهر",title:"التقييم التربوي · "+monthLabel,subtitle:"منظومة عَون · "+(classInfo?.name||""),columns,rows},
      {name:"تفاصيل الأيام",title:"تفاصيل التقييمات اليومية · "+monthLabel,subtitle:"منظومة عَون · "+(classInfo?.name||""),columns:detailColumns,rows:detailRows}
    ]});
  };

  return <section className="daily-evaluations-page daily-evaluations-embedded" dir="rtl">
    <header className="de-heading"><div><small>منظومة عَون · مسجد التراحم</small><h1>التقييم التربوي اليومي</h1><p>تقييم متوازن للانضباط والسلوك والتسميع والمظهر والصلاة جماعة.</p></div><span className="de-pill">2 / 1 / 0</span></header>
    {error&&<div className="de-alert de-error" role="alert">{error}</div>}
    {notice&&<div className="de-alert" role="status">{notice}</div>}
    <section className="de-filters">
      <label>الحلقة<select value={classId} onChange={e=>setClassId(e.target.value)} disabled={loading||!data.classes.length}>{data.classes.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label>{tab==="daily"?"تاريخ التقييم":"الشهر الهجري"}{tab==="daily"?<DateField value={date} max={today} onChange={e=>setDate(e.target.value)}/>:<select value={monthStart} onChange={e=>setDate(e.target.value)}>{monthChoices.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select>}</label>
      <div className="de-class-note">{classInfo?.name||"اختر الحلقة"} · {tab==="daily"?roster.length+" طالب":"كشف "+monthLabel}</div>
    </section>
    <nav className="de-tabs" aria-label="أقسام التقييم">
      <button className={tab==="daily"?"active":""} onClick={()=>setTab("daily")}>تقييم اليوم</button>
      <button className={tab==="month"?"active":""} onClick={()=>setTab("month")}>كشف الشهر</button>
      <button className={tab==="stars"?"active":""} onClick={()=>setTab("stars")}>نجوم عَون</button>
    </nav>

    {tab==="daily"&&<section className="de-panel">
      <div className="de-panel-head"><div><h2>التسجيل الجماعي</h2><p>اختر درجة كل معيار. العذر لا يدخل في حساب النسبة ولا يُعامل كصفر.</p></div><span>{dailyRecords.length? "تم تسجيل هذا اليوم": "تقييم جديد"}</span></div>
      <div className="de-legend"><span><b>2</b> ممتاز</span><span><b>1</b> مقبول</span><span><b>0</b> لم يحقق</span><span><b>ع</b> معذور</span><span><b>—</b> لم يُقيّم</span></div>
      <div className="de-toolbar"><input className="de-search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="ابحث عن طالب..."/></div>
      <div className="de-bulk-tools"><b>تطبيق جماعي:</b>{criteria.map(c=><div key={c.key}><span>{c.label}</span><button disabled={c.key==="prayer"&&!prayerApplicable||!roster.length||data.readOnly||draftLoadedKey!==draftKey} onClick={()=>setAllExcellent(c.key)}>ممتاز للجميع</button><button disabled={c.key==="prayer"&&!prayerApplicable||!roster.length||data.readOnly||draftLoadedKey!==draftKey} onClick={()=>setAllExcused(c.key)}>عذر للجميع</button></div>)}</div>
      {loading?<p className="de-empty">جارٍ تحميل البيانات...</p>:!classId?<p className="de-empty">لا توجد حلقات متاحة لهذا الحساب.</p>:!roster.length?<p className="de-empty">لا يوجد طلاب مسجلون في هذه الحلقة في هذا التاريخ.</p>:<EvaluationEntry key={draftKey} criteria={criteria} students={filteredRoster} roster={roster} nameOf={nameOf} drafts={drafts} disabled={data.readOnly||draftLoadedKey!==draftKey||date>today} prayerApplicable={prayerApplicable} onMark={updateMark} onFillEmpty={fillEmpty} canUndo={undo?.key===draftKey} onUndo={()=>{setDrafts(undo.drafts);setUndo(null);}} />}
      <div className="de-save-row"><span>المقيّم: {profile.full_name} · {date}</span><button onClick={save} disabled={saving||loading||data.readOnly||draftLoadedKey!==draftKey||!roster.length||date>today}>{saving?"جارٍ الحفظ...":"حفظ تقييم الحلقة"}</button></div>
      {data.readOnly&&<p className="de-readonly">هذا الحساب للعرض فقط ولا يمكنه تعديل التقييمات.</p>}
    </section>}

    {tab==="month"&&<section className="de-panel">
      <div className="de-panel-head"><div><h2>كشف التقييم الشهري</h2><p>{classInfo?.name||""} · {monthLabel} · الأوزان متساوية لكل المعايير.</p></div><div className="de-export-actions"><button onClick={exportExcel} disabled={!monthlyRows.length}>تصدير Excel</button><button onClick={()=>window.print()} disabled={!monthlyRows.length}>طباعة / PDF</button></div></div>
      <div className="de-stats"><span>الطلاب <b>{monthlyRows.length}</b></span><span>أيام جرى فيها تقييم <b>{monthDates.length}</b></span><span>يحتاجون استكمالًا <b>{incomplete}</b></span><span>متوسط الحلقة <b>{monthlyRows.length?percent(monthlyRows.reduce((s,r)=>s+r.grade,0)/monthlyRows.filter(r=>r.scored).length||0):0}%</b></span></div>
      <div className="de-table-wrap"><table><thead><tr><th>م</th><th>اسم الطالب</th><th>النسبة</th><th>اكتمال التقييم</th><th>عدد الأيام</th><th>الترتيب</th></tr></thead><tbody>{monthlyRows.map((r,i)=><tr key={r.student_id}><td>{i+1}</td><th>{r.name}</th><td>{r.scored?r.grade+"%":"—"}</td><td>{r.coverage}%</td><td>{r.records}</td><td>{r.coverage>=80&&r.scored?(ranked.find(x=>x.student_id===r.student_id)?.rank??"—"):"يحتاج استكمالًا"}</td></tr>)}</tbody></table></div>
      <p className="de-footnote">النسبة = النقاط المحققة ÷ (عدد المعايير غير المعذورة × 2). المعايير المعذورة لا تدخل في المقام، والصلاة لا تدخل إلا في الأيام المنطبقة. اكتمال 80% شرط للترتيب.</p>
      <h3 className="de-subtitle">تفاصيل التقييمات اليومية</h3>
      <div className="de-table-wrap"><table><thead><tr><th>التاريخ</th><th>الطالب</th>{criteria.map(c=><th key={c.key}>{c.label}</th>)}</tr></thead><tbody>{monthRecords.slice().sort((a,b)=>a.evaluation_date.localeCompare(b.evaluation_date)||String(a.student_name).localeCompare(String(b.student_name),"ar")).map(r=><tr key={r.id}><td>{r.evaluation_date}</td><th>{r.student_name}</th>{criteria.map(c=><td key={c.key}>{c.key==="prayer"&&!r.prayer_applicable?"غير منطبق":r[c.excused]?"معذور":r[c.score]===null?"—":r[c.score]}</td>)}</tr>)}</tbody></table></div>
    </section>}

    {tab==="stars"&&<section className="de-panel">
      <div className="de-panel-head"><div><h2>نجوم عَون</h2><p>ترتيب الطلاب بناءً على النسبة العامة، ثم التسميع، ثم الحضور المبكر عند التعادل.</p></div></div>
      <div className="de-awards-intro"><div><span>منصة التميز</span><h3>أبطال الحلقة</h3><p>نحتفي بالاجتهاد والاستمرار والإنجاز.</p></div><div className="de-cup-art"><AwardArt/></div></div>
      <div className="de-podium">{ranked.slice(0,3).map((r,i)=><article key={r.student_id} className={"de-podium-card de-podium-"+(r.rank<=3?r.rank:"other")}><div className="de-podium-star" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m12 2 3 6.1 6.7 1-4.9 4.8 1.2 6.8-6-3.2-6 3.2 1.2-6.8-4.9-4.8 6.7-1Z"/></svg></div><b className="de-podium-rank">{r.rank}</b><strong>{r.name}</strong><span>{r.grade}%</span><small>اكتمال {r.coverage}%</small></article>)}</div>
      <div className="de-star-list">{ranked.length?ranked.slice(3).map(r=><article key={r.student_id}><b className="de-rank">{r.rank}</b><div><strong>{r.name}</strong><small>اكتمال التقييم {r.coverage}% · {r.records} يومًا</small></div><b className="de-grade">{r.grade}%</b></article>):null}{!ranked.length&&<p className="de-empty">لا يوجد ترتيب مؤهل بعد. يلزم تسجيل تقييمات كافية لاكتمال 80% على الأقل.</p>}</div>
      <p className="de-footnote">لا يدخل الطالب في الترتيب حتى يبلغ اكتمال تقييمه 80% من الفرص المنطبقة. لا يُحتسب العذر أو اليوم غير المنطبق كنقطة صفر.</p>
    </section>}
  </section>;
}
