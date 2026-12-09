"use client";
import { useEffect } from "react";
import { AlertIcon } from "../components/ui/Icons";

export default function DashboardError({ error, reset }) {
  useEffect(() => { console.error("Dashboard error:", error); }, [error]);
  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  return <main className="awn-route-state" dir="rtl" role="alert">
    <div>
      <span className="awn-dialog-mark is-danger" style={{ background: "#fff0ed", color: "#9a3025" }}><AlertIcon size={24} /></span>
      <h1>{offline ? "تعذر الاتصال بالخادم" : "تعذر تحميل هذا القسم"}</h1>
      <p>{offline ? "يبدو أنه لا يوجد اتصال بالإنترنت. أعد المحاولة عند عودة الاتصال." : "حدث خطأ أثناء تحميل القسم. أعد المحاولة أو ارجع إلى لوحة التحكم."}</p>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
        <button type="button" className="awn-btn awn-btn-primary" onClick={() => reset()}>إعادة المحاولة</button>
        <a className="awn-btn awn-btn-ghost" href="/dashboard">لوحة التحكم</a>
      </div>
    </div>
  </main>;
}
