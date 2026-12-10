"use client";

import React from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  Activity,
  ArrowRight,
  BookOpen,
  Bot,
  Camera,
  GitFork,
  HeartHandshake,
  Lock,
  Mic,
  PackageCheck,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { ReliefKitLogo } from "@/components/brand/ReliefKitLogo";
import { Button } from "@/components/ui/primitives";
import { useReliefKit } from "@/components/providers/ReliefKitProvider";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Family Voice & Text",
    desc: "Affected families speak or type needs in Sinhala, Tamil, Singlish, or English — zero login, zero PII.",
    href: "/request",
    icon: Mic,
  },
  {
    step: "02",
    title: "Donation Vision",
    desc: "Photograph mixed supplies to detect counts, condition, and missing expiry dates before stock entry.",
    href: "/donations",
    icon: Camera,
  },
  {
    step: "03",
    title: "Fair AI Allocation",
    desc: "Gemini runs real allocation tools to balance scarce supplies across families while respecting cooking & infant rules.",
    href: "/allocation",
    icon: GitFork,
  },
  {
    step: "04",
    title: "QR Packing & Appeals",
    desc: "Lock stock atomically, print scannable QR kit labels, and draft verified trilingual shortage appeals.",
    href: "/packing",
    icon: PackageCheck,
  },
];

export default function LandingPage() {
  const { health } = useReliefKit();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Clean Top Header */}
      <header className="bg-[#0B192C] text-white border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <ReliefKitLogo size={34} light />
          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/about"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5 text-teal-400" />
              About &amp; Docs
            </Link>
            <Link href="/request">
              <Button
                size="sm"
                variant="primary"
                className="bg-teal-500 hover:bg-teal-400 text-[#0B192C] font-bold border-0"
              >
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

      {/* Hero Section: Two Clear Entry Doors */}
      <section className="bg-[#0B192C] text-white pt-10 pb-14 border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="text-center max-w-2xl mx-auto space-y-3"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/15 border border-teal-400/30 text-teal-300 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              AI-Assisted Humanitarian Resource Allocation
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.12]">
              Every donation.{" "}
              <span className="text-teal-400">Where it matters.</span>
            </h1>

            <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
              Voice-first multilingual aid requests for affected families, paired
              with a transparent{" "}
              <strong className="text-white">Google Gemini</strong> planning
              station that turns mixed donations into fair, verified family
              relief kits.
            </p>
          </motion.div>

          {/* TWO ENTRY DOORS */}
          <div className="grid md:grid-cols-2 gap-6 max-w-5xl mx-auto">
            {/* Door 1: Flood-Affected Families */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.05 }}
              className="rounded-2xl bg-white text-slate-900 p-6 sm:p-7 border-2 border-teal-400 shadow-xl flex flex-col justify-between space-y-5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-xs font-bold">
                    <Smartphone className="w-3.5 h-3.5" />
                    FOR AFFECTED FAMILIES
                  </span>
                  <span className="text-xs font-bold text-emerald-700">
                    No Login Needed
                  </span>
                </div>

                <h2 className="text-2xl font-extrabold text-slate-900">
                  Request Relief Supplies
                </h2>

                <p className="text-sm text-slate-600 leading-relaxed">
                  Speak a voice note or type naturally in{" "}
                  <strong>English</strong>, <strong>සිංහල</strong>,{" "}
                  <strong>தமிழ்</strong>, or <strong>Singlish</strong>. AI
                  auto-fills supplies, skips raw rice if you cannot cook, and
                  issues an anonymous pickup code.
                </p>

                <div className="flex flex-wrap gap-2 text-xs font-semibold text-slate-700">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100">
                    Voice &amp; Text AI Assistant
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100">
                    100% Anonymous (No NIC/Name)
                  </span>
                </div>
              </div>

              <Link href="/request" className="block">
                <Button
                  size="lg"
                  variant="primary"
                  className="w-full py-3.5 text-base font-extrabold"
                >
                  <HeartHandshake className="w-5 h-5" />
                  Request Supplies (EN · සිං · தமி)
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            </motion.div>

            {/* Door 2: Relief Station Operations */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.1 }}
              className="rounded-2xl bg-[#112240] text-white p-6 sm:p-7 border-2 border-teal-500/40 shadow-xl flex flex-col justify-between space-y-5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-500/20 text-teal-300 border border-teal-400/30 text-xs font-bold">
                    <Bot className="w-3.5 h-3.5" />
                    FOR RELIEF STATIONS
                  </span>
                  <span className="text-xs font-mono-data text-emerald-400">
                    {health.liveAiConfigured ? "GEMINI READY" : "SANDBOX READY"}
                  </span>
                </div>

                <h2 className="text-2xl font-extrabold text-white">
                  Station Command Center
                </h2>

                <p className="text-sm text-slate-300 leading-relaxed">
                  Verify donated items with Gemini Vision, review incoming
                  family requests, run the live 7-tool Allocation Agent to lift
                  lowest-family coverage, and print QR packing labels.
                </p>

                <div className="flex flex-wrap gap-2 text-xs font-semibold text-slate-200">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-800/90 border border-slate-700">
                    Live &amp; Sandbox Modes
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-800/90 border border-slate-700">
                    Transactional Stock Locks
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
                    Open AI Allocation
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
                    Overview
                  </Button>
                </Link>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Crisp 4-Step Visual Workflow */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-6 w-full">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              How ReliefKit Works
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Four streamlined steps from intake to verified family handover.
            </p>
          </div>
          <Link href="/about">
            <Button variant="outline" size="sm">
              <BookOpen className="w-4 h-4 text-teal-700" />
              About, AI Architecture &amp; Benchmarks
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </Link>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {WORKFLOW_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.step}
                href={item.href}
                className="group bg-white rounded-2xl border border-slate-200 p-5 hover:border-teal-400 hover:shadow-md transition-all flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 group-hover:bg-[#0B192C] group-hover:text-teal-300 flex items-center justify-center transition-colors">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="font-mono-data text-xs font-bold text-slate-400">
                      STEP {item.step}
                    </span>
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 group-hover:text-teal-700 transition-colors">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
                <div className="text-xs font-semibold text-teal-700 flex items-center gap-1">
                  Open
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <footer className="mt-auto border-t border-slate-200 bg-white py-5">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span className="font-medium text-slate-700">
            ReliefKit AI · Built by Team HTTP 503
          </span>
          <div className="flex items-center gap-4">
            <Link href="/about" className="hover:text-teal-700 font-medium">
              About &amp; Docs
            </Link>
            <span className="inline-flex items-center gap-1 text-slate-500">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
              Zero beneficiary PII · Human-in-the-loop
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
