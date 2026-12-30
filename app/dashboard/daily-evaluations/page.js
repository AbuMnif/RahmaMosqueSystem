import { redirect } from "next/navigation";
import { createSupabaseServer } from "../../../lib/supabaseServer";
import DailyEvaluationsClient from "./DailyEvaluationsClient";
import "./page.css";

export default async function DailyEvaluationsPage() {
  const sb = await createSupabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await sb.from("profiles")
    .select("id,full_name,role,is_active").eq("id", user.id).single();
  if (!profile?.is_active || !["admin","supervisor","teacher","platform_supervisor"].includes(profile.role))
    redirect("/dashboard");
  return <DailyEvaluationsClient profile={profile} />;
}
