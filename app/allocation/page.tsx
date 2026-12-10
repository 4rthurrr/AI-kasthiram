"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "motion/react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Bot,
  CheckCircle2,
  Code2,
  Droplets,
  Loader2,
  Lock,
  PackageCheck,
  Play,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useReliefKit } from "@/components/providers/ReliefKitProvider";
import { compareStrategies, simulateAllocation } from "@/lib/allocation/engine";
import { STRATEGY_CATALOG } from "@/lib/allocation/strategies";
import {
  runDemoAllocationPlanner,
  type AgentStreamEvent,
} from "@/lib/ai/allocation-agent";
import { PRODUCT_IDS } from "@/lib/demo/fixtures";
import type { StrategyId } from "@/lib/schemas/domain";
import { AllocationFlowGraph } from "@/components/allocation/AllocationFlowGraph";
import { GeminiSpark } from "@/components/brand/GeminiSpark";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { formatBaseQuantity, formatPercent } from "@/lib/utils";

type CanvasTab = "graph" | "compare" | "table";

interface LiveFeedItem {
  id: string;
  round: number;
  toolName: string;
  title: string;
  phase: "INSPECT" | "SIMULATE" | "AUDIT";
  status: "RUNNING" | "SUCCESS" | "REJECTED" | "ERROR";
  durationMs?: number;
  summary?: string;
  findings: string[];
  args: Record<string, unknown>;
}

