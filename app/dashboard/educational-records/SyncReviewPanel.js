"use client";
import { useCallback, useEffect, useState } from "react";
import { formatDate } from "../../../lib/dates";
import {
  listEducationalConflicts, resolveEducationalConflict, listAllEducationalOperations,
  requeueEducationalOperation, enqueueEducationalOperation,
} from "../../../lib/educationalOfflineStore";
import { getSyncEngine, notifyQueueChanged } from "../../../lib/offlineSync";

const label = v => v === "present" ? "حاضر" : v === "absent" ? "غائب" : v ? v : "لا سجل";

// لوحة مراجعة: تعارضات التحضير مع جهاز آخر، وعمليات رفضها الخادم. لا يُحذف شيء؛ القرار للمعلم.
export default function SyncReviewPanel({ accountId, studentMap, classMap, readOnly }) {
  const [conflicts, setConflicts] = useState([]), [ops, setOps] = useState([]), [busy, setBusy] = useState("");
  const load = useCallback(async () => {
    try {
      const [c, all] = await Promise.all([listEducationalConflicts(accountId), listAllEducationalOperations(accountId)]);
      setConflicts(c); setOps(all.filter(o => o.status === "needs_review" || o.status === "failed" || (o.status === "pending" && o.lastError)));
    } catch (error) { console.error("Review panel load failed", error); }
  }, [accountId]);
  useEffect(() => { load(); const engine = getSyncEngine(accountId); return engine ? engine.subscribe(() => { load(); }) : undefined; }, [accountId, load]);
  if (!conflicts.length && !ops.length) return null;

  async function keepServer(conflict) {
    setBusy(conflict.conflictId);
    try { await resolveEducationalConflict(conflict.conflictId, "server"); await getSyncEngine(accountId)?.refresh(); await load(); } finally { setBusy(""); }
  }
  async function keepMine(conflict) {
    setBusy(conflict.conflictId);
    try {
      const operationId = crypto.randomUUID();
      await enqueueEducationalOperation({
        accountId, operationId, operation: "attendance_month_save", dependencyKey: `month:${conflict.class_id}`,
        // base = ما يوجد الآن في الخادم؛ هكذا يعدّل قرار المعلم الصريح السجل دون أن يُعدّ تعارضًا جديدًا.
        payload: { class_id: conflict.class_id, client_operation_id: operationId, days: [{ attendance_date: conflict.attendance_date, rows: [{ student_id: conflict.student_id, status: conflict.client_status || "delete", base: conflict.server_status ?? null }] }] },
      });
      await resolveEducationalConflict(conflict.conflictId, "mine");
      await notifyQueueChanged(accountId); await load();
    } finally { setBusy(""); }
  }
  async function retry(op) { setBusy(op.operationId); try { await requeueEducationalOperation(op.operationId); await notifyQueueChanged(accountId); await load(); } finally { setBusy(""); } }
  async function retryAll() {
    const retryable = ops.filter(op => op.status === "failed" || op.status === "needs_review" || op.status === "pending");
    if (!retryable.length) return;
    setBusy("all");
    try {
      for (const op of retryable) await requeueEducationalOperation(op.operationId);
      await notifyQueueChanged(accountId);
      await load();
    } finally { setBusy(""); }
  }

  return <section className="records-sync-review" id="sync-review" aria-label="مراجعة المزامنة" style={{ margin: "12px 0", padding: 14, border: "1px solid #f0dca6", borderRadius: 12, background: "#fffaf0" }}>
    <h3 style={{ margin: "0 0 8px", color: "#7a5a00" }}>عناصر تحتاج مراجعة</h3>
    {conflicts.map(c => <div key={c.conflictId} style={{ padding: "8px 0", borderTop: "1px solid #f3e6bf" }}>
      <strong>{studentMap[c.student_id] || "طالب"}</strong> · {classMap[c.class_id] || ""} · {formatDate(c.attendance_date)}
      <div style={{ fontSize: 13, color: "#68756c" }}>تعارض: سُجّل في الخادم «{label(c.server_status)}» بعد أن عدّلت أنت إلى «{label(c.client_status)}». لم يُستبدل سجل الخادم.</div>
      {!readOnly && <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
        <button type="button" className="records-retry" disabled={busy === c.conflictId} onClick={() => keepServer(c)}>اعتماد قيمة الخادم</button>
        <button type="button" className="records-retry" disabled={busy === c.conflictId} onClick={() => keepMine(c)}>اعتماد قيمتي</button>
      </div>}
    </div>)}
    {ops.length > 0 && <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,flexWrap:"wrap",padding:"8px 0",borderTop:"1px solid #f3e6bf"}}>
      <strong style={{color:"#9b3b24"}}>تعذرت مزامنة {ops.length} عملية؛ بياناتها ما زالت محفوظة على الجهاز ولم تُحذف.</strong>
      {!readOnly && <button type="button" className="records-retry" disabled={!!busy} onClick={retryAll}>{busy==="all"?"جارٍ إعادة المحاولة...":"إعادة محاولة الكل"}</button>}
    </div>}
    {ops.map(o => <div key={o.operationId} style={{ padding: "8px 0", borderTop: "1px solid #f3e6bf" }}>
      <strong>{o.status === "pending" ? "عملية تنتظر إعادة الإرسال" : "عملية محفوظة على الجهاز لم يعتمدها الخادم"}</strong>
      <div style={{ fontSize: 13, color: "#68756c" }}>{o.lastError || "تحتاج إلى مراجعة."} · المحاولات: {o.attempts || 0} · البيانات ما زالت محفوظة على هذا الجهاز.</div>
      {!readOnly && <button type="button" className="records-retry" style={{ marginTop: 6 }} disabled={busy === o.operationId} onClick={() => retry(o)}>إعادة المحاولة</button>}
    </div>)}
  </section>;
}
