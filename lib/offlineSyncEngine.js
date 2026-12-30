// منظومة عَون — محرك المزامنة (Offline-First).
// لا يعتمد على المتصفح مباشرة: التخزين والشبكة والساعة تُمرَّر إليه، فيمكن اختباره بمعزل عن الواجهة.
//
// المبادئ:
//  • لا تُحذف عملية من الطابور إلا بعد استجابة الخادم بـ success === true.
//  • فشل عملية لا يوقف غيرها، إلا العمليات اللاحقة ذات dependencyKey نفسه (ترتيبها مهم).
//  • أخطاء الشبكة والمهلة و5xx و429 و401: تبقى العملية معلقة وتُعاد بانتظار تصاعدي.
//  • أخطاء 4xx الأخرى (تحقق/صلاحية/تعارض): تُحفظ بحالة needs_review وتظهر للمعلم، ولا تُخفى ولا تُحذف.
//  • دورة واحدة فقط في كل وقت (قفل داخل الصفحة + Web Locks بين التبويبات عند توفرها).

export const SYNC_TIMEOUT_MS = 20000;
export const BACKOFF_BASE_MS = 5000;
export const BACKOFF_MAX_MS = 30 * 60 * 1000;

export function backoffDelay(attempts, random = Math.random) {
  const exp = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** Math.max(0, attempts - 1));
  return Math.round(exp * (0.8 + random() * 0.4));
}

// تصنيف نتيجة طلب: "ok" | "retry" | "auth" | "review"
export function classifyResponse(status, body) {
  if (status >= 200 && status < 300) return body && body.success === true ? "ok" : "review";
  if (status === 401) return "auth";
  if (status === 408 || status === 425 || status === 429 || status >= 500) return "retry";
  return "review";
}

