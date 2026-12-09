"use client";

import React from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Camera,
  CheckCircle2,
  Database,
  FlaskConical,
  GitFork,
  Lock,
  Megaphone,
  MessageSquareText,
  PackageCheck,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { ReliefKitLogo } from "@/components/brand/ReliefKitLogo";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { useReliefKit } from "@/components/providers/ReliefKitProvider";

const MODULES = [
  {
    href: "/dashboard",
    title: "Mission Control",
    desc: "Live ledger balances, active households, kits, shortages & DB/AI status.",
    icon: Activity,
  },
  {
    href: "/donations",
    title: "AI Donation Intake Studio",
    desc: "Photograph mixed donations → Gemini vision extraction → human verification.",
    icon: Camera,
  },
  {
    href: "/households",
    title: "Household Needs Intelligence",
    desc: "Sinhala, Tamil, English & code-mixed requests + operational constraints.",
    icon: MessageSquareText,
  },
  {
    href: "/allocation",
    title: "Agentic Allocation Command",
    desc: "Gemini function calling + interactive animated resource-to-kit graph.",
    icon: GitFork,
    featured: true,
  },
  {
    href: "/strategy-lab",
    title: "AI Strategy Lab",
    desc: "Compare 4 mathematical strategies & run zero-quota what-if sliders.",
    icon: FlaskConical,
  },
  {
    href: "/packing",
    title: "Smart Packing Station",
    desc: "Checklists, printable kit labels & transactional reservation lifecycle.",
    icon: PackageCheck,
  },
  {
    href: "/shortages",
    title: "Shortage Intelligence",
    desc: "Verified unmet product gaps & multilingual donor appeal drafts.",
    icon: Megaphone,
  },
  {
    href: "/impact",
    title: "Impact & Transparency",
    desc: "120-scenario seeded benchmark results, invariants & Responsible AI.",
    icon: BarChart3,
  },
];

