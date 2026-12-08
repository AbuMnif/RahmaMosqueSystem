"use client";

import { useEffect } from "react";

export default function MaintenanceOverlay() {
  useEffect(() => {
    const previousOverflow = document.documentElement.style.overflow;
    const previousBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    const block = (event) => {
      event.preventDefault();
      event.stopPropagation();
    };

    window.addEventListener("keydown", block, true);
    window.addEventListener("wheel", block, { capture: true, passive: false });
    window.addEventListener("touchmove", block, { capture: true, passive: false });

    return () => {
      document.documentElement.style.overflow = previousOverflow;
      document.body.style.overflow = previousBodyOverflow;
      window.removeEventListener("keydown", block, true);
      window.removeEventListener("wheel", block, true);
      window.removeEventListener("touchmove", block, true);
    };
  }, []);

  return (
    <>
      <style>{`
        .awn-maintenance-overlay {
          position: fixed;
          inset: 0;
          z-index: 2147483647;
          width: 100vw;
          height: 100vh;
          height: 100dvh;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          padding: 28px 20px;
          background:
            radial-gradient(ellipse at 50% 35%, rgba(255,255,255,.10), transparent 42%),
            linear-gradient(145deg, #8f1018 0%, #650b12 58%, #43070c 100%);
          color: #fff;
          text-align: center;
          direction: rtl;
          font-family: Tahoma, Arial, sans-serif;
          isolation: isolate;
          pointer-events: all;
          user-select: none;
          -webkit-user-select: none;
        }
        .awn-maintenance-content {
          width: min(100%, 620px);
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 20px;
        }
        .awn-maintenance-symbol {
          width: clamp(112px, 24vw, 164px);
          height: clamp(112px, 24vw, 164px);
          filter: drop-shadow(0 14px 28px rgba(0,0,0,.2));
        }
        .awn-maintenance-kicker {
          margin: 0;
          color: #ffd8d8;
          font-size: 14px;
          font-weight: 700;
          letter-spacing: .08em;
        }
        .awn-maintenance-title {
          margin: 0;
          color: #fff;
          font-size: clamp(27px, 5.4vw, 43px);
          font-weight: 800;
          line-height: 1.55;
        }
        .awn-maintenance-copy {
          max-width: 490px;
          margin: 0;
          color: #ffe6e6;
          font-size: clamp(15px, 2.5vw, 18px);
          line-height: 2.1;
        }
        .awn-maintenance-rule {
          width: 72px;
          height: 4px;
          margin-top: 3px;
          border-radius: 9px;
          background: #ffb7b7;
        }
        .awn-maintenance-credit {
          margin: 0;
          color: rgba(255, 235, 235, .48);
          font-size: 12px;
          font-weight: 500;
          letter-spacing: .04em;
        }
        @media (max-width: 480px) {
          .awn-maintenance-content { gap: 17px; }
          .awn-maintenance-copy { line-height: 1.9; }
          .awn-maintenance-credit { font-size: 11px; }
        }
      `}</style>
      <div className="awn-maintenance-overlay" role="alertdialog" aria-modal="true" aria-labelledby="awn-maintenance-title" aria-describedby="awn-maintenance-copy">
        <section className="awn-maintenance-content">
          <svg className="awn-maintenance-symbol" viewBox="0 0 160 160" role="img" aria-label="علامة منع">
            <circle cx="80" cy="80" r="66" fill="none" stroke="#fff" strokeWidth="13" />
            <path d="M34 34 L126 126" fill="none" stroke="#fff" strokeWidth="15" strokeLinecap="round" />
          </svg>
          <p className="awn-maintenance-kicker">منظومة عَون الإدارية</p>
          <h1 className="awn-maintenance-title" id="awn-maintenance-title">المنصة متوقفة مؤقتًا</h1>
          <p className="awn-maintenance-copy" id="awn-maintenance-copy">
            المنصة متوقفة حاليًا بسبب أعطال فنية. نعمل على معالجة المشكلة وإعادة الخدمة في أقرب وقت ممكن.
            <br />
            نعتذر لكم عن الإزعاج، ونقدّر تفهّمكم.
          </p>
          <span className="awn-maintenance-rule" aria-hidden="true" />
          <p className="awn-maintenance-credit">محمد حلمي العريفي</p>
        </section>
      </div>
    </>
  );
}
