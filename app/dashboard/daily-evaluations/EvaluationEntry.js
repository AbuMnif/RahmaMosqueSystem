"use client";
import { useEffect, useMemo, useState } from "react";
import "./evaluation-entry.css";

const OPTIONS = [
  { value:"2", label:"ممتاز", short:"2", icon:"✦", tone:"excellent" },
  { value:"1", label:"مقبول", short:"1", icon:"◒", tone:"average" },
  { value:"0", label:"لم يحقق", short:"0", icon:"↗", tone:"low" },
  { value:"excused", label:"معذور", short:"ع", icon:"—", tone:"excused" }
];
const KEYS = { "2":"2", "1":"1", "0":"0", "ع":"excused", e:"excused" };

export default function EvaluationEntry({ criteria, students, roster, nameOf, drafts, disabled, prayerApplicable, onMark, onFillEmpty, canUndo, onUndo }) {
  const [onlyMissing, setOnlyMissing] = useState(false);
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
        <button type="button" className="ee-soft-action" disabled={disabled || done === roster.length} onClick={onFillEmpty}>✦ تعبئة الفراغات</button>
        {canUndo && <button type="button" className="ee-undo" onClick={onUndo}>تراجع ↶</button>}
      </div>
    </div>
    <div className="ee-student-tools">
      <div className="ee-student-count"><span className="ee-live-dot"/>{onlyMissing ? "الطلاب غير المكتملين" : "قائمة الطلاب"} <b>{shown.length}</b></div>
      <button type="button" className={"ee-filter "+(onlyMissing?"is-active":"")} aria-pressed={onlyMissing} onClick={() => setOnlyMissing(v => !v)}>◉ الناقصون فقط</button>
    </div>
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
        <div className="ee-student-name"><span>تقييم الطالب</span><strong>{nameOf(student)}</strong><small>{missing(student) ? "باقي "+missing(student)+" معايير" : "اكتمل التقييم ✓"}</small></div>
        <div className="ee-ring" style={{"--ee-progress":progress+"%"}}><strong>{Math.round(progress)}%</strong></div>
      </header>
      <div className="ee-criteria-grid">
        {criteria.map((c,i) => {
          const off = disabled || (c.key === "prayer" && !prayerApplicable);
          const value = drafts[student.id]?.scores?.[c.key] ?? "";
          return <section key={c.key} className={"ee-criterion "+(off?"is-off":"")} style={{"--ee-delay":(i*45)+"ms"}}>
            <div className="ee-criterion-title"><span className="ee-criterion-number">{String(i+1).padStart(2,"0")}</span><strong>{c.label}</strong>{String(value)==="2"&&<span className="ee-picked">ممتاز</span>}</div>
            <div className="ee-options" role="group" aria-label={c.label} onKeyDown={e=>!off&&onKeyDown(e,c.key)}>
              {OPTIONS.map(option=><button type="button" key={option.value} className={"ee-option ee-"+option.tone} aria-label={option.label} aria-pressed={String(value)===option.value} disabled={off} onClick={()=>onMark(student.id,c.key,String(value)===option.value?"":option.value)}>
                <span className="ee-option-symbol">{option.icon}</span><span className="ee-option-label">{option.label}</span>
              </button>)}
            </div>
          </section>;
        })}
      </div>
      <footer className="ee-card-footer"><span>{completed} من {activeCriteria.length} معايير مكتملة</span><div className="ee-mini-track"><span style={{width:progress+"%"}}/></div></footer>
    </article> : <div className="ee-empty"><span>✦</span><strong>{onlyMissing ? "رائع! لا يوجد تقييم ناقص" : "لا يوجد طلاب مطابقون"}</strong><small>{onlyMissing ? "جميع الطلاب أكملوا معايير هذا اليوم." : "جرّب تغيير البحث أو الحلقة."}</small></div>}
    <div className="ee-bottom-nav">
      <button type="button" className="ee-previous" disabled={!student || shown.length<2} onClick={()=>move(-1)}>السابق</button>
      <div className="ee-dots">{shown.slice(Math.max(0,index-2),Math.min(shown.length,index+3)).map((s,i)=><button key={s.id} type="button" aria-label={nameOf(s)} className={s.id===student?.id?"is-current":""} onClick={()=>setActiveId(s.id)}/>)}</div>
      <button type="button" className="ee-next" disabled={!student || shown.length<2} onClick={()=>move(1)}>التالي <span>←</span></button>
    </div>
    <p className="ee-shortcuts">اختصارات: <kbd>2</kbd> ممتاز <kbd>1</kbd> مقبول <kbd>0</kbd> لم يحقق <kbd>ع</kbd> معذور · الأسهم للتنقل بين الطلاب</p>
  </div>;
}
