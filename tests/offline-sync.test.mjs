import test from "node:test";
import assert from "node:assert/strict";
import { TEACHER, CLASS, S, makeServerDb, makeFakeFetch, makeMemoryStore, monthOp, makeEngine } from "./helpers.mjs";
import { backoffDelay, classifyResponse } from "../lib/offlineSyncEngine.js";
import { applyPendingOverlay } from "../lib/attendanceOverlay.js";

const D1 = "2026-12-01", D2 = "2026-12-02";
const cell = (n, status, base = null) => ({ student_id: S(n), status, base });
const rowsOf = server => server.state.rows.map(r => `${r.attendance_date}|${r.student_id}|${r.status}`).sort();

test("سيناريو أساسي: حفظ دون إنترنت ثم مزامنة تلقائية دون تكرار", async () => {
  const server = makeServerDb(), store = makeMemoryStore(), fetchFn = makeFakeFetch(server);
  const { engine, online } = makeEngine({ store, fetchFn });
  online.value = false;
  store.enqueue(monthOp({ [D1]: [cell(1, "present"), cell(2, "absent")], [D2]: [cell(1, "present")] }));
  assert.deepEqual(await engine.run("offline"), { skipped: "offline" });
  assert.equal(store.ops.size, 1, "العملية تبقى محفوظة محليًا");
  assert.equal(fetchFn.calls.length, 0, "لا طلبات أثناء الانقطاع");
  assert.equal(engine.getStatus().state, "offline");
  online.value = true;
  await engine.run("online");
  assert.equal(store.ops.size, 0, "تُزال بعد تأكيد الخادم فقط");
  assert.equal(engine.getStatus().state, "synced");
  assert.deepEqual(rowsOf(server), [`${D1}|${S(1)}|present`, `${D1}|${S(2)}|absent`, `${D2}|${S(1)}|present`].sort());
  assert.ok(engine.getStatus().lastSyncAt);
});

test("ضياع الاستجابة بعد نجاح الحفظ في الخادم: إعادة الإرسال لا تكرر ولا تضاعف", async () => {
  const server = makeServerDb(), store = makeMemoryStore(), fetchFn = makeFakeFetch(server, { script: ["lose-response"] });
  const { engine, clock } = makeEngine({ store, fetchFn });
  store.enqueue(monthOp({ [D1]: [cell(1, "present"), cell(2, "absent")] }));
  await engine.run("1");
  assert.equal(store.ops.size, 1, "لم يصل التأكيد فتبقى العملية");
  assert.equal(server.state.rows.length, 2, "الخادم حفظ فعلًا");
  clock.t += 60_000;
  await engine.run("2");
  assert.equal(store.ops.size, 0);
  assert.equal(server.state.rows.length, 2, "لا سجلات مكررة");
  assert.equal(server.state.ledger.size, 1);
});

test("انقطاع الشبكة أثناء الإرسال: العملية محفوظة مع انتظار تصاعدي ثم تنجح", async () => {
  const server = makeServerDb(), store = makeMemoryStore(), fetchFn = makeFakeFetch(server, { script: ["network", "network"] });
  const { engine, clock } = makeEngine({ store, fetchFn });
  const op = monthOp({ [D1]: [cell(1, "present")] }); store.enqueue(op);
  await engine.run("a");
  const first = store.ops.get(op.operationId);
  assert.equal(first.status, "pending"); assert.ok(first.nextAttemptAt); assert.ok(first.lastError);
  await engine.run("too-early");               // قبل موعد المحاولة التالية
  assert.equal(fetchFn.calls.length, 1, "لا إرسال قبل انتهاء الانتظار");
  clock.t += 6_000; await engine.run("b");     // فشل ثانٍ
  const second = store.ops.get(op.operationId);
  assert.ok(Date.parse(second.nextAttemptAt) - clock.t > Date.parse(first.nextAttemptAt) - (clock.t - 6_000), "الانتظار يتصاعد");
  clock.t += 120_000; await engine.run("c");
  assert.equal(store.ops.size, 0); assert.equal(server.state.rows.length, 1);
});

