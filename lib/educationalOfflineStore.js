const DB_NAME = "awn-educational-v2";
const DB_VERSION = 2;
const SNAPSHOTS = "snapshots";
const OPERATIONS = "operations";
const META = "meta";
const CONFLICTS = "conflicts";

let opening;

function openDatabase() {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.reject(new Error("التخزين المحلي غير مدعوم في هذا المتصفح."));
  }
  if (opening) return opening;

  opening = new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(SNAPSHOTS)) {
        db.createObjectStore(SNAPSHOTS, { keyPath: "accountId" });
      }
      if (!db.objectStoreNames.contains(OPERATIONS)) {
        const store = db.createObjectStore(OPERATIONS, { keyPath: "operationId" });
        store.createIndex("byAccount", "accountId", { unique: false });
        store.createIndex("byAccountStatus", ["accountId", "status"], { unique: false });
        store.createIndex("byCreatedAt", "createdAt", { unique: false });
      }
      if (!db.objectStoreNames.contains(META)) {
        db.createObjectStore(META, { keyPath: "accountId" });
      }
      // الإصدار 2: سجل التعارضات. يحفظ قيمة المعلم المحلية كما هي حتى تُراجَع ولا تضيع أي نسخة.
      if (!db.objectStoreNames.contains(CONFLICTS)) {
        const store = db.createObjectStore(CONFLICTS, { keyPath: "conflictId" });
        store.createIndex("byAccount", "accountId", { unique: false });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        opening = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      opening = null;
      reject(request.error || new Error("تعذر فتح قاعدة البيانات المحلية."));
    };
    request.onblocked = () => {
      opening = null;
      reject(new Error("قاعدة البيانات المحلية مشغولة في نافذة أخرى. أغلق النوافذ الأخرى وحاول مجددًا."));
    };
  });
  return opening;
}

function transact(db, stores, mode, action) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    let result;
    try {
      result = action(tx);
    } catch (error) {
      tx.abort();
      reject(error);
      return;
    }
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error || new Error("فشلت معاملة التخزين المحلي."));
    tx.onabort = () => reject(tx.error || new Error("أُلغيت معاملة التخزين المحلي."));
  });
}

// وضع معاينة الحسابات (قراءة فقط): يمنع أي كتابة أو قراءة في التخزين المحلي حتى لا تختلط بيانات
// الحساب المعروض ببيانات الجهاز أو تُحفظ نسخة محلية باسمه.
let previewGuard = false;
export function setOfflinePreviewGuard(active) { previewGuard = Boolean(active); }

export async function saveEducationalSnapshot(accountId, data, metadata = {}) {
  if (previewGuard) return null;
  if (!accountId || !data || typeof data !== "object") throw new Error("بيانات النسخة المحلية غير مكتملة.");
  const db = await openDatabase();
  const snapshot = {
    accountId,
    data,
    savedAt: new Date().toISOString(),
    schemaVersion: DB_VERSION,
    ...metadata,
  };
  await transact(db, [SNAPSHOTS], "readwrite", tx => tx.objectStore(SNAPSHOTS).put(snapshot));
  return snapshot;
}

export async function readEducationalSnapshot(accountId) {
  if (previewGuard) return null;
  if (!accountId) return null;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(SNAPSHOTS, "readonly").objectStore(SNAPSHOTS).get(accountId);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error || new Error("تعذر قراءة النسخة المحلية."));
  });
}

export async function enqueueEducationalOperation({ accountId, operationId, operation, payload, dependencyKey = null }) {
  if (previewGuard) return null;
  if (!accountId || !operationId || !operation || !payload) throw new Error("العملية المحلية تفتقد بيانات أساسية.");
  const db = await openDatabase();
  const item = {
    accountId,
    operationId,
    operation,
    payload,
    status: "pending",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    attempts: 0,
    lastError: null,
    nextAttemptAt: null,
    // العمليات ذات المفتاح نفسه تُرسل بالترتيب؛ فشل إحداها يوقف اللاحقة منها فقط.
    dependencyKey,
  };
  await transact(db, [OPERATIONS], "readwrite", tx => {
    const store = tx.objectStore(OPERATIONS);
    const get = store.get(operationId);
    get.onsuccess = () => {
      if (!get.result) store.add(item);
    };
  });
  return item;
}

