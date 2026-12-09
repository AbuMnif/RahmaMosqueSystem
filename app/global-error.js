"use client";
// يُستخدم عند تعطل التخطيط الجذري نفسه؛ ينسّق بشكل مضمّن لأن ملفات CSS قد لا تكون محملة.
export default function GlobalError({ reset }) {
  return <html lang="ar" dir="rtl"><body style={{ margin: 0, fontFamily: "Tahoma, Arial, sans-serif", background: "#F5F7F2", color: "#202820" }}>
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, textAlign: "center" }}>
      <div style={{ maxWidth: 420 }}>
        <h1 style={{ color: "#174C35", fontSize: 22 }}>تعذر تشغيل المنظومة</h1>
        <p style={{ color: "#68756C", lineHeight: 1.8 }}>حدث خطأ غير متوقع. أعد المحاولة، وإن استمر الخطأ فأعد فتح التطبيق.</p>
        <button type="button" onClick={() => reset()} style={{ minHeight: 44, padding: "0 22px", border: 0, borderRadius: 12, background: "#174C35", color: "#fff", font: "inherit", fontWeight: 700, cursor: "pointer" }}>إعادة المحاولة</button>
      </div>
    </main>
  </body></html>;
}
