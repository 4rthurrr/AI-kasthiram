import type {
  AllocationItemResult,
  AllocationSimulationResult,
  PlanningSnapshot,
  StrategyId,
} from "@/lib/schemas/domain";
import { computeAllocationMetrics } from "./metrics";
import {
  checkRequestEligibility,
  EligibleRequestEntry,
  runStrategyAllocation,
  STRATEGY_CATALOG,
} from "./strategies";
import { validateAllocationPlan } from "./validation";

export function simulateAllocation(
  snapshot: PlanningSnapshot,
  strategyId: StrategyId,
  simulationIdOverride?: string
): AllocationSimulationResult {
  const startedAt = performance.now();
  const strategyMeta = STRATEGY_CATALOG[strategyId];
  const productMap = new Map(snapshot.products.map((p) => [p.id, p]));

  // Build deterministic list of all request lines with eligibility checks
  const eligibleEntries: EligibleRequestEntry[] = [];
  const sortedHouseholds = [...snapshot.households].sort(
    (a, b) =>
      a.requestOrder - b.requestOrder ||
      a.householdCode.localeCompare(b.householdCode)
  );

  for (const household of sortedHouseholds) {
    const sortedRequests = [...household.requests].sort((a, b) =>
      a.productId.localeCompare(b.productId)
    );
    for (const request of sortedRequests) {
      const product = productMap.get(request.productId);
      const check = checkRequestEligibility(household, request, product);
      if (check.outstandingDemand <= 0 && !check.blockedReason) continue;
      if (!product) continue;

      eligibleEntries.push({
        household,
        request,
        product,
        outstandingDemand: check.outstandingDemand,
        blockedReason: check.eligible ? null : check.blockedReason,
      });
    }
  }

  // Execute pure deterministic strategy
  const allocMap = runStrategyAllocation(snapshot, strategyId, eligibleEntries);

  // Assemble structured allocation results
  const allocations: AllocationItemResult[] = eligibleEntries.map((entry) => {
    const allocatedQuantity = entry.blockedReason
      ? 0
      : (allocMap.get(entry.request.id) ?? 0);
    const unfulfilledQuantity = Math.max(
      0,
      entry.outstandingDemand - allocatedQuantity
    );
    const fulfilmentRatio =
      entry.outstandingDemand > 0
        ? allocatedQuantity / entry.outstandingDemand
        : 1;

    return {
      householdId: entry.household.id,
      householdCode: entry.household.householdCode,
      requestLineId: entry.request.id,
      productId: entry.product.id,
      productName: entry.product.name,
      distributionUnit: entry.product.distributionUnit,
      packageQuantity: entry.product.packageQuantity,
      baseUnit: entry.product.baseUnit,
      outstandingDemand: entry.outstandingDemand,
      allocatedQuantity,
      unfulfilledQuantity,
      fulfilmentRatio,
      blockedByConstraint: entry.blockedReason,
    };
  });

  const { productMetrics, summary } = computeAllocationMetrics(
    snapshot,
    allocations
  );
  const validation = validateAllocationPlan(snapshot, allocations, productMetrics);
  const calculationDurationMs = Number((performance.now() - startedAt).toFixed(3));

  const simulationId =
    simulationIdOverride ??
    `sim_${strategyId.toLowerCase()}_v${snapshot.inventoryVersion}`;

  return {
    simulationId,
    strategyId,
    strategyName: strategyMeta.name,
    strategyDescription: strategyMeta.description,
    tradeoffDisclosure: strategyMeta.tradeoffDisclosure,
    inventoryVersion: snapshot.inventoryVersion,
    computedAt: new Date().toISOString(),
    calculationDurationMs,
    allocations,
    productMetrics,
    summary,
    validation,
  };
}

export function compareStrategies(
  snapshot: PlanningSnapshot,
  strategyIds: StrategyId[] = [
    "FCFS",
    "BALANCED_PROPORTIONAL",
    "COMPLETE_KIT_FOCUS",
    "COORDINATOR_PRIORITY",
  ]
): AllocationSimulationResult[] {
  return strategyIds.map((id) => simulateAllocation(snapshot, id));
}

export interface ShortageItem {
  productId: string;
  productName: string;
  distributionUnit: string;
  packageQuantity: number;
  baseUnit: string;
  requestedTotal: number;
  alreadyFulfilledTotal: number;
  committedReservedTotal: number;
  outstandingDemand: number;
  availableStock: number;
  netShortage: number;
  remainingSurplus: number;
}

/**
 * Calculates product-level shortage intelligence directly from operational state.
 */
export function calculateShortageReport(
  snapshot: PlanningSnapshot
): ShortageItem[] {
  const productMap = new Map(snapshot.products.map((p) => [p.id, p]));
  const invMap = new Map(snapshot.inventory.map((i) => [i.productId, i]));

  const report: ShortageItem[] = [];

  for (const product of snapshot.products) {
    if (!product.active) continue;
    const inv = invMap.get(product.id);
    const availableStock = inv?.availableStock ?? 0;

    let requestedTotal = 0;
    let alreadyFulfilledTotal = 0;
    let committedReservedTotal = 0;
    let outstandingDemand = 0;

    for (const hh of snapshot.households) {
      for (const req of hh.requests) {
        if (req.productId !== product.id || req.confirmationStatus !== "CONFIRMED") {
          continue;
        }
        const check = checkRequestEligibility(hh, req, productMap.get(req.productId));
        requestedTotal += req.requestedQuantity;
        alreadyFulfilledTotal += req.fulfilledQuantity;
        committedReservedTotal += req.reservedQuantity;
        if (check.eligible) {
          outstandingDemand += check.outstandingDemand;
        }
      }
    }

    const netShortage = Math.max(0, outstandingDemand - availableStock);
    const remainingSurplus = Math.max(0, availableStock - outstandingDemand);

    report.push({
      productId: product.id,
      productName: product.name,
      distributionUnit: product.distributionUnit,
      packageQuantity: product.packageQuantity,
      baseUnit: product.baseUnit,
      requestedTotal,
      alreadyFulfilledTotal,
      committedReservedTotal,
      outstandingDemand,
      availableStock,
      netShortage,
      remainingSurplus,
    });
  }

  return report.sort((a, b) => b.netShortage - a.netShortage || a.productName.localeCompare(b.productName));
}
