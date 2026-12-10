"use client";

import React, { useMemo } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  MarkerType,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import type {
  AllocationSimulationResult,
  PlanningSnapshot,
} from "@/lib/schemas/domain";
import { formatNumber, formatPercent } from "@/lib/utils";

interface ProductNodeData extends Record<string, unknown> {
  label: string;
  available: number;
  allocated: number;
  demand: number;
  unit: string;
  packageQty: number;
  baseUnit: string;
  scarce: boolean;
  requiresCooking: boolean;
  compatibilityTag: string | null;
}

interface HouseholdNodeData extends Record<string, unknown> {
  code: string;
  size: number;
  priority: number;
  constraints: string[];
  minFulfilment: number;
  isComplete: boolean;
  itemsAllocated: number;
  itemsRequested: number;
}

function ProductNode({ data }: NodeProps<Node<ProductNodeData>>) {
  const ratio = data.demand > 0 ? data.allocated / data.demand : 1;
  return (
    <div
      className={`w-[260px] rounded-xl border-2 bg-white shadow-sm px-3.5 py-2.5 transition-all ${
        data.scarce
          ? "border-amber-400 ring-2 ring-amber-400/20"
          : "border-slate-200 hover:border-teal-400"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="text-xs font-bold text-slate-900 leading-snug">
          {data.label}
        </div>
        {data.scarce ? (
          <span className="shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
            SCARCE
          </span>
        ) : (
          <span className="shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
            OK
          </span>
        )}
      </div>

      <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono-data text-slate-600">
        <span>
          Avail: <strong className="text-slate-900">{data.available}</strong> ×{" "}
          {data.unit}
        </span>
        {!(data.packageQty === 1 && data.baseUnit.toLowerCase() === data.unit.toLowerCase()) && (
          <span>
            ({formatNumber(data.available * data.packageQty)} {data.baseUnit})
          </span>
        )}
      </div>

      <div className="mt-1.5 w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full ${
            data.scarce ? "bg-amber-500" : "bg-teal-600"
          }`}
          style={{ width: `${Math.min(100, ratio * 100)}%` }}
        />
      </div>

      <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
        <span>
          Alloc {data.allocated} / Demand {data.demand}
        </span>
        {data.requiresCooking && (
          <span className="text-slate-500 font-semibold">Needs Cooking</span>
        )}
        {data.compatibilityTag && (
          <span className="text-teal-700 font-semibold">
            {data.compatibilityTag}
          </span>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!w-3 !h-3 !bg-teal-600 !border-2 !border-white"
      />
    </div>
  );
}

function HouseholdNode({ data }: NodeProps<Node<HouseholdNodeData>>) {
  return (
    <div
      className={`w-[272px] rounded-xl border-2 bg-[#0B192C] text-white shadow-md px-3.5 py-2.5 ${
        data.isComplete ? "border-emerald-400" : "border-teal-500/80"
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!w-3 !h-3 !bg-teal-400 !border-2 !border-[#0B192C]"
      />
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono-data text-sm font-bold text-teal-300">
            {data.code}
          </span>
          <span className="text-[11px] text-slate-300">
            Size {data.size} · P{data.priority}
          </span>
        </div>
        <span
          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
            data.isComplete
              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
              : "bg-amber-500/20 text-amber-300 border border-amber-400/40"
          }`}
        >
          {data.isComplete
            ? "100% KIT"
            : `MIN ${formatPercent(data.minFulfilment)}`}
        </span>
      </div>

      {data.constraints.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {data.constraints.map((c, idx) => (
            <span
              key={idx}
              className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/30 leading-snug"
            >
              {c}
            </span>
          ))}
        </div>
      )}

      <div className="mt-2 w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full ${
            data.isComplete ? "bg-emerald-400" : "bg-teal-400"
          }`}
          style={{ width: `${Math.min(100, data.minFulfilment * 100)}%` }}
        />
      </div>
      <div className="mt-1 text-[10px] text-slate-400 flex justify-between font-mono-data">
        <span>Active lines: {data.itemsAllocated}/{data.itemsRequested}</span>
        <span>Min line: {formatPercent(data.minFulfilment)}</span>
      </div>
    </div>
  );
}

const nodeTypes = {
  productNode: ProductNode,
  householdNode: HouseholdNode,
};

export function AllocationFlowGraph({
  snapshot,
  simulation,
}: {
  snapshot: PlanningSnapshot;
  simulation: AllocationSimulationResult;
}) {
  const { nodes, edges } = useMemo(() => {
    const activeProducts = snapshot.inventory.filter((inv) => {
      const m = simulation.productMetrics.find((pm) => pm.productId === inv.productId);
      return inv.availableStock > 0 || (m && m.totalDemand > 0);
    });

    const prodNodes: Node<ProductNodeData>[] = activeProducts.map((inv, idx) => {
      const m = simulation.productMetrics.find((pm) => pm.productId === inv.productId);
      return {
        id: `prod-${inv.productId}`,
        type: "productNode",
        position: { x: 16, y: 12 + idx * 108 },
        data: {
          label: inv.productName,
          available: inv.availableStock,
          allocated: m?.totalAllocated ?? 0,
          demand: m?.totalDemand ?? 0,
          unit: inv.distributionUnit,
          packageQty: inv.packageQuantity,
          baseUnit: inv.baseUnit,
          scarce: (m?.totalUnfulfilled ?? 0) > 0,
          requiresCooking: inv.requiresCooking,
          compatibilityTag: inv.compatibilityTag,
        },
      };
    });

    const hhNodes: Node<HouseholdNodeData>[] = snapshot.households.map((hh, idx) => {
      const lines = simulation.allocations.filter(
        (a) => a.householdId === hh.id && !a.blockedByConstraint && a.outstandingDemand > 0
      );
      const minF =
        lines.length > 0 ? Math.min(...lines.map((l) => l.fulfilmentRatio)) : 1;
      const isComplete =
        lines.length > 0 && lines.every((l) => l.allocatedQuantity >= l.outstandingDemand);

      return {
        id: `hh-${hh.id}`,
        type: "householdNode",
        position: { x: 600, y: 36 + idx * 172 },
        data: {
          code: hh.householdCode,
          size: hh.reportedHouseholdSize,
          priority: hh.approvedPriority,
          constraints: hh.constraints.filter((c) => c.approved).map((c) => c.label),
          minFulfilment: minF,
          isComplete,
          itemsAllocated: lines.filter((l) => l.allocatedQuantity > 0).length,
          itemsRequested: lines.length,
        },
      };
    });

    const flowEdges: Edge[] = simulation.allocations
      .filter((a) => a.allocatedQuantity > 0 && !a.blockedByConstraint)
      .map((a) => {
        const isPartial = a.allocatedQuantity < a.outstandingDemand;
        const baseVal = formatNumber(a.allocatedQuantity * a.packageQuantity);
        const shortUnit =
          a.baseUnit === "packet"
            ? "pkt"
            : a.baseUnit === "piece"
              ? "pcs"
              : a.baseUnit;
        const label =
          a.packageQuantity === 1 && a.baseUnit === a.distributionUnit
            ? `${a.allocatedQuantity} ${shortUnit}`
            : `${baseVal} ${shortUnit}`;

        return {
          id: `edge-${a.requestLineId}`,
          source: `prod-${a.productId}`,
          target: `hh-${a.householdId}`,
          animated: true,
          label,
          labelStyle: {
            fill: isPartial ? "#92400E" : "#0F766E",
            fontWeight: 700,
            fontSize: 11,
            fontFamily: "ui-monospace, SFMono-Regular, monospace",
          },
          labelBgStyle: {
            fill: isPartial ? "#FEF3C7" : "#F0FDFA",
            stroke: isPartial ? "#F59E0B" : "#5EEAD4",
            strokeWidth: 1,
          },
          labelBgPadding: [6, 3] as [number, number],
          labelBgBorderRadius: 6,
          style: {
            stroke: isPartial ? "#D97706" : "#0D9488",
            strokeWidth: Math.min(4.5, 1.5 + a.allocatedQuantity * 0.22),
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: isPartial ? "#D97706" : "#0D9488",
            width: 16,
            height: 16,
          },
        };
      });

    return {
      nodes: [...prodNodes, ...hhNodes],
      edges: flowEdges,
    };
  }, [snapshot, simulation]);

  return (
    <div className="w-full max-w-full h-[460px] sm:h-[580px] rounded-xl border border-slate-200 bg-slate-50 overflow-hidden relative">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.12 }}
        nodesDraggable={false}
        nodesConnectable={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#cbd5e1" gap={18} />
        <Controls showInteractive={false} />
      </ReactFlow>

      {/* Legend Overlay */}
      <div className="absolute bottom-3 left-12 right-3 sm:right-auto z-10 flex flex-wrap items-center gap-2 sm:gap-3 bg-white/95 backdrop-blur px-2.5 py-1.5 rounded-lg border border-slate-200 text-[10px] sm:text-[11px] shadow-xs">
        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
          <span className="w-3 h-0.5 bg-teal-600 inline-block" />
          100% Fulfilled
        </span>
        <span className="inline-flex items-center gap-1.5 font-medium text-amber-800">
          <span className="w-3 h-0.5 bg-amber-500 inline-block" />
          Scarce Split
        </span>
        <span className="hidden sm:inline text-slate-400">
          Edges derived 100% from deterministic simulation
        </span>
      </div>
    </div>
  );
}
