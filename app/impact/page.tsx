"use client";

import React, { useEffect, useState } from "react";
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
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Cpu,
  Database,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Badge, Card } from "@/components/ui/primitives";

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

export default function ImpactTransparencyPage() {
  const [report, setReport] = useState<BenchmarkReport | null>(null);

  useEffect(() => {
    fetch("/benchmark-results.json")
      .then((r) => r.json())
      .then((d: BenchmarkReport) => setReport(d))
      .catch(() => setReport(null));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <Badge variant="navy">
          <BarChart3 className="w-3.5 h-3.5 text-teal-400" />
          Measured Synthetic Benchmarks & Responsible AI Transparency
        </Badge>
        <h1 className="text-2xl font-bold text-slate-900 mt-1">
          Impact & Technical Transparency
        </h1>
        <p className="text-sm text-slate-600">
          Every figure below comes directly from our reproducible seeded
          benchmark (<code className="font-mono-data">public/benchmark-results.json</code>).
          Synthetic software evaluation outcomes are explicitly distinguished
          from real-world field impact.
        </p>
      </div>

      {/* Benchmark KPIs */}
      {report && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-4">
              <div className="text-xs font-semibold text-slate-500">
                Canonical Water Floor (FCFS → Balanced)
              </div>
              <div className="mt-1.5 text-2xl font-extrabold font-mono-data text-teal-700">
                {report.canonicalScenario.fcfsMinWaterFulfilmentPct}% →{" "}
                {report.canonicalScenario.balancedMinWaterFulfilmentPct}%
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Same {report.canonicalScenario.waterAvailableLiters} L stock, 0
                extra water required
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
                detected
              </div>
            </Card>

            <Card className="p-4">
              <div className="text-xs font-semibold text-slate-500">
                Mean Engine Latency
              </div>
              <div className="mt-1.5 text-2xl font-extrabold font-mono-data text-slate-900">
                {report.aggregates.avgSimulationDurationMs} ms
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Seed: {report.seed} · Pure TypeScript
              </div>
            </Card>
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            <Card className="lg:col-span-7 p-5 space-y-4">
              <div>
                <h2 className="font-bold text-slate-900 text-sm">
                  First 12 Synthetic Scenarios: Minimum Household Fulfilment (%)
                </h2>
                <p className="text-xs text-slate-500">
                  Shows genuine variance across randomized scarcity levels (3–12
                  households per scenario).
                </p>
              </div>
              <div className="h-[290px] w-full">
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

            <Card className="lg:col-span-5 p-5 space-y-4">
              <h2 className="font-bold text-slate-900 text-sm">
                Honest Strategy Trade-Off Summary ({report.scenarioCount}{" "}
                Scenarios)
              </h2>
              <div className="space-y-3 text-xs text-slate-700">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <div className="font-bold text-slate-900">
                    Balanced Proportional vs FCFS
                  </div>
                  <p>
                    Balanced Proportional raised minimum household fulfilment in{" "}
                    <strong>
                      {report.aggregates.balancedVsFcfsMinFulfilment.favorable}/
                      {report.scenarioCount}
                    </strong>{" "}
                    scenarios (mean{" "}
                    <strong>
                      {report.aggregates.avgBalancedMinFulfilmentPct}%
                    </strong>{" "}
                    vs{" "}
                    <strong>{report.aggregates.avgFcfsMinFulfilmentPct}%</strong>
                    ), but intentionally produced fewer 100% complete kits under
                    severe scarcity (mean{" "}
                    <strong>{report.aggregates.avgBalancedCompleteKits}</strong>{" "}
                    vs <strong>{report.aggregates.avgFcfsCompleteKits}</strong>)
                    because scarce units are shared equitably rather than
                    concentrated on early arrivals.
                  </p>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <div className="font-bold text-slate-900">
                    Complete Kit Focus Heuristic
                  </div>
                  <p>
                    Increased average fully completed kits to{" "}
                    <strong>{report.aggregates.avgCompleteFocusKits}</strong> (
                    {report.aggregates.completeFocusVsFcfsKits.completeFocusHigher}{" "}
                    higher, {report.aggregates.completeFocusVsFcfsKits.equal}{" "}
                    equal, {report.aggregates.completeFocusVsFcfsKits.fcfsHigher}{" "}
                    lower than FCFS), at the disclosed trade-off of potentially
                    disadvantaging larger households.
                  </p>
                </div>

                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                  <strong>Methodology Notice:</strong> {report.methodology}
                </div>
              </div>
            </Card>
          </div>
        </>
      )}

      {/* Architecture & Google AI Depth + Responsible AI */}
      <div className="grid lg:grid-cols-2 gap-6">
        <Card className="p-5 space-y-3">
          <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-teal-600" />
            Google AI Capabilities Integrated (@google/genai)
          </h2>
          <ul className="space-y-2 text-xs text-slate-700">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
              <span>
                <strong>Multimodal Donation Perception:</strong> Structured JSON{" "}
                <code className="font-mono-data">responseSchema</code> + Zod
                validation over physical supply photographs with uncertainty
                flags and conservative counting.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
              <span>
                <strong>Multilingual Understanding:</strong> Sinhala, Tamil,
                English, and code-mixed text, audio, and handwritten note
                extraction into explicit operational constraints.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
              <span>
                <strong>Genuine Bounded Function Calling:</strong> 7 allowlisted
                read-only planning tools over an immutable Supabase snapshot
                with loop breaking, argument validation, and real execution
                timeline.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
              <span>
                <strong>Adaptive Multilingual Shortage Appeals:</strong> Grounded
                strictly in verified ledger deficits across English, Sinhala,
                and Tamil.
              </span>
            </li>
          </ul>
          <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2 text-[11px] text-slate-600">
            <div className="flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-teal-600" />
              Supabase RLS + FOR UPDATE Locks
            </div>
            <div className="flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-teal-600" />
              Zero-Cost Free Tier Architecture
            </div>
          </div>
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            Responsible AI Safeguards & Known Limitations
          </h2>
          <ul className="space-y-2 text-xs text-slate-700">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                <strong>Zero Beneficiary PII:</strong> Anonymous codes only
                (HH-A, HH-B, HH-C). Compliant with Gemini Free Tier data terms
                where inputs may be reviewed to improve Google services.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                <strong>No Autonomous Priority or Medical Advice:</strong> Gemini
                never determines humanitarian eligibility, urgency, or infant
                formula/medical substitutions.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                <strong>Prompt Injection & Tool Isolation:</strong> All uploaded
                media/text treated as untrusted data; Gemini has zero access to
                database mutation functions.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                <strong>Known Prototype Limitations:</strong> Hackathon
                prototype using synthetic scenarios; field deployment with real
                affected populations requires formal humanitarian governance,
                paid/zero-retention AI tier, offline-first sync, and DMC/NGO
                integration.
              </span>
            </li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
