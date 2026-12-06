import { NextResponse } from "next/server";
import { createSupabaseServer } from "../../../../lib/supabaseServer";
import { createSupabaseAdmin } from "../../../../lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await createSupabaseServer();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "يجب تسجيل الدخول." }, { status: 401 });

    const admin = createSupabaseAdmin();
    const { data: profile, error: profileError } = await admin.from("profiles")
      .select("id, role, is_active").eq("id", user.id).maybeSingle();
    if (profileError || !profile?.is_active || !["admin", "supervisor", "platform_supervisor", "teacher"].includes(profile.role)) {
      return NextResponse.json({ error: "ليس لديك صلاحية الاطلاع على السجل." }, { status: 403 });
    }

    const { data, error } = await admin.from("student_management_audit_log")
      .select("id, student_id, student_name, actor_id, actor_name, actor_role, action, before_data, after_data, created_at")
      .order("created_at", { ascending: false }).limit(300);
    if (error) throw error;
    return NextResponse.json({ success: true, entries: data || [] });
  } catch (error) {
    console.error("Student audit read error:", error);
    return NextResponse.json({ error: "تعذر تحميل سجل التغييرات." }, { status: 500 });
  }
}