export async function listEducationalOperations(accountId, status = "pending") {
  if (previewGuard) return [];
  if (!accountId) return [];
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(OPERATIONS, "readonly");
    const index = tx.objectStore(OPERATIONS).index("byAccountStatus");
    const request = index.getAll([accountId, status]);
    request.onsuccess = () => resolve((request.result || []).sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
    request.onerror = () => reject(request.error || new Error("تعذر قراءة قائمة العمليات المحلية."));
  });
}

export async function markEducationalOperationAttempt(operationId, errorMessage = null) {
  if (previewGuard) return;
  if (!operationId) return;
  const db = await openDatabase();
  await transact(db, [OPERATIONS], "readwrite", tx => {
    const store = tx.objectStore(OPERATIONS);
    const request = store.get(operationId);
    request.onsuccess = () => {
      if (!request.result) return;
      store.put({
        ...request.result,
        attempts: (request.result.attempts || 0) + 1,
        lastAttemptAt: new Date().toISOString(),
        lastError: errorMessage,
      });
    };
  });
}

export async function acknowledgeEducationalOperations(accountId, operationIds) {
  if (previewGuard) return;
  if (!accountId || !Array.isArray(operationIds) || !operationIds.length) return;
  const db = await openDatabase();
  await transact(db, [OPERATIONS], "readwrite", tx => {
    const store = tx.objectStore(OPERATIONS);
    for (const operationId of operationIds) {
      const request = store.get(operationId);
      request.onsuccess = () => {
        const item = request.result;
        if (item && item.accountId === accountId) store.delete(operationId);
      };
    }
  });
}

export async function saveEducationalOfflineMeta(accountId, values) {
  if (previewGuard) return;
  if (!accountId || !values || typeof values !== "object") throw new Error("بيانات اعتماد العمل دون اتصال غير مكتملة.");
  const db = await openDatabase();
  await transact(db, [META], "readwrite", tx => {
    const store = tx.objectStore(META);
    const request = store.get(accountId);
    request.onsuccess = () => store.put({ ...(request.result || {}), ...values, accountId });
  });
}

export async function readEducationalOfflineMeta(accountId) {
  if (previewGuard) return null;
  if (!accountId) return null;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(META, "readonly").objectStore(META).get(accountId);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error || new Error("تعذر قراءة بيانات العمل دون اتصال."));
  });
}

// Deliberately no database deletion, queue clearing, or account-wide cleanup API.
// Pending teacher records must survive logout, expiry, account switching, and retries.

export async function updateEducationalOperationStatus(operationId, status, errorMessage = null, extra = {}) {
  if (previewGuard) return;
  if (!operationId) return;
  const allowed = ["pending", "syncing", "failed", "needs_review"];
  if (!allowed.includes(status)) throw new Error("حالة مزامنة غير معروفة.");
  const db = await openDatabase();
  await transact(db, [OPERATIONS], "readwrite", tx => {
    const store = tx.objectStore(OPERATIONS);
    const request = store.get(operationId);
    request.onsuccess = () => {
      if (!request.result) return;
      store.put({
        ...request.result,
        ...extra,
        status,
        lastError: errorMessage,
        lastAttemptAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        attempts: (request.result.attempts || 0) + (status === "syncing" ? 1 : 0),
      });
    };
  });
}

// كل العمليات غير المؤكدة للحساب (أي حالة) مرتبة بوقت الإنشاء.
export async function listAllEducationalOperations(accountId) {
  if (previewGuard) return [];
  if (!accountId) return [];
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(OPERATIONS, "readonly").objectStore(OPERATIONS).index("byAccount").getAll(accountId);
    request.onsuccess = () => resolve((request.result || []).sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
    request.onerror = () => reject(request.error || new Error("تعذر قراءة قائمة العمليات المحلية."));
  });
}

// إعادة عملية تحتاج مراجعة إلى الطابور (بعد قرار المعلم) دون حذفها.
export async function requeueEducationalOperation(operationId) {
  return updateEducationalOperationStatus(operationId, "pending", null, { nextAttemptAt: null });
}

