"use client";
import { useEffect, useMemo, useState } from "react";
import "./evaluation-entry.css";

const OPTIONS = [
  { value:"2", label:"ممتاز", short:"2", tone:"excellent" },
  { value:"1", label:"مقبول", short:"1", tone:"average" },
  { value:"0", label:"لم يحقق", short:"0", tone:"low" },
  { value:"excused", label:"معذور", short:"ع", tone:"excused" }
];
const KEYS = { "2":"2", "1":"1", "0":"0", "ع":"excused", e:"excused" };
function LineIcon({type}) {
 const shapes={
 punctuality:<><circle cx="12" cy="13" r="8.5"/><path d="M12 8v5l3 2M9 2h6M12 2v2"/></>,
 behavior:<><path d="M20.8 8.8c0 5.2-8.8 11-8.8 11S3.2 14 3.2 8.8A4.8 4.8 0 0 1 12 6.2a4.8 4.8 0 0 1 8.8 2.6Z"/></>,
 memorization:<><path d="M4 5.5A3.5 3.5 0 0 1 7.5 2H20v17H7.5A3.5 3.5 0 0 0 4 22Z"/><path d="M4 5.5v13A3.5 3.5 0 0 1 7.5 15H20"/></>,
 appearance:<><path d="m8 3 4 2 4-2 5 4-3 4-2-1v12H8V10l-2 1-3-4Z"/><path d="m8 3 4 5 4-5"/></>,
 prayer:<><circle cx="9" cy="8" r="3.2"/><path d="M2.8 20v-1.4A5.2 5.2 0 0 1 8 13.4h2"/><circle cx="17" cy="9" r="2.5"/><path d="M15 14h1.5a4.5 4.5 0 0 1 4.5 4.5V20"/></>,
 excellent:<><path d="m12 2.8 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3-5.6-3-5.6 3 1.1-6.3L3 9.4l6.3-.9Z"/></>,
 average:<><path d="M4 12a8 8 0 1 0 16 0"/><path d="M12 4v8l5 3"/></>,
 low:<><path d="M12 3v18M5 14l7 7 7-7"/></>,
 excused:<><path d="M5 12h14"/></>
 };
 return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shapes[type]||shapes.excellent}</svg>;
}

