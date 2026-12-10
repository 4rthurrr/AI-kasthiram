"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  Camera,
  Database,
  FlaskConical,
  GitFork,
  HeartHandshake,
  LogIn,
  LogOut,
  Megaphone,
  Menu,
  MessageSquareText,
  PackageCheck,
  RotateCcw,
  X,
} from "lucide-react";
import { ReliefKitLogo } from "@/components/brand/ReliefKitLogo";
import { GeminiSpark } from "@/components/brand/GeminiSpark";
import { useReliefKit } from "@/components/providers/ReliefKitProvider";
import { Button } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

const NAV_GROUPS = [
  {
    label: "Gemini AI Studio",
    items: [
      {
        href: "/allocation",
        label: "Gemini Agent Command",
        icon: GitFork,
        aiTag: "Agent",
      },
      {
        href: "/donations",
        label: "Vision Donation Intake",
        icon: Camera,
        aiTag: "Vision",
      },
      {
        href: "/households",
        label: "Multilingual Needs",
        icon: MessageSquareText,
        aiTag: "SI/TA",
      },
      {
        href: "/shortages",
        label: "Shortage Appeals",
        icon: Megaphone,
        aiTag: "Draft",
      },
    ],
  },
  {
    label: "Station Operations",
    items: [
      { href: "/dashboard", label: "Mission Control", icon: Activity },
      { href: "/packing", label: "Smart Packing", icon: PackageCheck },
      { href: "/strategy-lab", label: "What-If Strategy Lab", icon: FlaskConical },
      { href: "/impact", label: "Benchmarks & Safety", icon: BarChart3 },
    ],
  },
  {
    label: "Affected Families",
    items: [
      {
        href: "/request",
        label: "Public Victim Portal",
        icon: HeartHandshake,
      },
    ],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { mode, setMode, user, health, snapshot, resetDemoState, signOut } =
    useReliefKit();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isStandalone = pathname === "/" || pathname === "/request";
  if (isStandalone) {
    return <div className="min-h-screen bg-[#f6f8fb]">{children}</div>;
  }

  return (
    <div className="min-h-screen flex bg-[#f6f8fb] text-slate-900">
      {/* Clean Grouped Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-[#071324] text-slate-200 border-r border-slate-800/80 shrink-0 no-print">
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800/80">
          <Link href="/">
            <ReliefKitLogo size={32} light />
          </Link>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="space-y-1">
              <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                {group.label}
              </div>
              {group.items.map((item) => {
                const active = pathname === item.href;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13px] font-medium transition-all",
                      active
                        ? "bg-teal-600 text-white shadow-sm"
                        : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                    )}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0 opacity-90" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {"aiTag" in item && item.aiTag && (
                      <span
                        className={cn(
                          "text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full shrink-0",
                          active
                            ? "bg-white/20 text-white"
                            : "bg-sky-500/15 text-sky-300 border border-sky-400/20"
                        )}
                      >
                        {item.aiTag}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Compact Gemini + Supabase Status Card */}
        <div className="p-3.5 m-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-slate-300 font-semibold">
              <GeminiSpark size={14} />
              Gemini AI
            </span>
            <span className="font-mono-data text-[11px] font-bold text-teal-300 truncate max-w-[115px]">
              {health.liveAiConfigured ? health.modelId : "Demo Mode"}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-slate-400">
              <Database className="w-3.5 h-3.5 text-teal-400" />
              Supabase
            </span>
            <span
              className={cn(
                "font-mono-data text-[11px] font-semibold",
                health.databaseStatus === "connected"
                  ? "text-emerald-400"
                  : "text-amber-400"
              )}
            >
              {health.databaseStatus === "connected"
                ? `LIVE · v${snapshot.inventoryVersion}`
                : "READY"}
            </span>
          </div>

          <div className="pt-2 border-t border-slate-800">
            {user ? (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-300 truncate">
                  {user.displayName}
                </span>
                <button
                  onClick={() => void signOut()}
                  className="text-[11px] text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
                  title="Sign out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Exit
                </button>
              </div>
            ) : (
              <Link
                href="/auth"
                className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-teal-300 text-xs font-semibold transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                Google / Team Sign-In
              </Link>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Decluttered Top Header Bar */}
        <header className="h-14 bg-white/90 backdrop-blur border-b border-slate-200/80 px-4 lg:px-6 flex items-center justify-between gap-3 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-sm font-bold text-slate-900 truncate">
                {snapshot.centreName.replace(" (Synthetic Demo)", "")}
              </span>
              <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gradient-to-r from-teal-50 to-blue-50 text-blue-800 border border-blue-200/70">
                <GeminiSpark size={12} />
                Google Gemini Assisted
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {mode === "DEMO" ? (
              <>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                  <span className="hidden sm:inline">Demo Sandbox</span>
                  <span className="sm:hidden">Demo</span>
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={resetDemoState}
                  title="Reset synthetic scenario"
                  className="text-slate-600"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Reset</span>
                </Button>
                {user ? (
                  <Button size="sm" variant="navy" onClick={() => setMode("LIVE")}>
                    Live Mode
                  </Button>
                ) : (
                  <Link href="/auth">
                    <Button size="sm" variant="navy">
                      Go Live
                    </Button>
                  </Link>
                )}
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live Mode ({user?.role})
                </span>
                <Button size="sm" variant="outline" onClick={() => setMode("DEMO")}>
                  Demo
                </Button>
              </>
            )}
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex no-print">
            <div
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
              onClick={() => setMobileOpen(false)}
            />
            <div className="relative w-72 max-w-[85vw] bg-[#071324] text-slate-200 flex flex-col h-full shadow-2xl">
              <div className="h-14 px-4 flex items-center justify-between border-b border-slate-800">
                <Link href="/" onClick={() => setMobileOpen(false)}>
                  <ReliefKitLogo size={30} light />
                </Link>
                <button
                  onClick={() => setMobileOpen(false)}
                  className="p-2 text-slate-400 hover:text-white"
                  aria-label="Close navigation menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 p-3 space-y-4 overflow-y-auto">
                {NAV_GROUPS.map((group) => (
                  <div key={group.label} className="space-y-1">
                    <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                      {group.label}
                    </div>
                    {group.items.map((item) => {
                      const active = pathname === item.href;
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setMobileOpen(false)}
                          className={cn(
                            "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium",
                            active
                              ? "bg-teal-600 text-white"
                              : "text-slate-300 hover:bg-slate-800"
                          )}
                        >
                          <Icon className="w-4 h-4" />
                          {item.label}
                        </Link>
                      );
                    })}
                  </div>
                ))}
              </nav>
            </div>
          </div>
        )}

        <main className="flex-1 p-4 lg:p-6 max-w-[1520px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
