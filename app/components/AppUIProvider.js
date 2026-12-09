"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertIcon, CheckIcon, CloseIcon, InfoIcon } from "./ui/Icons";
import { Spinner } from "./ui/Loaders";

const UIContext = createContext(null);
const noop = () => {};
const fallback = {
  confirm: message => Promise.resolve(typeof window !== "undefined" ? window.confirm(typeof message === "string" ? message : message?.message || "") : false),
  toast: noop, busy: () => noop,
};
export function useAppUI() { return useContext(UIContext) || fallback; }

// مزوّد واجهة موحد: نوافذ تأكيد (بديل window.confirm) وإشعارات (بديل alert) ومؤشر عمليات جارية.
export default function AppUIProvider({ children }) {
  const [dialog, setDialog] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [mounted, setMounted] = useState(false);
  const idRef = useRef(0);
  const timers = useRef(new Map());
  const lastFocus = useRef(null);
  useEffect(() => { setMounted(true); const t = timers.current; return () => t.forEach(clearTimeout); }, []);

  const confirm = useCallback(options => new Promise(resolve => {
    const o = typeof options === "string" ? { message: options } : options || {};
    lastFocus.current = typeof document !== "undefined" ? document.activeElement : null;
    setDialog({ title: o.title || "تأكيد العملية", message: o.message || "", confirmLabel: o.confirmLabel || "تأكيد", cancelLabel: o.cancelLabel || "تراجع", danger: o.danger !== false, resolve });
  }), []);
  const settle = value => { dialog?.resolve(value); setDialog(null); lastFocus.current?.focus?.({ preventScroll: true }); };

  const dismiss = useCallback(id => {
    clearTimeout(timers.current.get(id)); timers.current.delete(id);
    setToasts(list => list.filter(t => t.id !== id));
  }, []);
  const toast = useCallback((input, kind = "info") => {
    const o = typeof input === "string" ? { message: input, kind } : { kind, ...input };
    const id = ++idRef.current;
    setToasts(list => [...list.slice(-3), { id, kind: o.kind, message: o.message }]);
    if (o.duration !== 0) timers.current.set(id, setTimeout(() => dismiss(id), o.duration || (o.kind === "error" ? 7000 : 4000)));
    return id;
  }, [dismiss]);
  // مؤشر "جارٍ التنفيذ" لعمليات طويلة كالتصدير والطباعة؛ يُرجع دالة الإنهاء.
  const busy = useCallback(message => { const id = toast({ message, kind: "busy", duration: 0 }); return () => dismiss(id); }, [toast, dismiss]);

  useEffect(() => {
    if (!dialog) return undefined;
    const onKey = e => { if (e.key === "Escape") settle(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  const value = useMemo(() => ({ confirm, toast, busy, dismiss }), [confirm, toast, busy, dismiss]);
  const icon = kind => kind === "error" ? <AlertIcon size={18} /> : kind === "success" ? <CheckIcon size={18} /> : kind === "busy" ? <Spinner size={16} /> : <InfoIcon size={18} />;

  return <UIContext.Provider value={value}>
    {children}
    {mounted && createPortal(<>
      {dialog && <div className="awn-dialog-backdrop" role="presentation" onMouseDown={() => settle(false)}>
        <section className={"awn-dialog" + (dialog.danger ? " is-danger" : "")} role="alertdialog" aria-modal="true" aria-labelledby="awn-dialog-title" aria-describedby="awn-dialog-text" dir="rtl" onMouseDown={e => e.stopPropagation()}>
          <span className="awn-dialog-mark" aria-hidden="true"><AlertIcon size={22} /></span>
          <h3 id="awn-dialog-title">{dialog.title}</h3>
          <p id="awn-dialog-text">{dialog.message}</p>
          <div className="awn-dialog-actions">
            <button type="button" className={"awn-btn " + (dialog.danger ? "awn-btn-danger" : "awn-btn-primary")} onClick={() => settle(true)} autoFocus>{dialog.confirmLabel}</button>
            <button type="button" className="awn-btn awn-btn-ghost" onClick={() => settle(false)}>{dialog.cancelLabel}</button>
          </div>
        </section>
      </div>}
      <div className="awn-toasts" aria-live="polite" dir="rtl">
        {toasts.map(t => <div key={t.id} className={"awn-toast is-" + t.kind} role={t.kind === "error" ? "alert" : "status"}>
          {icon(t.kind)}<span>{t.message}</span>
          {t.kind !== "busy" && <button type="button" onClick={() => dismiss(t.id)} aria-label="إغلاق"><CloseIcon size={14} /></button>}
        </div>)}
      </div>
    </>, document.body)}
  </UIContext.Provider>;
}