test("طلب معلّق بلا نهاية: تنتهي المهلة وتبقى العملية", async () => {
  const server = makeServerDb(), store = makeMemoryStore(), fetchFn = makeFakeFetch(server, { script: ["hang"] });
  const { engine } = makeEngine({ store, fetchFn, timeoutMs: 30 });
  const op = monthOp({ [D1]: [cell(1, "present")] }); store.enqueue(op);
  await engine.run("hang");
  assert.equal(store.ops.get(op.operationId).status, "pending");
  assert.match(store.ops.get(op.operationId).lastError, /مهلة/);
  assert.equal(engine.getStatus().state, "error");
});

test("فشل عملية بخطأ 500 لا يمنع عملية أخرى مستقلة، ويمنع اللاحقة من الدفتر نفسه", async () => {
  const server = makeServerDb(), store = makeMemoryStore();
  const fetchFn = makeFakeFetch(server, { script: [500] });
  const { engine } = makeEngine({ store, fetchFn });
  const a = monthOp({ [D1]: [cell(1, "present")] }, { dependencyKey: "month:A" });
  const a2 = monthOp({ [D2]: [cell(1, "present")] }, { dependencyKey: "month:A" });
  const b = monthOp({ [D1]: [cell(2, "absent")] }, { dependencyKey: "month:B" });
  [a, a2, b].forEach(x => store.enqueue(x));
  await engine.run("x");
  assert.equal(store.ops.has(b.operationId), false, "المستقلة نجحت");
  assert.equal(store.ops.has(a.operationId), true);
  assert.equal(store.ops.has(a2.operationId), true, "اللاحقة بنفس المفتاح انتظرت الأولى");
  assert.deepEqual(rowsOf(server), [`${D1}|${S(2)}|absent`]);
});

test("خطأ صلاحيات 403: يُحفظ للمراجعة ولا يُحذف ولا يُعاد إرساله تلقائيًا", async () => {
  const server = makeServerDb(), store = makeMemoryStore(), fetchFn = makeFakeFetch(server, { script: [403] });
  const { engine } = makeEngine({ store, fetchFn });
  const op = monthOp({ [D1]: [cell(1, "present")] }); store.enqueue(op);
  await engine.run("x");
  assert.equal(store.ops.get(op.operationId).status, "needs_review");
  assert.equal(engine.getStatus().needsReview, 1);
  await engine.run("again"); assert.equal(fetchFn.calls.length, 1);
});

test("انتهاء الجلسة 401: تبقى كل العمليات وتظهر حالة الجلسة", async () => {
  const server = makeServerDb(), store = makeMemoryStore(), fetchFn = makeFakeFetch(server, { script: [401] });
  const { engine } = makeEngine({ store, fetchFn });
  store.enqueue(monthOp({ [D1]: [cell(1, "present")] }, { dependencyKey: "a" })); store.enqueue(monthOp({ [D2]: [cell(1, "present")] }, { dependencyKey: "b" }));
  await engine.run("x");
  assert.equal(store.ops.size, 2); assert.equal(engine.getStatus().state, "auth"); assert.equal(fetchFn.calls.length, 1, "لا نطرق الخادم بلا جلسة");
});

test("عدة عمليات معلقة تُزامَن جميعها بالترتيب", async () => {
  const server = makeServerDb(), store = makeMemoryStore(), fetchFn = makeFakeFetch(server);
  const { engine } = makeEngine({ store, fetchFn });
  store.enqueue(monthOp({ [D1]: [cell(1, "present")] })); store.enqueue(monthOp({ [D1]: [cell(1, "absent", "present")] })); store.enqueue(monthOp({ [D2]: [cell(3, "present")] }));
  await engine.run("x");
  assert.equal(store.ops.size, 0);
  assert.deepEqual(rowsOf(server), [`${D1}|${S(1)}|absent`, `${D2}|${S(3)}|present`].sort());
});

