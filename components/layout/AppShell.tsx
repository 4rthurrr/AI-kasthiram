"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  Box,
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
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { ReliefKitLogo } from "@/components/brand/ReliefKitLogo";
import { useReliefKit } from "@/components/providers/ReliefKitProvider";
import { Badge, Button } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/request", label: "Victim Request Portal", icon: HeartHandshake, publicPortal: true },
  { href: "/allocation", label: "Gemini Agent Command", icon: GitFork, highlight: true },
  { href: "/dashboard", label: "Mission Control", icon: Activity },
  { href: "/donations", label: "AI Donation Intake", icon: Camera },
  { href: "/households", label: "Household Needs", icon: MessageSquareText },
  { href: "/strategy-lab", label: "AI Strategy Lab", icon: FlaskConical },
  { href: "/packing", label: "Packing Station", icon: PackageCheck },
  { href: "/shortages", label: "Shortage Intel", icon: Megaphone },
  { href: "/impact", label: "Impact & Benchmarks", icon: BarChart3 },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { mode, setMode, user, health, snapshot, resetDemoState, signOut } =
    useReliefKit();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isStandalone = pathname === "/" || pathname === "/request";

  if (isStandalone) {
    return <div className="min-h-screen bg-slate-50">{children}</div>;
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-[#0B192C] text-slate-200 border-r border-slate-800 shrink-0 no-print">
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800/80">
          <Link href="/">
            <ReliefKitLogo size={34} light />
          </Link>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
                  active
                    ? "bg-teal-600 text-white shadow-sm"
                    : item.highlight
                      ? "text-teal-300 hover:bg-slate-800/80 hover:text-white border border-teal-500/20"
                      : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
                )}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* System Status Footer */}
        <div className="p-4 border-t border-slate-800/80 space-y-2.5 text-xs">
          <div className="flex items-center justify-between text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-teal-400" />
              Supabase DB
            </span>
            <span
              className={cn(
                "font-mono-data font-semibold",
                health.databaseStatus === "connected"
                  ? "text-emerald-400"
                  : "text-amber-400"
              )}
            >
              {health.databaseStatus === "connected"
                ? `LIVE ${health.databaseLatencyMs ? `(${health.databaseLatencyMs}ms)` : ""}`
                : health.databaseStatus.toUpperCase()}
            </span>
          </div>

          <div className="flex items-center justify-between text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-teal-400" />
              Gemini AI
            </span>
            <span
              className={cn(
                "font-mono-data font-semibold",
                health.liveAiConfigured ? "text-emerald-400" : "text-amber-300"
              )}
            >
              {health.liveAiConfigured ? health.modelId : "DEMO READY"}
            </span>
          </div>

          <div className="flex items-center justify-between text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Box className="w-3.5 h-3.5 text-slate-400" />
              Ledger Ver
            </span>
            <span className="font-mono-data text-slate-200">
              v{snapshot.inventoryVersion}
            </span>
          </div>

          <div className="pt-2 border-t border-slate-800/80">
            {user ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-200 font-semibold truncate">
                    {user.displayName}
                  </span>
                  <span className="uppercase text-[10px] px-1.5 py-0.5 rounded bg-teal-900/80 text-teal-300 border border-teal-700/50">
                    {user.role}
                  </span>
                </div>
                <button
                  onClick={() => void signOut()}
                  className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            ) : (
              <Link
                href="/auth"
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-md bg-teal-600/20 hover:bg-teal-600/30 text-teal-300 border border-teal-500/30 font-semibold"
              >
                <LogIn className="w-3.5 h-3.5" />
                Live Mode Sign-In
              </Link>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Operational Command Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-3 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-900 truncate">
                  {snapshot.centreName}
                </span>
                <Badge variant="neutral" className="hidden sm:inline-flex font-mono-data">
                  v{snapshot.inventoryVersion}
                </Badge>
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                Every donation. Where it matters. — Deterministic Math + Gemini Agentic Planning
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {mode === "DEMO" ? (
              <>
                <Badge variant="amber" className="hidden sm:inline-flex">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  PUBLIC DEMO MODE (Isolated Sandbox · 0 Quota)
                </Badge>
                <Badge variant="amber" className="sm:hidden">
                  DEMO
                </Badge>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={resetDemoState}
                  title="Reset synthetic flood-relief demo scenario"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Reset Demo</span>
                </Button>
                {user ? (
                  <Button size="sm" variant="navy" onClick={() => setMode("LIVE")}>
                    Switch to Live
                  </Button>
                ) : (
                  <Link href="/auth">
                    <Button size="sm" variant="navy">
                      Live Mode
                    </Button>
                  </Link>
                )}
              </>
            ) : (
              <>
                <Badge variant="emerald">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  LIVE OPERATIONAL MODE ({user?.role})
                </Badge>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setMode("DEMO")}
                >
                  Public Demo
                </Button>
              </>
            )}
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex no-print">
            <div
              className="fixed inset-0 bg-slate-900/60"
              onClick={() => setMobileOpen(false)}
            />
            <div className="relative w-72 max-w-[85vw] bg-[#0B192C] text-slate-200 flex flex-col h-full shadow-2xl">
              <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800">
                <Link href="/" onClick={() => setMobileOpen(false)}>
                  <ReliefKitLogo size={32} light />
                </Link>
                <button
                  onClick={() => setMobileOpen(false)}
                  className="p-2 text-slate-400 hover:text-white"
                  aria-label="Close navigation menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
                {NAV_ITEMS.map((item) => {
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
              </nav>
            </div>
          </div>
        )}

        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
