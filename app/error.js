"use client";
import { useEffect } from "react";
import { AlertIcon } from "./components/ui/Icons";

// حدّ أخطاء عام: يمنع الشاشة البيضاء ويقدم إعادة المحاولة أو العودة.
export default function GlobalRouteError({ error, reset }) {
  useEffect(() => { console.error("App error:", error); }, [error]);
  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  return <main className="awn-route-state" dir="rtl" role="alert">
    <div>
      <span className="awn-dialog-mark is-danger" style={{ background: "#fff0ed", color: "#9a3025" }}><AlertIcon size={24} /></span>
      <h1>{offline ? "لا يوجد اتصال بالإنترنت" : "حدث خطأ غير متوقع"}</h1>
      <p>{offline ? "تعذر الوصول إلى الخادم. تحقق من الاتصال ثم أعد المحاولة. لا تُفقد بياناتك المحفوظة على الجهاز." : "تعذر عرض هذه الصفحة. أعد المحاولة، وإن استمرت المشكلة فارجع إلى لوحة التحكم."}</p>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
        <button type="button" className="awn-btn awn-btn-primary" onClick={() => reset()}>إعادة المحاولة</button>
        <a className="awn-btn awn-btn-ghost" href="/dashboard">العودة إلى لوحة التحكم</a>
      </div>
    </div>
  </main>;
}
