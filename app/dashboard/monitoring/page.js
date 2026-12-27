import {redirect} from "next/navigation";
import {createSupabaseServer} from "../../../lib/supabaseServer";
import AppHeader from "../../components/AppHeader";
import MonitoringClient from "./MonitoringClient";
import "./monitoring.css";
export const dynamic="force-dynamic";
export default async function MonitoringPage(){
 const sb=await createSupabaseServer();const {data:{user},error}=await sb.auth.getUser();if(error||!user)redirect("/login");
 const {data:p}=await sb.from("profiles").select("id,full_name,role,is_active").eq("id",user.id).maybeSingle();
 if(!p?.is_active||!["admin","platform_supervisor"].includes(p.role))redirect("/dashboard");
 return <main className="dashboard-page awn-monitoring-page" dir="rtl"><AppHeader profile={p}/><div className="dashboard-content"><MonitoringClient/></div></main>;
}