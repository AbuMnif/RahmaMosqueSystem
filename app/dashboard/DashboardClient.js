"use client";

import { useEffect, useState } from "react";
import AppHeader from "../components/AppHeader";
import { usePreview } from "../components/PreviewContext";
import { CloseIcon } from "../components/ui/Icons";
import { formatDateTime } from "../../lib/dates";
import useOfflineSync from "../components/useOfflineSync";
import OfflineSyncBar from "../components/OfflineSyncBar";
import {
  saveEducationalSnapshot,
  listEducationalOperations,
  saveEducationalOfflineMeta,
  readEducationalOfflineMeta,
} from "../../lib/educationalOfflineStore";

const roleNames = {
  admin: "مدير النظام",
  supervisor: "المشرف",
  platform_supervisor: "مشرف المنصة",
  teacher: "المعلم",
  guardian: "ولي الأمر",
};

const modules = {
  admin: [
    ["إدارة الطلاب", "إضافة الطلاب وتحديث بياناتهم وربطهم بأولياء أمورهم"],
    ["الحلقات والمعلمون", "تنظيم الحلقات وتوزيع المعلمين"],
    ["السجلات التعليمية", "الحضور والحفظ والمراجعة والاختبارات"],
    ["تحضير المعلمين", "تسجيل حضور المعلمين وغيابهم وإضافة الملاحظات"],
    ["التقييم التربوي اليومي", "تقييم الطلاب يوميًا وكشوفات شهرية وترتيب نجوم عَون"],
    ["الأنشطة والموافقات", "إدارة الأنشطة وموافقات أولياء الأمور وتوقيعاتهم"],
    ["إدارة الحسابات", "حسابات المعلمين وأولياء الأمور والصلاحيات"],
    ["مركز المراقبة والتحليلات", "متابعة المتصلين والجلسات والزيارات والعمليات"],
  ],
  supervisor: [
    ["متابعة الطلاب", "متابعة بيانات الطلاب وسجلاتهم التعليمية"],
    ["التقييم التربوي اليومي", "تقييم الطلاب يوميًا وكشوفات شهرية وترتيب نجوم عَون"],
    ["تحضير المعلمين", "تسجيل حضور المعلمين وغيابهم وإضافة الملاحظات"],
    ["الأنشطة والموافقات", "متابعة الأنشطة وموافقات أولياء الأمور"],
    ["التقارير", "متابعة الأداء والحضور والإنجاز"],
  ],
  platform_supervisor: [
    ["إدارة الطلاب", "مشاهدة جميع الطلاب وملفاتهم وبيانات أولياء أمورهم"],
    ["الحلقات والمعلمون", "مشاهدة الحلقات والمعلمين وتوزيعاتهم"],
    ["السجلات التعليمية", "الاطلاع على الحضور والحفظ والمراجعة والاختبارات"],
    ["التقييم التربوي اليومي", "الاطلاع على التقييمات اليومية وكشوفات نجوم عَون"],
    ["الأنشطة والموافقات", "مشاهدة الأنشطة وموافقات أولياء الأمور"],
    ["إدارة الحسابات", "مشاهدة حسابات المعلمين وأولياء الأمور"],
    ["التقارير", "الاطلاع على التقارير ومؤشرات الأداء"],
    ["مركز المراقبة والتحليلات", "متابعة المتصلين والجلسات والزيارات والعمليات"],
  ],
  teacher: [
    ["إدارة الطلاب", "إضافة الطلاب وتحديث بياناتهم ونقلهم بين الحلقات وإدارة ملفاتهم"],
    ["السجل التعليمي", "إدارة الحضور والحفظ والمراجعة والاختبارات وملاحظات طلاب حلقاتك"],
    ["التقييم التربوي اليومي", "تقييم طلاب حلقاتك يوميًا ومتابعة نتائجهم الشهرية"],
  ],
  guardian: [
    ["أبنائي", "متابعة الحضور والحفظ والمراجعة والاختبارات وملاحظات المعلمين"],
    ["موافقات الأنشطة", "مراجعة تفاصيل الأنشطة والموافقة أو الرفض بالتوقيع"],
  ],
};

