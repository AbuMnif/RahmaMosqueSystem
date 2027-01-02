"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { modules, moduleLinks } from "../../lib/navModules";
import { usePreview } from "./PreviewContext";

export const ICONS = {
  "/dashboard": "M4 11 12 4l8 7v9h-5v-6H9v6H4Z",
  "/dashboard/students": "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 10c0-4 3-7 7-7s7 3 7 7M17 4a4 4 0 0 1 0 7m2 4c2 1 3 3 3 6",
  "/dashboard/classes": "M4 5h16v11H4ZM8 20h8m-4-4v4",
  "/dashboard/educational-records": "M4 5a3 3 0 0 1 3-3h13v17H7a3 3 0 0 0-3 3Z",
  "/dashboard/teacher-attendance": "M5 4h14v17H5ZM8 2v4m8-4v4M8 14l3 3 5-6",
  "/dashboard/activities": "M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2-5.6-3.2L6.4 20l1.3-6.2L3 9.5l6.3-.7Z",
  "/dashboard/accounts": "M12 3l8 3v6c0 5-3.5 8-8 9-4.500-1-8-4-8-9V6Z",
  "/dashboard/monitoring": "M4 20V10m5 10V4m6 16v-7m5 7V8",
  "/dashboard/guardian": "M12 20S3 15 3 9a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1c0 6-9 11-9 11Z",
};
export const Icon = ({ d }) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;

export default function SideNav({ role }) {
  const pathname = usePathname();
  const preview = usePreview();
  const [open, setOpen] = useState(false);
  const [mini, setMini] = useState(false);
  useEffect(() => { try { setMini(localStorage.getItem("awn-side-mini") === "1"); } catch {} }, []);
  const toggle = () => setMini(v => { try { localStorage.setItem("awn-side-mini", v ? "0" : "1"); } catch {} return !v; });

  const seen = new Set();
  const items = [["الرئيسية", "/dashboard"], ...(modules[role] || []).map(([title]) => [title, moduleLinks[title]])]
    .map(([title, raw]) => [title, raw, preview.active ? (raw === "/dashboard" ? preview.homeHref : preview.linkFor?.(raw)) : raw])
    .filter(([, raw, href]) => href && !seen.has(raw) && seen.add(raw));

  return <>
    <button type="button" className="awn-side-open" aria-expanded={open} aria-label="القائمة" onClick={() => setOpen(true)}><Icon d="M4 7h16M4 12h16M4 17h16" /></button>
    {open && <div className="awn-side-shade" onClick={() => setOpen(false)} />}
    <nav className={"awn-side" + (open ? " is-open" : "") + (mini ? " is-mini" : "")} aria-label="التنقل الرئيسي" onKeyDown={e => e.key === "Escape" && setOpen(false)}>
      <button type="button" className="awn-side-toggle" aria-label={mini ? "توسيع القائمة" : "طي القائمة"} onClick={() => open ? setOpen(false) : toggle()}><Icon d="M4 7h16M4 12h10M4 17h16" /></button>
      {items.map(([title, raw, href]) => <a key={raw} href={href} title={title} aria-current={pathname === raw ? "page" : undefined}><Icon d={ICONS[raw] || ICONS["/dashboard"]} /><span>{title}</span></a>)}
    </nav>
  </>;
}