export function createSyncEngine({ accountId, store, fetchFn, isOnline, now = () => Date.now(), locks = null, timeoutMs = SYNC_TIMEOUT_MS, random = Math.random }) {
  const listeners = new Set();
  let running = false;
  let timer = null;
  let status = { online: true, state: "idle", pending: 0, needsReview: 0, failed: 0, conflicts: 0, lastSyncAt: null, lastError: null, lastBatchSynced: 0 };

  const emit = patch => { status = { ...status, ...patch }; for (const fn of listeners) { try { fn(status); } catch { /* مستمع معطوب لا يوقف المحرك */ } } };
  const iso = () => new Date(now()).toISOString();

  async function counts() {
    const [ops, conflicts, meta] = await Promise.all([store.listAll(accountId), store.listConflicts(accountId), store.readMeta(accountId)]);
    return {
      ops,
      pending: ops.filter(o => o.status === "pending" || o.status === "syncing").length,
      needsReview: ops.filter(o => o.status === "needs_review").length,
      failed: ops.filter(o => o.status === "failed").length,
      conflicts: conflicts.length,
      lastSyncAt: meta?.lastSyncAt || null,
    };
  }

  async function refresh() {
    const online = isOnline();
    const c = await counts();
    const waiting = c.pending > 0;
    let state = status.state;
    if (state === "syncing") { /* لا نغيّر الحالة أثناء دورة جارية */ }
    else if (!online) state = "offline";
    else if (waiting && state !== "error" && state !== "auth") state = "pending";
    else if (!waiting && (state === "pending" || state === "offline" || state === "error" || state === "auth")) state = "idle";
    emit({ online, state, pending: c.pending, needsReview: c.needsReview, failed: c.failed, conflicts: c.conflicts, lastSyncAt: c.lastSyncAt });
    return c;
  }

  function schedule(ops) {
    if (timer) { clearTimeout(timer); timer = null; }
    const due = ops.filter(o => o.status === "pending" && o.nextAttemptAt).map(o => Date.parse(o.nextAttemptAt)).filter(Number.isFinite);
    if (!due.length) return;
    const delay = Math.max(1000, Math.min(...due) - now());
    timer = setTimeout(() => { timer = null; run("retry-timer").catch(() => {}); }, delay);
    if (timer && typeof timer.unref === "function") timer.unref(); // لا يُبقي أي بيئة تشغيل حيّة بلا حاجة
  }

  async function post(op) {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timeout = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const isDailyEvaluation = op.operation === "daily_evaluation_batch";
      const response = await fetchFn(isDailyEvaluation ? "/api/daily-evaluations" : "/api/educational-records", {
        method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify(isDailyEvaluation ? op.payload : { operation: op.operation, payload: op.payload }), signal: controller?.signal,
      });
      const body = await response.json().catch(() => ({}));
      return { status: response.status, body };
    } finally { if (timeout) clearTimeout(timeout); }
  }

  async function cycle() {
    // استعادة العمليات التي قُطعت أثناء الإرسال (إغلاق التطبيق مثلًا). إعادة إرسالها آمنة لأن الخادم idempotent.
    let all = await store.listAll(accountId);
    for (const op of all.filter(o => o.status === "syncing")) await store.updateStatus(op.operationId, "pending", "استُعيدت العملية بعد إغلاق التطبيق أثناء المزامنة.", { nextAttemptAt: null });
    all = await store.listAll(accountId);

    const blocked = new Set();
    let synced = 0, retryLeft = 0, networkDown = false, authExpired = false, lastError = null;
    for (const op of all) {
      if (networkDown || authExpired) break;
      if (op.status !== "pending") { if (op.status === "failed" && op.dependencyKey) blocked.add(op.dependencyKey); continue; }
      const due = !op.nextAttemptAt || Date.parse(op.nextAttemptAt) <= now();
      if (!due || (op.dependencyKey && blocked.has(op.dependencyKey))) { if (op.dependencyKey) blocked.add(op.dependencyKey); retryLeft++; continue; }
      if (!isOnline()) { networkDown = true; break; }

      await store.updateStatus(op.operationId, "syncing");
      const attempts = (op.attempts || 0) + 1;
      let result;
      try { result = await post(op); }
      catch (error) {
        // انقطاع شبكة أو انتهاء مهلة: لا نعرف إن وصل الطلب، والإرسال المتكرر آمن بفضل معرّف العملية.
        lastError = error?.name === "AbortError" ? "انتهت مهلة الاتصال بالخادم." : "تعذر الاتصال بالخادم.";
        await store.updateStatus(op.operationId, "pending", lastError, { nextAttemptAt: new Date(now() + backoffDelay(attempts, random)).toISOString() });
        networkDown = true; retryLeft++; continue;
      }
      const kind = classifyResponse(result.status, result.body);
      const message = result.body?.error || null;
      if (kind === "ok") {
        if (Array.isArray(result.body.conflicts) && result.body.conflicts.length) {
          await store.saveConflicts(accountId, result.body.conflicts.map(c => ({ ...c, conflictId: c.conflictId || `${op.operationId}|${c.attendance_date}|${c.student_id}` })));
        }
        await store.ack(accountId, [op.operationId]); // الحذف هنا فقط، بعد تأكيد الخادم.
        synced++;
      } else if (kind === "auth") {
        authExpired = true; lastError = message || "انتهت جلسة الدخول.";
        await store.updateStatus(op.operationId, "pending", lastError, { nextAttemptAt: null }); retryLeft++;
      } else if (kind === "retry") {
        lastError = message || `تعذر على الخادم معالجة الطلب مؤقتًا (${result.status}).`;
        await store.updateStatus(op.operationId, "pending", lastError, { nextAttemptAt: new Date(now() + backoffDelay(attempts, random)).toISOString() });
        if (op.dependencyKey) blocked.add(op.dependencyKey);
        retryLeft++;
      } else {
        await store.updateStatus(op.operationId, "needs_review", message || "رفض الخادم العملية وتحتاج إلى مراجعة.", { nextAttemptAt: null });
      }
    }
    return { synced, retryLeft, networkDown, authExpired, lastError };
  }

  async function run(reason = "manual") {
    if (running) return { skipped: "running" };
    const execute = async () => {
      running = true;
      try {
        if (!isOnline()) { await refresh(); return { skipped: "offline" }; }
        const before = await counts();
        if (!before.pending) { await refresh(); return { skipped: "empty" }; }
        emit({ state: "syncing", online: true, pending: before.pending });
        let outcome;
        try { outcome = await cycle(); }
        catch (error) { outcome = { synced: 0, retryLeft: 1, networkDown: false, authExpired: false, lastError: error?.message || "خطأ غير متوقع أثناء المزامنة." }; }
        const after = await counts();
        let state;
        if (outcome.authExpired) state = "auth";
        else if (after.pending === 0 && outcome.synced > 0) state = "synced";
        else if (after.pending === 0) state = "idle";
        else if (!isOnline() || (outcome.networkDown && outcome.synced === 0)) state = isOnline() ? "error" : "offline";
        else state = "error";
        const patch = { state, pending: after.pending, needsReview: after.needsReview, failed: after.failed, conflicts: after.conflicts, lastError: outcome.lastError, lastBatchSynced: outcome.synced, online: isOnline() };
        if (outcome.synced > 0) { patch.lastSyncAt = iso(); await store.saveMeta(accountId, { lastSyncAt: patch.lastSyncAt }); }
        else patch.lastSyncAt = after.lastSyncAt;
        emit(patch);
        schedule(after.ops);
        return { ...outcome, reason };
      } finally { running = false; }
    };
    // قفل بين التبويبات: تبويب واحد فقط يزامن الطابور نفسه في الوقت نفسه.
    if (locks && typeof locks.request === "function") {
      const granted = await locks.request(`awn-offline-sync:${accountId}`, { ifAvailable: true }, async lock => lock ? execute() : { skipped: "locked-elsewhere" });
      return granted;
    }
    return execute();
  }

  return {
    run, refresh,
    getStatus: () => status,
    subscribe(fn) { listeners.add(fn); fn(status); return () => listeners.delete(fn); },
    dispose() { if (timer) clearTimeout(timer); listeners.clear(); },
  };
}
