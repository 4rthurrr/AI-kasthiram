import React from "react";
import { cn } from "@/lib/utils";

export function GeminiSpark({
  size = 16,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      <defs>
        <linearGradient id="geminiSparkGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#2DD4BF" />
          <stop offset="52%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#A855F7" />
        </linearGradient>
      </defs>
      <path
        d="M12 2C12.6 7.2 16.8 11.4 22 12C16.8 12.6 12.6 16.8 12 22C11.4 16.8 7.2 12.6 2 12C7.2 11.4 11.4 7.2 12 2Z"
        fill="url(#geminiSparkGrad)"
      />
    </svg>
  );
}

export function GeminiPoweredPill({
  modelId,
  dark = false,
  className,
}: {
  modelId?: string;
  dark?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border transition-colors",
        dark
          ? "bg-slate-900/80 border-sky-400/30 text-slate-100 shadow-[0_0_20px_rgba(45,212,191,0.12)]"
          : "bg-gradient-to-r from-teal-50 via-blue-50 to-purple-50 border-blue-200/80 text-slate-800",
        className
      )}
    >
      <GeminiSpark size={14} />
      <span>Powered by Google Gemini</span>
      {modelId && (
        <span
          className={cn(
            "font-mono-data text-[10px] px-1.5 py-0.5 rounded-full",
            dark
              ? "bg-sky-500/20 text-sky-200"
              : "bg-white/90 text-blue-700 border border-blue-200/60"
          )}
        >
          {modelId}
        </span>
      )}
    </span>
  );
}
