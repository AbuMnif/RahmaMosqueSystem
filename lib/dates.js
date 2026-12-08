// تقويم أم القرى للعرض فقط؛ تبقى قيم قاعدة البيانات بصيغة ISO الميلادية لضمان سلامة الفرز والاستعلامات.
const hijriFormatter = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {
  day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC",
});
function parseISODate(value) {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return Number.isNaN(date.getTime()) ? null : date;
}
export function todayISO() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
export function formatDate(value) {
  const date = parseISODate(value);
  if (!date) return value ? String(value) : "—";
  const parts = Object.fromEntries(hijriFormatter.formatToParts(date).map(p => [p.type, p.value]));
  return parts.day + "/" + parts.month + "/" + parts.year + " هـ";
}
export function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const dateText = formatDate(date.toISOString().slice(0, 10));
  const pad = n => String(n).padStart(2, "0");
  return dateText + " " + pad(date.getHours()) + ":" + pad(date.getMinutes());
}
