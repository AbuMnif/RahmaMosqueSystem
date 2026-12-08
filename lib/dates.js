// تخزين التواريخ بصيغة ISO الميلادية، مع العرض والإدخال بتقويم أم القرى الهجري.
const hijriLocale = "en-u-ca-islamic-umalqura-nu-latn";
const hijriFormatter = new Intl.DateTimeFormat(hijriLocale,{day:"numeric",month:"numeric",year:"numeric",timeZone:"UTC"});
function parseISODate(value){if(!value)return null;const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));if(!m)return null;const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));return Number.isNaN(d.getTime())?null:d;}
export function isoToHijriParts(value){const d=value instanceof Date?value:parseISODate(value);if(!d)return null;const p=Object.fromEntries(hijriFormatter.formatToParts(d).map(x=>[x.type,x.value]));return{day:+p.day,month:+p.month,year:+p.year};}
export function formatHijriParts(p){return p?String(p.day).padStart(2,"0")+"/"+String(p.month).padStart(2,"0")+"/"+p.year+" هـ":"—";}
export function hijriToISO(year,month,day){
 if(!Number.isInteger(year)||!Number.isInteger(month)||!Number.isInteger(day)||month<1||month>12||day<1||day>30)return "";
 const start=Date.UTC(year+578,0,1),end=Date.UTC(year+581,0,1);
 for(let t=start;t<end;t+=86400000){const d=new Date(t),p=isoToHijriParts(d);if(p?.year===year&&p.month===month&&p.day===day)return d.toISOString().slice(0,10);}
 return "";
}
export function todayISO(){const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
export function formatDate(value){const p=isoToHijriParts(value);return p?formatHijriParts(p):value?String(value):"—";}
export function formatDateTime(value){if(!value)return"—";const d=new Date(value);if(Number.isNaN(d.getTime()))return String(value);const pad=n=>String(n).padStart(2,"0");return formatDate(d.toISOString().slice(0,10))+" "+pad(d.getHours())+":"+pad(d.getMinutes());}
