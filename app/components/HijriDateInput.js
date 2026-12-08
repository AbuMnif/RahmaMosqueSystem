"use client";
import { useEffect, useMemo, useState } from "react";
import { formatHijriParts, hijriToISO, isoToHijriParts } from "../../lib/dates";

const pad = n => String(n).padStart(2, "0");
export default function HijriDateInput({ value, onChange, disabled=false, required=false, className="", name, label }) {
  const selected = value ? isoToHijriParts(value) : null;
  const today = isoToHijriParts(new Date().toISOString().slice(0,10));
  const [year,setYear] = useState(selected?.year || today.year);
  const [month,setMonth] = useState(selected?.month || today.month);
  const [open,setOpen] = useState(false);
  useEffect(()=>{if(selected){setText(formatHijriParts(selected));setYear(selected.year);setMonth(selected.month);}else setText("");},[value]);
  const [text,setText] = useState(selected ? formatHijriParts(selected) : "");
  const firstISO = useMemo(()=>hijriToISO(year,month,1),[year,month]);
  const days = useMemo(()=>{
    if(!firstISO)return [];
    const first=new Date(firstISO+"T00:00:00Z"), offset=first.getUTCDay(), count=[];
    for(let i=0;i<offset;i++)count.push(null);
    for(let day=1;day<=30;day++){const iso=hijriToISO(year,month,day);if(!iso)break;count.push({day,iso});}
    return count;
  },[year,month,firstISO]);
  function choose(iso){onChange?.({target:{name,value:iso}});setText(formatHijriParts(isoToHijriParts(iso)));setOpen(false);}
  function typeValue(v){
    setText(v);
    const m=/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/.exec(v.trim());
    if(!m)return;
    const iso=hijriToISO(Number(m[3]),Number(m[2]),Number(m[1]));
    onChange?.({target:{name,value:iso}});
  }
  return <div className={"awn-hijri-field "+className}>
    {label&&<span className="awn-hijri-label">{label}</span>}
    <div className="awn-hijri-control">
      <input name={name} type="text" inputMode="numeric" placeholder="يوم/شهر/سنة هـ" value={text} required={required} disabled={disabled} onChange={e=>typeValue(e.target.value)} onBlur={()=>{if(!value)setText("");else setText(formatHijriParts(isoToHijriParts(value)));}} aria-label={label||"التاريخ الهجري"} />
      <button type="button" disabled={disabled} onClick={()=>setOpen(v=>!v)} aria-label="فتح التقويم الهجري">التقويم</button>
    </div>
    {open&&!disabled&&<div className="awn-hijri-picker" dir="rtl">
      <div className="awn-hijri-picker-head">
        <button type="button" onClick={()=>{if(month===1){setMonth(12);setYear(y=>y-1)}else setMonth(m=>m-1)}}>السابق</button>
        <strong>{new Intl.DateTimeFormat("ar",{month:"long",calendar:"islamic-umalqura"}).format(new Date(firstISO+"T00:00:00Z"))} {year} هـ</strong>
        <button type="button" onClick={()=>{if(month===12){setMonth(1);setYear(y=>y+1)}else setMonth(m=>m+1)}}>التالي</button>
      </div>
      <div className="awn-hijri-week">{["الأحد","الإثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"].map(d=><span key={d}>{d.slice(0,1)}</span>)}</div>
      <div className="awn-hijri-days">{days.map((item,i)=>item?<button type="button" key={item.iso} className={item.iso===value?"selected":""} onClick={()=>choose(item.iso)}>{item.day}</button>:<i key={"blank"+i}/>)}</div>
    </div>}
  </div>;
}