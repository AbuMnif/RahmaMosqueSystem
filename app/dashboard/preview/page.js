import { redirect } from "next/navigation";
import { createSupabaseServer } from "../../../lib/supabaseServer";
import PreviewClient from "./PreviewClient";
import "./page.css";

export default async function RolePreviewPage() {
  const supabase = await createSupabaseServer();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");
  const { data: profile, error: profileError } = await supabase.from("profiles")
    .select("id,username,full_name,role,is_active").eq("id", user.id).single();
  if (profileError || !profile?.is_active) redirect("/login");
  if (!["admin", "supervisor", "platform_supervisor"].includes(profile.role)) redirect("/dashboard");

  const { data: accounts, error: accountsError } = await supabase.from("profiles")
    .select("id,username,full_name,role,is_active")
    .in("role", ["teacher", "guardian"]).eq("is_active", true).order("full_name");
  return <PreviewClient profile={profile} accounts={accountsError ? [] : accounts || []} />;
}
