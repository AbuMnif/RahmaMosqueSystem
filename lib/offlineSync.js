"use client";
// ربط محرك المزامنة بالمتصفح الفعلي: IndexedDB وfetch وأحداث الاتصال وعودة التطبيق من الخلفية.
// ملاحظة PWA: لا نفترض أي تشغيل في الخلفية؛ المزامنة تبدأ عند فتح التطبيق وعودة الاتصال والعودة من الخلفية،
// وتستأنف تلقائيًا بعد إعادة تشغيل التطبيق لأن الطابور محفوظ في IndexedDB.
import { createSyncEngine } from "./offlineSyncEngine";
import {
  listAllEducationalOperations, updateEducationalOperationStatus, acknowledgeEducationalOperations,
  saveEducationalConflicts, listEducationalConflicts, readEducationalOfflineMeta, saveEducationalOfflineMeta,
} from "./educationalOfflineStore";

const browserStore = {
  listAll: listAllEducationalOperations,
  updateStatus: updateEducationalOperationStatus,
  ack: acknowledgeEducationalOperations,
  saveConflicts: saveEducationalConflicts,
  listConflicts: listEducationalConflicts,
  readMeta: readEducationalOfflineMeta,
  saveMeta: saveEducationalOfflineMeta,
};

const engines = new Map();
export function getSyncEngine(accountId) {
  if (typeof window === "undefined" || !accountId) return null;
  let entry = engines.get(accountId);
  if (!entry) {
    const engine = createSyncEngine({
      accountId, store: browserStore, isOnline: () => navigator.onLine !== false,
      fetchFn: (url, init) => fetch(url, init), locks: navigator.locks || null,
    });
    entry = { engine, users: 0, detach: null };
    engines.set(accountId, entry);
  }
  return entry.engine;
}

// تشغيل المستمعين مرة واحدة لكل حساب مهما تعدد المكوّنات المستخدمة له.
export function startSync(accountId) {
  const engine = getSyncEngine(accountId);
  if (!engine) return () => {};
  const entry = engines.get(accountId);
  entry.users += 1;
  if (entry.users === 1) {
    const kick = reason => () => { engine.run(reason).catch(() => {}); };
    const onOnline = kick("online"), onOffline = () => { engine.refresh().catch(() => {}); };
    const onVisible = () => { if (document.visibilityState === "visible") engine.run("visible").catch(() => {}); };
    const onPageShow = kick("pageshow"), onFocus = kick("focus");
    window.addEventListener("online", onOnline); window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisible); window.addEventListener("pageshow", onPageShow); window.addEventListener("focus", onFocus);
    const interval = setInterval(kick("interval"), 30000);
    entry.detach = () => {
      window.removeEventListener("online", onOnline); window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("pageshow", onPageShow); window.removeEventListener("focus", onFocus);
      clearInterval(interval);
    };
    engine.refresh().then(() => engine.run("start")).catch(() => {});
  }
  return () => {
    entry.users -= 1;
    if (entry.users <= 0) { entry.detach?.(); entry.detach = null; entry.users = 0; }
  };
}

// يُستدعى بعد إضافة عملية إلى الطابور: يحدّث العدّاد ثم يحاول الإرسال فورًا إن كان الجهاز متصلًا.
export async function notifyQueueChanged(accountId) {
  const engine = getSyncEngine(accountId);
  if (!engine) return;
  await engine.refresh().catch(() => {});
  engine.run("enqueue").catch(() => {});
}
