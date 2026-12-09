// منظومة عَون — معالجة موحدة للتواريخ.
// القيم المخزّنة في قاعدة البيانات تبقى بصيغة ISO الميلادية (YYYY-MM-DD للأعمدة من نوع date)،
// ويُستخدم تقويم أم القرى للعرض والاختيار فقط. جميع العمليات الحسابية على التواريخ تتم
// بتوقيت UTC لتفادي انزياح اليوم بسبب المنطقة الزمنية.

export const HIJRI_MONTHS = ["محرم", "صفر", "ربيع الأول", "ربيع الآخر", "جمادى الأولى", "جمادى الآخرة", "رجب", "شعبان", "رمضان", "شوال", "ذو القعدة", "ذو الحجة"];
export const GREGORIAN_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
// ترتيب الأسبوع: السبت أولًا (متوافق مع أيام التدريس المعتمدة في المنظومة).
export const WEEKDAYS_SHORT = ["سبت", "أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة"];

const DAY_MS = 86400000;
const pad = n => String(n).padStart(2, "0");

let hijriFormatter = null;
try {
  hijriFormatter = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { day: "numeric", month: "numeric", year: "numeric", timeZone: "UTC" });
} catch { hijriFormatter = null; }

function hijriFromDate(date) {
  if (!hijriFormatter || !date) return null;
  const parts = {};
  for (const p of hijriFormatter.formatToParts(date)) parts[p.type] = p.value;
  const year = Number(parts.year), month = Number(parts.month), day = Number(parts.day);
  return Number.isFinite(year) && Number.isFinite(month) && Number.isFinite(day) ? { year, month, day } : null;
}

// هل يدعم المتصفح تقويم أم القرى فعليًا؟ (يُختبر بتاريخ معروف: 1 محرم 1446 هـ = 2024-07-07)
export const HIJRI_SUPPORTED = (() => {
  try {
    const p = hijriFromDate(new Date(Date.UTC(2024, 6, 7)));
    return Boolean(p && p.year === 1446 && p.month === 1 && p.day === 1);
  } catch { return false; }
})();

export function parseISODate(value) {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return Number.isNaN(date.getTime()) ? null : date;
}
export function toISODate(date) {
  return date.getUTCFullYear() + "-" + pad(date.getUTCMonth() + 1) + "-" + pad(date.getUTCDate());
}
// تاريخ اليوم بحسب توقيت الجهاز (وليس UTC) كي لا يتغير اليوم قرب منتصف الليل.
export function todayISO() {
  const d = new Date();
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}
export function addDaysISO(iso, days) {
  const d = parseISODate(iso);
  return d ? toISODate(new Date(d.getTime() + days * DAY_MS)) : iso;
}

/* ---------- محوّلات التقويم (هجري أم القرى مع رجوع ميلادي عند عدم الدعم) ---------- */
const HIJRI_REF = Date.UTC(2024, 6, 7); // 1 محرم 1446 هـ
function hijriMonthStartMs(year, month) {
  const approx = HIJRI_REF + Math.round(((year - 1446) * 354.3671 + (month - 1) * 29.5306) * DAY_MS);
  for (let off = 0; off <= 20; off++) {
    for (const sign of off ? [-1, 1] : [1]) {
      const t = approx + sign * off * DAY_MS;
      const p = hijriFromDate(new Date(t));
      if (p && p.year === year && p.month === month && p.day === 1) return t;
    }
  }
  return null;
}
function weekdayIndex(ms) { return (new Date(ms).getUTCDay() + 1) % 7; } // السبت = 0

const hijriCalendar = {
  id: "hijri", suffix: "هـ", months: HIJRI_MONTHS,
  fromISO(iso) { const d = parseISODate(iso); return d ? hijriFromDate(d) : null; },
  grid(year, month) {
    const start = hijriMonthStartMs(year, month);
    if (start === null) return { days: [], lead: 0 };
    const days = [];
    for (let i = 0; i < 31; i++) {
      const t = start + i * DAY_MS, p = hijriFromDate(new Date(t));
      if (!p || p.month !== month || p.year !== year) break;
      days.push({ day: p.day, iso: toISODate(new Date(t)) });
    }
    return { days, lead: weekdayIndex(start) };
  },
  yearRange() { const y = hijriFromDate(new Date())?.year || 1447; return [y - 80, y + 10]; },
};
const gregorianCalendar = {
  id: "gregorian", suffix: "م", months: GREGORIAN_MONTHS,
  fromISO(iso) { const d = parseISODate(iso); return d ? { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() } : null; },
  grid(year, month) {
    const start = Date.UTC(year, month - 1, 1), count = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const days = [];
    for (let i = 0; i < count; i++) days.push({ day: i + 1, iso: toISODate(new Date(start + i * DAY_MS)) });
    return { days, lead: weekdayIndex(start) };
  },
  yearRange() { const y = new Date().getFullYear(); return [y - 80, y + 10]; },
};
export function getCalendar() { return HIJRI_SUPPORTED ? hijriCalendar : gregorianCalendar; }

/* ---------- العرض ---------- */
// 12/09/1448 هـ  — الأرقام لاتينية ومنسّقة يوم/شهر/سنة بصرف النظر عن اتجاه الصفحة.
export function formatDate(value) {
  if (!value) return "—";
  const p = getCalendar().fromISO(value);
  if (!p) return String(value);
  return pad(p.day) + "/" + pad(p.month) + "/" + p.year + " " + getCalendar().suffix;
}
// 12 شعبان 1448 هـ
export function formatDateLong(value) {
  if (!value) return "—";
  const cal = getCalendar(), p = cal.fromISO(value);
  if (!p) return String(value);
  return p.day + " " + cal.months[p.month - 1] + " " + p.year + " " + cal.suffix;
}
// التاريخ الميلادي المقابل (للتوضيح بجانب الهجري): 2026-12-08 م
export function formatGregorian(value) {
  const d = parseISODate(value);
  return d ? toISODate(d) + " م" : "";
}
// "HH:mm" أو "HH:mm:ss" ← 10:30 ص
export function formatTime(value) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(value || ""));
  if (!m) return "—";
  const h = Number(m[1]);
  return pad(h % 12 || 12) + ":" + m[2] + " " + (h >= 12 ? "م" : "ص");
}
// لحظة زمنية كاملة (timestamptz) تُعرض بتوقيت جهاز المستخدم: التاريخ الهجري + الوقت.
export function localDateISO(value) {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}
export function formatTimestampDate(value) {
  if (!value) return "—";
  const iso = localDateISO(value);
  return iso ? formatDate(iso) : String(value);
}
export function formatDateTime(value) {
  if (!value) return "—";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return formatDate(localDateISO(d)) + " " + formatTime(pad(d.getHours()) + ":" + pad(d.getMinutes()));
}

/* ---------- حقل التاريخ والوقت (datetime) ---------- */
// "2026-12-08T14:30" (توقيت الجهاز) ← ISO مع المنطقة الزمنية الصحيحة قبل الإرسال إلى الخادم.
export function localInputToISO(value) {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}
// ISO قادم من قاعدة البيانات ← "YYYY-MM-DDTHH:mm" بتوقيت الجهاز.
export function isoToLocalInput(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return localDateISO(d) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
}
