import React from "react";
import { cn } from "@/lib/utils";

export function Button({
  className,
  variant = "primary",
  size = "md",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger" | "navy";
  size?: "sm" | "md" | "lg";
}) {
  const variants = {
    primary:
      "bg-teal-600 text-white hover:bg-teal-700 shadow-sm border border-teal-700/20 disabled:opacity-50",
    navy: "bg-[#0B192C] text-white hover:bg-[#132845] shadow-sm disabled:opacity-50",
    secondary:
      "bg-slate-100 text-slate-900 hover:bg-slate-200 border border-slate-200 disabled:opacity-50",
    outline:
      "bg-white text-slate-800 hover:bg-slate-50 border border-slate-300 disabled:opacity-50",
    ghost: "bg-transparent text-slate-700 hover:bg-slate-100 disabled:opacity-50",
    danger:
      "bg-rose-600 text-white hover:bg-rose-700 shadow-sm disabled:opacity-50",
  };
  const sizes = {
    sm: "px-3 py-1.5 text-xs font-semibold rounded-md gap-1.5",
    md: "px-4 py-2 text-sm font-semibold rounded-lg gap-2",
    lg: "px-5 py-2.5 text-sm font-semibold rounded-lg gap-2",
  };

  return (
    <button
      className={cn(
        "inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 disabled:cursor-not-allowed",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  );
}

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "bg-white rounded-xl border border-slate-200/90 shadow-xs",
        className
      )}
      {...props}
    />
  );
}

export function Badge({
  className,
  variant = "neutral",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  variant?: "neutral" | "teal" | "navy" | "amber" | "red" | "emerald";
}) {
  const variants = {
    neutral: "bg-slate-100 text-slate-700 border-slate-200",
    teal: "bg-teal-50 text-teal-800 border-teal-200",
    navy: "bg-slate-900 text-white border-slate-800",
    amber: "bg-amber-50 text-amber-800 border-amber-200",
    red: "bg-rose-50 text-rose-800 border-rose-200",
    emerald: "bg-emerald-50 text-emerald-800 border-emerald-200",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border",
        variants[variant],
        className
      )}
      {...props}
    />
  );
}

export function ProgressBar({
  ratio,
  tone = "teal",
  className,
}: {
  ratio: number;
  tone?: "teal" | "amber" | "red" | "emerald";
  className?: string;
}) {
  const pct = Math.max(0, Math.min(100, ratio * 100));
  const tones = {
    teal: "bg-teal-600",
    emerald: "bg-emerald-600",
    amber: "bg-amber-500",
    red: "bg-rose-600",
  };

  return (
    <div
      className={cn(
        "w-full h-2 bg-slate-100 rounded-full overflow-hidden",
        className
      )}
    >
      <div
        className={cn("h-full rounded-full transition-all duration-300", tones[tone])}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
