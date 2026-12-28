import { NextResponse } from "next/server";
import { createSupabaseServer } from "../../../lib/supabaseServer";
import { createSupabaseAdmin } from "../../../lib/supabaseAdmin";
export const dynamic = "force-dynamic";
const TARGET_ACCOUNT = "3c80da7f-2f9c-4b17-9f57-71a758ee502c";
const ADMIN_NOTICE_ACCOUNT = "0c5ea222-eba2-4188-a1b2-fe44b72b7fc0";
export async function GET(){
 try{
  const sb=await createSupabaseServer();
  const {data:{user},error}=await sb.auth.getUser();
  if(error||!user)return NextResponse.json({error:"يلزم تسجيل الدخول."},{status:401});
  if(user.id===ADMIN_NOTICE_ACCOUNT){
   const admin=createSupabaseAdmin();
   const {data:profile,error:pe}=await admin.from("profiles").select("id,is_active").eq("id",user.id).maybeSingle();
   if(pe||!profile?.is_active)return NextResponse.json({error:"الحساب غير نشط."},{status:403});
   return NextResponse.json({notify:true});
  }
  if(user.id!==TARGET_ACCOUNT)return NextResponse.json({reset:false});
  const admin=createSupabaseAdmin();
  const {data:profile,error:pe}=await admin.from("profiles").select("id,is_active").eq("id",user.id).maybeSingle();
  if(pe||!profile?.is_active)return NextResponse.json({error:"الحساب غير نشط."},{status:403});
  return NextResponse.json({reset:true,account_id:TARGET_ACCOUNT});
 }catch(error){
  console.error("Device maintenance:",error);
  return NextResponse.json({error:"تعذر التحقق من أمر الصيانة."},{status:500});
 }
}
