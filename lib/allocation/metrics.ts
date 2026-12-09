import type {
  AllocationItemResult,
  AllocationSimulationResult,
  PlanningSnapshot,
  ProductAllocationMetric,
} from "@/lib/schemas/domain";

/**
 * Computes strictly unit-separated product metrics and explicitly defined normalized household metrics.
 * Never sums incompatible physical units (e.g., litres + kilograms + soap bars).
 */
export function computeAllocationMetrics(
  snapshot: PlanningSnapshot,
  allocations: AllocationItemResult[]
): {
  productMetrics: ProductAllocationMetric[];
  summary: AllocationSimulationResult["summary"];
} {
  const productMetrics: ProductAllocationMetric[] = [];

  for (const inv of snapshot.inventory) {
    const eligibleLines = allocations.filter(
      (a) =>
        a.productId === inv.productId &&
        !a.blockedByConstraint &&
        a.outstandingDemand > 0
    );

    const totalDemand = eligibleLines.reduce((s, a) => s + a.outstandingDemand, 0);
    const totalAllocated = eligibleLines.reduce((s, a) => s + a.allocatedQuantity, 0);
    const totalUnfulfilled = Math.max(0, totalDemand - totalAllocated);
    const remainingStock = Math.max(0, inv.availableStock - totalAllocated);

    const productFulfilmentRatio =
      totalDemand > 0 ? totalAllocated / totalDemand : 1;

    const minHouseholdFulfilmentRatio =
      eligibleLines.length > 0
        ? Math.min(...eligibleLines.map((l) => l.fulfilmentRatio))
        : 1;

    const householdsFullyFulfilled = eligibleLines.filter(
      (l) => l.allocatedQuantity >= l.outstandingDemand
    ).length;

    const householdsUnfulfilled = eligibleLines.filter(
      (l) => l.allocatedQuantity === 0 && l.outstandingDemand > 0
    ).length;

    productMetrics.push({
      productId: inv.productId,
      productName: inv.productName,
      distributionUnit: inv.distributionUnit,
      packageQuantity: inv.packageQuantity,
      baseUnit: inv.baseUnit,
      availableInventory: inv.availableStock,
      totalDemand,
      totalAllocated,
      totalUnfulfilled,
      remainingStock,
      productFulfilmentRatio,
      minHouseholdFulfilmentRatio,
      householdsDemanding: eligibleLines.length,
      householdsFullyFulfilled,
      householdsUnfulfilled,
    });
  }

  // Per-household completion metrics
  const demandingHouseholds = snapshot.households.filter((h) =>
    allocations.some(
      (a) =>
        a.householdId === h.id && !a.blockedByConstraint && a.outstandingDemand > 0
    )
  );

  let fullyCompletedKits = 0;
  let partiallyFulfilledHouseholds = 0;
  let unfulfilledHouseholds = 0;

  for (const hh of demandingHouseholds) {
    const hhLines = allocations.filter(
      (a) =>
        a.householdId === hh.id && !a.blockedByConstraint && a.outstandingDemand > 0
    );
    const allComplete = hhLines.every(
      (l) => l.allocatedQuantity >= l.outstandingDemand
    );
    const anyAllocated = hhLines.some((l) => l.allocatedQuantity > 0);

    if (allComplete && hhLines.length > 0) {
      fullyCompletedKits += 1;
    } else if (anyAllocated) {
      partiallyFulfilledHouseholds += 1;
    } else {
      unfulfilledHouseholds += 1;
    }
  }

  const eligibleDemandingLines = allocations.filter(
    (a) => !a.blockedByConstraint && a.outstandingDemand > 0
  );

  const minProductHouseholdFulfilment =
    eligibleDemandingLines.length > 0
      ? Math.min(...eligibleDemandingLines.map((l) => l.fulfilmentRatio))
      : 1;

  // Explicitly defined normalized request-line fulfilment score:
  // arithmetic mean of (allocated / outstandingDemand) across eligible confirmed request lines.
  const normalizedLineFulfilmentScore =
    eligibleDemandingLines.length > 0
      ? eligibleDemandingLines.reduce((s, l) => s + l.fulfilmentRatio, 0) /
        eligibleDemandingLines.length
      : 1;

  const scarceProductsCount = productMetrics.filter(
    (m) => m.totalDemand > m.availableInventory
  ).length;

  return {
    productMetrics,
    summary: {
      totalHouseholds: demandingHouseholds.length,
      fullyCompletedKits,
      partiallyFulfilledHouseholds,
      unfulfilledHouseholds,
      minProductHouseholdFulfilment,
      normalizedLineFulfilmentScore,
      scarceProductsCount,
    },
  };
}
