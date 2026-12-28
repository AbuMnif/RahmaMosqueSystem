"use client";
import {useEffect} from "react";
import {usePathname} from "next/navigation";
import {resetEducationalLocalData} from "../../lib/educationalOfflineStore";
const MAINTENANCE_KEY = "awn-maintenance-reset-8LP-v1";
export default function MonitoringTracker(){
 const pathname=usePathname();
 useEffect(()=>{
  let stopped=false;
  const runMaintenance=async()=>{
   const notifyIfNeeded=()=>{
    const noticeKey="awn-maintenance-notice-8LP-v1";
    if(localStorage.getItem(MAINTENANCE_KEY)==="done"&&localStorage.getItem(noticeKey)!=="done"){
     localStorage.setItem(noticeKey,"done");
     window.alert("نظفت لك الموقع كامل ياحيوان");
    }
   };
   if(localStorage.getItem(MAINTENANCE_KEY)==="done"){notifyIfNeeded();return;}
   if(!navigator.onLine)return;
   try{
    const response=await fetch("/api/device-maintenance",{cache:"no-store",credentials:"same-origin"});
    const result=await response.json().catch(()=>({}));
    if(!stopped&&response.ok&&result.reset===true){
     await resetEducationalLocalData(result.account_id);
     localStorage.setItem(MAINTENANCE_KEY,"done");
     notifyIfNeeded();
     location.reload();
    }
   }catch{}
  };
  runMaintenance();
  const online=()=>runMaintenance();
  window.addEventListener("online",online);
  return()=>{stopped=true;window.removeEventListener("online",online);};
 },[]);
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
