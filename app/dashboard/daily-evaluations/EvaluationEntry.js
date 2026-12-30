"use client";
import { useState } from "react";
import "./evaluation-entry.css";

const OPTIONS = [["2","2","ممتاز"],["1","1","مقبول"],["0","0","لم يحقق"],["excused","ع","معذور"]];
const KEYS = { "2":"2", "1":"1", "0":"0", "ع":"excused", e:"excused" };

export default function EvaluationEntry({ criteria, students, roster, nameOf, drafts, disabled, prayerApplicable, onMark, onFillEmpty, canUndo, onUndo }) {
  const [onlyMissing, setOnlyMissing] = useState(false);
  const active = criteria.filter(c => c.key !== "prayer" || prayerApplicable);
  const missing = s => active.filter(c => (drafts[s.id]?.scores?.[c.key] ?? "") === "").length;
  const done = roster.filter(s => !missing(s)).length;
  const shown = onlyMissing ? students.filter(missing) : students;

  function onKeyDown(e, studentId, key) {
    const groups = [...e.currentTarget.closest(".ee-list").querySelectorAll(".ee-group:not([data-off])")];
    const at = groups.indexOf(e.currentTarget);
    let step = e.key === "ArrowDown" ? active.length : e.key === "ArrowUp" ? -active.length : e.key === "Enter" ? 1 : 0;
    if (e.key in KEYS) { onMark(studentId, key, KEYS[e.key]); step = 1; }
    if (!step) return;
    e.preventDefault();
    groups[at + step]?.querySelector("button")?.focus();
  }

  return <div className="ee">
    <div className="ee-bar">
      <strong aria-live="polite">مكتمل {done} من {roster.length}</strong>
      <button type="button" disabled={disabled || done === roster.length} onClick={onFillEmpty}>ممتاز لكل الخانات الفارغة</button>
      <button type="button" aria-pressed={onlyMissing} onClick={() => setOnlyMissing(v => !v)}>الناقصون فقط</button>
      {canUndo && <button type="button" onClick={onUndo}>تراجع</button>}
    </div>
    <p className="ee-hint">2 ممتاز · 1 مقبول · 0 لم يحقق · ع معذور</p>
    <div className="ee-list">
      {shown.map(s => <article key={s.id} className={missing(s) ? "ee-row" : "ee-row is-done"}>
        <header><b>{nameOf(s)}</b><small>{missing(s) ? `ناقص ${missing(s)}` : "✓ مكتمل"}</small></header>
        <div className="ee-criteria">
          {criteria.map(c => {
            const off = disabled || (c.key === "prayer" && !prayerApplicable);
            const value = drafts[s.id]?.scores?.[c.key] ?? "";
            return <div key={c.key} className="ee-group" data-off={off || undefined} role="group" aria-label={`${nameOf(s)} - ${c.label}`} onKeyDown={e => !off && onKeyDown(e, s.id, c.key)}>
              <span>{c.label}</span>
              <div>{OPTIONS.map(([v, text, title]) => <button type="button" key={v} data-v={v} title={title} aria-label={title} aria-pressed={String(value) === v} disabled={off} onClick={() => onMark(s.id, c.key, String(value) === v ? "" : v)}>{text}</button>)}</div>
            </div>;
          })}
        </div>
      </article>)}
      {!shown.length && <p className="de-empty">{onlyMissing ? "لا يوجد طلاب ناقصون." : "لا يوجد طالب بهذا الاسم."}</p>}
    </div>
  </div>;
}
