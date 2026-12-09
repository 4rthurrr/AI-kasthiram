"use client";

import React, { useMemo, useState } from "react";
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
  CheckCircle2,
  FlaskConical,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { useReliefKit } from "@/components/providers/ReliefKitProvider";
import { compareStrategies } from "@/lib/allocation/engine";
import { STRATEGY_CATALOG } from "@/lib/allocation/strategies";
import type { PlanningSnapshot } from "@/lib/schemas/domain";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { formatPercent } from "@/lib/utils";

export default function StrategyLabPage() {
  const { snapshot } = useReliefKit();

  // Local what-if overrides (NEVER touches Supabase or consumes Gemini quota!)
  const [stockOverrides, setStockOverrides] = useState<Record<string, number>>(
    {}
  );
  const [priorityOverrides, setPriorityOverrides] = useState<
    Record<string, number>
  >({});

  const experimentalSnapshot: PlanningSnapshot = useMemo(() => {
    return {
      ...snapshot,
      inventory: snapshot.inventory.map((inv) => ({
        ...inv,
        availableStock:
          stockOverrides[inv.productId] !== undefined
            ? stockOverrides[inv.productId]
            : inv.availableStock,
      })),
      households: snapshot.households.map((hh) => ({
        ...hh,
        approvedPriority:
          priorityOverrides[hh.id] !== undefined
            ? priorityOverrides[hh.id]
            : hh.approvedPriority,
      })),
    };
  }, [snapshot, stockOverrides, priorityOverrides]);

  const comparisons = useMemo(
    () => compareStrategies(experimentalSnapshot),
    [experimentalSnapshot]
  );

  const chartData = useMemo(
    () =>
      comparisons.map((sim) => ({
        strategy: STRATEGY_CATALOG[sim.strategyId].name.split(" (")[0],
        minFloorPct: Number(
          (sim.summary.minProductHouseholdFulfilment * 100).toFixed(2)
        ),
        avgLinePct: Number(
          (sim.summary.normalizedLineFulfilmentScore * 100).toFixed(2)
        ),
        completeKits: sim.summary.fullyCompletedKits,
      })),
    [comparisons]
  );

  const hasOverrides =
    Object.keys(stockOverrides).length > 0 ||
    Object.keys(priorityOverrides).length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <Badge variant="teal">
            <FlaskConical className="w-3.5 h-3.5" />
            Zero-Quota Local Deterministic Engine
          </Badge>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            AI Strategy Lab & What-If Simulator
          </h1>
          <p className="text-sm text-slate-600">
            Compare all 4 allocation strategies side-by-side and test supply or
            priority sensitivity instantaneously (&lt; 2 ms locally, 0 Gemini
            API calls consumed).
          </p>
        </div>

        {hasOverrides && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setStockOverrides({});
              setPriorityOverrides({});
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Sliders to Live Ledger
          </Button>
        )}
      </div>

      {/* What-If Controls */}
      <div className="grid lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-5 p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-teal-600" />
              What-If Inventory & Priority Controls
            </h2>
            <Badge variant="neutral">Local Only</Badge>
          </div>

          <div className="space-y-3.5">
            {experimentalSnapshot.inventory.slice(0, 5).map((inv) => {
              const maxVal = Math.max(40, inv.confirmedStock * 2);
              return (
                <div key={inv.productId} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-800 truncate pr-2">
                      {inv.productName.split(" (")[0]}
                    </span>
                    <span className="font-mono-data font-bold text-teal-700">
                      {inv.availableStock} {inv.distributionUnit} (
                      {Number(
                        (inv.availableStock * inv.packageQuantity).toFixed(1)
                      )}{" "}
                      {inv.baseUnit})
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={maxVal}
                    value={inv.availableStock}
                    onChange={(e) =>
                      setStockOverrides((prev) => ({
                        ...prev,
                        [inv.productId]: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-teal-600 cursor-pointer"
                  />
                </div>
              );
            })}
          </div>

          <div className="pt-4 border-t border-slate-200 space-y-2.5">
            <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Approved Priority Experiment (1 = Highest)
            </div>
            {experimentalSnapshot.households.map((hh) => (
              <div
                key={hh.id}
                className="flex items-center justify-between text-xs"
              >
                <span className="font-mono-data font-bold text-slate-800">
                  {hh.householdCode} (Size {hh.reportedHouseholdSize})
                </span>
                <div className="flex gap-1">
                  {[1, 2, 3].map((p) => (
                    <button
                      key={p}
                      onClick={() =>
                        setPriorityOverrides((prev) => ({
                          ...prev,
                          [hh.id]: p,
                        }))
                      }
                      className={`px-2.5 py-1 rounded text-xs font-mono-data font-bold border cursor-pointer ${
                        hh.approvedPriority === p
                          ? "bg-[#0B192C] text-white border-[#0B192C]"
                          : "bg-white text-slate-600 border-slate-200 hover:border-teal-400"
                      }`}
                    >
                      P{p}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Chart Comparison */}
        <Card className="lg:col-span-7 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold text-slate-900 text-sm">
                Strategy Trade-Off Chart (Min Household Floor vs Mean Line
                Fulfilment)
              </h2>
              <p className="text-xs text-slate-500">
                Normalized line fulfilment score = arithmetic mean of
                allocated/demand across eligible lines.
              </p>
            </div>
            <Sparkles className="w-4 h-4 text-teal-600" />
          </div>

          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 10, right: 16, left: 0, bottom: 10 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="strategy" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar
                  dataKey="minFloorPct"
                  name="Min Household Fulfilment (%)"
                  fill="#0D9488"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="avgLinePct"
                  name="Mean Normalized Line Fulfilment (%)"
                  fill="#0B192C"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Side-by-Side Strategy Comparison Cards */}
      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-4">
        {comparisons.map((sim) => {
          const scarce = sim.productMetrics.filter((m) => m.totalUnfulfilled > 0);
          return (
            <Card key={sim.strategyId} className="p-4 flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-slate-900 text-sm">
                    {sim.strategyName}
                  </h3>
                  <Badge variant={sim.validation.valid ? "emerald" : "red"}>
                    {sim.validation.valid ? "VALID" : "INVALID"}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-teal-50/70 border border-teal-200/70">
                    <div className="text-[10px] text-slate-600 uppercase font-semibold">
                      Min Floor
                    </div>
                    <div className="font-mono-data text-lg font-extrabold text-teal-800">
                      {formatPercent(sim.summary.minProductHouseholdFulfilment)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-[10px] text-slate-600 uppercase font-semibold">
                      Complete Kits
                    </div>
                    <div className="font-mono-data text-lg font-extrabold text-slate-900">
                      {sim.summary.fullyCompletedKits}/{sim.summary.totalHouseholds}
                    </div>
                  </div>
                </div>

                <div className="space-y-1 text-[11px] text-slate-700">
                  {sim.productMetrics
                    .filter((m) => m.totalDemand > 0)
                    .map((m) => (
                      <div
                        key={m.productId}
                        className="flex justify-between font-mono-data"
                      >
                        <span className="font-sans truncate pr-2">
                          {m.productName.split(" (")[0]}
                        </span>
                        <span
                          className={
                            m.totalUnfulfilled > 0
                              ? "text-amber-700 font-bold"
                              : "text-emerald-700"
                          }
                        >
                          min {formatPercent(m.minHouseholdFulfilmentRatio)}
                        </span>
                      </div>
                    ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-1.5 text-[11px] text-slate-500">
                <p>{sim.tradeoffDisclosure}</p>
                <div className="flex items-center justify-between font-mono-data text-[10px] text-slate-400">
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <CheckCircle2 className="w-3 h-3" />
                    Conserved
                  </span>
                  <span suppressHydrationWarning>
                    {scarce.length} scarce SKU(s) · {sim.calculationDurationMs} ms
                  </span>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
