// أيقونات SVG موحدة للمنظومة (بدون إيموجي أو رموز لوحة المفاتيح).
const base = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", focusable: "false" };
const make = (children, extra = {}) => function Icon({ size = 20, className = "", ...rest }) {
  return <svg {...base} {...extra} width={size} height={size} className={"awn-icon " + className} {...rest}>{children}</svg>;
};
export const CalendarIcon = make(<><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>);
export const ClockIcon = make(<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>);
export const CheckIcon = make(<path d="M5 12.5l4.5 4.5L19 7.5" />, { strokeWidth: 2.6 });
export const CloseIcon = make(<path d="M6 6l12 12M18 6L6 18" />);
export const ChevronRightIcon = make(<path d="M9 6l6 6-6 6" />);
export const ChevronLeftIcon = make(<path d="M15 6l-6 6 6 6" />);
export const ChevronDownIcon = make(<path d="M6 9l6 6 6-6" />);
export const LogoutIcon = make(<><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5M21 12H9" /></>);
export const SearchIcon = make(<><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></>);
export const AlertIcon = make(<><path d="M12 4.2l9 15.6H3l9-15.6z" /><path d="M12 10v4.2M12 17.4v.1" /></>);
export const InfoIcon = make(<><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7.8v.1" /></>);
export const UserIcon = make(<><circle cx="12" cy="8.5" r="3.8" /><path d="M4.5 20c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5" /></>);
export const LockIcon = make(<><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></>);
// أيقونة العين المخصصة لميزة المعاينة: جفن مفتوح + قزحية + بؤبؤ + لمعة.
export function EyeIcon({ size = 22, className = "", ...rest }) {
  return <svg {...base} strokeWidth={1.8} width={size} height={size} className={"awn-icon awn-eye-svg " + className} {...rest}>
    <path className="awn-eye-lid" d="M2.4 12.2C4.3 8.4 7.7 5.9 12 5.9s7.7 2.5 9.6 6.3c-1.9 3.8-5.3 6.3-9.6 6.3s-7.7-2.5-9.6-6.3Z" />
    <circle className="awn-eye-iris" cx="12" cy="12.2" r="3.5" />
    <circle className="awn-eye-pupil" cx="12" cy="12.2" r="1.35" fill="currentColor" stroke="none" />
    <circle cx="13.1" cy="11.1" r=".55" fill="#fff" stroke="none" />
  </svg>;
}
export const PlusIcon = make(<path d="M12 5v14M5 12h14" />, { strokeWidth: 2.4 });