// ---- سجل التعارضات ----
export async function saveEducationalConflicts(accountId, conflicts) {
  if (previewGuard) return;
  if (!accountId || !Array.isArray(conflicts) || !conflicts.length) return;
  const db = await openDatabase();
  await transact(db, [CONFLICTS], "readwrite", tx => {
    const store = tx.objectStore(CONFLICTS);
    for (const item of conflicts) {
      if (!item?.conflictId) continue;
      const get = store.get(item.conflictId);
      get.onsuccess = () => { if (!get.result) store.add({ ...item, accountId, status: "open", createdAt: new Date().toISOString() }); };
    }
  });
}
export async function listEducationalConflicts(accountId) {
  if (previewGuard) return [];
  if (!accountId) return [];
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(CONFLICTS, "readonly").objectStore(CONFLICTS).index("byAccount").getAll(accountId);
    request.onsuccess = () => resolve((request.result || []).filter(x => x.status === "open").sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
    request.onerror = () => reject(request.error || new Error("تعذر قراءة التعارضات المحلية."));
  });
}
// لا حذف: يُعلَّم التعارض بأنه حُسم ويبقى مرجعًا.
export async function resolveEducationalConflict(conflictId, resolution) {
  if (previewGuard || !conflictId) return;
  const db = await openDatabase();
  await transact(db, [CONFLICTS], "readwrite", tx => {
    const store = tx.objectStore(CONFLICTS);
    const get = store.get(conflictId);
    get.onsuccess = () => { if (get.result) store.put({ ...get.result, status: "resolved", resolution, resolvedAt: new Date().toISOString() }); };
  });
}

// ---- مسودات دفتر التحضير (تعديلات لم تُحفظ بعد) داخل META ----
export async function readEducationalDraft(accountId, draftKey) {
  const meta = await readEducationalOfflineMeta(accountId);
  return meta?.drafts?.[draftKey] || null;
}
export async function writeEducationalDraft(accountId, draftKey, draft) {
  if (previewGuard || !accountId || !draftKey) return;
  const db = await openDatabase();
  await transact(db, [META], "readwrite", tx => {
    const store = tx.objectStore(META);
    const request = store.get(accountId);
    request.onsuccess = () => {
      const current = request.result || { accountId };
      const drafts = { ...(current.drafts || {}) };
      if (draft && Object.keys(draft.cells || {}).length) drafts[draftKey] = { ...draft, updatedAt: new Date().toISOString() };
      else delete drafts[draftKey];
      store.put({ ...current, drafts, accountId });
    };
  });
}

export async function clearEducationalOfflineAccess(accountId) {
  if (previewGuard) return;
  if (!accountId) return;
  const db = await openDatabase();
  await transact(db, [SNAPSHOTS, META], "readwrite", tx => {
    tx.objectStore(SNAPSHOTS).delete(accountId);
    // تُحذف بيانات الاعتماد فقط؛ مسودات التحضير غير المحفوظة تبقى كما بقيت العمليات المعلقة.
    const metaStore = tx.objectStore(META);
    const metaRequest = metaStore.get(accountId);
    metaRequest.onsuccess = () => {
      const drafts = metaRequest.result?.drafts;
      if (drafts && Object.keys(drafts).length) metaStore.put({ accountId, drafts });
      else metaStore.delete(accountId);
    };
  });
  // Pending operations are deliberately retained for later authenticated sync.
}

// تنظيف صيانة موجّه لحساب محدد: يمسح كل بياناته المحلية غير المؤكدة فقط.
export async function resetEducationalLocalData(accountId) {
  if (previewGuard || !accountId) return { cleared: false };
  const db = await openDatabase();
  await transact(db, [SNAPSHOTS, OPERATIONS, META, CONFLICTS], "readwrite", tx => {
    tx.objectStore(SNAPSHOTS).delete(accountId);
    tx.objectStore(META).delete(accountId);
    for (const name of [OPERATIONS, CONFLICTS]) {
      const store = tx.objectStore(name);
      const index = store.index("byAccount");
      const request = index.openKeyCursor(IDBKeyRange.only(accountId));
      request.onsuccess = () => {
        const cursor = request.result;
        if (cursor) { store.delete(cursor.primaryKey); cursor.continue(); }
      };
    }
  });
  try { localStorage.removeItem(`awn-teacher-attendance-v1:${accountId}`); } catch {}
  return { cleared: true };
}
