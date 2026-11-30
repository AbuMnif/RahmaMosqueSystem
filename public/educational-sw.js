const CACHE_NAME = "awn-educational-shell-v2";
const EDUCATIONAL_PATH = "/dashboard/educational-records";
const DASHBOARD_PATH = "/dashboard";
const TEACHER_ATTENDANCE_PATH = "/dashboard/teacher-attendance";
const BASE_SHELL_PATHS = [DASHBOARD_PATH, EDUCATIONAL_PATH];
const LOGIN_PATH = "/login";

self.addEventListener("install", event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith("awn-educational-shell-") && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function cachedNavigation(path) {
  const cache = await caches.open(CACHE_NAME);
  return (await cache.match(path, { ignoreSearch: true })) || null;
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

  if (request.mode === "navigate" && (SHELL_PATHS.includes(url.pathname) || url.pathname === "/")) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        // A server redirect to login while offline must not replace the cached,
        // previously authenticated dashboard with the login screen.
        const redirectedToLogin = response.redirected && new URL(response.url).pathname === LOGIN_PATH;
        if (response.ok && !redirectedToLogin && SHELL_PATHS.includes(url.pathname)) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(url.pathname, response.clone());
        }
        if (redirectedToLogin) {
          const cached = await cachedNavigation(url.pathname);
          if (cached) return cached;
        }
        return response;
      } catch {
        const cached = await cachedNavigation(url.pathname);
        if (cached) return cached;
        return new Response("لا تتوفر الصفحة المطلوبة دون اتصال على هذا الجهاز. افتح لوحة التحكم أثناء الاتصال لإكمال التجهيز.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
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
      const shellPaths = event.data.includeTeacherAttendance
        ? [...BASE_SHELL_PATHS, TEACHER_ATTENDANCE_PATH]
        : BASE_SHELL_PATHS;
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
      const assetPaths = [...html.matchAll(/(?:src|href)=["']([^"']*_next\/static\/[^"']+)["']/g)].map(match => match[1]);
      const uniqueAssets = [...new Set(assetPaths)].map(value => new URL(value.replaceAll("&amp;", "&"), self.location.origin).href);
      const assetResults = await Promise.all(uniqueAssets.map(async assetUrl => {
        const existing = await cache.match(assetUrl);
        if (existing) return true;
        const response = await fetch(assetUrl, { credentials: "same-origin" });
        if (!response.ok) throw new Error("تعذر تنزيل أحد ملفات التطبيق اللازمة للعمل دون اتصال.");
        await cache.put(assetUrl, response);
        return true;
      }));
      port.postMessage({ success: true, pageCount: pages.length, assetCount: assetResults.length });
    } catch (error) {
      port.postMessage({ success: false, error: error?.message || "تعذر تجهيز التطبيق للعمل دون إنترنت." });
    }
  })());
});
