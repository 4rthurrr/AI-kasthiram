import React from "react";

export function ReliefKitLogo({
  size = 36,
  showWordmark = true,
  light = false,
}: {
  size?: number;
  showWordmark?: boolean;
  light?: boolean;
}) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-label="ReliefKit AI Logo"
        className="shrink-0"
      >
        <rect width="64" height="64" rx="14" fill={light ? "#132845" : "#0B192C"} />
        <path
          d="M16 24L32 15L48 24V42L32 51L16 42V24Z"
          stroke="#14B8A6"
          strokeWidth="2.75"
          strokeLinejoin="round"
        />
        <path
          d="M16 24L32 33L48 24"
          stroke="#14B8A6"
          strokeWidth="2.25"
          strokeLinejoin="round"
          opacity="0.65"
        />
        <path d="M32 33V51" stroke="#14B8A6" strokeWidth="2.25" opacity="0.65" />
        <rect x="29" y="21" width="6" height="16" rx="1.5" fill="#F8FAFC" />
        <rect x="24" y="26" width="16" height="6" rx="1.5" fill="#F8FAFC" />
        <circle cx="49" cy="17" r="4.5" fill="#14B8A6" />
      </svg>
      {showWordmark && (
        <div className="flex flex-col leading-tight">
          <span
            className={`text-base font-bold tracking-tight ${
              light ? "text-white" : "text-slate-900"
            }`}
          >
            ReliefKit <span className="text-teal-500">AI</span>
          </span>
          <span
            className={`text-[10px] font-medium tracking-wider uppercase ${
              light ? "text-slate-400" : "text-slate-500"
            }`}
          >
            Team HTTP 503
          </span>
        </div>
      )}
    </div>
  );
}
