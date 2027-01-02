"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import "./AppHeader.css";
import SideNav from "./SideNav";
import { modules, moduleLinks } from "../../lib/navModules";
import { clearEducationalOfflineAccess } from "../../lib/educationalOfflineStore";
import { useAppUI } from "./AppUIProvider";
import { usePreview } from "./PreviewContext";
import { ChevronRightIcon, CloseIcon, EyeIcon, LogoutIcon, SearchIcon } from "./ui/Icons";
import { Skeleton, Spinner } from "./ui/Loaders";

const roleNames = { admin: "مدير النظام", supervisor: "المشرف", platform_supervisor: "مشرف المنصة", teacher: "المعلم", guardian: "ولي الأمر" };
const PREVIEW_ROLES = ["admin", "supervisor", "platform_supervisor"];

// قائمة العين: حسابات فعلية نشطة من قاعدة البيانات (معلمون/أولياء أمور) للمعاينة بوضع القراءة فقط.
function PreviewMenu({ onClose, currentId }) {
  const [role, setRole] = useState("teacher");
  const [query, setQuery] = useState("");
  const [state, setState] = useState({ status: "loading", accounts: [], error: "" });
  const [closing, setClosing] = useState(false);
  const panelRef = useRef(null);

  const load = useCallback(async () => {
    setState(s => ({ ...s, status: "loading", error: "" }));
    try {
      const response = await fetch("/api/role-preview", { cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) throw new Error(result.error || "تعذر تحميل قائمة الحسابات.");
      setState({ status: "ready", accounts: result.accounts || [], error: "" });
    } catch (error) {
      setState({ status: "error", accounts: [], error: navigator.onLine ? error.message : "لا يوجد اتصال بالإنترنت. اتصل ثم أعد المحاولة." });
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const requestClose = useCallback(() => { setClosing(true); setTimeout(onClose, 160); }, [onClose]);
  useEffect(() => {
    const onKey = e => { if (e.key === "Escape") requestClose(); };
    document.addEventListener("keydown", onKey);
    panelRef.current?.focus({ preventScroll: true });
    return () => document.removeEventListener("keydown", onKey);
  }, [requestClose]);

  const counts = useMemo(() => ({ teacher: state.accounts.filter(a => a.role === "teacher").length, guardian: state.accounts.filter(a => a.role === "guardian").length }), [state.accounts]);
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.accounts.filter(a => a.role === role && (!q || (a.full_name + " " + a.username).toLowerCase().includes(q)));
  }, [state.accounts, role, query]);

  return <div className={"awn-pm-layer" + (closing ? " is-closing" : "")} role="presentation" onMouseDown={requestClose}>
    <section className="awn-pm" id="awn-preview-menu" role="dialog" aria-modal="true" aria-label="معاينة حساب" tabIndex={-1} ref={panelRef} dir="rtl" onMouseDown={e => e.stopPropagation()}>
      <header className="awn-pm-head">
        <span className="awn-pm-badge"><EyeIcon size={20} /></span>
        <div><strong>معاينة حساب</strong><small>عرض الواجهة كما يراها صاحب الحساب — للقراءة فقط</small></div>
        <button type="button" className="awn-icon-btn" onClick={requestClose} aria-label="إغلاق"><CloseIcon size={18} /></button>
      </header>
      <div className="awn-pm-tabs" role="tablist" aria-label="نوع الحساب">
        {[["teacher", "المعلمون"], ["guardian", "أولياء الأمور"]].map(([key, label]) =>
          <button key={key} type="button" role="tab" aria-selected={role === key} className={role === key ? "is-active" : ""} onClick={() => setRole(key)}>
            {label}{state.status === "ready" && <span>{counts[key]}</span>}
          </button>)}
      </div>
      <label className="awn-pm-search"><SearchIcon size={16} /><input type="search" className="awn-skip" value={query} onChange={e => setQuery(e.target.value)} placeholder="ابحث بالاسم أو اسم المستخدم" autoComplete="off" /></label>
      <div className="awn-pm-list" role="listbox" aria-label="الحسابات المتاحة">
        {state.status === "loading" && <div className="awn-pm-loading" role="status" aria-label="جارٍ تحميل الحسابات">{[0, 1, 2, 3].map(i => <div key={i}><Skeleton width={38} height={38} radius="50%" /><span><Skeleton width="60%" /><Skeleton width="35%" height={10} /></span></div>)}</div>}
        {state.status === "error" && <div className="awn-pm-empty is-error" role="alert"><p>{state.error}</p><button type="button" className="awn-btn awn-btn-ghost" onClick={load}>إعادة المحاولة</button></div>}
        {state.status === "ready" && !list.length && <div className="awn-pm-empty"><p>{query ? "لا توجد نتائج مطابقة." : "لا توجد حسابات نشطة من هذا النوع."}</p></div>}
        {state.status === "ready" && list.map(a => <a key={a.id} role="option" aria-selected={a.id === currentId} className={"awn-pm-item" + (a.id === currentId ? " is-current" : "")} href={"/dashboard/preview?account=" + encodeURIComponent(a.id)}>
          <span className="awn-pm-avatar" aria-hidden="true">{(a.full_name || "؟").trim().charAt(0)}</span>
          <span className="awn-pm-who"><strong>{a.full_name}</strong><small><bdi dir="ltr">{a.username}</bdi> · {roleNames[a.role]}</small></span>
          <ChevronRightIcon size={16} className="awn-pm-go" />
        </a>)}
      </div>
    </section>
  </div>;
}

export default function AppHeader({ profile, backHref = "/dashboard", backLabel = "العودة إلى لوحة التحكم", showBack }) {
  const pathname = usePathname();
  const ui = useAppUI();
  const preview = usePreview();
  const [loggingOut, setLoggingOut] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    const open = () => setMenuOpen(true);
    window.addEventListener("awn:open-preview-menu", open);
    return () => window.removeEventListener("awn:open-preview-menu", open);
  }, []);

  // أثناء المعاينة تبقى هوية الجلسة الفعلية (المدير) هي المعروضة في الهيدر.
  const user = preview.active ? preview.actor : profile;
  const canPreview = PREVIEW_ROLES.includes(user?.role);
  const effectiveBackHref = preview.active ? preview.homeHref : backHref;
  const displayBack = preview.active ? (typeof showBack === "boolean" ? showBack : false) : (typeof showBack === "boolean" ? showBack : pathname !== "/dashboard");
  const fullName = user?.full_name || "مستخدم";
  const roleLabel = roleNames[user?.role] || "مستخدم";

  const pageTitle = (modules[profile?.role] || []).find(([t]) => moduleLinks[t] === pathname)?.[0] || (pathname === "/dashboard" ? "الرئيسية" : "");

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      if (user?.id) await clearEducationalOfflineAccess(user.id);
      if ("caches" in window) {
        const cache = await caches.open("awn-educational-shell-v1");
        await cache.delete("/dashboard/educational-records");
      }
    } catch (error) { console.error("Could not revoke local educational access:", error); }
    try {
      const sessionId = sessionStorage.getItem("awn-monitoring-session");
      const response = await fetch("/api/auth/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ session_id: sessionId }) });
      if (!response.ok) throw new Error("logout_failed");
      sessionStorage.removeItem("awn-monitoring-session");
      window.location.replace("/login");
    } catch {
      setLoggingOut(false);
      ui.toast({ kind: "error", message: "تم إيقاف الوصول المحلي على هذا الجهاز، لكن تعذر إنهاء جلسة الخادم. أعد المحاولة عند توفر الإنترنت." });
    }
  }

  return <header className="awn-appbar" dir="rtl">
    <div className="awn-appbar-inner">
      <SideNav role={profile?.role} />
      <a className="awn-appbar-brand" href="/dashboard" aria-label="منظومة عَون — الصفحة الرئيسية">
        <img src="/images/mosque-logo.jpg" alt="شعار مسجد التراحم" width="44" height="44" decoding="async" />
        <span><strong>منظومة عَون</strong><small>مسجد التراحم</small></span>
      </a>
      {pageTitle && <span className="awn-appbar-title">{pageTitle}</span>}
      <div className="awn-appbar-user" aria-label="الحساب الحالي">
        <span className="awn-appbar-avatar" aria-hidden="true">{fullName.trim().charAt(0)}</span>
        <span className="awn-appbar-meta"><strong title={fullName}>{fullName}</strong><small>{roleLabel}</small></span>
      </div>
      {displayBack && <a className="awn-appbar-back" href={effectiveBackHref}><ChevronRightIcon size={18} /><span className="awn-back-long">{preview.active ? "العودة إلى واجهة الحساب" : backLabel}</span><span className="awn-back-short">{preview.active ? "الواجهة" : "الرئيسية"}</span></a>}
      <div className="awn-appbar-actions">
        {canPreview && <button type="button" className={"awn-appbar-eye" + (preview.active ? " is-live" : "")} onClick={() => setMenuOpen(true)} aria-haspopup="dialog" aria-expanded={menuOpen} aria-controls="awn-preview-menu" aria-label="معاينة حساب معلم أو ولي أمر">
          <EyeIcon size={22} /><span>معاينة</span>
        </button>}
        <button type="button" className="awn-appbar-logout" onClick={logout} disabled={loggingOut} aria-label="تسجيل الخروج">
          {loggingOut ? <Spinner size={17} /> : <LogoutIcon size={18} />}<span>{loggingOut ? "جارٍ الخروج" : "تسجيل الخروج"}</span>
        </button>
      </div>
    </div>
    {menuOpen && <PreviewMenu onClose={() => setMenuOpen(false)} currentId={preview.active ? preview.target?.id : null} />}
  </header>;
}
