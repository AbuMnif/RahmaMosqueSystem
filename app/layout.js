import "./globals.css";
import "./device-responsive.css";
import "./ui.css";
import "./design-system.css";
import "./awn-theme.css";
import RemoveOfflineSupport from "./components/RemoveOfflineSupport";
import EducationalServiceWorker from "./components/EducationalServiceWorker";
import AppUIProvider from "./components/AppUIProvider";
import NavigationProgress from "./components/NavigationProgress";

export const metadata = {
  title: "عَون",
  description: "منظومة عَون الإدارية",
  applicationName: "عَون",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }
    ],
    shortcut: ["/icons/icon-192.png"],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }]
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#174C35",
  colorScheme: "light",
};

// شاشة الفتح تظهر مرة واحدة لكل جلسة؛ هذا السطر يخفيها في الزيارات اللاحقة قبل أول رسم.
const splashGate = 'try{if(sessionStorage.getItem("awn-splash"))document.documentElement.classList.add("awn-no-splash");else sessionStorage.setItem("awn-splash","1")}catch(e){}';

export default function RootLayout({ children }) {
  return <html lang="ar" dir="rtl" suppressHydrationWarning>
    <head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;700&display=swap" /></head>
    <body>
      <script dangerouslySetInnerHTML={{ __html: splashGate }} />
      <div id="awn-splash" aria-hidden="true">
        <div className="awn-splash-inner">
          <img src="/images/mosque-logo.jpg" alt="" width="84" height="84" style={{ borderRadius: 20, background: "#fff", objectFit: "contain" }} />
          <b>منظومة عَون</b><small>مسجد التراحم</small>
          <span className="awn-splash-bar" />
        </div>
      </div>
      <AppUIProvider>
        <RemoveOfflineSupport />
        <EducationalServiceWorker />
        <NavigationProgress />
        {children}
      </AppUIProvider>
    </body>
  </html>;
}
