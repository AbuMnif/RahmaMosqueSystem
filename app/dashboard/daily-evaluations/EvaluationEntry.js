"use client";
import { useMemo, useState } from "react";
import "./evaluation-entry.css";

const OPTIONS = [
  { value:"2", label:"ممتاز", short:"2", tone:"excellent" },
  { value:"1", label:"مقبول", short:"1", tone:"average" },
  { value:"0", label:"لم يحقق", short:"0", tone:"low" },
  { value:"excused", label:"معذور", short:"ع", tone:"excused" }
];
const KEYS = { "2":"2", "1":"1", "0":"0", "ع":"excused", e:"excused" };
const Check = () => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>;

export default function EvaluationEntry({ criteria, students, roster, nameOf, drafts, disabled, prayerApplicable, onMark, onFillEmpty, canUndo, onUndo }) {
  const [onlyMissing, setOnlyMissing] = useState(false);
  const active = useMemo(() => criteria.filter(c => c.key !== "prayer" || prayerApplicable), [criteria, prayerApplicable]);
  const valueOf = (s, key) => String(drafts[s.id]?.scores?.[key] ?? "");
  const missing = s => active.filter(c => valueOf(s, c.key) === "").length;
  const done = roster.filter(s => !missing(s)).length;
  const shown = onlyMissing ? students.filter(missing) : students;
  const totals = OPTIONS.map(o => ({ ...o, n: roster.reduce((t, s) => t + active.filter(c => valueOf(s, c.key) === o.value).length, 0) }));
  // يملأ الخانات الفارغة فقط، فلا تُطمس درجة مسجلة
  const fillStudent = s => active.forEach(c => { if (valueOf(s, c.key) === "") onMark(s.id, c.key, "2"); });

  function onKeyDown(e, s, key) {
    if (!(e.key in KEYS)) return;
    e.preventDefault();
    onMark(s.id, key, KEYS[e.key]);
    const groups = [...e.currentTarget.closest(".eq").querySelectorAll(".eq-options:not([data-off])")];
    groups[groups.indexOf(e.currentTarget) + 1]?.querySelector("button")?.focus();
  }

  return <div className="eq">
    <div className="eq-bar">
      <div className="eq-progress"><strong>{done} / {roster.length}</strong><span>اكتمل تقييمهم، والناقص {roster.length - done}</span>
        <i><b style={{ width: (roster.length ? done / roster.length * 100 : 0) + "%" }} /></i></div>
      <div className="eq-actions">
        <button type="button" className="eq-primary" disabled={disabled || done === roster.length} onClick={onFillEmpty}>ممتاز لكل الفراغات</button>
        <button type="button" aria-pressed={onlyMissing} onClick={() => setOnlyMissing(v => !v)}>الناقصون فقط</button>
        {canUndo && <button type="button" onClick={onUndo}>تراجع</button>}
      </div>
      <div className="eq-review">{totals.map(t => <span key={t.value} className={"eq-" + t.tone}>{t.label} <b>{t.n}</b></span>)}</div>
    </div>
    {shown.map(s => <article key={s.id} className={"eq-student" + (missing(s) ? "" : " is-done")}>
      <header><strong>{nameOf(s)}</strong>
        {missing(s) ? <><small>باقي {missing(s)}</small><button type="button" disabled={disabled} onClick={() => fillStudent(s)}>أكمل بممتاز</button></> : <span className="eq-ok"><Check /> مكتمل</span>}
      </header>
      {criteria.map(c => {
        const off = disabled || (c.key === "prayer" && !prayerApplicable);
        const value = valueOf(s, c.key);
        return <div key={c.key} className={"eq-row" + (value === "" && !off ? " is-empty" : "")}>
          <span>{c.label}</span>
          <div className="eq-options" role="group" aria-label={c.label + " - " + nameOf(s)} data-off={off || undefined} onKeyDown={e => !off && onKeyDown(e, s, c.key)}>
            {OPTIONS.map(o => <button type="button" key={o.value} className={"eq-" + o.tone} disabled={off} aria-pressed={value === o.value} onClick={() => onMark(s.id, c.key, value === o.value ? "" : o.value)}>{o.label}</button>)}
          </div>
        </div>;
      })}
    </article>)}
    {!shown.length && <p className="eq-none">{onlyMissing ? "لا يوجد تقييم ناقص" : "لا يوجد طلاب مطابقون"}</p>}
  </div>;
}
