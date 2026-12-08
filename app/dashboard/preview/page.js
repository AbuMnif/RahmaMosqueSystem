import { redirect } from "next/navigation";
import { createSupabaseServer } from "../../../lib/supabaseServer";
import PreviewClient from "./PreviewClient";
import "./page.css";

export default async function RolePreviewPage({ searchParams }) {
  const params = await searchParams;
  const role = ["admin", "teacher", "guardian"].includes(params?.role) ? params.role : "teacher";
  const supabase = await createSupabaseServer();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");
  const { data: profile, error: profileError } = await supabase.from("profiles")
    .select("id,username,full_name,role,is_active").eq("id", user.id).single();
  if (profileError || !profile?.is_active) redirect("/login");
  if (!["admin", "supervisor", "platform_supervisor"].includes(profile.role)) redirect("/dashboard");
  return <PreviewClient profile={profile} role={role} />;
}
