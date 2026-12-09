"use client";
import { useMemo } from "react";
import { ClockIcon } from "./Icons";

const pad = n => String(n).padStart(2, "0");
function parse(value) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(value || ""));
  if (!m) return { hour: "", minute: "", period: "ص" };
  const h = Number(m[1]);
  return { hour: String(h % 12 || 12), minute: m[2], period: h >= 12 ? "م" : "ص" };
}
function compose(hour, minute, period) {
  if (!hour) return "";
  let h = Number(hour) % 12;
  if (period === "م") h += 12;
  return pad(h) + ":" + (minute || "00");
}

// حقل وقت موحد بقوائم اختيار (ساعة : دقيقة + ص/م) — بلا إدخال يدوي وبترتيب ثابت في RTL وLTR.
// القيمة المخزنة HH:mm بنظام 24 ساعة.
export default function TimeField({ value = "", onChange, name, required = false, disabled = false, minuteStep = 5, id, className = "" }) {
  const cur = parse(value);
  const minutes = useMemo(() => {
    const list = [];
    for (let m = 0; m < 60; m += minuteStep) list.push(pad(m));
    if (cur.minute && !list.includes(cur.minute)) list.push(cur.minute), list.sort();
    return list;
  }, [minuteStep, cur.minute]);
  const emit = next => onChange?.({ target: { name, value: next } });
  const set = patch => { const n = { ...cur, ...patch }; emit(compose(n.hour, n.hour ? (n.minute || "00") : "", n.period)); };
  return <span className={"awn-timefield " + className} dir="ltr">
    <ClockIcon size={18} className="awn-field-icon" />
    <select id={id} className="awn-skip" aria-label="الساعة" value={cur.hour} disabled={disabled} onChange={e => set({ hour: e.target.value })}>
      <option value="">--</option>
      {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={String(i + 1)}>{pad(i + 1)}</option>)}
    </select>
    <b aria-hidden="true">:</b>
    <select className="awn-skip" aria-label="الدقيقة" value={cur.hour ? cur.minute || "00" : ""} disabled={disabled || !cur.hour} onChange={e => set({ minute: e.target.value })}>
      {!cur.hour && <option value="">--</option>}
      {minutes.map(m => <option key={m} value={m}>{m}</option>)}
    </select>
    <select aria-label="ص أو م" className="awn-skip awn-time-period" value={cur.period} disabled={disabled || !cur.hour} onChange={e => set({ period: e.target.value })}>
      <option value="ص">ص</option><option value="م">م</option>
    </select>
    {required && <input className="awn-field-required awn-skip" tabIndex={-1} aria-hidden="true" required value={value || ""} onChange={() => {}} name={name} />}
    {!required && name ? <input type="hidden" name={name} value={value || ""} /> : null}
  </span>;
}
