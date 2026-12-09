export default function NotFound() {
  return <main className="awn-route-state" dir="rtl">
    <div>
      <h1>الصفحة غير موجودة</h1>
      <p>الرابط الذي فتحته غير صحيح أو لم يعد متاحًا.</p>
      <a className="awn-btn awn-btn-primary" href="/dashboard">العودة إلى لوحة التحكم</a>
    </div>
  </main>;
}