test("دورة واحدة فقط في الوقت نفسه (Single-flight)", async () => {
  const server = makeServerDb(), store = makeMemoryStore(), fetchFn = makeFakeFetch(server);
  const { engine } = makeEngine({ store, fetchFn });
  store.enqueue(monthOp({ [D1]: [cell(1, "present")] }));
  const [r1, r2] = await Promise.all([engine.run("a"), engine.run("b")]);
  assert.ok([r1.skipped, r2.skipped].includes("running"));
  assert.equal(fetchFn.calls.length, 1);
});

test("تعارض: تعديل أحدث من جهاز آخر لا تستبدله عملية قديمة، ويُسجَّل التعارض", async () => {
  const server = makeServerDb(), store = makeMemoryStore(), fetchFn = makeFakeFetch(server);
  const { engine } = makeEngine({ store, fetchFn });
  // الجهاز الآخر سجّل الطالب 1 "غائب" بينما رأى المعلم الخانة فارغة وأراد "حاضر".
  server.state.rows.push({ id: "x1", class_id: CLASS, student_id: S(1), attendance_date: D1, status: "absent" });
  store.enqueue(monthOp({ [D1]: [cell(1, "present", null), cell(2, "present", null)] }));
  await engine.run("x");
  assert.equal(store.ops.size, 0, "العملية اعتُمدت (الخانات غير المتعارضة حُفظت)");
  assert.equal(server.state.rows.find(r => r.student_id === S(1)).status, "absent", "بيان الخادم الأحدث لم يُستبدل");
  assert.equal(server.state.rows.find(r => r.student_id === S(2)).status, "present");
  const open = await store.listConflicts(TEACHER);
  assert.equal(open.length, 1); assert.equal(open[0].server_status, "absent"); assert.equal(open[0].client_status, "present");
  assert.equal(engine.getStatus().conflicts, 1);
});

test("تعديل لاحق للسجل نفسه (حاضر ثم غائب) بقيم base متسلسلة لا يعدّ تعارضًا", async () => {
  const server = makeServerDb(), store = makeMemoryStore(), fetchFn = makeFakeFetch(server);
  const { engine } = makeEngine({ store, fetchFn });
  store.enqueue(monthOp({ [D1]: [cell(1, "present", null)] })); store.enqueue(monthOp({ [D1]: [cell(1, "absent", "present")] }));
  await engine.run("x");
  assert.equal(server.state.rows[0].status, "absent"); assert.equal((await store.listConflicts(TEACHER)).length, 0);
});

test("الحذف يتطلب تطابق الحالة التي رآها المعلم", async () => {
  const server = makeServerDb(), store = makeMemoryStore(), fetchFn = makeFakeFetch(server);
  const { engine } = makeEngine({ store, fetchFn });
  server.state.rows.push({ id: "r1", class_id: CLASS, student_id: S(1), attendance_date: D1, status: "present" }, { id: "r2", class_id: CLASS, student_id: S(2), attendance_date: D1, status: "absent" });
  store.enqueue(monthOp({ [D1]: [cell(1, "delete", "present"), cell(2, "delete", "present")] }));
  await engine.run("x");
  assert.deepEqual(server.state.rows.map(r => r.student_id), [S(2)], "حُذف المطابق فقط، والمتغيّر بقي وسُجل تعارضه");
  assert.equal((await store.listConflicts(TEACHER)).length, 1);
});

test("عمليات الإصدار القديم بلا base تُطبَّق كما كانت", async () => {
  const server = makeServerDb(), store = makeMemoryStore(), fetchFn = makeFakeFetch(server);
  const { engine } = makeEngine({ store, fetchFn });
  server.state.rows.push({ id: "r1", class_id: CLASS, student_id: S(1), attendance_date: D1, status: "absent" });
  store.enqueue(monthOp({ [D1]: [{ student_id: S(1), status: "present" }] }));
  await engine.run("x");
  assert.equal(server.state.rows[0].status, "present"); assert.equal(store.ops.size, 0);
});

