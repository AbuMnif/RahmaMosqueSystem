// أدوات التواريخ المشتركة — الصيغة المعروضة يوم/شهر/سنة.
export function todayISO(){const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
export function formatDate(value){if(!value)return "—";const [y,m,d]=String(value).slice(0,10).split("-");return y&&m&&d?d+"/"+m+"/"+y:String(value)}
export function formatDateTime(value){if(!value)return "—";const date=new Date(value);if(Number.isNaN(date.getTime()))return String(value);const pad=n=>String(n).padStart(2,"0");return pad(date.getDate())+"/"+pad(date.getMonth()+1)+"/"+date.getFullYear()+" "+pad(date.getHours())+":"+pad(date.getMinutes())}