const STRATEGIES: StrategyId[] = [
  "BALANCED_PROPORTIONAL",
  "FCFS",
  "COMPLETE_KIT_FOCUS",
  "COORDINATOR_PRIORITY",
];

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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
  const [activeTab, setActiveTab] = useState<CanvasTab>("graph");
  const [runningAgent, setRunningAgent] = useState(false);
  const [activePhase, setActivePhase] = useState<
    "IDLE" | "INSPECT" | "SIMULATE" | "AUDIT" | "DECIDE" | "DONE"
  >("IDLE");
  const [liveStatusLine, setLiveStatusLine] = useState<string>("");
  const [feedItems, setFeedItems] = useState<LiveFeedItem[]>([]);
  const [showRawTools, setShowRawTools] = useState(false);

  const [approving, setApproving] = useState(false);
  const [addingWater, setAddingWater] = useState(false);
  const [banner, setBanner] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  const allComparisons = useMemo(() => compareStrategies(snapshot), [snapshot]);
  const activeSim = useMemo(
    () => simulateAllocation(snapshot, selectedStrategy),
    [snapshot, selectedStrategy]
  );
  const fcfsSim = useMemo(
    () => allComparisons.find((s) => s.strategyId === "FCFS")!,
    [allComparisons]
  );
  const balancedSim = useMemo(
    () => allComparisons.find((s) => s.strategyId === "BALANCED_PROPORTIONAL")!,
    [allComparisons]
  );

  const fcfsWater = fcfsSim.productMetrics.find(
    (m) => m.productId === PRODUCT_IDS.WATER
  );
  const balancedWater = balancedSim.productMetrics.find(
    (m) => m.productId === PRODUCT_IDS.WATER
  );

  const activeConstraintGuards = useMemo(
    () =>
      snapshot.households.flatMap((hh) =>
        hh.constraints
          .filter((c) => c.approved)
          .map((c) => ({
            code: hh.householdCode,
            label: c.label,
            type: c.constraintType,
          }))
      ),
    [snapshot]
  );

  async function handleRunAgent() {
    setRunningAgent(true);
    setBanner(null);
    setFeedItems([]);
    setLastRecommendation(null);
    setActivePhase("INSPECT");
    setLiveStatusLine(
      mode === "LIVE"
        ? "Connecting to live Google Gemini agent stream..."
        : "Starting real deterministic tool loop..."
    );

    try {
      if (mode === "LIVE") {
        const res = await fetch("/api/ai/allocation", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "text/event-stream",
          },
          body: JSON.stringify({ stream: true }),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          setBanner({
            type: "error",
            text: `${errData.error ?? "Live Gemini agent failed."} You can retry or switch to Demo Sandbox.`,
          });
          setActivePhase("IDLE");
          return;
        }

        const reader = res.body?.getReader();
        if (!reader) {
          throw new Error("Streaming reader unavailable");
        }

        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const chunks = buffer.split("\n\n");
          buffer = chunks.pop() ?? "";

          for (const chunk of chunks) {
            const line = chunk
              .split("\n")
              .find((l) => l.startsWith("data: "));
            if (!line) continue;
            const ev = JSON.parse(line.slice(6)) as AgentStreamEvent;

            if (ev.type === "phase") {
              setActivePhase(ev.phase);
              setLiveStatusLine(ev.message);
            } else if (ev.type === "tool_start") {
              setActivePhase(ev.phase);
              setLiveStatusLine(`Agent calling ${ev.toolName}()...`);
              setFeedItems((prev) => [
                ...prev,
                {
                  id: `${ev.round}-${ev.toolName}-${prev.length}`,
                  round: ev.round,
                  toolName: ev.toolName,
                  title: ev.title,
                  phase: ev.phase,
                  status: "RUNNING",
                  findings: [],
                  args: ev.args,
                },
              ]);
            } else if (ev.type === "tool_result") {
              setFeedItems((prev) => {
                const idx = [...prev]
                  .reverse()
                  .findIndex(
                    (it) =>
                      it.toolName === ev.event.toolName && it.status === "RUNNING"
                  );
                const realIdx = idx >= 0 ? prev.length - 1 - idx : -1;
                const completed: LiveFeedItem = {
                  id: `${ev.event.round}-${ev.event.toolName}-${Date.now()}`,
                  round: ev.event.round,
                  toolName: ev.event.toolName,
                  title: ev.title,
                  phase: ev.phase,
                  status: ev.event.status,
                  durationMs: ev.event.durationMs,
                  summary: ev.event.resultSummary,
                  findings: ev.findings,
                  args: ev.event.args,
                };
                if (realIdx >= 0) {
                  const copy = [...prev];
                  copy[realIdx] = completed;
                  return copy;
                }
                return [...prev, completed];
              });
            } else if (ev.type === "complete") {
              setLastRecommendation(ev.recommendation);
              setSelectedStrategy(ev.recommendation.recommendedStrategyId);
              setActivePhase("DONE");
              setLiveStatusLine(
                `Completed in ${ev.recommendation.totalDurationMs} ms via ${ev.recommendation.modelId}`
              );
            } else if (ev.type === "error") {
              setBanner({
                type: "error",
                text: `${ev.message} You can retry or switch to Demo Sandbox.`,
              });
              setActivePhase("IDLE");
            }
          }
        }
        return;
      }

      // Public Demo Mode: executes the REAL AllocationToolExecutor tools and plays each real step progressively
      const { recommendation, detailedSteps } = runDemoAllocationPlanner(snapshot);

      for (const step of detailedSteps) {
        setActivePhase(step.phase);
        setLiveStatusLine(`Running ${step.title.toLowerCase()}...`);
        const tempId = `demo-${step.event.round}-${step.event.toolName}-${Math.random()}`;
        setFeedItems((prev) => [
          ...prev,
          {
            id: tempId,
            round: step.event.round,
            toolName: step.event.toolName,
            title: step.title,
            phase: step.phase,
            status: "RUNNING",
            findings: [],
            args: step.event.args,
          },
        ]);
        await sleep(220);
        setFeedItems((prev) =>
          prev.map((it) =>
            it.id === tempId
              ? {
                  ...it,
                  status: step.event.status,
                  durationMs: step.event.durationMs,
                  summary: step.event.resultSummary,
                  findings: step.findings,
                }
              : it
          )
        );
        // Morph graph live when the agent compares strategies!
        if (step.event.toolName === "compare_allocation_strategies") {
          setSelectedStrategy("FCFS");
          await sleep(260);
          setSelectedStrategy(recommendation.recommendedStrategyId);
        }
      }

      setActivePhase("DECIDE");
      setLiveStatusLine("Finalizing verified recommendation for coordinator...");
      await sleep(180);

      setLastRecommendation(recommendation);
      setSelectedStrategy(recommendation.recommendedStrategyId);
      setActivePhase("DONE");
      setLiveStatusLine(
        `Verified ${detailedSteps.length} real planning tools (Demo Sandbox · 0 Gemini quota)`
      );
    } catch {
      setBanner({
        type: "error",
        text: "Unexpected error running the agent stream.",
      });
      setActivePhase("IDLE");
    } finally {
      setRunningAgent(false);
    }
  }

  async function handleApprovePlan() {
    setApproving(true);
    setBanner(null);
    try {
      const res = await approveAllocationPlan(
        selectedStrategy,
        lastRecommendation
      );
      setBanner({
        type: res.ok ? "success" : "error",
        text: res.message,
      });
    } finally {
      setApproving(false);
    }
  }

  async function handleAdaptiveWaterArrival() {
    setAddingWater(true);
    setBanner(null);
    try {
      const waterProduct = snapshot.products.find(
        (p) => p.sku === "WATER-500ML" || p.category === "DRINKING_WATER"
      );
      if (!waterProduct) return;
      const res = await confirmDonationBatch({
        submissionId: `ADAPTIVE-WATER-${Date.now()}`,
        sourceType: "MANUAL",
        notes: "Adaptive resupply: +8 sealed 500 ml water bottles (+4 L)",
        items: [
          {
            productId: waterProduct.id,
            detectedQuantity: 8,
            confirmedQuantity: 8,
            conditionStatus: "GOOD",
            sourceEvidence: "Newly arrived donor carton: 8 × 500 ml water",
            rejected: false,
          },
        ],
      });
      setBanner({
        type: res.ok ? "success" : "error",
        text: res.ok
          ? "+8 × 500 ml water bottles (+4 L) added! Watch the water shortage vanish and every household reach 100%."
          : res.message,
      });
    } finally {
      setAddingWater(false);
    }
  }

  const canApproveInLive = mode === "DEMO" || user?.role === "coordinator";
  const phaseOrder = ["INSPECT", "SIMULATE", "AUDIT", "DECIDE", "DONE"] as const;
  const phaseIdx =
    activePhase === "IDLE" ? -1 : phaseOrder.indexOf(activePhase);

  return (
    <div className="space-y-4 overflow-x-hidden">
      {/* Clean, Uncluttered Top Command Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <GeminiSpark size={20} />
            Agentic Allocation Studio
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            Watch the AI agent inspect stock, enforce family safety rules,
            compare strategies live, and explain its recommendation before you
            approve.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleAdaptiveWaterArrival}
            disabled={addingWater}
          >
            <Droplets className="w-4 h-4 text-teal-600" />
            {addingWater ? "Adding..." : "+8 Water (+4 L)"}
          </Button>
          <Button
            variant="navy"
            size="md"
            onClick={handleRunAgent}
            disabled={runningAgent}
            className="gemini-border-glow"
          >
            {runningAgent ? (
              <Loader2 className="w-4 h-4 animate-spin text-teal-300" />
            ) : (
              <Sparkles className="w-4 h-4 text-teal-300" />
            )}
            {runningAgent
              ? "Agent Working..."
              : mode === "LIVE"
                ? "Run Live Gemini Agent"
                : "Watch Agent Reason & Plan"}
          </Button>
        </div>
      </div>

      {/* Compact Live 4-Stage Progress Bar */}
      <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="grid grid-cols-4 gap-2 flex-1">
          {[
            { key: "INSPECT", num: "1", label: "Inspect Stock & Rules" },
            { key: "SIMULATE", num: "2", label: "Simulate Strategies" },
            { key: "AUDIT", num: "3", label: "Audit Invariants" },
            { key: "DECIDE", num: "4", label: "Explain & Approve" },
          ].map((st, idx) => {
            const isComplete = phaseIdx > idx || activePhase === "DONE";
            const isCurrent = phaseIdx === idx && runningAgent;
            return (
              <div
                key={st.key}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-all ${
                  isComplete
                    ? "bg-teal-50 border-teal-300 text-teal-900 font-semibold"
                    : isCurrent
                      ? "bg-[#071324] border-teal-400 text-white font-semibold"
                      : "bg-slate-50 border-slate-200/80 text-slate-500"
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full text-[10px] font-mono-data font-bold flex items-center justify-center shrink-0 ${
                    isComplete
                      ? "bg-teal-600 text-white"
                      : isCurrent
                        ? "bg-teal-400 text-[#071324] animate-pulse"
                        : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {isComplete ? "✓" : st.num}
                </span>
                <span className="truncate">{st.label}</span>
              </div>
            );
          })}
        </div>

        {fcfsWater && balancedWater && (
          <div className="flex items-center gap-2 text-xs font-mono-data shrink-0 pl-0 sm:pl-3 sm:border-l border-slate-200">
            <span className="text-slate-500 font-sans">Fairness Lift:</span>
            <span className="font-bold text-amber-700">
              {formatPercent(fcfsWater.minHouseholdFulfilmentRatio)}
            </span>
            <span className="text-slate-400">→</span>
            <span className="font-extrabold text-teal-700">
              {formatPercent(balancedWater.minHouseholdFulfilmentRatio)}
            </span>
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
            banner.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : banner.type === "error"
                ? "bg-rose-50 border-rose-200 text-rose-900"
                : "bg-teal-50 border-teal-200 text-teal-900"
          }`}
        >
          <span className="font-medium">{banner.text}</span>
          <div className="flex items-center gap-2">
            {banner.type === "error" && mode === "LIVE" && (
              <Button size="sm" variant="outline" onClick={() => setMode("DEMO")}>
                Use Demo Sandbox
              </Button>
            )}
            {banner.type === "success" && (
              <Link href="/packing">
                <Button size="sm" variant="outline">
                  <PackageCheck className="w-3.5 h-3.5" />
                  Open Packing Station
                </Button>
              </Link>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          CLEAN 2-ZONE AI STUDIO: Left Tabbed Canvas | Right Live Agent Stream
         ===================================================================== */}
      <div className="grid xl:grid-cols-12 gap-5 items-start">
        {/* LEFT ZONE (60%): Tabbed Interactive Canvas */}
        <div className="xl:col-span-7 space-y-3 min-w-0">
          {/* Canvas Toolbar: Tabs + Instant Before/After Morph Switch */}
          <div className="bg-white rounded-xl border border-slate-200 p-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: "graph", label: "Live Supply Graph" },
                  { id: "compare", label: "Strategy Trade-Offs" },
                  { id: "table", label: "Kit Breakdown" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    activeTab === tab.id
                      ? "bg-[#071324] text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Instant Morph Toggle between Unbalanced FCFS and AI Balanced */}
            <button
              type="button"
              onClick={() =>
                setSelectedStrategy((s) =>
                  s === "BALANCED_PROPORTIONAL" ? "FCFS" : "BALANCED_PROPORTIONAL"
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 transition-colors cursor-pointer"
              title="Toggle graph between FCFS baseline and Balanced Proportional"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              {selectedStrategy === "BALANCED_PROPORTIONAL"
                ? "Showing: AI Balanced (Click for FCFS)"
                : `Showing: ${selectedStrategy} (Click for AI Balanced)`}
            </button>
          </div>

          {/* TAB 1: Live Supply-to-Household Graph + Active Constraint Guards */}
          {activeTab === "graph" && (
            <div className="space-y-3">
              <AllocationFlowGraph snapshot={snapshot} simulation={activeSim} />

              {/* Explicit Active AI Constraint Guards */}
              <div className="bg-white rounded-xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-700 inline-flex items-center gap-1">
                    <ShieldCheck className="w-4 h-4 text-teal-600" />
                    Active Safety Guards:
                  </span>
                  {activeConstraintGuards.map((g, i) => (
                    <Badge key={i} variant="amber" className="text-[11px]">
                      {g.code}: {g.label}
                    </Badge>
                  ))}
                  {activeConstraintGuards.length === 0 && (
                    <span className="text-slate-500">
                      All standard rules active
                    </span>
                  )}
                </div>
                <span className="font-mono-data text-[11px] text-emerald-700 font-semibold">
                  {activeSim.validation.valid
                    ? "0 violations · 100% conserved"
                    : "Validation error"}
                </span>
              </div>
            </div>
          )}

          {/* TAB 2: Side-by-Side Strategy Comparison */}
          {activeTab === "compare" && (
            <div className="grid sm:grid-cols-2 gap-3">
              {STRATEGIES.map((sid) => {
                const sim = allComparisons.find((s) => s.strategyId === sid)!;
                const isSelected = selectedStrategy === sid;
                const isAiPick =
                  lastRecommendation?.recommendedStrategyId === sid;
                return (
                  <Card
                    key={sid}
                    onClick={() => setSelectedStrategy(sid)}
                    className={`p-4 space-y-3 cursor-pointer transition-all ${
                      isSelected
                        ? "border-teal-500 ring-2 ring-teal-500/20"
                        : "hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-sm text-slate-900">
                          {STRATEGY_CATALOG[sid].name.split(" (")[0]}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {sid}
                        </div>
                      </div>
                      {isAiPick ? (
                        <Badge variant="teal">AI Pick</Badge>
                      ) : isSelected ? (
                        <Badge variant="navy">Selected</Badge>
                      ) : null}
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="p-2.5 rounded-lg bg-slate-50">
                        <div className="text-[10px] uppercase text-slate-500 font-semibold">
                          Lowest Family
                        </div>
                        <div className="font-mono-data text-lg font-extrabold text-teal-700">
                          {formatPercent(
                            sim.summary.minProductHouseholdFulfilment
                          )}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50">
                        <div className="text-[10px] uppercase text-slate-500 font-semibold">
                          Full Kits
                        </div>
                        <div className="font-mono-data text-lg font-extrabold text-slate-900">
                          {sim.summary.fullyCompletedKits}/
                          {sim.summary.totalHouseholds}
                        </div>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      {sim.tradeoffDisclosure}
                    </p>
                  </Card>
                );
              })}
            </div>
          )}

          {/* TAB 3: Clean Household Kit Breakdown Table */}
          {activeTab === "table" && (
            <Card className="overflow-hidden">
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
                        <td className="px-4 py-2.5 font-mono-data font-bold text-slate-900">
                          {row.householdCode}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">
                          {row.productName.split(" (")[0]}
                          {row.blockedByConstraint && (
                            <div className="text-[10px] text-rose-600 font-semibold">
                              {row.blockedByConstraint}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-data text-slate-600">
                          {formatBaseQuantity(
                            row.outstandingDemand,
                            row.packageQuantity,
                            row.baseUnit,
                            row.distributionUnit
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-data font-bold text-teal-700">
                          {formatBaseQuantity(
                            row.allocatedQuantity,
                            row.packageQuantity,
                            row.baseUnit,
                            row.distributionUnit
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-data font-bold">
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
          )}
        </div>

        {/* RIGHT ZONE (40%): LIVE AGENT ACTIVITY STREAM & DECISION TRACE */}
        <div className="xl:col-span-5 space-y-4 min-w-0">
          <Card className="overflow-hidden border-slate-200/90 shadow-sm">
            {/* Dark Live Agent Header */}
            <div className="bg-[#071324] text-white px-4 py-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    runningAgent
                      ? "bg-teal-400 animate-ping"
                      : lastRecommendation
                        ? "bg-emerald-400"
                        : "bg-slate-500"
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold flex items-center gap-1.5">
                    <Bot className="w-3.5 h-3.5 text-teal-300" />
                    Live Agent Execution &amp; Findings
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {liveStatusLine ||
                      "Ready to inspect stock, compare fairness & audit rules"}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowRawTools((v) => !v)}
                className="text-[10px] font-semibold px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Code2 className="w-3 h-3" />
                {showRawTools ? "Plain" : "Raw API"}
              </button>
            </div>

            {/* Live Stream Body */}
            <div className="p-4 space-y-3 max-h-[380px] overflow-y-auto bg-slate-50/50">
              {feedItems.length === 0 ? (
                <div className="py-10 px-4 text-center space-y-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#071324] mx-auto flex items-center justify-center shadow-sm">
                    <GeminiSpark size={22} />
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-slate-900">
                      See How the AI Agent Reasons Step-by-Step
                    </div>
                    <p className="text-xs text-slate-600 max-w-xs mx-auto leading-relaxed">
                      Every step is a real read-only tool call: inspecting live
                      stock, checking family cooking/infant constraints, testing
                      strategies, and proving zero errors.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="navy"
                    onClick={handleRunAgent}
                    disabled={runningAgent}
                  >
                    <Play className="w-3.5 h-3.5 text-teal-300" />
                    Start Live Agent Stream
                  </Button>
                </div>
              ) : (
                <AnimatePresence initial={false}>
                  {feedItems.map((item, index) => (
                    <motion.div
                      key={item.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
                      className={`p-3 rounded-xl border text-xs space-y-1.5 bg-white ${
                        item.status === "RUNNING"
                          ? "border-teal-400 ring-2 ring-teal-400/20"
                          : "border-slate-200"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {item.status === "RUNNING" ? (
                            <Loader2 className="w-3.5 h-3.5 text-teal-600 animate-spin shrink-0" />
                          ) : item.status === "SUCCESS" ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                          )}
                          <span className="font-bold text-slate-900 truncate">
                            {showRawTools
                              ? `R${item.round} · ${item.toolName}()`
                              : `${index + 1}. ${item.title}`}
                          </span>
                        </div>
                        {item.durationMs !== undefined && (
                          <span className="font-mono-data text-[10px] text-slate-400 shrink-0">
                            {item.durationMs}ms
                          </span>
                        )}
                      </div>

                      {/* Concrete Real Findings Discovered by the Agent */}
                      {item.findings.length > 0 && (
                        <ul className="pl-5 space-y-0.5 text-[11px] text-slate-600 list-disc">
                          {item.findings.map((f, fIdx) => (
                            <li key={fIdx}>{f}</li>
                          ))}
                        </ul>
                      )}

                      {showRawTools && (
                        <div className="font-mono-data text-[10px] text-slate-500 bg-slate-50 px-2 py-1 rounded border border-slate-200 overflow-x-auto">
                          args: {JSON.stringify(item.args)}
                        </div>
                      )}
                    </motion.div>
                  ))}
                </AnimatePresence>
              )}
            </div>

            {/* Final Agent Decision & Human Approval Footer */}
            <div className="p-4 border-t border-slate-200 bg-white space-y-3">
              {lastRecommendation ? (
                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
                      Agent Decision &amp; Trade-Off
                    </span>
                    <Badge
                      variant={
                        lastRecommendation.mode === "LIVE_GEMINI"
                          ? "emerald"
                          : "amber"
                      }
                    >
                      {lastRecommendation.mode === "LIVE_GEMINI"
                        ? lastRecommendation.modelId
                        : "Demo Tool Loop"}
                    </Badge>
                  </div>
                  <div className="font-bold text-sm text-slate-900 leading-snug">
                    {lastRecommendation.headline}
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    {lastRecommendation.rationale}
                  </p>
                  {lastRecommendation.unresolvedQuestions.length > 0 && (
                    <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
                      <strong>Needs Human Decision:</strong>{" "}
                      {lastRecommendation.unresolvedQuestions[0]}
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-xs text-slate-500 flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>
                    Agent has read-only tools — stock is only reserved when a
                    human Coordinator approves below.
                  </span>
                </div>
              )}

              <Button
                variant="primary"
                size="lg"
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
                  ? "Locking Stock & Creating Kits..."
                  : `Approve ${STRATEGY_CATALOG[selectedStrategy].name.split(" (")[0]} & Reserve Kits`}
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
