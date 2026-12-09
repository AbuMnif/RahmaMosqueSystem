// عناصر التحميل الموحدة (CSS فقط، خفيفة على الأجهزة الضعيفة وتحترم prefers-reduced-motion).
export function BrandLoader({ label = "جارٍ التحميل", compact = false }) {
  return <div className={"awn-brand-loader" + (compact ? " is-compact" : "")} role="status" aria-live="polite">
    <div className="awn-brand-loader-mark" aria-hidden="true">
      <span className="awn-brand-ring" />
      <span className="awn-brand-ring awn-brand-ring-2" />
      <img src="/images/mosque-logo.jpg" alt="" width="64" height="64" decoding="async" />
    </div>
    <strong>{label}</strong>
  </div>;
}
export function Spinner({ size = 18, label }) {
  return <span className="awn-spinner" role={label ? "status" : undefined} aria-label={label} style={{ width: size, height: size }} />;
}
// شريط تقدم حقيقي: يُستخدم فقط عند توفر نسبة تقدم فعلية (0–100). بدونها استخدم Spinner أو BrandLoader.
export function ProgressBar({ value, label }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  return <div className="awn-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)} aria-label={label}><span style={{ width: v + "%" }} /></div>;
}
export function Skeleton({ width, height = 14, radius, className = "" }) {
  return <span className={"awn-skeleton " + className} style={{ width, height, borderRadius: radius }} aria-hidden="true" />;
}
export function SkeletonCards({ count = 3, label = "جارٍ تحميل البيانات" }) {
  return <div className="awn-skeleton-cards" role="status" aria-live="polite" aria-label={label}>
    {Array.from({ length: count }, (_, i) => <div className="awn-skeleton-card" key={i}>
      <Skeleton width="38%" height={16} /><Skeleton width="86%" /><Skeleton width="64%" /><Skeleton width="30%" height={32} radius={10} />
    </div>)}
    <span className="awn-sr-only">{label}</span>
  </div>;
}
export function SkeletonTable({ rows = 5, cols = 4, label = "جارٍ تحميل الجدول" }) {
  return <div className="awn-skeleton-table" role="status" aria-live="polite" aria-label={label}>
    {Array.from({ length: rows }, (_, r) => <div className="awn-skeleton-row" key={r} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }}>
      {Array.from({ length: cols }, (_, c) => <Skeleton key={c} width={c === 0 ? "80%" : "60%"} />)}
    </div>)}
    <span className="awn-sr-only">{label}</span>
  </div>;
}
export function PageSkeleton() {
  return <div className="awn-page-skeleton" role="status" aria-live="polite" aria-label="جارٍ تحميل الصفحة">
    <div className="awn-page-skeleton-bar" />
    <div className="awn-page-skeleton-body">
      <Skeleton width="34%" height={26} /><Skeleton width="58%" />
      <SkeletonCards count={3} />
    </div>
    <span className="awn-sr-only">جارٍ تحميل الصفحة</span>
  </div>;
}
