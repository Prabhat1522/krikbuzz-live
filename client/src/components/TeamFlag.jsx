import React, { useState } from 'react';

/**
 * Renders external team crest when available, crisp SVG country flags for core
 * international teams, and a clean monogram badge otherwise.
 */
export function TeamFlag({ shortName = '', logoUrl = '', size = 'md' }) {
  const [imgFailed, setImgFailed] = useState(false);
  const code = String(shortName).toUpperCase();
  const dims = size === 'sm' ? 'h-3.5 w-5' : size === 'lg' ? 'h-5 w-7' : 'h-4 w-6';
  const cls = `${dims} shrink-0 overflow-hidden rounded-[2px] border border-black/15 bg-white`;

  if (logoUrl && !imgFailed) {
    const imgDims = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-6 w-6' : 'h-5 w-5';
    return (
      <img
        src={logoUrl}
        alt=""
        onError={() => setImgFailed(true)}
        className={`${imgDims} shrink-0 rounded-full border border-black/10 bg-white object-contain`}
      />
    );
  }

  if (code === 'IND') {
    return (
      <svg viewBox="0 0 24 16" className={cls} aria-hidden="true">
        <rect width="24" height="5.34" y="0" fill="#ff9933" />
        <rect width="24" height="5.34" y="5.33" fill="#ffffff" />
        <rect width="24" height="5.34" y="10.66" fill="#138808" />
        <circle cx="12" cy="8" r="2.1" fill="none" stroke="#000080" strokeWidth="0.7" />
        <circle cx="12" cy="8" r="0.6" fill="#000080" />
      </svg>
    );
  }

  if (code === 'AUS') {
    return (
      <svg viewBox="0 0 24 16" className={cls} aria-hidden="true">
        <rect width="24" height="16" fill="#00247d" />
        <rect width="11" height="7" fill="#012169" />
        <path d="M0 0 L11 7 M11 0 L0 7" stroke="#fff" strokeWidth="1.6" />
        <path d="M0 0 L11 7 M11 0 L0 7" stroke="#cf142b" strokeWidth="0.8" />
        <path d="M5.5 0 V7 M0 3.5 H11" stroke="#fff" strokeWidth="2.1" />
        <path d="M5.5 0 V7 M0 3.5 H11" stroke="#cf142b" strokeWidth="1.1" />
        <circle cx="5.5" cy="11.8" r="1.4" fill="#fff" />
        <circle cx="18" cy="4.2" r="0.85" fill="#fff" />
        <circle cx="20.4" cy="7.5" r="0.8" fill="#fff" />
        <circle cx="18.2" cy="12" r="0.85" fill="#fff" />
        <circle cx="15.8" cy="8.2" r="0.8" fill="#fff" />
      </svg>
    );
  }

  if (code === 'ENG') {
    return (
      <svg viewBox="0 0 24 16" className={cls} aria-hidden="true">
        <rect width="24" height="16" fill="#ffffff" />
        <rect x="10.2" y="0" width="3.6" height="16" fill="#ce1124" />
        <rect x="0" y="6.2" width="24" height="3.6" fill="#ce1124" />
      </svg>
    );
  }

  if (code === 'SA' || code === 'RSA') {
    return (
      <svg viewBox="0 0 24 16" className={cls} aria-hidden="true">
        <rect width="24" height="8" y="0" fill="#e03c31" />
        <rect width="24" height="8" y="8" fill="#001489" />
        <path d="M0 0 L10 8 L0 16" fill="#000000" stroke="#ffb81c" strokeWidth="1.2" />
        <path d="M0 0 L10.5 8 L24 8" fill="none" stroke="#ffffff" strokeWidth="3.8" />
        <path d="M0 16 L10.5 8 L24 8" fill="none" stroke="#ffffff" strokeWidth="3.8" />
        <path d="M0 0 L10.5 8 L24 8" fill="none" stroke="#007749" strokeWidth="2.4" />
        <path d="M0 16 L10.5 8 L24 8" fill="none" stroke="#007749" strokeWidth="2.4" />
      </svg>
    );
  }

  return (
    <span
      className={`${dims} inline-flex shrink-0 items-center justify-center rounded-[2px] border border-black/15 bg-[#1f2937] font-mono text-[8px] font-bold text-white`}
      aria-hidden="true"
    >
      {code.slice(0, 3) || 'TM'}
    </span>
  );
}
