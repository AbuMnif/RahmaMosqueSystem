import { redirect } from "next/navigation";
import { createSupabaseServer } from "../../../lib/supabaseServer";
import { createSupabaseAdmin } from "../../../lib/supabaseAdmin";
import { PREVIEW_ACTOR_ROLES, PREVIEW_TARGET_ROLES } from "../../../lib/previewAccess";
import PreviewShell from "./PreviewShell";
import "../page.css";
import "../guardian/page.css";
import "../educational-records/page.css";
import "./page.css";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// معاينة قراءة فقط: الجلسة تبقى جلسة المدير/المشرف، ويُقرأ الحساب المعروض من الخادم بعد التحقق من الصلاحية.
export default async function RolePreviewPage({ searchParams }) {
  const params = (await searchParams) || {};
  const supabase = await createSupabaseServer();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");
  const { data: actor, error: profileError } = await supabase.from("profiles")
    .select("id,username,full_name,role,is_active").eq("id", user.id).single();
  if (profileError || !actor?.is_active) redirect("/login");
  if (!PREVIEW_ACTOR_ROLES.includes(actor.role)) redirect("/dashboard");

  const accountId = typeof params.account === "string" ? params.account : "";
  let target = null;
  if (accountId) {
    if (!UUID.test(accountId)) redirect("/dashboard/preview");
    const admin = createSupabaseAdmin();
    const { data } = await admin.from("profiles").select("id,username,full_name,role,is_active")
      .eq("id", accountId).in("role", PREVIEW_TARGET_ROLES).eq("is_active", true).maybeSingle();
    if (!data) redirect("/dashboard/preview");
    target = data;
  }
  const view = params.view === "records" ? "records" : "home";
  return <PreviewShell actor={actor} target={target} view={view} />;
}
