import { NextResponse } from "next/server";

// معاينة الحسابات (للمدير والمشرفين) — قراءة فقط وعلى الخادم:
//  • جلسة الدخول تبقى دائمًا جلسة المدير؛ لا تُنشأ جلسة بديلة ولا يُنتحل المعلم أو ولي الأمر.
//  • بيانات الحساب المعروض تُقرأ عبر مسارات GET فقط بعد التحقق من دور الطالب للمعاينة وأن الحساب الهدف
//    نشط ومن نوع معلم أو ولي أمر.
//  • أي طلب كتابة (POST/PATCH/DELETE) يحمل علامة المعاينة يُرفض بـ 403.
export const PREVIEW_ACTOR_ROLES = ["admin", "supervisor", "platform_supervisor"];
export const PREVIEW_TARGET_ROLES = ["teacher", "guardian"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function previewIdFromRequest(request) {
  try { return new URL(request.url).searchParams.get("preview"); } catch { return null; }
}

// يرجع null عند عدم طلب معاينة، أو { profile } للحساب الهدف، أو { error, status }.
export async function resolvePreviewTarget(admin, actor, request) {
  const id = previewIdFromRequest(request);
  if (!id) return null;
  if (!PREVIEW_ACTOR_ROLES.includes(actor?.role)) return { error: "ليست لديك صلاحية المعاينة.", status: 403 };
  if (!UUID.test(id)) return { error: "معرّف الحساب غير صالح.", status: 400 };
  const { data, error } = await admin.from("profiles")
    .select("id,username,full_name,role,is_active").eq("id", id).in("role", PREVIEW_TARGET_ROLES).eq("is_active", true).maybeSingle();
  if (error || !data) return { error: "الحساب غير موجود أو غير نشط أو لا يمكن الاطلاع عليه.", status: 404 };
  return { profile: data };
}

export function rejectPreviewWrite(request) {
  if (previewIdFromRequest(request) || request.headers.get("x-awn-preview")) {
    return NextResponse.json({ success: false, error: "وضع المعاينة للقراءة فقط: لا يمكن حفظ أو تعديل أو إرسال أي بيانات." }, { status: 403 });
  }
  return null;
}
