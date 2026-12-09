import { APP_AUTHOR, APP_NAME, APP_ORIGIN, APP_VERSION } from "../../lib/appInfo";

// التذييل الموحد — المصدر الوحيد لرقم الإصدار في الواجهة (lib/appInfo.js).
export default function AppFooter() {
  return <footer className="awn-footer" aria-label="معلومات المنظومة">
    <strong>{APP_NAME}</strong>
    <span>رقم الإصدار: <bdi className="awn-date">{APP_VERSION}</bdi></span>
    <span>{APP_AUTHOR}</span>
    <span>{APP_ORIGIN}</span>
  </footer>;
}
