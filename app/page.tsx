"use client";

import React from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bot,
  Camera,
  CheckCircle2,
  Database,
  FlaskConical,
  GitFork,
  HeartHandshake,
  Lock,
  Megaphone,
  MessageSquareText,
  PackageCheck,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { ReliefKitLogo } from "@/components/brand/ReliefKitLogo";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { useReliefKit } from "@/components/providers/ReliefKitProvider";

const MODULES = [
  {
    href: "/request",
    title: "Flood Victim Mobile Portal",
    desc: "Zero-login, 30-second Sinhala / Tamil / English family supply request form.",
    icon: HeartHandshake,
  },
  {
    href: "/allocation",
    title: "Gemini Agentic Command",
    desc: "Watch Gemini call 7 real math tools + interactive animated supply-to-kit graph.",
    icon: GitFork,
    featured: true,
  },
  {
    href: "/donations",
    title: "AI Donation Intake Studio",
    desc: "Photograph mixed donations → Gemini vision extraction → human verification.",
    icon: Camera,
  },
  {
    href: "/households",
    title: "Household Needs & Inbox",
    desc: "Review incoming mobile victim requests + Sinhala/Tamil/English extraction.",
    icon: MessageSquareText,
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
    desc: "Verified unmet product gaps & trilingual donor appeal drafts.",
    icon: Megaphone,
  },
  {
    href: "/impact",
    title: "Impact & Benchmarks",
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
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <ReliefKitLogo size={34} light />
          <div className="flex items-center gap-2 sm:gap-3">
            <Link href="/request">
              <Button size="sm" variant="primary" className="bg-teal-500 hover:bg-teal-400 text-[#0B192C] font-bold border-0">
                <HeartHandshake className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Need Relief?</span>
                <span className="sm:hidden">Request Aid</span>
              </Button>
            </Link>
            <Link href="/auth">
              <Button
                size="sm"
                variant="outline"
                className="bg-transparent text-slate-200 border-slate-700 hover:bg-slate-800"
              >
                <Lock className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Station Sign-In</span>
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section: Crystal-Clear Two-Door Entry */}
      <section className="bg-[#0B192C] text-white pt-10 pb-16 border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="text-center max-w-3xl mx-auto space-y-4"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/15 border border-teal-400/30 text-teal-300 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              DevFest Sri Lanka 2026 · Sustainability Track · Team HTTP 503
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.12]">
              Every donation.{" "}
              <span className="text-teal-400">Where it matters.</span>
            </h1>

            <p className="text-slate-300 text-base sm:text-lg leading-relaxed">
              Simple on the outside for flood-affected families. Powered inside
              by a transparent <strong className="text-white">Google Gemini Agent</strong>{" "}
              that matches limited physical supplies fairly and safely.
            </p>
          </motion.div>

          {/* TWO BIG ENTRY DOORS */}
          <div className="grid md:grid-cols-2 gap-6 max-w-5xl mx-auto">
            {/* Door 1: Flood-Affected Families */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.05 }}
              className="rounded-2xl bg-white text-slate-900 p-6 sm:p-7 border-2 border-teal-400 shadow-xl flex flex-col justify-between space-y-5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-xs font-bold">
                    <Smartphone className="w-3.5 h-3.5" />
                    FOR AFFECTED FAMILIES · MOBILE FIRST
                  </span>
                  <span className="text-xs font-bold text-emerald-700">
                    No Login Needed
                  </span>
                </div>

                <h2 className="text-2xl font-extrabold text-slate-900">
                  Request Relief Supplies
                </h2>

                <p className="text-sm text-slate-600 leading-relaxed">
                  Tap what your family needs in <strong>English</strong>,{" "}
                  <strong>සිංහල</strong>, or <strong>தமிழ்</strong> — mark if
                  your kitchen is flooded or you need infant diapers — and get an
                  anonymous relief code in 30 seconds.
                </p>

                <div className="flex flex-wrap gap-2 text-xs font-semibold text-slate-700">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100">
                    100% Anonymous (No NIC/Name)
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100">
                    Big Mobile Buttons
                  </span>
                </div>
              </div>

              <Link href="/request" className="block">
                <Button size="lg" variant="primary" className="w-full py-3.5 text-base font-extrabold">
                  <HeartHandshake className="w-5 h-5" />
                  Request Supplies (English · සිංහල · தமிழ்)
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            </motion.div>

            {/* Door 2: Relief Station Coordinators & Judges */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.1 }}
              className="rounded-2xl bg-[#112240] text-white p-6 sm:p-7 border-2 border-teal-500/40 shadow-xl flex flex-col justify-between space-y-5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-500/20 text-teal-300 border border-teal-400/30 text-xs font-bold">
                    <Bot className="w-3.5 h-3.5" />
                    FOR COORDINATORS &amp; JUDGES
                  </span>
                  <span className="text-xs font-mono-data text-emerald-400">
                    {health.liveAiConfigured ? health.modelId : "DEMO READY"}
                  </span>
                </div>

                <h2 className="text-2xl font-extrabold text-white">
                  Gemini Agentic Command Center
                </h2>

                <p className="text-sm text-slate-300 leading-relaxed">
                  Watch the 4-step <strong>Gemini Agent</strong> inspect
                  inventory, invoke real allocation math tools, lift lowest-family
                  water coverage from <strong className="text-amber-300">33.3%</strong>{" "}
                  to <strong className="text-teal-300">75.0%</strong>, and hand a
                  verified packing plan to volunteers.
                </p>

                <div className="flex flex-wrap gap-2 text-xs font-semibold text-slate-200">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-800/90 border border-slate-700">
                    Instant Public Demo (0 Quota)
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-800/90 border border-slate-700">
                    Live Google OAuth 2.0 Mode
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <Link href="/allocation" className="flex-1">
                  <Button
                    size="lg"
                    className="w-full py-3.5 text-sm font-extrabold bg-teal-500 hover:bg-teal-400 text-[#0B192C] border-0"
                  >
                    <GitFork className="w-4 h-4" />
                    Open Agentic Command
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                <Link href="/dashboard">
                  <Button
                    size="lg"
                    variant="outline"
                    className="w-full sm:w-auto py-3.5 bg-slate-900/60 text-white border-slate-700 hover:bg-slate-800"
                  >
                    <Activity className="w-4 h-4" />
                    Dashboard
                  </Button>
                </Link>
              </div>
            </motion.div>
          </div>

          {/* 3-Act Visual Explanation: How the AI Agents Actually Work */}
          <div className="max-w-5xl mx-auto pt-6 border-t border-slate-800/80 space-y-4">
            <div className="text-center text-xs font-bold uppercase tracking-widest text-teal-300">
              How the Multi-Agent System Actually Works (Zero Guesswork)
            </div>
            <div className="grid md:grid-cols-3 gap-4 text-left">
              {[
                {
                  act: "ACT 1 · SEE & HEAR",
                  title: "Vision + Sinhala/Tamil Agents",
                  detail:
                    "Scans physical donation photos with bounding boxes & flags missing expiry dates; extracts family requests and cooking/infant rules from Sinhala, Tamil, or mobile submissions.",
                },
                {
                  act: "ACT 2 · REASON & SIMULATE",
                  title: "7-Tool Function-Calling Agent",
                  detail:
                    "Streams live tool calls to inspect stock, compare FCFS (33.3%) vs Balanced (75.0%), audit zero broken constraints, and explain exact trade-offs in plain English.",
                },
                {
                  act: "ACT 3 · LOCK & ADAPT",
                  title: "Human Approval + Trilingual Appeals",
                  detail:
                    "Coordinators lock stock atomically in PostgreSQL for printable packing kits, while the Shortage Agent drafts verified English/Sinhala/Tamil donor appeals.",
                },
              ].map((step) => (
                <div
                  key={step.act}
                  className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 space-y-1.5"
                >
                  <div className="text-[10px] font-mono-data font-bold text-teal-400">
                    {step.act}
                  </div>
                  <div className="text-sm font-bold text-white">
                    {step.title}
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {step.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Key Verified Stats Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-5xl mx-auto pt-4 border-t border-slate-800/80 text-xs text-center">
            <div>
              <div className="text-slate-400">Water Fairness Lift</div>
              <div className="font-mono-data text-base font-bold text-teal-400">
                33.3% → 75.0%
              </div>
            </div>
            <div>
              <div className="text-slate-400">120-Scenario Audit</div>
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
        </div>
      </section>

      {/* Complete Workflow Directory */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              Complete End-to-End Workflow
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              From a flood-affected family&apos;s phone → volunteer verification →
              Gemini Agentic planning → packed relief kits.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant="emerald">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Zero Beneficiary PII
            </Badge>
            <Badge variant="teal">
              <Database className="w-3.5 h-3.5" />
              Transactional Stock Locks
            </Badge>
            <Badge variant="navy">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-300" />
              Human-in-the-Loop
            </Badge>
          </div>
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
                      {m.featured && (
                        <Badge variant="teal">Agentic Showcase</Badge>
                      )}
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
