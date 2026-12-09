"use client";
import AppHeader from "../../components/AppHeader";
import { PreviewProvider } from "../../components/PreviewContext";
import { EyeIcon, LockIcon } from "../../components/ui/Icons";
import DashboardClient from "../DashboardClient";
import GuardianDashboardClient from "../guardian/GuardianDashboardClient";
import EducationalRecordsClient from "../educational-records/EducationalRecordsClient";

const roleNames = { teacher: "المعلم", guardian: "ولي الأمر" };
const openMenu = () => window.dispatchEvent(new Event("awn:open-preview-menu"));

export default function PreviewShell({ actor, target, view }) {
  if (!target) {
    return <main className="awn-preview-shell" dir="rtl">
      <AppHeader profile={actor} />
      <section className="awn-preview-picker">
        <span className="awn-preview-badge"><EyeIcon size={28} /></span>
        <h1>معاينة الحسابات</h1>
        <p>اختر معلمًا أو ولي أمر من القائمة لعرض واجهته كما يراها، بوضع القراءة فقط. تبقى جلستك الإدارية كما هي ولا يمكن تعديل أي بيانات أثناء المعاينة.</p>
        <button type="button" className="awn-btn awn-btn-primary" onClick={openMenu}><EyeIcon size={18} /> اختيار حساب</button>
        <a className="awn-btn awn-btn-ghost" href="/dashboard">العودة إلى لوحة التحكم</a>
      </section>
    </main>;
  }
  return <PreviewProvider actor={actor} target={target}>
    <div className="awn-preview-shell awn-preview-frame" data-preview-role={target.role}>
      <div className="awn-preview-strip" role="status" aria-live="polite">
        <LockIcon size={20} />
        <div className="awn-preview-strip-text">
          <strong>وضع المعاينة — للقراءة فقط</strong>
          <span>تشاهد الآن واجهة {roleNames[target.role]}: <b>{target.full_name}</b></span>
        </div>
        <div className="awn-preview-strip-actions">
          <button type="button" className="awn-btn awn-btn-ghost" onClick={openMenu}>تبديل الحساب</button>
          <a className="awn-btn awn-btn-primary" href="/dashboard">إنهاء المعاينة</a>
        </div>
      </div>
      {target.role === "guardian"
        ? <GuardianDashboardClient profile={target} />
        : view === "records"
          ? <EducationalRecordsClient profile={target} previewReadOnly />
          : <DashboardClient profile={target} previewMode />}
    </div>
  </PreviewProvider>;
}