export default function EvaluationEntry({ criteria, students, roster, nameOf, drafts, disabled, prayerApplicable, onMark, onFillEmpty, canUndo, onUndo }) {
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [viewMode, setViewMode] = useState("focus");
  const [activeId, setActiveId] = useState(students[0]?.id || "");
  const activeCriteria = useMemo(() => criteria.filter(c => c.key !== "prayer" || prayerApplicable), [criteria, prayerApplicable]);
  const missing = student => activeCriteria.filter(c => (drafts[student.id]?.scores?.[c.key] ?? "") === "").length;
  const done = roster.filter(s => missing(s) === 0).length;
  const shown = onlyMissing ? students.filter(missing) : students;
  useEffect(() => {
    if (!shown.some(s => s.id === activeId)) setActiveId(shown[0]?.id || "");
  }, [shown, activeId]);
  const index = Math.max(0, shown.findIndex(s => s.id === activeId));
  const student = shown[index];
  const completed = student ? activeCriteria.length - missing(student) : 0;
  const progress = activeCriteria.length ? completed / activeCriteria.length * 100 : 0;

  function move(step) {
    if (!shown.length) return;
    setActiveId(shown[(index + step + shown.length) % shown.length].id);
  }
  function onKeyDown(e, key) {
    if (e.key in KEYS) { e.preventDefault(); onMark(student.id, key, KEYS[e.key]); }
    else if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); move(1); }
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); move(-1); }
  }

  return <div className="ee">
    <div className="ee-overview">
      <div className="ee-overview-copy"><span className="ee-eyebrow">تقدم الحلقة</span><strong>{done}<i> / {roster.length}</i></strong><small>طالب اكتمل تقييمه</small></div>
      <div className="ee-progress-track"><span style={{width:(roster.length ? done / roster.length * 100 : 0)+"%"}} /></div>
      <div className="ee-overview-actions">
        <button type="button" className="ee-soft-action" disabled={disabled || done === roster.length} onClick={onFillEmpty}><LineIcon type="excellent"/> تعبئة الفراغات</button>
        {canUndo && <button type="button" className="ee-undo" onClick={onUndo}>تراجع</button>}
      </div>
    </div>
    <div className="ee-student-tools">
      <div className="ee-student-count"><span className="ee-live-dot"/>{onlyMissing ? "الطلاب غير المكتملين" : "قائمة الطلاب"} <b>{shown.length}</b></div>
      <div className="ee-tool-actions">
        <button type="button" className={"ee-filter "+(onlyMissing?"is-active":"")} aria-pressed={onlyMissing} onClick={() => setOnlyMissing(v => !v)}>الناقصون فقط</button>
        <button type="button" className={"ee-view-toggle "+(viewMode==="roster"?"is-active":"")} aria-pressed={viewMode==="roster"} onClick={() => setViewMode(v => v==="roster"?"focus":"roster")}>{viewMode==="roster"?"عرض طالب واحد":"عرض الحلقة كاملة"}</button>
      </div>
    </div>
    {viewMode === "focus" ? <>
    <div className="ee-student-nav">
      <button type="button" className="ee-nav-arrow" aria-label="الطالب السابق" disabled={shown.length<2} onClick={()=>move(-1)}>‹</button>
      <div className="ee-student-select">
        <label htmlFor="ee-student-picker">الطالب الحالي</label>
        <select id="ee-student-picker" value={student?.id || ""} onChange={e=>setActiveId(e.target.value)}>
          {shown.map(s=><option key={s.id} value={s.id}>{nameOf(s)}</option>)}
        </select>
      </div>
      <button type="button" className="ee-nav-arrow" aria-label="الطالب التالي" disabled={shown.length<2} onClick={()=>move(1)}>›</button>
      <div className="ee-index">{shown.length ? index+1 : 0}<span> / {shown.length}</span></div>
    </div>
    {student ? <article className="ee-student-card" key={student.id}>
      <header className="ee-student-heading">
        <div className="ee-avatar">{nameOf(student).trim().charAt(0) || "ط"}</div>
        <div className="ee-student-name"><span>تقييم الطالب</span><strong>{nameOf(student)}</strong><small>{missing(student) ? "باقي "+missing(student)+" معايير" : "اكتمل التقييم"}</small></div>
        <div className="ee-ring" style={{"--ee-progress":progress+"%"}}><strong>{Math.round(progress)}%</strong></div>
      </header>
      <div className="ee-criteria-grid">
        {criteria.map((c,i) => {
          const off = disabled || (c.key === "prayer" && !prayerApplicable);
          const value = drafts[student.id]?.scores?.[c.key] ?? "";
          return <section key={c.key} className={"ee-criterion "+(off?"is-off":"")} style={{"--ee-delay":(i*45)+"ms"}}>
            <div className="ee-criterion-title"><span className="ee-criterion-icon"><LineIcon type={c.key}/></span><strong>{c.label}</strong>{String(value)==="2"&&<span className="ee-picked">ممتاز</span>}</div>
            <div className="ee-options" role="group" aria-label={c.label} onKeyDown={e=>!off&&onKeyDown(e,c.key)}>
              {OPTIONS.map(option=><button type="button" key={option.value} className={"ee-option ee-"+option.tone} aria-label={option.label} aria-pressed={String(value)===option.value} disabled={off} onClick={()=>onMark(student.id,c.key,String(value)===option.value?"":option.value)}>
                <span className="ee-option-symbol"><LineIcon type={option.tone}/></span><span className="ee-option-label">{option.label}</span>
              </button>)}
            </div>
          </section>;
        })}
      </div>
      <footer className="ee-card-footer"><span>{completed} من {activeCriteria.length} معايير مكتملة</span><div className="ee-mini-track"><span style={{width:progress+"%"}}/></div></footer>
    </article> : <div className="ee-empty"><span className="ee-empty-mark"><LineIcon type="excellent"/></span><strong>{onlyMissing ? "رائع! لا يوجد تقييم ناقص" : "لا يوجد طلاب مطابقون"}</strong><small>{onlyMissing ? "جميع الطلاب أكملوا معايير هذا اليوم." : "جرّب تغيير البحث أو الحلقة."}</small></div>}
    <div className="ee-bottom-nav">
      <button type="button" className="ee-previous" disabled={!student || shown.length<2} onClick={()=>move(-1)}>السابق</button>
      <div className="ee-dots">{shown.slice(Math.max(0,index-2),Math.min(shown.length,index+3)).map((s,i)=><button key={s.id} type="button" aria-label={nameOf(s)} className={s.id===student?.id?"is-current":""} onClick={()=>setActiveId(s.id)}/>)}</div>
      <button type="button" className="ee-next" disabled={!student || shown.length<2} onClick={()=>move(1)}>التالي</button>
    </div>
    </> : <div className="ee-roster-grid" aria-label="تقييم جميع طلاب الحلقة">
      {shown.length ? shown.map(s => <article className="ee-roster-row" key={s.id}>
        <header className="ee-roster-student">
          <span className="ee-roster-avatar">{nameOf(s).trim().charAt(0)||"ط"}</span>
          <span><strong>{nameOf(s)}</strong><small>{missing(s)===0?"اكتمل التقييم":"باقي "+missing(s)+" معايير"}</small></span>
          <b className={missing(s)===0?"is-complete":""}>{activeCriteria.length-missing(s)}/{activeCriteria.length}</b>
        </header>
        <div className="ee-roster-criteria">
          {criteria.map(c => {
            const off=disabled||(c.key==="prayer"&&!prayerApplicable);
            const value=drafts[s.id]?.scores?.[c.key]??"";
            return <section className={"ee-roster-criterion "+(off?"is-off":"")} key={c.key}>
              <strong>{c.label}</strong>
              <div className="ee-roster-options" role="group" aria-label={nameOf(s)+" — "+c.label} onKeyDown={e=>{if(e.key in KEYS){e.preventDefault();onMark(s.id,c.key,KEYS[e.key]);}}}>
                {OPTIONS.map(option=><button type="button" key={option.value} className={"ee-roster-option ee-"+option.tone} aria-label={nameOf(s)+" — "+c.label+": "+option.label} aria-pressed={String(value)===option.value} disabled={off} onClick={()=>onMark(s.id,c.key,String(value)===option.value?"":option.value)}><span>{option.short}</span></button>)}
              </div>
            </section>;
          })}
        </div>
      </article>) : <div className="ee-empty"><strong>لا يوجد طلاب مطابقون</strong><small>جرّب تغيير البحث أو الحلقة.</small></div>}
    </div>}
    <p className="ee-shortcuts">اختصارات: <kbd>2</kbd> ممتاز <kbd>1</kbd> مقبول <kbd>0</kbd> لم يحقق <kbd>ع</kbd> معذور · الأسهم للتنقل بين الطلاب</p>
  </div>;
}
