"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Bot,
  Camera,
  CheckCircle2,
  Cpu,
  Database,
  GitFork,
  HeartHandshake,
  Megaphone,
  MessageSquareText,
  ShieldCheck,
  Users,
} from "lucide-react";
import { GeminiSpark } from "@/components/brand/GeminiSpark";
import { Badge, Button, Card } from "@/components/ui/primitives";

type AboutTab = "overview" | "ai" | "benchmarks" | "team";

interface BenchmarkReport {
  generatedAt: string;
  methodology: string;
  seed: number;
  scenarioCount: number;
  totalSimulationsEvaluated: number;
  canonicalScenario: {
    waterAvailableLiters: number;
    waterDemandLiters: number;
    waterShortageLiters: number;
    fcfsMinWaterFulfilmentPct: number;
    balancedMinWaterFulfilmentPct: number;
    totalWaterAllocatedEqual: boolean;
  };
  aggregates: {
    avgFcfsMinFulfilmentPct: number;
    avgBalancedMinFulfilmentPct: number;
    avgCompleteFocusMinFulfilmentPct: number;
    avgFcfsCompleteKits: number;
    avgBalancedCompleteKits: number;
    avgCompleteFocusKits: number;
    balancedVsFcfsMinFulfilment: {
      favorable: number;
      equal: number;
      unfavorable: number;
    };
    completeFocusVsFcfsKits: {
      completeFocusHigher: number;
      equal: number;
      fcfsHigher: number;
    };
    invalidAllocationCount: number;
    inventoryConservationPassRatePct: number;
    avgSimulationDurationMs: number;
  };
  sampleScenarios: Array<{
    scenario: string;
    households: number;
    fcfsMinPct: number;
    balancedMinPct: number;
    completeFocusMinPct: number;
    fcfsCompleteKits: number;
    balancedCompleteKits: number;
    completeFocusKits: number;
  }>;
}

