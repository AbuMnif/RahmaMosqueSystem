const CACHE_NAME = "awn-educational-shell-v6";
const DASHBOARD_PATH = "/dashboard";
const EDUCATIONAL_PATH = "/dashboard/educational-records";
const TEACHER_ATTENDANCE_PATH = "/dashboard/teacher-attendance";
const DAILY_EVALUATIONS_PATH = "/dashboard/daily-evaluations";
const LOGIN_PATH = "/login";
const MOSQUE_LOGO_PATH = "/images/mosque-logo.jpg";
const BASE_SHELL_PATHS = [DASHBOARD_PATH, EDUCATIONAL_PATH, DAILY_EVALUATIONS_PATH];
const ALL_SHELL_PATHS = [...BASE_SHELL_PATHS, TEACHER_ATTENDANCE_PATH];

self.addEventListener("install", event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith("awn-educational-shell-") && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function cachedNavigation(path) {
  const cache = await caches.open(CACHE_NAME);
  return (await cache.match(path, { ignoreSearch: true })) || null;
}

async function offlineFallback(path) {
  const exact = await cachedNavigation(path);
  if (exact) return exact;

  // Only launch routes may fall back to the prepared dashboard. Other
  // dashboard sections must show a clear unsupported-offline screen.
  if (path === "/" || path === LOGIN_PATH) {
    const dashboard = await cachedNavigation(DASHBOARD_PATH);
    if (dashboard) return dashboard;
  }

  const cache = await caches.open(CACHE_NAME);
  const logo = await cache.match(MOSQUE_LOGO_PATH);
  const logoMarkup = logo
    ? '<img src="/images/mosque-logo.jpg" alt="شعار مسجد التراحم" style="width:76px;height:76px;object-fit:contain;margin:0 auto 18px;display:block;border-radius:14px">'
    : '<div aria-hidden="true" style="font-size:42px;margin-bottom:12px">◈</div>';

  return new Response(
    `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#174c35">
<title>القسم غير متاح دون اتصال | عَون</title>
</head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#f5f8f5;color:#20352a;font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:22px;box-sizing:border-box">
<main style="width:min(100%,430px);box-sizing:border-box;background:#fff;border:1px solid #e1e9e2;border-radius:20px;padding:32px 24px;text-align:center;box-shadow:0 12px 36px rgba(23,76,53,.08)">
${logoMarkup}
<div style="color:#174c35;font-size:13px;font-weight:800;letter-spacing:.2px;margin-bottom:8px">منظومة عَون الإدارية</div>
<h1 style="font-size:21px;line-height:1.6;margin:0 0 12px;color:#173e2c">هذا القسم لا يدعم التشغيل دون إنترنت</h1>
<p style="font-size:15px;line-height:2;color:#68756c;margin:0 0 24px">يرجى الاتصال بالإنترنت لفتح هذا القسم. يمكنك العودة إلى لوحة التحكم واستخدام الأقسام التي تم تجهيزها للعمل دون اتصال.</p>
<a href="/dashboard" style="display:inline-flex;justify-content:center;align-items:center;min-height:46px;padding:0 24px;border-radius:10px;background:#174c35;color:#fff;text-decoration:none;font-size:14px;font-weight:700">العودة إلى لوحة التحكم</a>
</main>
</body>
</html>`,
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
  );
}

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || request.method !== "GET") return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    })());
    return;
  }

  if (url.pathname === MOSQUE_LOGO_PATH) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch {
        return new Response("", { status: 504 });
      }
    })());
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        const redirectedToLogin = response.redirected && new URL(response.url).pathname === LOGIN_PATH;
        if (response.ok && !redirectedToLogin && ALL_SHELL_PATHS.includes(url.pathname)) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(url.pathname, response.clone());
        }
        return response;
      } catch {
        return offlineFallback(url.pathname);
      }
    })());
  }
});

self.addEventListener("message", event => {
  if (event.data?.type !== "CACHE_EDUCATIONAL_SHELL" || !event.ports?.[0]) return;
  const port = event.ports[0];
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE_NAME);
      const shellPaths = event.data.includeTeacherAttendance ? ALL_SHELL_PATHS : BASE_SHELL_PATHS;
      const pages = await Promise.all(shellPaths.map(async path => {
        const response = await fetch(new Request(path, {
          method: "GET",
          credentials: "include",
          headers: { Accept: "text/html" },
          cache: "no-store",
          redirect: "follow"
        }));
        const finalPath = new URL(response.url).pathname;
        if (!response.ok || finalPath === LOGIN_PATH || !(response.headers.get("content-type") || "").includes("text/html")) {
          throw new Error(path === DASHBOARD_PATH
            ? "تعذر حفظ لوحة التحكم على هذا الجهاز."
            : "تعذر تجهيز إحدى صفحات التعليم.");
        }
        await cache.put(path, response.clone());
        return response;
      }));

      // Keep the mosque identity available even when the browser is offline.
      const logoResponse = await fetch(MOSQUE_LOGO_PATH, { credentials: "same-origin", cache: "no-store" });
      if (!logoResponse.ok) throw new Error("تعذر تنزيل شعار مسجد التراحم للتشغيل دون اتصال.");
      await cache.put(MOSQUE_LOGO_PATH, logoResponse.clone());

      const html = (await Promise.all(pages.map(page => page.clone().text()))).join("\n");
      const staticAssetUrls = [...html.matchAll(/\/_next\/static\/[^"'\s<>)]*/g)]
        .map(match => new URL(match[0], self.location.origin).href);
      const uniqueAssets = [...new Set(staticAssetUrls)];
      const assetResults = await Promise.all(uniqueAssets.map(async assetUrl => {
        const existing = await cache.match(assetUrl);
        if (existing) return true;
        const response = await fetch(assetUrl, { credentials: "same-origin", cache: "no-store" });
        if (!response.ok) throw new Error("تعذر تنزيل أحد ملفات التطبيق اللازمة للعمل دون اتصال.");
        await cache.put(assetUrl, response.clone());
        return true;
      }));

      port.postMessage({ success: true, pageCount: pages.length, assetCount: assetResults.length, logoCached: true });
    } catch (error) {
      port.postMessage({ success: false, error: error?.message || "تعذر تجهيز التطبيق للعمل دون إنترنت." });
    }
  })());
});
