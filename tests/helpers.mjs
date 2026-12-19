import { applyMonthSave } from "../lib/attendanceMonthApply.js";
import { createSyncEngine } from "../lib/offlineSyncEngine.js";
import { randomUUID } from "node:crypto";

export const TEACHER = "11111111-1111-4111-8111-111111111111";
export const CLASS = "22222222-2222-4222-8222-222222222222";
export const S = n => `3333333${n}-3333-4333-8333-333333333333`;

// قاعدة بيانات في الذاكرة تحاكي ما يحتاجه الخادم (attendance_records + التسجيل + سجل العمليات).
export function makeServerDb({ ledger = true, students = [1, 2, 3] } = {}) {
  const state = { rows: [], ledger: new Map(), enrollments: students.map(n => ({ student_id: S(n), start_date: "2026-01-01", end_date: null })), queries: 0 };
  const db = {
    async ledgerGet(id) { state.queries++; if (!ledger) throw { code: "LEDGER_MISSING" }; return state.ledger.get(id) || null; },
    async ledgerPut(id, actor, cls, result) { if (ledger) state.ledger.set(id, { actor_id: actor, class_id: cls, result }); },
    async loadEnrollments() { state.queries++; return state.enrollments; },
    async loadExisting(cls, a, b) { state.queries++; return state.rows.filter(r => r.class_id === cls && r.attendance_date >= a && r.attendance_date <= b); },
    async insertRows(rows) { state.queries++; for (const r of rows) { if (state.rows.some(x => x.class_id === r.class_id && x.student_id === r.student_id && x.attendance_date === r.attendance_date)) return { code: "23505" }; state.rows.push({ id: randomUUID(), ...r }); } return null; },
    async updateStatus(ids, status) { state.queries++; for (const r of state.rows) if (ids.includes(r.id)) r.status = status; },
    async deleteRows(ids) { state.queries++; state.rows = state.rows.filter(r => !ids.includes(r.id)); },
  };
  return { state, db };
}

// خادم HTTP وهمي: يمرّ الطلب على الشيفرة الفعلية applyMonthSave.
export function makeFakeFetch(server, { actor = TEACHER, script = [] } = {}) {
  const calls = [];
  const fn = async (url, init) => {
    const body = JSON.parse(init.body);
    const step = script.shift();
    calls.push(body);
    if (step === "network") throw new TypeError("fetch failed");
    if (step === "hang") return new Promise((_, reject) => init.signal?.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" }))));
    if (typeof step === "number") return mkResponse(step, { error: "خطأ مفروض" });
    if (step === "lose-response") { await handle(server, actor, body); throw new TypeError("response lost"); }
    const out = await handle(server, actor, body);
    return mkResponse(out.status, out.body);
  };
  fn.calls = calls;
  return fn;
}
async function handle(server, actor, body) {
  if (body.operation === "attendance_month_save") return applyMonthSave({ db: server.db, actorId: actor, payload: body.payload, newId: randomUUID });
  return { status: 400, body: { error: "نوع العملية غير مدعوم." } };
}
const mkResponse = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body });

// IndexedDB وهمي في الذاكرة بنفس واجهة الـ store الحقيقي.
export function makeMemoryStore() {
  const ops = new Map(), conflicts = new Map(); let meta = {};
  return {
    ops, conflicts,
    async listAll(account) { return [...ops.values()].filter(o => o.accountId === account).sort((a, b) => a.createdAt.localeCompare(b.createdAt)); },
    async updateStatus(id, status, error = null, extra = {}) { const o = ops.get(id); if (o) ops.set(id, { ...o, ...extra, status, lastError: error, attempts: (o.attempts || 0) + (status === "syncing" ? 1 : 0) }); },
    async ack(account, ids) { for (const id of ids) { const o = ops.get(id); if (o && o.accountId === account) ops.delete(id); } },
    async saveConflicts(account, list) { for (const c of list) if (!conflicts.has(c.conflictId)) conflicts.set(c.conflictId, { ...c, accountId: account, status: "open" }); },
    async listConflicts(account) { return [...conflicts.values()].filter(c => c.accountId === account && c.status === "open"); },
    async readMeta() { return meta; }, async saveMeta(a, v) { meta = { ...meta, ...v }; },
    enqueue(op) { ops.set(op.operationId, { accountId: TEACHER, status: "pending", createdAt: new Date(Date.now() + ops.size).toISOString(), attempts: 0, nextAttemptAt: null, dependencyKey: `month:${CLASS}`, ...op }); },
  };
}

export function monthOp(rowsByDate, { operationId = randomUUID(), dependencyKey } = {}) {
  const days = Object.entries(rowsByDate).map(([date, rows]) => ({ attendance_date: date, rows }));
  return { operationId, operation: "attendance_month_save", ...(dependencyKey !== undefined ? { dependencyKey } : {}), payload: { class_id: CLASS, days, client_operation_id: operationId } };
}

export function makeEngine({ store, fetchFn, online = { value: true }, timeoutMs = 200, clock = { t: Date.parse("2026-12-18T08:00:00Z") } }) {
  const engine = createSyncEngine({ accountId: TEACHER, store, fetchFn, isOnline: () => online.value, now: () => clock.t, timeoutMs, random: () => 0.5 });
  return { engine, online, clock };
}