const moduleLinks = {
  "إدارة الطلاب": "/dashboard/students",
  "متابعة الطلاب": "/dashboard/students",
  "الحلقات والمعلمون": "/dashboard/classes",
  "السجلات التعليمية": "/dashboard/educational-records",
  "تحضير المعلمين": "/dashboard/teacher-attendance",
  "التقييم التربوي اليومي": "/dashboard/daily-evaluations",
  "السجل التعليمي": "/dashboard/educational-records",
  "أبنائي": "/dashboard/guardian",
  "موافقات الأنشطة": "/dashboard/guardian",
  "إدارة الحسابات": "/dashboard/accounts",
  "الأنشطة والموافقات": "/dashboard/activities",
  "مركز المراقبة والتحليلات": "/dashboard/monitoring",
};

const teacherAttendanceKey = id => `awn-teacher-attendance-v1:${id}`;
const isAttendanceManager = role => ["admin", "supervisor"].includes(role);
const bytesOf = value => new Blob([JSON.stringify(value)]).size;
const formatBytes = bytes => bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / (1024 * 1024)).toFixed(2)} MB`;

async function prepareOffline(profile, onProgress) {
  if (!navigator.onLine) throw new Error("يلزم الاتصال بالإنترنت لتجهيز بيانات هذا الحساب أول مرة.");
  onProgress("جارٍ تحميل السجلات التعليمية…");
  const recordsResponse = await fetch("/api/educational-records", { cache: "no-store" });
  const recordsResult = await recordsResponse.json().catch(() => ({}));
  if (!recordsResponse.ok || !recordsResult.success || !recordsResult.data) {
    throw new Error(recordsResult.error || "تعذر تحميل السجلات التعليمية.");
  }
  const verifiedAt = new Date().toISOString();
  await saveEducationalSnapshot(profile.id, recordsResult.data, {
    role: profile.role,
    lastVerifiedAt: verifiedAt,
  });

  let totalBytes = bytesOf(recordsResult.data);
  let recordCount = Object.entries(recordsResult.data)
    .filter(([key, value]) => Array.isArray(value) && key !== "classes" && key !== "students")
    .reduce((sum, [, value]) => sum + value.length, 0);
  recordCount += (recordsResult.data.classes || []).length + (recordsResult.data.students || []).length;

  if (isAttendanceManager(profile.role)) {
    onProgress("جارٍ تحميل تحضير المعلمين…");
    const attendanceResponse = await fetch("/api/teacher-attendance", { cache: "no-store" });
    const attendanceResult = await attendanceResponse.json().catch(() => ({}));
    if (!attendanceResponse.ok || !attendanceResult.success || !attendanceResult.data) {
      throw new Error(attendanceResult.error || "تعذر تحميل بيانات تحضير المعلمين.");
    }
    const attendanceData = attendanceResult.data;
    localStorage.setItem(teacherAttendanceKey(profile.id), JSON.stringify({ data: attendanceData }));
    totalBytes += bytesOf(attendanceData);
    recordCount += (attendanceData.teachers || []).length + (attendanceData.records || []).length;
  }

  onProgress("جارٍ تجهيز صفحات التطبيق وملفاته…");
  if (!("serviceWorker" in navigator)) throw new Error("هذا المتصفح لا يدعم العمل دون اتصال.");
  await navigator.serviceWorker.register("/educational-sw.js", { scope: "/" });
  const registration = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, reject) => setTimeout(() => reject(new Error("انتهت مهلة تشغيل مكوّن العمل دون اتصال.")), 15000)),
  ]);
  const worker = registration.active || navigator.serviceWorker.controller;
  if (!worker) throw new Error("لم يبدأ مكوّن العمل دون اتصال.");

  const channel = new MessageChannel();
  await Promise.race([
    new Promise((resolve, reject) => {
      channel.port1.onmessage = event => event.data?.success
        ? resolve(event.data)
        : reject(new Error(event.data?.error || "تعذر تجهيز صفحات التطبيق."));
      worker.postMessage({ type: "CACHE_EDUCATIONAL_SHELL", includeTeacherAttendance: isAttendanceManager(profile.role) }, [channel.port2]);
    }),
    new Promise((_, reject) => setTimeout(() => reject(new Error("انتهت مهلة تجهيز صفحات التطبيق.")), 45000)),
  ]);

  const pending = await listEducationalOperations(profile.id, "pending");
  const review = await listEducationalOperations(profile.id, "needs_review");
  const failed = await listEducationalOperations(profile.id, "failed");
  const meta = {
    role: profile.role,
    lastVerifiedAt: verifiedAt,
    shellReadyAt: new Date().toISOString(),
    dataBytes: totalBytes,
    recordCount,
    preparedAt: new Date().toISOString(),
  };
  await saveEducationalOfflineMeta(profile.id, meta);
  onProgress("");
  return { ...meta, queueCount: pending.length + review.length + failed.length };
}

export default function DashboardClient({ profile, previewMode = false }) {
  const preview = usePreview();
  const syncStatus = useOfflineSync(profile.id, { enabled: !previewMode && profile.role !== "guardian" });
  const [unreadActivities, setUnreadActivities] = useState(0);
  const [offlineStatus, setOfflineStatus] = useState({
    state: "loading",
    message: "جارٍ التحقق من جاهزية البيانات…",
    dataBytes: 0,
    recordCount: 0,
    expiresAt: null,
    queueCount: 0,
    lastUpdated: null,
  });
  const [preparing, setPreparing] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [offlineNoticeDismissed, setOfflineNoticeDismissed] = useState(false);

  useEffect(() => {
    const update = () => {
      const online = navigator.onLine;
      setIsOnline(online);
      if (online) setOfflineNoticeDismissed(false);
    };
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);

  useEffect(() => {
    if (profile.role !== "guardian") return;
    let active = true;
    fetch("/api/guardian/activities", { cache: "no-store" })
      .then(r => r.json())
      .then(j => { if (active && j.success) setUnreadActivities(Number(j.unread_count) || 0); })
      .catch(() => {});
    return () => { active = false; };
  }, [profile.role]);

  useEffect(() => {
    if (previewMode) return undefined; // المعاينة: لا تجهيز ولا قراءة للتخزين المحلي
    let active = true;
    const loadStatus = async () => {
      try {
        const [meta, pending, review, failed] = await Promise.all([
          readEducationalOfflineMeta(profile.id),
          listEducationalOperations(profile.id, "pending"),
          listEducationalOperations(profile.id, "needs_review"),
          listEducationalOperations(profile.id, "failed"),
        ]);
        if (!active) return;
        const verifiedAt = Date.parse(meta?.lastVerifiedAt || "");
        const valid = meta?.role === profile.role && Boolean(meta?.shellReadyAt)
          && verifiedAt > 0 && Date.now() >= verifiedAt && Date.now() - verifiedAt <= 48 * 60 * 60 * 1000;
        setOfflineStatus({
          state: valid ? "ready" : "not-ready",
          message: valid ? "البيانات جاهزة للاستخدام دون اتصال" : "لم يكتمل تجهيز البيانات لهذا الحساب",
          dataBytes: Number(meta?.dataBytes) || 0,
          recordCount: Number(meta?.recordCount) || 0,
          expiresAt: valid ? verifiedAt + 48 * 60 * 60 * 1000 : null,
          lastUpdated: meta?.preparedAt || null,
          queueCount: pending.length + review.length + failed.length,
        });
        if (!valid && navigator.onLine) startPreparation();
      } catch {
        if (active) setOfflineStatus(current => ({ ...current, state: "not-ready", message: "تعذر قراءة حالة التجهيز المحلية" }));
      }
    };
    loadStatus();
    const onOnline = () => {
      if (navigator.onLine) loadStatus();
    };
    window.addEventListener("online", onOnline);
    return () => { active = false; window.removeEventListener("online", onOnline); };
  }, [profile.id, profile.role]);

  async function startPreparation() {
    if (preparing) return;
    setPreparing(true);
    setOfflineStatus(current => ({ ...current, state: "preparing", message: "جارٍ تجهيز البيانات…" }));
    try {
      const result = await prepareOffline(profile, message => setOfflineStatus(current => ({ ...current, message })));
      setOfflineStatus({
        state: "ready",
        message: "البيانات جاهزة للاستخدام دون اتصال",
        dataBytes: result.dataBytes,
        recordCount: result.recordCount,
        expiresAt: Date.parse(result.lastVerifiedAt) + 48 * 60 * 60 * 1000,
        lastUpdated: result.preparedAt,
        queueCount: result.queueCount,
      });
    } catch (error) {
      setOfflineStatus(current => ({ ...current, state: "failed", message: error?.message || "تعذر تجهيز البيانات." }));
    } finally {
      setPreparing(false);
    }
  }

  const items = modules[profile.role] || [];
  const isPlatformSupervisor = profile.role === "platform_supervisor";
  const offlineSyncNotice = !isOnline && !offlineNoticeDismissed ? (
    <div className="offline-sync-notice" role="status" aria-live="polite">
      <span>لا يوجد إنترنت، ستتم المزامنة عند الاتصال بالإنترنت.</span>
      <button type="button" onClick={() => setOfflineNoticeDismissed(true)} aria-label="إخفاء إشعار عدم الاتصال"><CloseIcon size={16} /></button>
    </div>
  ) : null;
  const offlineRemaining = offlineStatus.expiresAt
    ? Math.max(0, Math.ceil((offlineStatus.expiresAt - Date.now()) / 3600000))
    : null;

  if (!previewMode && !isOnline && offlineStatus.state !== "ready") {
    return (
      <main className="dashboard-page" dir="rtl">
        <AppHeader profile={profile} />
        {!previewMode && <OfflineSyncBar status={syncStatus} />}
        {offlineSyncNotice}
        <div className="dashboard-content">
          <section className="offline-dashboard-card offline-not-ready">
            <div className="offline-dashboard-heading">
              <div><span>العمل دون اتصال</span><strong>يلزم الاتصال بالإنترنت للتحقق من صلاحية هذا الحساب وتجهيز بياناته.</strong></div>
            </div>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="dashboard-page" dir="rtl">
      <AppHeader profile={profile} />
        {!previewMode && <OfflineSyncBar status={syncStatus} />}
        {offlineSyncNotice}
      <div className="dashboard-content">
        <section className="dashboard-welcome">
          <div>
            <span className="dashboard-kicker">مسجد التراحم</span>
            <h1>مرحبًا، {profile.full_name}</h1>
            <p>نسعد بوجودك في منظومة عَون الإدارية. اختر القسم الذي تريد الاطلاع عليه.</p>
            {isPlatformSupervisor && (
              <div className="awn-notice awn-notice-warn">
                حسابك مخصص لمشاهدة بيانات المنظومة. يمكنك استعراض الأقسام وتجربة النماذج، لكن لن يُسمح بحفظ أي تغييرات دائمة.
              </div>
            )}
          </div>
        </section>

        {profile.role !== "guardian" && !previewMode && (
          <section className={`offline-dashboard-card offline-${offlineStatus.state}`} aria-live="polite">
            <div className="offline-dashboard-heading">
              <div><span>العمل دون اتصال</span><strong>{offlineStatus.message}</strong></div>
              <button type="button" onClick={startPreparation} disabled={preparing || !isOnline}>
                {preparing ? "جارٍ التجهيز…" : offlineStatus.state === "ready" ? "تحديث البيانات" : "تجهيز الآن"}
              </button>
            </div>
            <div className="offline-dashboard-metrics">
              <div><small>حجم البيانات</small><b>{formatBytes(offlineStatus.dataBytes)}</b></div>
              <div><small>السجلات المحملة</small><b>{offlineStatus.recordCount.toLocaleString("en-US")}</b></div>
              <div><small>صلاحية Offline</small><b>{offlineRemaining === null ? "—" : `${offlineRemaining} ساعة`}</b></div>
              <div><small>عمليات بانتظار المزامنة</small><b>{offlineStatus.queueCount.toLocaleString("en-US")}</b></div>
            </div>
            {offlineStatus.lastUpdated && <small className="offline-dashboard-updated">آخر تجهيز: {formatDateTime(offlineStatus.lastUpdated)}</small>}
          </section>
        )}

        <div className="section-title-row">
          <div><span>مساحة العمل</span><h2>الأقسام المتاحة</h2></div>
          <span className="role-pill">{roleNames[profile.role] || "مستخدم"}</span>
        </div>

        <section className="module-grid">
          {items.map(([title, description]) => {
            const rawHref = moduleLinks[title];
            const href = previewMode ? preview.linkFor?.(rawHref) : rawHref;
            const isAvailable = Boolean(href);
            return (
              <article className={`module-card ${isAvailable ? "module-card-active" : ""}`} key={title}>
                <span className="module-status">{isAvailable ? "متاح" : previewMode && rawHref ? "خارج المعاينة" : "قريبًا"}</span>
                <div className="module-card-title-row">
                  <h3>{title}</h3>
                  {profile.role === "guardian" && title === "موافقات الأنشطة" && unreadActivities > 0 && (
                    <span className="activity-unread-badge" aria-label={`${unreadActivities} أنشطة جديدة`}>
                      {unreadActivities > 99 ? "99+" : unreadActivities} جديد
                    </span>
                  )}
                </div>
                <p>{description}</p>
                <div className="module-card-bottom">
                  {isAvailable ? <a href={href}>الدخول إلى القسم</a> : previewMode && rawHref ? "هذا القسم غير متاح في المعاينة" : "سيتم تفعيل القسم ضمن مراحل البناء"}
                </div>
              </article>
            );
          })}
        </section>
      </div>
    </main>
  );
}
