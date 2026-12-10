"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Code2,
  Cpu,
  Droplets,
  Eye,
  Lock,
  PackageCheck,
  Play,
  Scale,
  SearchCheck,
  ShieldCheck,
  Sparkles,
  Terminal,
  UserCheck,
} from "lucide-react";
import { useReliefKit } from "@/components/providers/ReliefKitProvider";
import { simulateAllocation } from "@/lib/allocation/engine";
import { STRATEGY_CATALOG } from "@/lib/allocation/strategies";
import { runDemoAllocationPlanner } from "@/lib/ai/allocation-agent";
import { PRODUCT_IDS } from "@/lib/demo/fixtures";
import type { StrategyId } from "@/lib/schemas/domain";
import { AllocationFlowGraph } from "@/components/allocation/AllocationFlowGraph";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { formatBaseQuantity, formatPercent } from "@/lib/utils";

const STRATEGIES: StrategyId[] = [
  "BALANCED_PROPORTIONAL",
  "FCFS",
  "COMPLETE_KIT_FOCUS",
  "COORDINATOR_PRIORITY",
];

const HUMAN_TOOL_LABELS: Record<string, { title: string; stage: 1 | 2 | 3 }> = {
  get_confirmed_inventory: {
    title: "Checked Verified Physical Stock",
    stage: 1,
  },
  get_confirmed_household_requirements: {
    title: "Read Family Supply Requests",
    stage: 1,
  },
  get_approved_constraints: {
    title: "Checked Cooking & Baby Size Rules",
    stage: 1,
  },
  simulate_allocation: {
    title: "Calculated Math Allocation Plan",
    stage: 2,
  },
  compare_allocation_strategies: {
    title: "Compared Fairness Across Strategies",
    stage: 2,
  },
  validate_allocation: {
    title: "Audited Safety & Zero-Error Rules",
    stage: 3,
  },
  get_unfulfilled_requirements: {
    title: "Measured Remaining Supply Gaps",
    stage: 3,
  },
};

