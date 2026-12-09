import { NextResponse } from "next/server";
import { createSupabaseServer } from "../../../lib/supabaseServer";
import { createSupabaseAdmin } from "../../../lib/supabaseAdmin";
import { PREVIEW_ACTOR_ROLES, PREVIEW_TARGET_ROLES } from "../../../lib/previewAccess";

export const dynamic = "force-dynamic";

// قائمة الحسابات النشطة الفعلية (معلمون وأولياء أمور) المتاحة للمعاينة. قراءة فقط، وللمدير والمشرفين فقط.
// لا تُرجع إلا الحقول اللازمة لعرض القائمة: المعرّف والاسم واسم المستخدم والدور.
export async function GET() {
  try {
    const supabase = await createSupabaseServer();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "يلزم تسجيل الدخول." }, { status: 401 });
    const admin = createSupabaseAdmin();
    const { data: actor } = await admin.from("profiles").select("id,role,is_active").eq("id", user.id).maybeSingle();
    if (!actor?.is_active || !PREVIEW_ACTOR_ROLES.includes(actor.role)) {
      return NextResponse.json({ error: "ليست لديك صلاحية المعاينة." }, { status: 403 });
    }
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await admin.from("profiles").select("id,username,full_name,role")
        .in("role", PREVIEW_TARGET_ROLES).eq("is_active", true).order("full_name").order("id").range(from, from + 999);
      if (error) throw error;
      rows.push(...(data || []));
      if ((data || []).length < 1000) break;
    }
    return NextResponse.json({ success: true, accounts: rows });
  } catch (error) {
    console.error("Role preview accounts:", error);
    return NextResponse.json({ error: "تعذر تحميل قائمة الحسابات." }, { status: 500 });
  }
}
