"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { BrandLoader } from "./ui/Loaders";

// مؤشر انتقال بين الأقسام: شريط علوي فوري، ثم شاشة شعار إذا تأخر الانتقال. لا نسب تقدم وهمية.
export default function NavigationProgress() {
  const [state, setState] = useState("idle");
  const pathname = usePathname();

  useEffect(() => { setState("idle"); }, [pathname]);
  useEffect(() => {
    let overlayTimer = 0, resetTimer = 0;
    const reset = () => { clearTimeout(overlayTimer); clearTimeout(resetTimer); setState("idle"); };
    const onClick = event => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!anchor || (anchor.target && anchor.target !== "_self") || anchor.hasAttribute("download")) return;
      let url;
      try { url = new URL(anchor.href, window.location.href); } catch { return; }
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      clearTimeout(overlayTimer); clearTimeout(resetTimer);
      setState("bar");
      overlayTimer = setTimeout(() => setState("overlay"), 700);
      resetTimer = setTimeout(reset, 15000); // لا يبقى المؤشر عالقًا إذا تعذر الانتقال (مثل انقطاع الاتصال)
    };
    document.addEventListener("click", onClick);
    window.addEventListener("pageshow", reset);
    return () => { document.removeEventListener("click", onClick); window.removeEventListener("pageshow", reset); clearTimeout(overlayTimer); clearTimeout(resetTimer); };
  }, []);

  return <>
    <div id="awn-nav-progress" className={state !== "idle" ? "is-active" : ""} aria-hidden="true" />
    {state === "overlay" && <div className="awn-nav-overlay"><BrandLoader label="جارٍ فتح القسم" /></div>}
  </>;
}
