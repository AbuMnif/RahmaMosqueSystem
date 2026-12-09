"use client";
import DateField from "./DateField";
import TimeField from "./TimeField";

// تاريخ + وقت بتوقيت الجهاز بصيغة "YYYY-MM-DDTHH:mm". تحويله إلى ISO مع المنطقة الزمنية يتم عند الإرسال
// عبر localInputToISO من lib/dates.js حتى لا ينزاح الوقت.
export default function DateTimeField({ value = "", onChange, name, required = false, disabled = false, min, max }) {
  const [date = "", time = ""] = String(value || "").split("T");
  const emit = (d, t) => onChange?.({ target: { name, value: d ? d + "T" + (t || "00:00") : "" } });
  return <span className="awn-datetimefield">
    <DateField value={date} required={required} disabled={disabled} min={min} max={max} onChange={e => emit(e.target.value, time)} />
    <TimeField value={time} disabled={disabled || !date} onChange={e => emit(date, e.target.value)} />
  </span>;
}
