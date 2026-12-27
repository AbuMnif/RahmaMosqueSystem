import { NextResponse } from "next/server";
import { createSupabaseServer } from "../../../lib/supabaseServer";
import { createSupabaseAdmin } from "../../../lib/supabaseAdmin";
export const dynamic = "force-dynamic";
async function context() {
 const sb=await createSupabaseServer(); const {data:{user},error}=await sb.auth.getUser();
 if(error||!user)return {response:NextResponse.json({error:"يلزم تسجيل الدخول."},{status:401})};
 const admin=createSupabaseAdmin(); const {data:profile,error:pe}=await admin.from("profiles").select("id,full_name,username,role,is_active").eq("id",user.id).maybeSingle();
 if(pe||!profile?.is_active)return {response:NextResponse.json({error:"الحساب غير نشط."},{status:403})};
 return {admin,profile};
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function POST(request){
 try{
  const c=await context();if(c.response)return c.response;
  const b=await request.json();const sid=String(b.session_id||"");const type=String(b.event_type||"");
  if(!uuid.test(sid)||!["heartbeat","page_view"].includes(type))return NextResponse.json({error:"بيانات النشاط غير صالحة."},{status:400});
  const {data:existing,error:lookupError}=await c.admin.from("monitoring_sessions").select("user_id").eq("id",sid).maybeSingle();
  if(lookupError)throw lookupError;
  if(existing&&existing.user_id!==c.profile.id)return NextResponse.json({error:"معرّف الجلسة غير صالح."},{status:403});
  const sessionValues={last_seen_at:new Date().toISOString(),user_agent:(request.headers.get("user-agent")||"").slice(0,500)};
  const {error:se}=existing
   ? await c.admin.from("monitoring_sessions").update(sessionValues).eq("id",sid).eq("user_id",c.profile.id)
   : await c.admin.from("monitoring_sessions").insert({id:sid,user_id:c.profile.id,...sessionValues});
  if(se)throw se;
  if(type==="page_view"){const path=String(b.page_path||"").slice(0,240);if(!path.startsWith("/")||path.startsWith("//"))return NextResponse.json({error:"مسار الصفحة غير صالح."},{status:400});const {error}=await c.admin.from("monitoring_events").insert({session_id:sid,user_id:c.profile.id,event_type:type,page_path:path});if(error)throw error;}
  return NextResponse.json({success:true});
 }catch(e){console.error("Monitoring event:",e);return NextResponse.json({error:"تعذر تسجيل النشاط."},{status:500});}
}
export async function GET(request){
 try{
  const c=await context();if(c.response)return c.response;
  if(!["admin","platform_supervisor"].includes(c.profile.role))return NextResponse.json({error:"ليس لديك صلاحية الوصول."},{status:403});
  const days=Math.min(90,Math.max(1,Number(new URL(request.url).searchParams.get("days"))||30));const since=new Date(Date.now()-days*86400000).toISOString();
  const [s,e,a,recordAudit,studentAudit]=await Promise.all([
   c.admin.from("monitoring_sessions").select("id,user_id,started_at,last_seen_at,ended_at,user_agent,profiles(full_name,username,role)").gte("last_seen_at",since).order("last_seen_at",{ascending:false}).limit(400),
   c.admin.from("monitoring_events").select("id,session_id,user_id,event_type,page_path,created_at,profiles(full_name,username,role)").gte("created_at",since).order("created_at",{ascending:false}).limit(500),
   c.admin.from("monitoring_activity").select("id,actor_id,table_name,action,record_id,created_at,profiles(full_name,username,role)").gte("created_at",since).order("created_at",{ascending:false}).limit(500),
   c.admin.from("record_audit_logs").select("id,record_table,record_id,action,changed_by,created_at,profiles(full_name,username,role)").gte("created_at",since).order("created_at",{ascending:false}).limit(500),
   c.admin.from("student_management_audit_log").select("id,student_id,student_name,actor_id,actor_name,actor_role,action,created_at").gte("created_at",since).order("created_at",{ascending:false}).limit(500)
  ]);
  for(const x of [s,e,a,recordAudit,studentAudit])if(x.error)throw x.error;
  const now=Date.now(),sessions=s.data||[],events=e.data||[],rawActivity=a.data||[];
  const legacy=[...(recordAudit.data||[]).map(x=>({id:"record-"+x.id,actor_id:x.changed_by,table_name:x.record_table,action:x.action==="created"?"insert":"update",record_id:x.record_id,created_at:x.created_at,profiles:x.profiles})),...(studentAudit.data||[]).map(x=>({id:"student-"+x.id,actor_id:x.actor_id,table_name:"students",action:({create:"insert",update:"update",transfer:"update",delete:"delete",archive:"update"})[x.action]||x.action,record_id:x.student_id,created_at:x.created_at,profiles:{full_name:x.actor_name,username:null,role:x.actor_role},detail:x.student_name}))];
  const activity=[...rawActivity.filter(x=>!legacy.some(y=>y.table_name===x.table_name&&y.action===x.action&&y.record_id===x.record_id&&Math.abs(Date.parse(y.created_at)-Date.parse(x.created_at))<5000)),...legacy].sort((x,y)=>Date.parse(y.created_at)-Date.parse(x.created_at)).slice(0,500);
  return NextResponse.json({success:true,generated_at:new Date().toISOString(),days,summary:{online:sessions.filter(x=>!x.ended_at&&now-Date.parse(x.last_seen_at)<=90000).length,logins:events.filter(x=>x.event_type==="login").length,page_views:events.filter(x=>x.event_type==="page_view").length,operations:activity.length},sessions,events,activity});
 }catch(e){console.error("Monitoring data:",e);return NextResponse.json({error:"تعذر تحميل بيانات مركز المراقبة."},{status:500});}
}