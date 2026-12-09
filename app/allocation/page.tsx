"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cpu,
  Droplets,
  Lock,
  PackageCheck,
  Play,
  ShieldCheck,
  Sparkles,
  Terminal,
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

  const waterMetric = activeSim.productMetrics.find(
    (m) => m.productId === PRODUCT_IDS.WATER
  );
  const fcfsWaterMetric = fcfsBaseline.productMetrics.find(
    (m) => m.productId === PRODUCT_IDS.WATER
  );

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
            text: `${data.error ?? "Live Gemini agent failed."} You can switch to Public Demo Mode to run the deterministic tool planner.`,
          });
          return;
        }
        setLastRecommendation(data.recommendation);
        setSelectedStrategy(data.recommendation.recommendedStrategyId);
        setStatusBanner({
          type: "success",
          text: `Live Gemini Agent (${data.recommendation.modelId}) executed ${data.recommendation.toolEvents.length} real planning tool calls in ${data.recommendation.totalDurationMs} ms.`,
        });
        return;
      }

      // Public Demo Mode: executes the REAL AllocationToolExecutor tools locally with 0 Gemini quota
      const { recommendation } = runDemoAllocationPlanner(snapshot);
      setLastRecommendation(recommendation);
      setSelectedStrategy(recommendation.recommendedStrategyId);
      setStatusBanner({
        type: "info",
        text: `Public Demo Planner executed ${recommendation.toolEvents.length} real deterministic allocation tools locally (0 Gemini quota used).`,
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
        setStatusBanner({ type: "error", text: "Water product not found in catalog." });
        return;
      }
      const res = await confirmDonationBatch({
        submissionId: `ADAPTIVE-WATER-${Date.now()}`,
        sourceType: "MANUAL",
        notes: "Adaptive demonstration arrival: +8 sealed 500 ml water bottles (+4 L)",
        items: [
          {
            productId: waterProduct.id,
            detectedQuantity: 8,
            confirmedQuantity: 8,
            conditionStatus: "GOOD",
            sourceEvidence: "Newly arrived donor carton: 8 × 500 ml sealed water bottles",
            rejected: false,
          },
        ],
      });
      setStatusBanner({
        type: res.ok ? "success" : "error",
        text: res.ok
          ? `+8 × 500 ml water bottles (+4 L) confirmed! Watch the water shortage disappear and allocation graph recompute live.`
          : res.message,
      });
    } finally {
      setAddingWater(false);
    }
  }

  const canApproveInLive = mode === "DEMO" || user?.role === "coordinator";

  return (
    <div className="space-y-5">
      {/* Header & Action Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="teal">
              <Sparkles className="w-3.5 h-3.5" />
              Primary Showcase · Module C
            </Badge>
            <Badge variant="neutral" className="font-mono-data">
              {activeSim.simulationId}
            </Badge>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Agentic Allocation Command Center
          </h1>
          <p className="text-sm text-slate-600">
            Gemini invokes real read-only planning tools; the deterministic
            engine computes & validates exact discrete allocations; coordinators
            approve transactional stock reservations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="md"
            onClick={handleAdaptiveWaterArrival}
            disabled={addingWater}
            title="Demonstrate adaptive shortage elimination by confirming 8 more 500 ml bottles (+4 L)"
          >
            <Droplets className="w-4 h-4 text-teal-600" />
            {addingWater ? "Adding..." : "+8 Water Bottles (+4 L)"}
          </Button>

          <Button
            variant="navy"
            size="md"
            onClick={handleRunAgent}
            disabled={runningAgent}
          >
            <Bot className="w-4 h-4 text-teal-300" />
            {runningAgent
              ? "Executing Agent Tools..."
              : mode === "LIVE"
                ? "Run Live Gemini Agent"
                : "Run Agent Tool Planner"}
          </Button>

          <Button
            variant="primary"
            size="md"
            onClick={handleApprovePlan}
            disabled={
              approving ||
              !activeSim.validation.valid ||
              !canApproveInLive ||
              activeSim.allocations.every((a) => a.allocatedQuantity === 0)
            }
          >
            <ShieldCheck className="w-4 h-4" />
            {approving ? "Reserving..." : "Approve & Reserve Kits"}
          </Button>
        </div>
      </div>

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

      {/* Strategy Selector + Live Metric Ribbon */}
      <div className="grid lg:grid-cols-12 gap-4 items-stretch">
        <Card className="lg:col-span-7 p-3.5 flex flex-col justify-between gap-3">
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
                    <span className="px-1.5 py-0.5 rounded text-[10px] bg-teal-500 text-white">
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

        <Card className="lg:col-span-5 p-3.5 grid grid-cols-3 gap-3 items-center">
          <div className="p-2 rounded-lg bg-slate-50 border border-slate-100">
            <div className="text-[10px] font-semibold uppercase text-slate-500">
              Min Household Floor
            </div>
            <div className="font-mono-data text-xl font-extrabold text-teal-700 mt-0.5">
              {formatPercent(activeSim.summary.minProductHouseholdFulfilment)}
            </div>
            {waterMetric && fcfsWaterMetric && (
              <div className="text-[10px] text-slate-500">
                FCFS baseline:{" "}
                {formatPercent(fcfsWaterMetric.minHouseholdFulfilmentRatio)}
              </div>
            )}
          </div>

          <div className="p-2 rounded-lg bg-slate-50 border border-slate-100">
            <div className="text-[10px] font-semibold uppercase text-slate-500">
              Complete Kits
            </div>
            <div className="font-mono-data text-xl font-extrabold text-slate-900 mt-0.5">
              {activeSim.summary.fullyCompletedKits} /{" "}
              {activeSim.summary.totalHouseholds}
            </div>
            <div className="text-[10px] text-slate-500" suppressHydrationWarning>
              Computed in {activeSim.calculationDurationMs} ms
            </div>
          </div>

          <div
            className={`p-2 rounded-lg border ${
              activeSim.validation.valid
                ? "bg-emerald-50 border-emerald-200"
                : "bg-rose-50 border-rose-200"
            }`}
          >
            <div className="text-[10px] font-semibold uppercase text-slate-600">
              Invariant Audit
            </div>
            <div className="text-sm font-bold text-emerald-800 mt-1 flex items-center gap-1">
              {activeSim.validation.valid ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  PASSED
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  FAILED
                </>
              )}
            </div>
            <div className="text-[10px] text-emerald-700">
              Stock conserved · Constraints OK
            </div>
          </div>
        </Card>
      </div>

      {/* Main Split: Animated React Flow Workspace + Gemini Agent Tool Execution Panel */}
      <div className="grid xl:grid-cols-12 gap-5 items-start">
        {/* Interactive Resource-to-Household Graph */}
        <div className="xl:col-span-8 space-y-4">
          <AllocationFlowGraph snapshot={snapshot} simulation={activeSim} />

          {/* Exact Per-Household Breakdown Table */}
          <Card className="overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                Deterministic Household Allocation Breakdown ({activeSim.strategyId})
              </h2>
              <Link
                href="/strategy-lab"
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                Open Side-by-Side Strategy Lab →
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                  <tr>
                    <th className="text-left px-4 py-2.5">Household</th>
                    <th className="text-left px-3 py-2.5">Product</th>
                    <th className="text-right px-3 py-2.5">Demand</th>
                    <th className="text-right px-3 py-2.5">Allocated</th>
                    <th className="text-right px-3 py-2.5">Unmet</th>
                    <th className="text-right px-4 py-2.5">Fulfilment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeSim.allocations.map((row) => (
                    <tr key={row.requestLineId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2 font-mono-data font-bold text-slate-900">
                        {row.householdCode}
                      </td>
                      <td className="px-3 py-2 text-slate-700">
                        {row.productName}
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
                      <td className="px-3 py-2 text-right font-mono-data text-amber-700">
                        {row.unfulfilledQuantity > 0
                          ? `${row.unfulfilledQuantity} ${row.distributionUnit}`
                          : "—"}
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

        {/* Right Panel: Gemini Recommendation & Real Tool Execution Timeline */}
        <div className="xl:col-span-4 space-y-4">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
                <Bot className="w-4 h-4 text-teal-600" />
                Gemini Allocation Recommendation
              </h2>
              {lastRecommendation && (
                <Badge
                  variant={
                    lastRecommendation.mode === "LIVE_GEMINI" ? "emerald" : "amber"
                  }
                >
                  {lastRecommendation.mode === "LIVE_GEMINI"
                    ? "LIVE GEMINI"
                    : "DEMO TOOL RUN"}
                </Badge>
              )}
            </div>

            {!lastRecommendation ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-600 space-y-3 text-center">
                <p>
                  Click <strong>Run Agent Tool Planner</strong> above to inspect
                  inventory, compare strategies via executable tools, audit
                  invariants, and receive a verified recommendation.
                </p>
                <Button size="sm" variant="navy" onClick={handleRunAgent}>
                  <Play className="w-3.5 h-3.5" />
                  Execute Tool-Calling Loop
                </Button>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="p-3 rounded-lg bg-[#0B192C] text-white space-y-1">
                  <div className="text-[10px] font-mono-data uppercase text-teal-300">
                    Model: {lastRecommendation.modelId} ·{" "}
                    {lastRecommendation.totalDurationMs} ms
                  </div>
                  <div className="text-sm font-bold leading-snug">
                    {lastRecommendation.headline}
                  </div>
                </div>

                <p className="text-slate-700 leading-relaxed">
                  {lastRecommendation.rationale}
                </p>

                <div className="space-y-1.5">
                  <div className="font-bold text-slate-800 uppercase text-[10px] tracking-wider">
                    Verified Metrics Cited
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
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
                    <div className="font-bold text-[10px] uppercase">
                      Coordinator Questions
                    </div>
                    {lastRecommendation.unresolvedQuestions.map((q, idx) => (
                      <div key={idx}>• {q}</div>
                    ))}
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    Read-only tools · Human approval mandatory
                  </span>
                </div>
              </div>
            )}
          </Card>

          {/* Real Application Tool Execution Timeline */}
          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
                <Terminal className="w-4 h-4 text-teal-600" />
                Real Tool Execution Timeline
              </h2>
              <span className="text-[11px] font-mono-data text-slate-500">
                {lastRecommendation?.toolEvents.length ?? 0} calls
              </span>
            </div>

            {!lastRecommendation || lastRecommendation.toolEvents.length === 0 ? (
              <p className="text-xs text-slate-500">
                Tool events appear here strictly from real server/engine tool
                invocations — never fabricated logs or private chain-of-thought.
              </p>
            ) : (
              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {lastRecommendation.toolEvents.map((ev, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-data font-bold text-[#0B192C]">
                        R{ev.round} · {ev.toolName}()
                      </span>
                      <div className="flex items-center gap-1.5">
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
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
