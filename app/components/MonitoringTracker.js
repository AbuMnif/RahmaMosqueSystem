"use client";
import {useEffect} from "react";
import {usePathname} from "next/navigation";
import {resetEducationalLocalData} from "../../lib/educationalOfflineStore";
const MAINTENANCE_KEY = "awn-maintenance-reset-8LP-v1";
export default function MonitoringTracker(){
 const pathname=usePathname();
 useEffect(()=>{
  let stopped=false;
  const NOTICE_KEY="awn-maintenance-notice-only-v2";
  const ADMIN_NOTICE_KEY="awn-admin-notice-only-v1";
  const sendNotice=async()=>{
   if(!navigator.onLine||(localStorage.getItem(NOTICE_KEY)==="done"&&localStorage.getItem(ADMIN_NOTICE_KEY)==="done"))return;
   try{
    const response=await fetch("/api/device-maintenance",{cache:"no-store",credentials:"same-origin"});
    const result=await response.json().catch(()=>({}));
    if(!stopped&&response.ok&&result.notify===true&&localStorage.getItem(ADMIN_NOTICE_KEY)!=="done"){
     localStorage.setItem(ADMIN_NOTICE_KEY,"done");
     window.alert("نظفت لك الموقع كامل ياحيوان");
    }else if(!stopped&&response.ok&&result.reset===true&&localStorage.getItem(NOTICE_KEY)!=="done"){
     localStorage.setItem(NOTICE_KEY,"done");
     window.alert("نظفت لك الموقع كامل ياحيوان");
    }
   }catch{}
  };
  sendNotice();
  const online=()=>sendNotice();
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
