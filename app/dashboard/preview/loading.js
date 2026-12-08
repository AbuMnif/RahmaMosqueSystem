export default function PreviewLoading() {
  return <main dir="rtl" style={{minHeight:"100vh",display:"grid",placeItems:"center",background:"#f5f7f2",color:"#174c35"}}>
    <div style={{display:"grid",justifyItems:"center",gap:16}}>
      <span className="awn-preview-spinner" aria-hidden="true" />
      <strong>جارٍ تجهيز واجهة المعاينة...</strong>
    </div>
    <style>{`.awn-preview-spinner{width:42px;height:42px;border:4px solid #dce8dc;border-top-color:#174c35;border-radius:50%;animation:awn-spin .8s linear infinite}@keyframes awn-spin{to{transform:rotate(360deg)}}`}</style>
  </main>;
}
