import { NextResponse } from "next/server";
import { createSupabaseServer } from "../../../../lib/supabaseServer";
import { createSupabaseAdmin } from "../../../../lib/supabaseAdmin";

export async function POST(request) {
  try {
    const supabase = await createSupabaseServer();
    const { data: { user } } = await supabase.auth.getUser();
    let sessionId = null;
    try { sessionId = (await request.json())?.session_id || null; } catch {}
    if (user && sessionId) {
      const admin = createSupabaseAdmin();
      await admin.from("monitoring_events").insert({ session_id: sessionId, user_id: user.id, event_type: "logout" });
      await admin.from("monitoring_sessions").update({ ended_at: new Date().toISOString(), last_seen_at: new Date().toISOString() }).eq("id", sessionId).eq("user_id", user.id);
    }
    const { error } = await supabase.auth.signOut();

    if (error) {
      throw error;
    }

    return NextResponse.json({
      success: true,
    });

  } catch (error) {
    console.error("Logout error:", error);

    return NextResponse.json(
      { error: "تعذر تسجيل الخروج" },
      { status: 500 }
    );
  }
}