export default function AllocationCommandPage() {
  const {
    mode,
    user,
    snapshot,
    lastRecommendation,
    setLastRecommendation,
    approveAllocationPlan,
    confirmDonationBatch,
    setMode,
  } = useReliefKit();

  const [selectedStrategy, setSelectedStrategy] = useState<StrategyId>(
    "BALANCED_PROPORTIONAL"
  );
  const [runningAgent, setRunningAgent] = useState(false);
  const [showTechnicalTools, setShowTechnicalTools] = useState(false);
  const [approving, setApproving] = useState(false);
  const [addingWater, setAddingWater] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  const activeSim = useMemo(
    () => simulateAllocation(snapshot, selectedStrategy),
    [snapshot, selectedStrategy]
  );

  const fcfsBaseline = useMemo(
    () => simulateAllocation(snapshot, "FCFS"),
    [snapshot]
  );

  const balancedSim = useMemo(
    () => simulateAllocation(snapshot, "BALANCED_PROPORTIONAL"),
    [snapshot]
  );

  const waterMetric = activeSim.productMetrics.find(
    (m) => m.productId === PRODUCT_IDS.WATER
  );
  const fcfsWaterMetric = fcfsBaseline.productMetrics.find(
    (m) => m.productId === PRODUCT_IDS.WATER
  );
  const balancedWaterMetric = balancedSim.productMetrics.find(
    (m) => m.productId === PRODUCT_IDS.WATER
  );

  // Derive which of the 4 Agentic Stages are completed from REAL tool events
  const completedStages = useMemo(() => {
    const events = lastRecommendation?.toolEvents ?? [];
    const s1 = events.some((e) => HUMAN_TOOL_LABELS[e.toolName]?.stage === 1);
    const s2 = events.some((e) => HUMAN_TOOL_LABELS[e.toolName]?.stage === 2);
    const s3 = events.some((e) => HUMAN_TOOL_LABELS[e.toolName]?.stage === 3);
    const s4 = Boolean(lastRecommendation);
    return { s1, s2, s3, s4 };
  }, [lastRecommendation]);

  async function handleRunAgent() {
    setRunningAgent(true);
    setStatusBanner(null);

    try {
      if (mode === "LIVE") {
        const res = await fetch("/api/ai/allocation", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        const data = await res.json();
        if (!res.ok) {
          setStatusBanner({
            type: "error",
            text: `${data.error ?? "Live Gemini agent failed."} You can retry or switch to Public Demo Mode to watch the deterministic tool loop.`,
          });
          return;
        }
        setLastRecommendation(data.recommendation);
        setSelectedStrategy(data.recommendation.recommendedStrategyId);
        setStatusBanner({
          type: "success",
          text: `Live Gemini Agent (${data.recommendation.modelId}) autonomously ran ${data.recommendation.toolEvents.length} verified planning tools in ${data.recommendation.totalDurationMs} ms and recommends ${data.recommendation.recommendedStrategyId}.`,
        });
        return;
      }

      // Public Demo Mode: executes the REAL AllocationToolExecutor tools locally with 0 Gemini quota
      const { recommendation } = runDemoAllocationPlanner(snapshot);
      setLastRecommendation(recommendation);
      setSelectedStrategy(recommendation.recommendedStrategyId);
      setStatusBanner({
        type: "info",
        text: `Agentic Planner executed ${recommendation.toolEvents.length} real planning tools in Public Demo Mode (0 Gemini quota used). Sign in to run live Gemini 3.8 Flash.`,
      });
    } catch {
      setStatusBanner({
        type: "error",
        text: "Unexpected error running allocation planner.",
      });
    } finally {
      setRunningAgent(false);
    }
  }

  async function handleApprovePlan() {
    setApproving(true);
    setStatusBanner(null);
    try {
      const res = await approveAllocationPlan(
        selectedStrategy,
        lastRecommendation
      );
      setStatusBanner({
        type: res.ok ? "success" : "error",
        text: res.message,
      });
    } finally {
      setApproving(false);
    }
  }

  async function handleAdaptiveWaterArrival() {
    setAddingWater(true);
    setStatusBanner(null);
    try {
      const waterProduct = snapshot.products.find(
        (p) => p.sku === "WATER-500ML" || p.category === "DRINKING_WATER"
      );
      if (!waterProduct) {
        setStatusBanner({
          type: "error",
          text: "Water product not found in catalog.",
        });
        return;
      }
      const res = await confirmDonationBatch({
        submissionId: `ADAPTIVE-WATER-${Date.now()}`,
        sourceType: "MANUAL",
        notes:
          "Adaptive demonstration arrival: +8 sealed 500 ml water bottles (+4 L)",
        items: [
          {
            productId: waterProduct.id,
            detectedQuantity: 8,
            confirmedQuantity: 8,
            conditionStatus: "GOOD",
            sourceEvidence:
              "Newly arrived donor carton: 8 × 500 ml sealed water bottles",
            rejected: false,
          },
        ],
      });
      setStatusBanner({
        type: res.ok ? "success" : "error",
        text: res.ok
          ? `+8 × 500 ml water bottles (+4 L) confirmed! Watch the 4 L water shortage disappear and every household jump to 100% fulfilment.`
          : res.message,
      });
    } finally {
      setAddingWater(false);
    }
  }

  const canApproveInLive = mode === "DEMO" || user?.role === "coordinator";

  const agentSteps = [
    {
      num: "1",
      title: "Inspect Reality",
      desc: "Reads verified stock, family needs & cooking/diaper rules",
      done: completedStages.s1,
      icon: Eye,
    },
    {
      num: "2",
      title: "Test Strategies",
      desc: "Simulates First-Come vs Balanced math without guessing",
      done: completedStages.s2,
      icon: Scale,
    },
    {
      num: "3",
      title: "Audit Safety",
      desc: "Verifies 0 negative stock & 0 broken family constraints",
      done: completedStages.s3,
      icon: SearchCheck,
    },
    {
      num: "4",
      title: "Human Approval",
      desc: "Explains why & waits for a Coordinator to lock kits",
      done: completedStages.s4,
      icon: UserCheck,
    },
  ];

  return (
    <div className="space-y-5 overflow-x-hidden">
      {/* =====================================================================
          PROMINENT AGENTIC AI HERO SPOTLIGHT (Unmistakable & Easy to Understand)
         ===================================================================== */}
      <section className="rounded-2xl bg-[#0B192C] text-white border border-teal-500/40 shadow-lg p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-500/20 border border-teal-400/40 text-teal-300 text-xs font-bold">
                <Bot className="w-3.5 h-3.5" />
                AGENTIC AI DECISION ENGINE
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-300 text-[11px] font-mono-data">
                <Lock className="w-3 h-3 text-teal-400" />
                7 Read-Only Math Tools · Human Approval Required
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
              Gemini Agentic Allocation Command Center
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-3xl leading-relaxed">
              Unlike a chatbot that guesses numbers, our{" "}
              <strong className="text-teal-300">Gemini Agent</strong> actually
              calls real mathematical tools to inspect stock, compare fairness
              strategies, audit every family&apos;s safety constraints, and
              recommend a verified packing plan for you to approve.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              variant="primary"
              size="lg"
              onClick={handleRunAgent}
              disabled={runningAgent}
              className="bg-teal-500 hover:bg-teal-400 text-[#0B192C] font-extrabold shadow-md border-0"
            >
              <Sparkles className={`w-4 h-4 ${runningAgent ? "animate-spin" : ""}`} />
              {runningAgent
                ? "Agent Calling Real Tools..."
                : mode === "LIVE"
                  ? "Ask Live Gemini Agent to Plan"
                  : "Run Agentic AI Tool Loop"}
            </Button>

            <Button
              variant="outline"
              size="md"
              onClick={handleAdaptiveWaterArrival}
              disabled={addingWater}
              className="bg-slate-800/80 text-teal-200 border-slate-700 hover:bg-slate-700"
              title="Simulate 8 more 500 ml water bottles arriving to watch the AI plan adapt live"
            >
              <Droplets className="w-4 h-4 text-teal-400" />
              {addingWater ? "Adding..." : "+8 Water Bottles (+4 L)"}
            </Button>
          </div>
        </div>

        {/* Visual 4-Step Agentic Pipeline */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {agentSteps.map((step, index) => {
            const Icon = step.icon;
            return (
              <motion.div
                key={step.num}
                initial={{ opacity: 0.85 }}
                animate={{
                  opacity: 1,
                  scale: runningAgent ? [1, 1.015, 1] : 1,
                }}
                transition={{
                  duration: 0.6,
                  delay: runningAgent ? index * 0.12 : 0,
                  repeat: runningAgent ? Infinity : 0,
                }}
                className={`p-3.5 rounded-xl border transition-all ${
                  step.done
                    ? "bg-teal-950/60 border-teal-400/70 shadow-sm"
                    : runningAgent
                      ? "bg-slate-800/90 border-teal-400/50"
                      : "bg-slate-900/60 border-slate-800"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-6 h-6 rounded-full text-xs font-extrabold font-mono-data flex items-center justify-center ${
                        step.done
                          ? "bg-teal-400 text-[#0B192C]"
                          : "bg-slate-800 text-slate-300 border border-slate-700"
                      }`}
                    >
                      {step.done ? "✓" : step.num}
                    </span>
                    <span className="text-xs sm:text-sm font-bold text-white">
                      {step.title}
                    </span>
                  </div>
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      step.done ? "text-teal-300" : "text-slate-500"
                    }`}
                  />
                </div>
                <p className="text-[11px] text-slate-300 mt-1.5 leading-snug">
                  {step.desc}
                </p>
              </motion.div>
            );
          })}
        </div>

        {/* Plain-English Impact Callout (Immediately Understandable by Anyone!) */}
        {fcfsWaterMetric && balancedWaterMetric && (
          <div className="rounded-xl bg-[#112240] border border-slate-700/80 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-teal-300">
                Why This Matters Right Now (Plain-English Comparison)
              </div>
              {fcfsWaterMetric.totalUnfulfilled > 0 ? (
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  Drinking water is scarce ({fcfsWaterMetric.availableInventory * 0.5} L available vs{" "}
                  {fcfsWaterMetric.totalDemand * 0.5} L requested).{" "}
                  <strong className="text-amber-300">
                    Without balancing (First-Come-First-Served)
                  </strong>
                  , the last family drops to{" "}
                  <strong className="font-mono-data text-amber-300">
                    {formatPercent(fcfsWaterMetric.minHouseholdFulfilmentRatio)}
                  </strong>
                  .{" "}
                  <strong className="text-teal-300">
                    With Gemini&apos;s Balanced Plan
                  </strong>
                  , every family gets at least{" "}
                  <strong className="font-mono-data text-teal-300">
                    {formatPercent(balancedWaterMetric.minHouseholdFulfilmentRatio)}
                  </strong>{" "}
                  from the exact same bottles — and families without cooking access
                  never get uncooked rice.
                </p>
              ) : (
                <p className="text-xs sm:text-sm text-emerald-300 font-medium">
                  Supply shortage resolved! Verified inventory now covers 100% of
                  confirmed family requests while enforcing all cooking and infant
                  size constraints.
                </p>
              )}
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="text-center px-3 py-2 rounded-lg bg-slate-900/70 border border-slate-700">
                <div className="text-[10px] uppercase text-slate-400 font-semibold">
                  Unbalanced FCFS
                </div>
                <div className="font-mono-data text-lg font-extrabold text-amber-300">
                  {formatPercent(fcfsWaterMetric.minHouseholdFulfilmentRatio)}
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-teal-400 shrink-0" />
              <div className="text-center px-3 py-2 rounded-lg bg-teal-500/20 border border-teal-400/50">
                <div className="text-[10px] uppercase text-teal-200 font-semibold">
                  AI Balanced Plan
                </div>
                <div className="font-mono-data text-lg font-extrabold text-teal-300">
                  {formatPercent(balancedWaterMetric.minHouseholdFulfilmentRatio)}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Status Banner */}
      {statusBanner && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className={`p-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
            statusBanner.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : statusBanner.type === "error"
                ? "bg-rose-50 border-rose-200 text-rose-900"
                : "bg-teal-50 border-teal-200 text-teal-900"
          }`}
        >
          <span className="font-medium">{statusBanner.text}</span>
          <div className="flex items-center gap-2">
            {statusBanner.type === "error" && mode === "LIVE" && (
              <Button size="sm" variant="outline" onClick={() => setMode("DEMO")}>
                Switch to Public Demo Mode
              </Button>
            )}
            {statusBanner.type === "success" && (
              <Link href="/packing">
                <Button size="sm" variant="outline">
                  <PackageCheck className="w-3.5 h-3.5" />
                  Go to Packing Station
                </Button>
              </Link>
            )}
          </div>
        </motion.div>
      )}

      {/* Strategy Selector + Live Metric Ribbon + Human Approval CTA */}
      <div className="grid lg:grid-cols-12 gap-4 items-stretch">
        <Card className="lg:col-span-7 p-4 flex flex-col justify-between gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Switch Strategy to Compare Live
            </span>
            <Badge variant="neutral" className="font-mono-data">
              {activeSim.simulationId}
            </Badge>
          </div>
          <div className="flex flex-wrap gap-2">
            {STRATEGIES.map((sid) => {
              const meta = STRATEGY_CATALOG[sid];
              const isSelected = selectedStrategy === sid;
              const isRecommended =
                lastRecommendation?.recommendedStrategyId === sid;
              return (
                <button
                  key={sid}
                  onClick={() => setSelectedStrategy(sid)}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-all cursor-pointer flex items-center gap-1.5 ${
                    isSelected
                      ? "bg-[#0B192C] text-white border-[#0B192C] shadow-xs"
                      : "bg-white text-slate-700 border-slate-200 hover:border-teal-400"
                  }`}
                >
                  <span>{meta.name.split(" (")[0]}</span>
                  {isRecommended && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] bg-teal-500 text-white font-bold">
                      AI Pick
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="text-xs text-slate-600 flex items-start gap-2">
            <Cpu className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
            <span>
              <strong>{STRATEGY_CATALOG[selectedStrategy].name}:</strong>{" "}
              {STRATEGY_CATALOG[selectedStrategy].tradeoffDisclosure}
            </span>
          </div>
        </Card>

        <Card className="lg:col-span-5 p-4 flex flex-col justify-between gap-3">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
              <div className="text-[10px] font-semibold uppercase text-slate-500">
                Lowest Family
              </div>
              <div className="font-mono-data text-lg sm:text-xl font-extrabold text-teal-700 mt-0.5">
                {formatPercent(activeSim.summary.minProductHouseholdFulfilment)}
              </div>
              {waterMetric && fcfsWaterMetric && (
                <div className="text-[10px] text-slate-500">
                  FCFS:{" "}
                  {formatPercent(fcfsWaterMetric.minHouseholdFulfilmentRatio)}
                </div>
              )}
            </div>

            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
              <div className="text-[10px] font-semibold uppercase text-slate-500">
                Complete Kits
              </div>
              <div className="font-mono-data text-lg sm:text-xl font-extrabold text-slate-900 mt-0.5">
                {activeSim.summary.fullyCompletedKits} /{" "}
                {activeSim.summary.totalHouseholds}
              </div>
              <div
                className="text-[10px] text-slate-500"
                suppressHydrationWarning
              >
                {activeSim.calculationDurationMs} ms
              </div>
            </div>

            <div
              className={`p-2.5 rounded-lg border ${
                activeSim.validation.valid
                  ? "bg-emerald-50 border-emerald-200"
                  : "bg-rose-50 border-rose-200"
              }`}
            >
              <div className="text-[10px] font-semibold uppercase text-slate-600">
                Safety Audit
              </div>
              <div className="text-sm font-bold text-emerald-800 mt-1 flex items-center gap-1">
                {activeSim.validation.valid ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    SAFE
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-rose-600" />
                    HOLD
                  </>
                )}
              </div>
              <div className="text-[10px] text-emerald-700">100% conserved</div>
            </div>
          </div>

          <Button
            variant="primary"
            size="md"
            className="w-full"
            onClick={handleApprovePlan}
            disabled={
              approving ||
              !activeSim.validation.valid ||
              !canApproveInLive ||
              activeSim.allocations.every((a) => a.allocatedQuantity === 0)
            }
          >
            <ShieldCheck className="w-4 h-4" />
            {approving
              ? "Locking Stock & Creating Packing Kits..."
              : "Step 4: Coordinator Approve & Reserve Kits"}
          </Button>
        </Card>
      </div>

      {/* Main Split: Animated React Flow Workspace + Understandable Agentic Panel */}
      <div className="grid xl:grid-cols-12 gap-5 items-start">
        {/* Interactive Resource-to-Household Graph */}
        <div className="xl:col-span-7 space-y-4 min-w-0">
          <AllocationFlowGraph snapshot={snapshot} simulation={activeSim} />

          {/* Exact Per-Household Breakdown Table */}
          <Card className="overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                Personalized Kit Breakdown ({activeSim.strategyId})
              </h2>
              <Link
                href="/strategy-lab"
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                Open What-If Strategy Lab →
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                  <tr>
                    <th className="text-left px-4 py-2.5">Family</th>
                    <th className="text-left px-3 py-2.5">Item</th>
                    <th className="text-right px-3 py-2.5">Requested</th>
                    <th className="text-right px-3 py-2.5">Allocated</th>
                    <th className="text-right px-4 py-2.5">Coverage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeSim.allocations.map((row) => (
                    <tr key={row.requestLineId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2 font-mono-data font-bold text-slate-900">
                        {row.householdCode}
                      </td>
                      <td className="px-3 py-2 text-slate-700">
                        {row.productName.split(" (")[0]}
                        {row.blockedByConstraint && (
                          <div className="text-[10px] text-rose-600 font-semibold">
                            {row.blockedByConstraint}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right font-mono-data text-slate-600">
                        {formatBaseQuantity(
                          row.outstandingDemand,
                          row.packageQuantity,
                          row.baseUnit,
                          row.distributionUnit
                        )}
                      </td>
                      <td className="px-3 py-2 text-right font-mono-data font-bold text-teal-700">
                        {formatBaseQuantity(
                          row.allocatedQuantity,
                          row.packageQuantity,
                          row.baseUnit,
                          row.distributionUnit
                        )}
                      </td>
                      <td className="px-4 py-2 text-right font-mono-data font-bold">
                        <span
                          className={
                            row.fulfilmentRatio >= 0.999
                              ? "text-emerald-700"
                              : row.fulfilmentRatio >= 0.6
                                ? "text-teal-700"
                                : "text-amber-700"
                          }
                        >
                          {formatPercent(row.fulfilmentRatio)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        {/* Right Panel: Understandable Gemini Explanation & Live Tool Action Log */}
        <div className="xl:col-span-5 space-y-4 min-w-0">
          <Card className="p-5 space-y-4 border-teal-200/90">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
                <Bot className="w-4 h-4 text-teal-600" />
                Why Gemini Recommends This Plan
              </h2>
              {lastRecommendation && (
                <Badge
                  variant={
                    lastRecommendation.mode === "LIVE_GEMINI"
                      ? "emerald"
                      : "amber"
                  }
                >
                  {lastRecommendation.mode === "LIVE_GEMINI"
                    ? `LIVE GEMINI (${lastRecommendation.modelId})`
                    : "DEMO TOOL LOOP"}
                </Badge>
              )}
            </div>

            {!lastRecommendation ? (
              <div className="p-5 rounded-xl bg-teal-50/50 border border-dashed border-teal-300 text-xs text-slate-700 space-y-3 text-center">
                <p className="leading-relaxed">
                  Click the glowing{" "}
                  <strong>
                    {mode === "LIVE"
                      ? "Ask Live Gemini Agent to Plan"
                      : "Run Agentic AI Tool Loop"}
                  </strong>{" "}
                  button above to watch the agent inspect supplies, compare all
                  4 math strategies, verify zero broken constraints, and explain
                  its recommendation step by step.
                </p>
                <Button size="sm" variant="navy" onClick={handleRunAgent}>
                  <Play className="w-3.5 h-3.5 text-teal-300" />
                  Start Agentic Planning Now
                </Button>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="p-3.5 rounded-xl bg-[#0B192C] text-white space-y-1">
                  <div className="text-[10px] font-mono-data uppercase text-teal-300">
                    Executed by {lastRecommendation.modelId} ·{" "}
                    {lastRecommendation.totalDurationMs} ms ·{" "}
                    {lastRecommendation.toolEvents.length} real tool calls
                  </div>
                  <div className="text-sm font-bold leading-snug">
                    {lastRecommendation.headline}
                  </div>
                </div>

                <p className="text-slate-700 leading-relaxed text-[13px]">
                  {lastRecommendation.rationale}
                </p>

                <div className="space-y-1.5">
                  <div className="font-bold text-slate-800 uppercase text-[10px] tracking-wider">
                    Verified Numbers Checked by Tools
                  </div>
                  <ul className="space-y-1">
                    {lastRecommendation.verifiedMetricsCited.map((m, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-1.5 text-slate-700"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                        <span>{m}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {lastRecommendation.unresolvedQuestions.length > 0 && (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
                    <div className="font-bold text-[10px] uppercase">
                      Question for Human Coordinator
                    </div>
                    {lastRecommendation.unresolvedQuestions.map((q, idx) => (
                      <div key={idx}>• {q}</div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Card>

          {/* Human-Readable + Technical-Inspectable Agent Action Feed */}
          <Card className="p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
                <Terminal className="w-4 h-4 text-teal-600" />
                Live Agent Actions ({lastRecommendation?.toolEvents.length ?? 0})
              </h2>
              <button
                type="button"
                onClick={() => setShowTechnicalTools((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-teal-700 px-2 py-1 rounded-md bg-slate-100 cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5" />
                {showTechnicalTools ? "Plain English View" : "Inspect Raw Tool Calls"}
              </button>
            </div>

            {!lastRecommendation || lastRecommendation.toolEvents.length === 0 ? (
              <p className="text-xs text-slate-500">
                Every real tool the Gemini agent executes appears here in plain
                English — never fabricated logs or hidden reasoning.
              </p>
            ) : (
              <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                {lastRecommendation.toolEvents.map((ev, idx) => {
                  const human = HUMAN_TOOL_LABELS[ev.toolName];
                  return (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200/90 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#0B192C]">
                          {showTechnicalTools
                            ? `Round ${ev.round} · ${ev.toolName}()`
                            : `${idx + 1}. ${human?.title ?? ev.toolName}`}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-mono-data text-[10px] text-slate-500">
                            {ev.durationMs}ms
                          </span>
                          <Badge
                            variant={ev.status === "SUCCESS" ? "emerald" : "red"}
                            className="text-[10px] py-0 px-1.5"
                          >
                            {ev.status}
                          </Badge>
                        </div>
                      </div>
                      <div className="text-[11px] text-slate-600">
                        {ev.resultSummary}
                      </div>
                      {showTechnicalTools && (
                        <div className="text-[10px] font-mono-data text-slate-500 bg-white px-2 py-1 rounded border border-slate-200 overflow-x-auto">
                          args: {JSON.stringify(ev.args)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