export default function LandingPage() {
  const { health } = useReliefKit();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Header */}
      <header className="bg-[#0B192C] text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <ReliefKitLogo size={36} light />
          <div className="flex items-center gap-3">
            <Badge
              variant="teal"
              className="hidden sm:inline-flex bg-teal-950/80 text-teal-300 border-teal-700/50"
            >
              DevFest Sri Lanka 2026 · AI Kasthiram
            </Badge>
            <Link href="/auth">
              <Button size="sm" variant="outline" className="bg-transparent text-slate-200 border-slate-700 hover:bg-slate-800">
                <Lock className="w-3.5 h-3.5" />
                Live Mode Sign-In
              </Button>
            </Link>
            <Link href="/allocation">
              <Button size="sm" variant="primary">
                Launch Command Center
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="bg-[#0B192C] text-white pt-14 pb-20 border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="lg:col-span-7 space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/15 border border-teal-400/30 text-teal-300 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              Sustainability Track · Disaster Resilience & Resource Efficiency
            </div>

            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.1]">
              Every donation.{" "}
              <span className="text-teal-400">Where it matters.</span>
            </h1>

            <p className="text-slate-300 text-lg leading-relaxed max-w-2xl">
              ReliefKit AI operates at the physical disaster-relief packing table.
              Google Gemini perceives mixed donations, understands Sinhala, Tamil,
              and English household constraints, and invokes real deterministic
              allocation tools — while Supabase protects transactional stock
              integrity and volunteers approve every relief kit.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link href="/allocation">
                <Button size="lg" variant="primary" className="px-6">
                  <GitFork className="w-4 h-4" />
                  Open Public Demo Sandbox
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <Link href="/dashboard">
                <Button
                  size="lg"
                  variant="outline"
                  className="bg-slate-900/60 text-white border-slate-700 hover:bg-slate-800"
                >
                  Mission Control Dashboard
                </Button>
              </Link>
              <Link href="/impact">
                <Button
                  size="lg"
                  variant="ghost"
                  className="text-slate-300 hover:bg-slate-800 hover:text-white"
                >
                  View 120-Scenario Benchmark
                </Button>
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-800/80 text-xs">
              <div>
                <div className="text-slate-400">Min Water Floor</div>
                <div className="font-mono-data text-base font-bold text-teal-400">
                  33.3% → 75.0%
                </div>
              </div>
              <div>
                <div className="text-slate-400">120-Run Invariants</div>
                <div className="font-mono-data text-base font-bold text-emerald-400">
                  100% Conserved
                </div>
              </div>
              <div>
                <div className="text-slate-400">Supabase Ledger</div>
                <div className="font-mono-data text-base font-bold text-white">
                  {health.databaseStatus === "connected" ? "CONNECTED" : "READY"}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Additional Cost</div>
                <div className="font-mono-data text-base font-bold text-white">
                  USD 0.00
                </div>
              </div>
            </div>
          </motion.div>

          {/* Architectural Separation Card */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.08 }}
            className="lg:col-span-5"
          >
            <div className="rounded-2xl bg-[#112240] border border-slate-700/70 p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-700/60 pb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-teal-300">
                  Four-Layer Responsibility Separation
                </span>
                <span className="text-[11px] font-mono-data text-slate-400">
                  ZERO HALLUCINATED STOCK
                </span>
              </div>

              {[
                {
                  step: "01",
                  title: "Gemini Understands & Reasons",
                  desc: "Multimodal photo perception, Sinhala/Tamil/English extraction, and bounded function calling over read-only planning tools.",
                  icon: Sparkles,
                },
                {
                  step: "02",
                  title: "Deterministic Engine Calculates & Validates",
                  desc: "Pure TypeScript discrete-unit math (FCFS, Balanced Proportional, Complete Kit, Priority) audited against 10 hard invariants.",
                  icon: FlaskConical,
                },
                {
                  step: "03",
                  title: "Supabase Persists & Protects",
                  desc: "PostgreSQL RLS, row-level FOR UPDATE locking, optimistic inventory_version checks, and an append-only ledger.",
                  icon: Database,
                },
                {
                  step: "04",
                  title: "Volunteers Approve & Execute",
                  desc: "Mandatory human verification at intake, household constraints, allocation approval, packing checklists, and donor appeals.",
                  icon: ShieldCheck,
                },
              ].map((layer) => {
                const Icon = layer.icon;
                return (
                  <div
                    key={layer.step}
                    className="flex items-start gap-3.5 p-3 rounded-xl bg-slate-900/50 border border-slate-800/80"
                  >
                    <div className="w-8 h-8 rounded-lg bg-teal-500/15 border border-teal-500/30 flex items-center justify-center shrink-0 text-teal-300">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="space-y-0.5">
                      <div className="text-sm font-bold text-white flex items-center gap-2">
                        <span className="font-mono-data text-[11px] text-teal-400">
                          {layer.step}
                        </span>
                        {layer.title}
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {layer.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </div>
      </section>

      {/* 8 Integrated Screens Directory */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              Complete 8-Screen Packing-Station Workflow
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Explore immediately in Public Demo Mode (isolated browser sandbox,
              zero AI quota consumed) or sign in for authenticated Live Supabase
              + Gemini operation.
            </p>
          </div>
          <Badge variant="emerald">
            <CheckCircle2 className="w-3.5 h-3.5" />
            All 8 Modules Functional Today
          </Badge>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {MODULES.map((m) => {
            const Icon = m.icon;
            return (
              <Link key={m.href} href={m.href} className="group">
                <Card
                  className={`p-5 h-full flex flex-col justify-between transition-all hover:shadow-md hover:border-teal-400 ${
                    m.featured
                      ? "border-teal-500 ring-1 ring-teal-500/20 bg-gradient-to-b from-teal-50/40 to-white"
                      : ""
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div
                        className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                          m.featured
                            ? "bg-teal-600 text-white"
                            : "bg-slate-100 text-slate-800 group-hover:bg-[#0B192C] group-hover:text-teal-300 transition-colors"
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      {m.featured && <Badge variant="teal">Primary Showcase</Badge>}
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 group-hover:text-teal-700 transition-colors">
                        {m.title}
                      </h3>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        {m.desc}
                      </p>
                    </div>
                  </div>
                  <div className="pt-4 mt-4 border-t border-slate-100 flex items-center text-xs font-semibold text-teal-700">
                    Open module
                    <ArrowRight className="w-3.5 h-3.5 ml-1 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>

      <footer className="mt-auto border-t border-slate-200 bg-white py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>
            ReliefKit AI · Team HTTP 503 · DevFest Sri Lanka 2026 (AI Kasthiram)
          </span>
          <span>
            Hackathon Prototype — Uses synthetic anonymized data only; not a
            production-certified humanitarian platform.
          </span>
        </div>
      </footer>
    </div>
  );
}