export function AboutDocsView() {
  const [tab, setTab] = useState<AboutTab>("overview");
  const [report, setReport] = useState<BenchmarkReport | null>(null);

  useEffect(() => {
    fetch("/benchmark-results.json")
      .then((r) => r.json())
      .then((d: BenchmarkReport) => setReport(d))
      .catch(() => setReport(null));
  }, []);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-teal-600" />
            About ReliefKit AI &amp; Documentation
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            How ReliefKit AI works, our Google Gemini integration, system architecture, verified benchmarks, and Team HTTP 503.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link href="/request">
            <Button variant="outline" size="sm" className="whitespace-nowrap">
              <HeartHandshake className="w-4 h-4 text-teal-600" />
              Family Portal
            </Button>
          </Link>
          <Link href="/allocation">
            <Button variant="navy" size="sm" className="whitespace-nowrap">
              <GitFork className="w-4 h-4 text-teal-300" />
              Open AI Allocation
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </Link>
        </div>
      </div>

      {/* Clean Section Tabs */}
      <div className="flex flex-wrap gap-2 bg-white p-1.5 rounded-xl border border-slate-200 w-fit">
        {(
          [
            { id: "overview", label: "Problem & Solution", icon: BookOpen },
            { id: "ai", label: "How Gemini AI Works", icon: Bot },
            { id: "benchmarks", label: "Architecture & Benchmarks", icon: BarChart3 },
            { id: "team", label: "Team HTTP 503 & Safety", icon: Users },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                tab === item.id
                  ? "bg-[#0B192C] text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: PROBLEM & SOLUTION */}
      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid md:grid-cols-2 gap-6">
            <Card className="p-6 space-y-3">
              <Badge variant="amber">The Real-World Problem</Badge>
              <h2 className="text-lg font-bold text-slate-900">
                The Last-Mile Packing Table Bottleneck
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                During floods and landslides, community relief stations (schools,
                temples, and local halls) receive mixed physical donations
                without manifests while affected families message in Sinhala,
                Tamil, Singlish, and English with urgent constraints:
              </p>
              <ul className="space-y-2 text-xs text-slate-700">
                <li className="flex items-start gap-2">
                  <span className="font-bold text-amber-600">•</span>
                  <span>
                    <strong>Incompatible aid gets wasted:</strong> Families with
                    flooded kitchens cannot cook raw rice, and infants require
                    exact diaper sizes.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-amber-600">•</span>
                  <span>
                    <strong>First-come-first-served fails under scarcity:</strong>{" "}
                    Early arrivals receive 100% of scarce water while later
                    equal-priority families drop below 35%.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-bold text-amber-600">•</span>
                  <span>
                    <strong>Manual double-booking &amp; blind appeals:</strong>{" "}
                    Volunteers accidentally reserve the same bottles twice and
                    post outdated donation requests.
                  </span>
                </li>
              </ul>
            </Card>

            <Card className="p-6 space-y-3 border-teal-200 bg-teal-50/20">
              <Badge variant="teal">Our Solution</Badge>
              <h2 className="text-lg font-bold text-slate-900">
                AI-Assisted Decision Support at the Packing Table
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                ReliefKit AI separates responsibilities cleanly so AI assists
                without ever hallucinating stock or bypassing human oversight:
              </p>
              <div className="grid sm:grid-cols-2 gap-3 pt-1 text-xs">
                {[
                  {
                    title: "1. Gemini Understands",
                    desc: "Extracts items from donation photos & multilingual voice/text requests, and runs read-only planning tools.",
                  },
                  {
                    title: "2. Math Engine Validates",
                    desc: "Pure TypeScript discrete-unit solver calculates exact allocations & enforces 10 hard invariants in < 1 ms.",
                  },
                  {
                    title: "3. PostgreSQL Protects",
                    desc: "Row-level locking (FOR UPDATE), RLS isolation, and append-only ledger prevent double-booking.",
                  },
                  {
                    title: "4. Volunteers Approve",
                    desc: "Humans verify every intake, constraint, kit reservation, QR handover, and donor appeal.",
                  },
                ].map((p) => (
                  <div
                    key={p.title}
                    className="p-3 rounded-xl bg-white border border-slate-200 space-y-1"
                  >
                    <div className="font-bold text-slate-900">{p.title}</div>
                    <p className="text-slate-600 leading-relaxed">{p.desc}</p>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <Card className="p-6 bg-[#071324] text-white border-slate-800 space-y-4">
            <div className="text-xs font-bold uppercase tracking-wider text-teal-300">
              End-to-End Operational Flow
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              {[
                { step: "1. Family Request", detail: "Zero-login mobile voice/text portal (/request) in EN · SI · TA + Singlish & open-ended custom items." },
                { step: "2. Donation Intake", detail: "Primary voice & freehand text intake (/donations) plus optional Photo Vision with expiry parsing & damaged-item flags." },
                { step: "3. AI Allocation", detail: "Live streaming 7-tool Gemini Agent (/allocation) compares FCFS vs Balanced & audits every rule." },
                { step: "4. QR Packing", detail: "Atomic PostgreSQL stock reservation (/packing), checklists & scannable ISO QR bag labels." },
                { step: "5. Shortage Appeals", detail: "Unit-accurate unmet deficits (/shortages) power verified English, Sinhala & Tamil donor drafts." },
              ].map((s) => (
                <div
                  key={s.step}
                  className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5"
                >
                  <div className="font-bold text-teal-300">{s.step}</div>
                  <p className="text-slate-300 leading-relaxed">{s.detail}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: HOW GEMINI AI WORKS */}
      {tab === "ai" && (
        <div className="space-y-6">
          <div className="grid md:grid-cols-2 gap-5">
            {[
              {
                icon: Camera,
                title: "Multimodal Donation Intake (Voice, Text & Optional Vision)",
                desc: "Accepts volunteer voice notes, freehand multilingual text, or optional compressed table photos via Gemini strict JSON responseSchema + Zod validation. Normalizes discrete units, parses expiry dates, localizes bounding boxes in photo mode, and auto-flags torn or damaged items for rejection.",
              },
              {
                icon: MessageSquareText,
                title: "Multilingual Voice & Text Understanding",
                desc: "Processes Sinhala, Tamil, English, Singlish, audio voice notes, and handwritten photos. Understands local slang ('pampers', 'maduru dal', 'kussiya yatawela'), ignores negations & distractors, extracts custom off-catalog items, and scrubs PII.",
              },
              {
                icon: GitFork,
                title: "Streaming 7-Tool Function-Calling Agent",
                desc: "Instead of hallucinating allocation tables, Gemini calls 7 real read-only planning tools over an immutable Supabase snapshot (get_confirmed_inventory, get_confirmed_household_requirements, get_approved_constraints, simulate_allocation, compare_allocation_strategies, validate_allocation, get_unfulfilled_requirements) in <= 4 batched sequential rounds.",
              },
              {
                icon: Megaphone,
                title: "Adaptive Trilingual Shortage Intelligence",
                desc: "Reads verified ledger deficits by discrete unit (never mixing litres, kg, and bars) and drafts reviewable English, Sinhala, and Tamil donor appeals when supplies run short.",
              },
            ].map((mod) => {
              const Icon = mod.icon;
              return (
                <Card key={mod.title} className="p-5 space-y-2.5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <h3 className="font-bold text-slate-900 text-sm">
                      {mod.title}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {mod.desc}
                  </p>
                </Card>
              );
            })}
          </div>

          <Card className="p-6 space-y-3">
            <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
              <GeminiSpark size={16} />
              Sequential RPM-Balanced Multi-Model Router &amp; Guardrails
            </div>
            <div className="grid md:grid-cols-3 gap-4 text-xs text-slate-600">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="font-bold text-slate-900">
                  Sequential Queue &amp; RPM Pacing
                </div>
                <p className="leading-relaxed">
                  All Gemini calls serialize through a single outbound queue
                  with 60-second sliding-window RPM tracking and task-aware
                  routing across active Flash &amp; Flash-Lite quota pools.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="font-bold text-slate-900">
                  Defense-in-Depth PII Scrubbing
                </div>
                <p className="leading-relaxed">
                  Post-extraction guardrails deterministically redact Sri Lankan
                  NIC numbers, mobile phone numbers, and emails, strip raw rice
                  when no cooking is active, and clamp adversarial quantities.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="font-bold text-slate-900">
                  Zero-Block Offline Resilience
                </div>
                <p className="leading-relaxed">
                  Atomic PostgreSQL daily quota RPCs protect public and station
                  AI endpoints; if quotas are ever exhausted, the family portal
                  falls back transparently to a labeled offline trilingual
                  parser.
                </p>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 3: ARCHITECTURE & BENCHMARKS */}
      {tab === "benchmarks" && (
        <div className="space-y-6">
          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Cpu className="w-4 h-4 text-teal-600" />
                System Architecture
              </h2>
              <Badge variant="teal">Next.js 15 · Gemini · Supabase · Vercel</Badge>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3 overflow-x-auto">
              <img
                src="/architecture-diagram.svg"
                alt="ReliefKit AI System Architecture Diagram"
                className="w-full max-w-4xl mx-auto h-auto"
              />
            </div>
          </Card>

          {report && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="p-4">
                  <div className="text-xs font-semibold text-slate-500">
                    Water Floor (FCFS → Balanced)
                  </div>
                  <div className="mt-1.5 text-2xl font-extrabold font-mono-data text-teal-700">
                    {report.canonicalScenario.fcfsMinWaterFulfilmentPct}% →{" "}
                    {report.canonicalScenario.balancedMinWaterFulfilmentPct}%
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Same {report.canonicalScenario.waterAvailableLiters} L stock, 0 extra water
                  </div>
                </Card>

                <Card className="p-4">
                  <div className="text-xs font-semibold text-slate-500">
                    120-Scenario Avg Min Floor
                  </div>
                  <div className="mt-1.5 text-2xl font-extrabold font-mono-data text-slate-900">
                    {report.aggregates.avgFcfsMinFulfilmentPct}% →{" "}
                    {report.aggregates.avgBalancedMinFulfilmentPct}%
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {report.aggregates.balancedVsFcfsMinFulfilment.favorable} better ·{" "}
                    {report.aggregates.balancedVsFcfsMinFulfilment.equal} equal ·{" "}
                    {report.aggregates.balancedVsFcfsMinFulfilment.unfavorable} worse
                  </div>
                </Card>

                <Card className="p-4">
                  <div className="text-xs font-semibold text-slate-500">
                    Invariant Audit ({report.totalSimulationsEvaluated} runs)
                  </div>
                  <div className="mt-1.5 text-2xl font-extrabold font-mono-data text-emerald-700">
                    {report.aggregates.inventoryConservationPassRatePct}%
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {report.aggregates.invalidAllocationCount} invalid allocations
                  </div>
                </Card>

                <Card className="p-4">
                  <div className="text-xs font-semibold text-slate-500">
                    Mean Solver Latency
                  </div>
                  <div className="mt-1.5 text-2xl font-extrabold font-mono-data text-slate-900">
                    {report.aggregates.avgSimulationDurationMs} ms
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Seed {report.seed} · Pure TypeScript
                  </div>
                </Card>
              </div>

              <Card className="p-5 space-y-4">
                <div>
                  <h2 className="font-bold text-slate-900 text-sm">
                    Seeded Benchmark: Minimum Household Fulfilment Across Scarcity Scenarios (%)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Reproducible software simulation results from{" "}
                    <code className="font-mono-data">public/benchmark-results.json</code>{" "}
                    (distinguished explicitly from real-world field outcomes).
                  </p>
                </div>
                <div className="h-[280px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={report.sampleScenarios}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="scenario" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar
                        dataKey="fcfsMinPct"
                        name="FCFS Baseline (%)"
                        fill="#94A3B8"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="balancedMinPct"
                        name="Balanced Proportional (%)"
                        fill="#0D9488"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </>
          )}
        </div>
      )}

      {/* TAB 4: TEAM HTTP 503 & SAFETY */}
      {tab === "team" && (
        <div className="grid md:grid-cols-2 gap-6">
          <Card className="p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#0B192C] text-teal-300 flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-bold text-slate-900 text-base">
                  Built by Team HTTP 503
                </h2>
                <p className="text-xs text-slate-500">
                  Disaster Resilience &amp; Resource Efficiency
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Team HTTP 503 designed and engineered ReliefKit AI end-to-end —
              combining a zero-login Sinhala/Tamil/English/Singlish voice &amp;
              text family aid portal with multimodal Gemini donation intake,
              live SSE 7-tool function-calling allocation planning,
              deterministic discrete-unit fairness optimization, scannable QR
              kit labels, and transactional Supabase PostgreSQL stock locking.
            </p>
            <div className="space-y-2 text-xs">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-teal-600" />
                Team Members
              </div>
              <div className="grid sm:grid-cols-3 gap-2">
                {[
                  { name: "Shanuka Amantha", role: "Team Lead" },
                  { name: "Malintha Hewage", role: "Team Member" },
                  { name: "Mano Jiy", role: "Team Member" },
                ].map((member) => (
                  <div
                    key={member.name}
                    className="p-2.5 rounded-lg bg-slate-50 border border-slate-200"
                  >
                    <div className="font-bold text-slate-900">{member.name}</div>
                    <div className="text-[11px] text-slate-500">{member.role}</div>
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-2 text-xs">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <Database className="w-4 h-4 text-teal-600" />
                Technology Stack &amp; Libraries
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  "Google Gemini (@google/genai)",
                  "Google Antigravity IDE",
                  "Next.js 15 App Router",
                  "React 19 + TypeScript 5",
                  "Tailwind CSS 4",
                  "Supabase PostgreSQL + RLS + RPCs",
                  "Google OAuth 2.0 (PKCE)",
                  "React Flow (@xyflow/react)",
                  "Recharts",
                  "Motion",
                  "Zod",
                  "QRCode",
                  "Vercel Hobby ($0)",
                ].map((tech) => (
                  <span
                    key={tech}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-medium"
                  >
                    {tech}
                  </span>
                ))}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-teal-50/50 border border-teal-200 text-xs text-slate-700 space-y-1">
              <div className="font-bold text-teal-900">
                Engineering &amp; AI Tooling Disclosure
              </div>
              <p className="leading-relaxed">
                Built primarily using Google Antigravity (agent-first IDE with
                Gemini models) alongside Supabase MCP, Vercel MCP, and official
                documentation research for architecture, schema/RLS engineering,
                automated testing, and zero-cost deployment.
              </p>
            </div>
          </Card>

          <Card className="p-6 space-y-3">
            <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Responsible AI &amp; Humanitarian Safeguards
            </h2>
            <ul className="space-y-2 text-xs text-slate-700">
              {[
                "Anonymous household codes only (HH-A, HH-XXXX) — zero real names, NICs, medical records, or exact addresses stored.",
                "Gemini never assigns humanitarian priority, eligibility, medical prescriptions, or infant-feeding substitutions.",
                "Medical or infant-formula requests are automatically flagged for qualified health staff verification.",
                "Mandatory human approval gates before inventory confirmation, constraint enforcement, kit reservation, and appeal sharing.",
                "Deterministic invariant validator + PostgreSQL SELECT ... FOR UPDATE row locks guarantee stock conservation.",
                "Software prototype using synthetic data — operational deployment with real affected populations requires enterprise zero-data-retention AI terms and local humanitarian governance review.",
              ].map((item, i) => (
                <li key={i} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </div>
  );
}