test("بدون جدول سجل العمليات يبقى الحفظ idempotent بمقارنة الحالة", async () => {
  const server = makeServerDb({ ledger: false }), store = makeMemoryStore(), fetchFn = makeFakeFetch(server, { script: ["lose-response"] });
  const { engine, clock } = makeEngine({ store, fetchFn });
  store.enqueue(monthOp({ [D1]: [cell(1, "present"), cell(2, "absent")] }));
  await engine.run("1"); clock.t += 60_000; await engine.run("2");
  assert.equal(store.ops.size, 0); assert.equal(server.state.rows.length, 2);
  assert.equal((await store.listConflicts(TEACHER)).length, 0, "إعادة الإرسال لا تُنتج تعارضًا كاذبًا");
});

test("طالب غير مسجل بالحلقة يُرفض بمفرده دون إسقاط بقية الدفتر", async () => {
  const server = makeServerDb({ students: [1] }), store = makeMemoryStore(), fetchFn = makeFakeFetch(server);
  const { engine } = makeEngine({ store, fetchFn });
  store.enqueue(monthOp({ [D1]: [cell(1, "present"), cell(2, "present")] }));
  await engine.run("x");
  assert.deepEqual(rowsOf(server), [`${D1}|${S(1)}|present`]);
});

test("الأداء: شهر كامل لحلقة كبيرة يستخدم عددًا ثابتًا من الاستعلامات لا يتناسب مع الخانات", async () => {
  const students = Array.from({ length: 9 }, (_, i) => i + 1);
  const server = makeServerDb({ students }), store = makeMemoryStore(), fetchFn = makeFakeFetch(server);
  const { engine } = makeEngine({ store, fetchFn });
  const days = {}; for (let d = 1; d <= 30; d++) days[`2026-11-${String(d).padStart(2, "0")}`] = students.map(n => cell(n, "present"));
  store.enqueue(monthOp(days));
  await engine.run("x");
  assert.equal(server.state.rows.length, 270);
  assert.ok(server.state.queries <= 12, `استعلامات كثيرة: ${server.state.queries}`);
});

test("الطبقة المحلية: التعديلات غير المؤكدة تظهر فوق نسخة الخادم القديمة ثم تختفي عند التأكيد", () => {
  const data = { attendance: [{ id: "1", class_id: CLASS, student_id: S(1), attendance_date: D1, status: "absent" }], notes: [], memorization: [] };
  const op = { operationId: "o1", operation: "attendance_month_save", status: "pending", createdAt: "2026-12-18T00:00:00Z", payload: { class_id: CLASS, days: [{ attendance_date: D1, rows: [{ student_id: S(1), status: "present" }, { student_id: S(2), status: "absent" }] }, { attendance_date: D2, rows: [{ student_id: S(1), status: "delete" }] }] } };
  const view = applyPendingOverlay(data, [op]);
  assert.equal(view.attendance.find(r => r.student_id === S(1) && r.attendance_date === D1).status, "present");
  assert.equal(view.attendance.length, 2); assert.ok(view.attendance.every(r => r._local));
  assert.equal(data.attendance[0].status, "absent", "النسخة الأصلية لا تتغير");
  assert.equal(applyPendingOverlay(data, [{ ...op, status: "needs_review" }]), data, "ما يحتاج مراجعة لا يُعرض كأنه محفوظ");
  assert.equal(applyPendingOverlay(data, []), data);
});

test("تصنيف الأخطاء والانتظار التصاعدي", () => {
  assert.equal(classifyResponse(200, { success: true }), "ok"); assert.equal(classifyResponse(200, {}), "review");
  assert.equal(classifyResponse(401, {}), "auth"); assert.equal(classifyResponse(503, {}), "retry"); assert.equal(classifyResponse(429, {}), "retry");
  for (const c of [400, 403, 404, 409]) assert.equal(classifyResponse(c, {}), "review");
  const d = [1, 2, 3, 4, 20].map(n => backoffDelay(n, () => 0.5));
  assert.deepEqual(d.slice(0, 4), [5000, 10000, 20000, 40000]); assert.equal(d[4], 30 * 60 * 1000);
});
