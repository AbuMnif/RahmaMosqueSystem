"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { WEEKDAYS_SHORT, formatDate, formatDateLong, formatGregorian, getCalendar, todayISO } from "../../../lib/dates";
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon } from "./Icons";

// حقل تاريخ موحد: يعرض التاريخ الهجري (أم القرى) ويحفظ القيمة بصيغة ISO ميلادية (YYYY-MM-DD).
// الاختيار من تقويم فقط (لا إدخال يدوي) ليعمل بنفس السلوك على iPhone وAndroid والكمبيوتر دون اعتماد
// على عنصر التاريخ الأصلي الذي يتأثر باتجاه RTL وبإعدادات المتصفح.
export default function DateField({ value = "", onChange, name, required = false, disabled = false, min, max, placeholder = "اختر التاريخ", id, className = "", clearable }) {
  const cal = useMemo(() => getCalendar(), []);
  const canClear = clearable ?? !required;
  const [open, setOpen] = useState(false);
  const [view, setView] = useState({ year: 0, month: 1 });
  const buttonRef = useRef(null);
  const dialogRef = useRef(null);

  const emit = useCallback(next => { onChange?.({ target: { name, value: next } }); }, [onChange, name]);
  const openPicker = () => {
    if (disabled) return;
    const base = cal.fromISO(value) || cal.fromISO(todayISO());
    setView({ year: base.year, month: base.month });
    setOpen(true);
  };
  const close = useCallback(() => { setOpen(false); buttonRef.current?.focus({ preventScroll: true }); }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = e => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey, true);
    dialogRef.current?.focus({ preventScroll: true });
    return () => { document.body.style.overflow = previous; document.removeEventListener("keydown", onKey, true); };
  }, [open, close]);

  const grid = useMemo(() => (open && view.year ? cal.grid(view.year, view.month) : { days: [], lead: 0 }), [open, view, cal]);
  const [minYear, maxYear] = useMemo(() => cal.yearRange(), [cal]);
  const years = useMemo(() => {
    const list = [];
    const from = Math.min(minYear, view.year || minYear), to = Math.max(maxYear, view.year || maxYear);
    for (let y = to; y >= from; y--) list.push(y);
    return list;
  }, [minYear, maxYear, view.year]);
  const today = todayISO();
  const outOfRange = iso => (min && iso < min) || (max && iso > max);
  const shift = delta => setView(v => {
    let month = v.month + delta, year = v.year;
    if (month < 1) { month = 12; year -= 1; } else if (month > 12) { month = 1; year += 1; }
    return { year, month };
  });
  const pick = iso => { emit(iso); close(); };

  const dialog = open ? createPortal(
    <div className="awn-picker-backdrop" role="presentation" onMouseDown={close}>
      <div className="awn-picker" role="dialog" aria-modal="true" aria-label="اختيار التاريخ" tabIndex={-1} ref={dialogRef} dir="rtl" onMouseDown={e => e.stopPropagation()}>
        <div className="awn-picker-head">
          <button type="button" className="awn-picker-nav" onClick={() => shift(-1)} aria-label="الشهر السابق"><ChevronRightIcon size={18} /></button>
          <div className="awn-picker-selects">
            <select className="awn-skip" aria-label="الشهر" value={view.month} onChange={e => setView(v => ({ ...v, month: Number(e.target.value) }))}>
              {cal.months.map((label, i) => <option key={label} value={i + 1}>{label}</option>)}
            </select>
            <select className="awn-skip" aria-label="السنة" value={view.year} onChange={e => setView(v => ({ ...v, year: Number(e.target.value) }))}>
              {years.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <button type="button" className="awn-picker-nav" onClick={() => shift(1)} aria-label="الشهر التالي"><ChevronLeftIcon size={18} /></button>
        </div>
        <div className="awn-picker-weekdays" aria-hidden="true">{WEEKDAYS_SHORT.map(d => <span key={d}>{d}</span>)}</div>
        <div className="awn-picker-grid" role="grid">
          {Array.from({ length: grid.lead }, (_, i) => <span key={"b" + i} className="awn-picker-blank" />)}
          {grid.days.map(({ day, iso }) => {
            const selected = iso === value, blocked = outOfRange(iso);
            return <button key={iso} type="button" role="gridcell" disabled={blocked} aria-selected={selected} aria-label={formatDateLong(iso)}
              className={"awn-picker-day" + (selected ? " is-selected" : "") + (iso === today ? " is-today" : "")} onClick={() => pick(iso)}>{day}</button>;
          })}
        </div>
        <div className="awn-picker-foot">
          <div className="awn-picker-summary">
            {value ? <><strong className="awn-date">{formatDateLong(value)}</strong><small className="awn-date">الموافق {formatGregorian(value)}</small></> : <small>لم يُحدد تاريخ</small>}
          </div>
          <div className="awn-picker-actions">
            {!outOfRange(today) && <button type="button" className="awn-picker-link" onClick={() => pick(today)}>اليوم</button>}
            {canClear && value && <button type="button" className="awn-picker-link is-muted" onClick={() => pick("")}>مسح</button>}
            <button type="button" className="awn-picker-close" onClick={close}><CloseIcon size={16} /> إغلاق</button>
          </div>
        </div>
      </div>
    </div>, document.body) : null;

  return <span className={"awn-datefield " + className}>
    <button type="button" id={id} ref={buttonRef} className="awn-field-button" onClick={openPicker} disabled={disabled} aria-haspopup="dialog" aria-expanded={open}>
      <CalendarIcon size={18} className="awn-field-icon" />
      {value ? <bdi className="awn-date awn-field-value">{formatDate(value)}</bdi> : <span className="awn-field-placeholder">{placeholder}</span>}
    </button>
    {/* حقل مخفي لتفعيل التحقق الأصلي (required) في النماذج دون إدخال يدوي */}
    {required && <input className="awn-field-required awn-skip" tabIndex={-1} aria-hidden="true" required value={value || ""} onChange={() => {}} name={name} />}
    {!required && name ? <input type="hidden" name={name} value={value || ""} /> : null}
    {dialog}
  </span>;
}
