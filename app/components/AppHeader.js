"use client";

import { useState } from "react";
import "./AppHeader.css";
import { usePathname } from "next/navigation";
import { clearEducationalOfflineAccess } from "../../lib/educationalOfflineStore";

const roleNames = {
  admin: "مدير النظام",
  supervisor: "المشرف",
  platform_supervisor: "مشرف المنصة",
  teacher: "المعلم",
  guardian: "ولي الأمر",
};

export default function AppHeader({ profile, backHref = "/dashboard", backLabel = "العودة إلى لوحة التحكم", showBack }) {
  const pathname = usePathname();
  const [loggingOut, setLoggingOut] = useState(false);
  const [previewMenuOpen, setPreviewMenuOpen] = useState(false);
  const canPreview = ["admin", "supervisor", "platform_supervisor"].includes(profile?.role);
  const displayBack = typeof showBack === "boolean" ? showBack : pathname !== "/dashboard";
  const fullName = profile?.full_name || "مستخدم";

  async function logout() {
    setLoggingOut(true);
    try {
      if (profile?.id) await clearEducationalOfflineAccess(profile.id);
      if ("caches" in window) {
        const cache = await caches.open("awn-educational-shell-v1");
        await cache.delete("/dashboard/educational-records");
      }
    } catch (error) {
      console.error("Could not revoke local educational access:", error);
    }
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("logout_failed");
      window.location.replace("/login");
    } catch {
      setLoggingOut(false);
      alert("تم إيقاف الوصول المحلي على هذا الجهاز، لكن تعذر إنهاء جلسة الخادم. أعد المحاولة عند توفر الإنترنت.");
    }
  }

  return (
    <header className="awn-appbar" dir="rtl">
      <div className="awn-appbar-inner">
        <a className="awn-appbar-brand" href="/dashboard">
          <img src="/images/mosque-logo.jpg" alt="شعار مسجد التراحم" />
          <span><strong>منظومة عَون</strong><small>مسجد التراحم</small></span>
        </a>
        {displayBack && <a className="awn-appbar-back" href={backHref}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
          <span>{backLabel}</span>
        </a>}
        <div className="awn-appbar-actions">
          {canPreview && <div className="awn-preview-menu-wrap">
            <button type="button" className="awn-preview-eye" aria-label="معاينة المنظومة بدور آخر" aria-expanded={previewMenuOpen} onClick={() => setPreviewMenuOpen(value => !value)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.5 12s3.4-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.4 6.5-9.5 6.5S2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/></svg>
            </button>
            {previewMenuOpen && <div className="awn-preview-menu" role="menu">
              <strong>عرض المنظومة كـ</strong>
              <a role="menuitem" href="/dashboard/preview?role=admin">مدير المنظومة</a>
              <a role="menuitem" href="/dashboard/preview?role=teacher">معلم</a>
              <a role="menuitem" href="/dashboard/preview?role=guardian">ولي أمر</a>
            </div>}
          </div>}
        <div className="awn-appbar-user">
          <div className="awn-appbar-avatar" aria-hidden="true">{fullName.trim().charAt(0)}</div>
          <div className="awn-appbar-meta"><strong>{fullName}</strong><small>{roleNames[profile?.role] || "مستخدم"}</small></div>
          <button type="button" className="awn-appbar-logout" onClick={logout} disabled={loggingOut}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></svg>
            <span>{loggingOut ? "جارٍ الخروج..." : "تسجيل الخروج"}</span>
          </button>
        </div>
        </div>
      </div>
    </header>
  );
}
