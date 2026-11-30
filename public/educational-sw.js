const CACHE_NAME = "awn-educational-shell-v4";
const DASHBOARD_PATH = "/dashboard";
const EDUCATIONAL_PATH = "/dashboard/educational-records";
const TEACHER_ATTENDANCE_PATH = "/dashboard/teacher-attendance";
const LOGIN_PATH = "/login";
const BASE_SHELL_PATHS = [DASHBOARD_PATH, EDUCATIONAL_PATH];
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
  // The installed PWA starts at /dashboard. Root/login launches must reuse
  // that authenticated shell rather than showing Safari's network error.
  if (path === "/" || path === LOGIN_PATH || path.startsWith("/dashboard")) {
    const dashboard = await cachedNavigation(DASHBOARD_PATH);
    if (dashboard) return dashboard;
  }
  return new Response(
    "<!doctype html><html lang='ar' dir='rtl'><meta name='viewport' content='width=device-width,initial-scale=1'><title>عَون</title><body style='font-family:system-ui;padding:24px;line-height:2'><h2>منظومة عَون</h2><p>هذه الصفحة لم تُجهّز على هذا الجهاز بعد. اتصل بالإنترنت وافتح لوحة التحكم لإكمال التجهيز.</p></body></html>",
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }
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

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        const redirectedToLogin = response.redirected && new URL(response.url).pathname === LOGIN_PATH;
        if (response.ok && !redirectedToLogin && ALL_SHELL_PATHS.includes(url.pathname)) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(url.pathname, response.clone());
        }
        // If the server redirects an already prepared dashboard to login,
        // keep the online authentication behavior; only network failures use
        // the offline shell fallback below.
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

      const html = (await Promise.all(pages.map(page => page.clone().text()))).join("\n");
      const staticAssetUrls = [...html.matchAll(/\/_next\/static\/[^"'\s<>)]*/g)].map(match => new URL(match[0], self.location.origin).href);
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

      port.postMessage({ success: true, pageCount: pages.length, assetCount: assetResults.length });
    } catch (error) {
      port.postMessage({ success: false, error: error?.message || "تعذر تجهيز التطبيق للعمل دون إنترنت." });
    }
  })());
});
