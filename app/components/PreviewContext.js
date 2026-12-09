"use client";
import { createContext, useContext, useEffect, useMemo } from "react";
import { setOfflinePreviewGuard } from "../../lib/educationalOfflineStore";

const PreviewContext = createContext({ active: false });
export const usePreview = () => useContext(PreviewContext);

const READ_ENDPOINTS = ["/api/educational-records", "/api/guardian/activities"];
const ALLOWED_ANY = ["/api/role-preview", "/api/auth/logout", "/api/auth/session"];
const json = (status, error) => new Response(JSON.stringify({ success: false, error }), { status, headers: { "Content-Type": "application/json" } });

// حارس معاينة على مستوى المتصفح (طبقة إضافية؛ الحماية الأساسية على الخادم):
//  • يضيف معرّف الحساب المعروض إلى طلبات القراءة المدعومة فقط.
//  • يمنع أي طلب كتابة إلى /api ويحجب أي نقطة غير مدعومة كي لا تظهر بيانات المدير على أنها بيانات الحساب.
function installGuards(targetId) {
  if (typeof window === "undefined") return;
  window.__awnPreviewTarget = targetId;
  setOfflinePreviewGuard(true);
  if (window.__awnPreviewOriginalFetch) return;
  const original = window.fetch.bind(window);
  window.__awnPreviewOriginalFetch = original;
  window.fetch = (input, init) => {
    let url;
    try { url = new URL(typeof input === "string" ? input : input.url, window.location.origin); } catch { return original(input, init); }
    if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) return original(input, init);
    if (ALLOWED_ANY.includes(url.pathname)) return original(input, init);
    const method = String(init?.method || (typeof input !== "string" && input.method) || "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD") return Promise.resolve(json(403, "وضع المعاينة للقراءة فقط: لا يمكن حفظ أو تعديل أو إرسال أي بيانات."));
    if (READ_ENDPOINTS.includes(url.pathname)) {
      url.searchParams.set("preview", window.__awnPreviewTarget);
      return original(url.pathname + url.search, init);
    }
    return Promise.resolve(json(403, "هذا القسم غير متاح في المعاينة."));
  };
}
function removeGuards() {
  if (typeof window === "undefined") return;
  if (window.__awnPreviewOriginalFetch) { window.fetch = window.__awnPreviewOriginalFetch; delete window.__awnPreviewOriginalFetch; }
  delete window.__awnPreviewTarget;
  setOfflinePreviewGuard(false);
}

export function PreviewProvider({ actor, target, children }) {
  // يُثبَّت أثناء العرض الأول (قبل تشغيل effects الأبناء) ليُغطي أول طلب جلب بيانات.
  installGuards(target.id);
  useEffect(() => { installGuards(target.id); return removeGuards; }, [target.id]);
  const value = useMemo(() => ({
    active: true, actor, target,
    homeHref: "/dashboard/preview?account=" + encodeURIComponent(target.id),
    linkFor(href) {
      if (href === "/dashboard/educational-records") return "/dashboard/preview?account=" + encodeURIComponent(target.id) + "&view=records";
      return null;
    },
  }), [actor, target]);
  return <PreviewContext.Provider value={value}>{children}</PreviewContext.Provider>;
}
