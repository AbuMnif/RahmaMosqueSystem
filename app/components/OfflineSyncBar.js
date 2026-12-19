"use client";
import { useEffect, useState } from "react";
import "./OfflineSyncBar.css";
import { formatDateTime } from "../../lib/dates";

// شريط حالة الاتصال والمزامنة تحت رأس الصفحة. لا يظهر عند عدم الحاجة، ولا يعلن نجاح المزامنة قبل تأكيد الخادم
// (حالة "synced" لا يضعها المحرك إلا بعد استجابة نجاح من الخادم وإزالة العملية من الطابور).
const SUCCESS_VISIBLE_MS = 6000;
const OFFLINE_DELAY_MS = 1200; // يمنع الوميض عند تذبذب الاتصال لحظات

export default function OfflineSyncBar({ status, onOpenReview }) {
  const [showSuccess, setShowSuccess] = useState(false);
  const [offlineVisible, setOfflineVisible] = useState(false);
  useEffect(() => {
    if (status.state !== "synced") { setShowSuccess(false); return undefined; }
    setShowSuccess(true);
    const t = setTimeout(() => setShowSuccess(false), SUCCESS_VISIBLE_MS);
    return () => clearTimeout(t);
  }, [status.state, status.lastSyncAt]);
  useEffect(() => {
    if (status.online) { setOfflineVisible(false); return undefined; }
    const t = setTimeout(() => setOfflineVisible(true), OFFLINE_DELAY_MS);
    return () => clearTimeout(t);
  }, [status.online]);

  let tone = null, text = null;
  if (!status.online) { if (offlineVisible) { tone = "offline"; text = "لا يوجد إنترنت، ستتم المزامنة عند الاتصال بالإنترنت."; } }
  else if (status.state === "syncing") { tone = "syncing"; text = "جارٍ مزامنة بيانات التحضير…"; }
  else if (status.state === "auth") { tone = "error"; text = "انتهت جلسة الدخول. سجّل الدخول من جديد لتتم مزامنة بياناتك المحفوظة على الجهاز."; }
  else if (status.state === "error") { tone = "error"; text = "تعذرت مزامنة بعض البيانات، تم الاحتفاظ بها على الجهاز وستتم إعادة المحاولة."; }
  else if (status.pending > 0) { tone = "pending"; text = "لديك بيانات محفوظة على الجهاز بانتظار المزامنة."; }
  else if (showSuccess && status.state === "synced") { tone = "ok"; text = "تمت مزامنة بيانات التحضير بنجاح."; }

  const review = status.needsReview + status.failed + status.conflicts;
  if (!text && !review) return null;
  return <div className={"awn-sync-bar" + (tone ? " is-" + tone : " is-review")} role="status" aria-live="polite" dir="rtl">
    {text && <span className="awn-sync-text">{tone === "syncing" && <i className="awn-sync-spin" aria-hidden="true" />}{text}</span>}
    <span className="awn-sync-meta">
      {status.pending > 0 && <span>بانتظار المزامنة: {status.pending}</span>}
      {status.lastSyncAt && <span>آخر مزامنة: {formatDateTime(status.lastSyncAt)}</span>}
      {review > 0 && (onOpenReview
        ? <button type="button" className="awn-sync-review" onClick={onOpenReview}>تحتاج مراجعة: {review}</button>
        : <strong className="awn-sync-review">تحتاج مراجعة: {review}</strong>)}
    </span>
  </div>;
}
