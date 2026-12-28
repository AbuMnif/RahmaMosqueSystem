"use client";
import {useEffect} from "react";
import {usePathname} from "next/navigation";
export default function MonitoringTracker(){
 const pathname=usePathname();
 useEffect(()=>{
  if(!navigator.onLine)return undefined;
  let stopped=false;let sid=sessionStorage.getItem("awn-monitoring-session");
  if(!sid){sid=crypto.randomUUID();sessionStorage.setItem("awn-monitoring-session",sid);}
  const send=(type,path)=>{if(stopped||!navigator.onLine)return;fetch("/api/monitoring",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({session_id:sid,event_type:type,...(path?{page_path:path}:{})}),keepalive:type==="page_view"}).catch(()=>{});};
  send("heartbeat");send("page_view",pathname||"/dashboard");
  const timer=setInterval(()=>send("heartbeat"),25000);
  const online=()=>{send("heartbeat");send("page_view",location.pathname);};
  window.addEventListener("online",online);
  return()=>{stopped=true;clearInterval(timer);window.removeEventListener("online",online);};
 },[pathname]);
 return null;
}
