import AppFooter from "../components/AppFooter";

// تخطيط مشترك لجميع أقسام لوحة التحكم: التذييل الموحد (ورقم الإصدار) من مكان واحد.
export default function DashboardLayout({ children }) {
  return <>{children}<AppFooter /></>;
}
