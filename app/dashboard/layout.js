import AppFooter from "../components/AppFooter";
import MonitoringTracker from "../components/MonitoringTracker";

// تخطيط مشترك لجميع أقسام لوحة التحكم: التذييل الموحد (ورقم الإصدار) من مكان واحد.
export default function DashboardLayout({ children }) {
  return <><MonitoringTracker />{children}<AppFooter /></>;
}
