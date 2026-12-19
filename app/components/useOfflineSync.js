"use client";
import { useEffect, useRef, useState } from "react";
import { getSyncEngine, startSync } from "../../lib/offlineSync";

const initial = { online: true, state: "idle", pending: 0, needsReview: 0, failed: 0, conflicts: 0, lastSyncAt: null, lastError: null, lastBatchSynced: 0 };

// يشغّل المزامنة التلقائية للحساب ما دام المكوّن ظاهرًا ويعيد حالتها الحالية.
// onSynced يُستدعى بعد أن يؤكد الخادم حفظ عملية واحدة على الأقل، لتحديث النسخة المعروضة من الخادم.
export default function useOfflineSync(accountId, { enabled = true, onSynced } = {}) {
  const [status, setStatus] = useState(initial);
  const callback = useRef(onSynced);
  callback.current = onSynced;
  useEffect(() => {
    if (!enabled || !accountId) return undefined;
    const engine = getSyncEngine(accountId);
    if (!engine) return undefined;
    let lastSeenSync = engine.getStatus().lastSyncAt;
    const unsubscribe = engine.subscribe(next => {
      setStatus(next);
      if (next.lastSyncAt && next.lastSyncAt !== lastSeenSync && next.lastBatchSynced > 0) {
        lastSeenSync = next.lastSyncAt;
        try { callback.current?.(next); } catch (error) { console.error("onSynced failed", error); }
      }
    });
    const stop = startSync(accountId);
    return () => { unsubscribe(); stop(); };
  }, [accountId, enabled]);
  return status;
}
