"use client";

import { useMemo, useState } from "react";
import AppHeader from "../../components/AppHeader";
import "./page.css";

const roles = {
  admin: { label: "مدير المنظومة", intro: "إدارة شاملة لأعمال المسجد ومتابعة الأقسام.", modules: [
    ["إدارة الطلاب","إضافة الطلاب وتحديث بياناتهم وربطهم بأولياء أمورهم"],
    ["الحلقات والمعلمون","تنظيم الحلقات وتوزيع المعلمين"],
    ["السجلات التعليمية","الحضور والحفظ والمراجعة والاختبارات"],
    ["تحضير المعلمين","تسجيل الحضور والغياب والملاحظات"],
    ["الأنشطة والموافقات","إدارة الأنشطة وموافقات أولياء الأمور"],
    ["إدارة الحسابات","حسابات المعلمين وأولياء الأمور والصلاحيات"],
    ["التقارير","مؤشرات الأداء والتقارير"]
  ]},
  teacher: { label: "المعلم", intro: "متابعة طلاب حلقاتك وإدارة سجلاتهم التعليمية.", modules: [
    ["إدارة الطلاب","عرض الطلاب وتحديث بياناتهم"],
    ["السجل التعليمي","الحضور والحفظ والمراجعة والاختبارات"],
    ["طلبات التعديل","متابعة طلبات تعديل السجلات"]
  ]},
  guardian: { label: "ولي الأمر", intro: "متابعة الأبناء والاطلاع على تقدمهم وأنشطتهم.", modules: [
    ["أبنائي","متابعة الحضور والحفظ والمراجعة والاختبارات"],
    ["موافقات الأنشطة","مراجعة الأنشطة والموافقة أو الرفض بالتوقيع"]
  ]}
};

const sampleStudents = ["أحمد محمد","عبدالله علي","محمد خالد"];
export default function PreviewClient({ profile, role }) {
  const [active, setActive] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [search, setSearch] = useState("");
  const config = roles[role] || roles.teacher;
  const visibleStudents = useMemo(() => sampleStudents.filter(x => x.includes(search)), [search]);

  function finishDemo(event) {
    event.preventDefault();
    setSaved(true);
    setFormOpen(false);
  }

  return <main className="awn-preview" dir="rtl">
    <AppHeader profile={profile} />
    <div className="awn-preview-banner">
      <div><strong>وضع المعاينة التجريبية</strong><span>تعرض الآن واجهة: {config.label}. جميع البيانات تجريبية، ولن يُحفظ أي تغيير.</span></div>
      <a href="/dashboard">إنهاء المعاينة والعودة لحسابي</a>
    </div>
    <div className="awn-preview-content">
      <section className="awn-preview-hero">
        <span>معاينة الأدوار</span>
        <h1>مرحبًا، {config.label}</h1>
        <p>{config.intro}</p>
        <div className="awn-preview-role-switch">
          {Object.entries(roles).map(([key, item]) => <a key={key} className={key===role?"selected":""} href={`/dashboard/preview?role=${key}`}>{item.label}</a>)}
        </div>
      </section>
      {active ? <section className="awn-preview-workspace">
        <button className="awn-preview-back" onClick={()=>{setActive("");setFormOpen(false);setSaved(false)}}>العودة إلى الأقسام</button>
        <div className="awn-preview-section-head"><div><small>مساحة تجريبية</small><h2>{active}</h2></div><span>بيانات توضيحية</span></div>
        {saved && <div className="awn-preview-success" role="status">تمت التجربة بنجاح — لم يتم حفظ أي بيانات فعلية.</div>}
        {role === "guardian" ? <div className="awn-preview-list">
          <article><strong>أحمد محمد</strong><span>الحلقة: الفاروق · الحضور: منتظم</span><small>آخر إنجاز: حفظ سورة الملك</small></article>
          <article><strong>عبدالله علي</strong><span>الحلقة: النور · الحضور: منتظم</span><small>آخر إنجاز: مراجعة جزء عمّ</small></article>
          {active.includes("موافقات") && <button onClick={()=>setFormOpen(true)}>تجربة تسجيل الموافقة</button>}
        </div> : <div className="awn-preview-table-wrap">
          <div className="awn-preview-toolbar"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="ابحث في البيانات التجريبية" /><button onClick={()=>setFormOpen(true)}>تجربة إضافة / تعديل</button></div>
          <table><thead><tr><th>اسم الطالب</th><th>الحلقة</th><th>الحالة</th><th>إجراء تجريبي</th></tr></thead><tbody>
          {visibleStudents.map((name,i)=><tr key={name}><td>{name}</td><td>{["الفاروق","النور","الهدى"][i]}</td><td>نشط</td><td><button onClick={()=>setFormOpen(true)}>عرض / تعديل</button></td></tr>)}
          </tbody></table>
        </div>}
        {formOpen && <div className="awn-preview-modal-backdrop" onClick={()=>setFormOpen(false)}><form className="awn-preview-modal" onSubmit={finishDemo} onClick={e=>e.stopPropagation()}>
          <h3>نموذج تجريبي — {active}</h3><label>الاسم<input defaultValue="أحمد محمد" /></label><label>ملاحظات<textarea defaultValue="بيانات للتجربة فقط" /></label><div><button type="button" className="secondary" onClick={()=>setFormOpen(false)}>إلغاء</button><button type="submit">تجربة الحفظ</button></div>
        </form></div>}
      </section> : <section className="awn-preview-grid">
        {config.modules.map(([title,desc])=><button key={title} className="awn-preview-card" onClick={()=>{setActive(title);setSaved(false)}}><span>قسم تجريبي</span><strong>{title}</strong><p>{desc}</p><b>فتح المعاينة</b></button>)}
      </section>}
      <p className="awn-preview-note">هذه بيئة محاكاة مستقلة ببيانات افتراضية؛ لا تتصل بعمليات الحفظ أو التعديل أو الحذف في قاعدة البيانات.</p>
    </div>
  </main>;
}
