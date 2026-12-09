import type {
  Household,
  HouseholdConstraint,
  HouseholdRequestLine,
  InventoryBalance,
  PlanningSnapshot,
  Product,
  StrategyId,
} from "@/lib/schemas/domain";

export interface StrategyMetadata {
  id: StrategyId;
  name: string;
  description: string;
  tradeoffDisclosure: string;
}

export const STRATEGY_CATALOG: Record<StrategyId, StrategyMetadata> = {
  FCFS: {
    id: "FCFS",
    name: "First Come, First Served (Baseline)",
    description:
      "Allocates confirmed inventory strictly in confirmed household request arrival order within each approved priority tier.",
    tradeoffDisclosure:
      "Simple baseline, but under scarcity earlier households receive 100% while later households of equal priority can receive drastically less or zero.",
  },
  BALANCED_PROPORTIONAL: {
    id: "BALANCED_PROPORTIONAL",
    name: "Balanced Proportional Fulfilment",
    description:
      "Distributes scarce discrete product units across equal-priority households to maximize the minimum proportional request fulfilment with deterministic tie-breaking.",
    tradeoffDisclosure:
      "Raises the lowest household fulfilment floor under scarcity without additional stock, though fewer households may reach 100% on scarce items compared to FCFS.",
  },
  COMPLETE_KIT_FOCUS: {
    id: "COMPLETE_KIT_FOCUS",
    name: "Complete Kit Focus (Bounded Heuristic)",
    description:
      "Deterministic greedy heuristic that prioritizes completing entire household kits (starting from smallest total remaining demand within each priority tier) before distributing leftover stock proportionally.",
    tradeoffDisclosure:
      "Maximizes fully completed kits in constrained scenarios, but may explicitly disadvantage larger households with higher item requirements. Not claimed globally optimal.",
  },
  COORDINATOR_PRIORITY: {
    id: "COORDINATOR_PRIORITY",
    name: "Coordinator Priority Tiered",
    description:
      "Strictly fulfills human-approved priority tiers in order (Priority 1 highest to Priority 5 lowest), applying balanced proportional fulfilment within each equal-priority tier.",
    tradeoffDisclosure:
      "Requires explicit human-approved priorities; Gemini never assigns priority autonomously. Lower-priority households receive stock only after higher tiers are satisfied.",
  },
};

export interface EligibleRequestEntry {
  household: Household;
  request: HouseholdRequestLine;
  product: Product;
  outstandingDemand: number;
  blockedReason: string | null;
}

export function checkRequestEligibility(
  household: Household,
  request: HouseholdRequestLine,
  product: Product | undefined
): { eligible: boolean; blockedReason: string | null; outstandingDemand: number } {
  const outstandingDemand = Math.max(
    0,
    request.requestedQuantity - request.fulfilledQuantity - request.reservedQuantity
  );

  if (request.confirmationStatus !== "CONFIRMED") {
    return {
      eligible: false,
      blockedReason: `Request status is ${request.confirmationStatus} (unconfirmed)`,
      outstandingDemand,
    };
  }

  if (outstandingDemand <= 0) {
    return {
      eligible: false,
      blockedReason: null,
      outstandingDemand: 0,
    };
  }

  if (!product || !product.active) {
    return {
      eligible: false,
      blockedReason: "Product is inactive or not found in centre catalog",
      outstandingDemand,
    };
  }

  if (request.distributionUnit !== product.distributionUnit) {
    return {
      eligible: false,
      blockedReason: `Unit mismatch: requested "${request.distributionUnit}" vs product "${product.distributionUnit}"`,
      outstandingDemand,
    };
  }

  if (
    request.compatibilityTag &&
    product.compatibilityTag !== request.compatibilityTag
  ) {
    return {
      eligible: false,
      blockedReason: `Compatibility mismatch: requires "${request.compatibilityTag}", stock is "${product.compatibilityTag ?? "untagged"}"`,
      outstandingDemand,
    };
  }

  // Evaluate approved household operational constraints
  const approvedConstraints: HouseholdConstraint[] = household.constraints.filter(
    (c) => c.approved
  );

  for (const constraint of approvedConstraints) {
    if (constraint.excludedRequiresCooking && product.requiresCooking) {
      return {
        eligible: false,
        blockedReason: `Blocked by approved constraint: ${constraint.label}`,
        outstandingDemand,
      };
    }
    if (constraint.excludedCategories.includes(product.category)) {
      return {
        eligible: false,
        blockedReason: `Blocked by approved constraint: ${constraint.label}`,
        outstandingDemand,
      };
    }
    if (
      constraint.constraintType === "PRODUCT_COMPATIBILITY" &&
      product.compatibilityTag &&
      constraint.requiredCompatibilityTags.length > 0
    ) {
      // Only enforce compatibility tag against same product family (e.g., diapers)
      const sameFamily = constraint.requiredCompatibilityTags.some((tag) => {
        const prefix = tag.split("-")[0];
        return product.compatibilityTag?.startsWith(prefix);
      });
      if (
        sameFamily &&
        !constraint.requiredCompatibilityTags.includes(product.compatibilityTag)
      ) {
        return {
          eligible: false,
          blockedReason: `Blocked by compatibility constraint: ${constraint.label}`,
          outstandingDemand,
        };
      }
    }
  }

  return { eligible: true, blockedReason: null, outstandingDemand };
}

/**
 * Exact discrete max-min proportional allocator for a single product within
 * an equal-priority group.
 * Maximizes min_i (allocated_i / demand_i) over integer allocations in O(H) time,
 * with deterministic tie-breaking by lowest (alloc_i + 1) / demand_i, then requestOrder, then householdCode.
 */
export function allocateProductBalancedDiscrete(
  entries: Array<{
    requestLineId: string;
    householdCode: string;
    requestOrder: number;
    demand: number;
  }>,
  availableStock: number
): Map<string, number> {
  const result = new Map<string, number>();
  for (const e of entries) result.set(e.requestLineId, 0);

  if (availableStock <= 0 || entries.length === 0) return result;

  const totalDemand = entries.reduce((sum, e) => sum + e.demand, 0);
  if (totalDemand <= 0) return result;

  // Full fulfilment if stock meets or exceeds total demand
  if (availableStock >= totalDemand) {
    for (const e of entries) result.set(e.requestLineId, e.demand);
    return result;
  }

  // Binary search for the highest feasible minimum ratio r in [0, 1]
  // such that sum(min(d_i, ceil(r * d_i - eps))) <= availableStock
  let lo = 0;
  let hi = 1;
  const eps = 1e-12;
  for (let iter = 0; iter < 50; iter++) {
    const mid = (lo + hi) / 2;
    let needed = 0;
    for (const e of entries) {
      const req = Math.min(e.demand, Math.ceil(mid * e.demand - eps));
      needed += req;
    }
    if (needed <= availableStock) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  let used = 0;
  for (const e of entries) {
    const baseAlloc = Math.min(e.demand, Math.ceil(lo * e.demand - eps));
    result.set(e.requestLineId, baseAlloc);
    used += baseAlloc;
  }

  let remaining = availableStock - used;

  // Distribute remaining discrete units deterministically to lowest current ratio
  while (remaining > 0) {
    let best: (typeof entries)[number] | null = null;
    let bestRatio = Infinity;
    let bestNextRatio = Infinity;

    for (const e of entries) {
      const curr = result.get(e.requestLineId) ?? 0;
      if (curr >= e.demand) continue;
      const ratio = curr / e.demand;
      const nextRatio = (curr + 1) / e.demand;

      if (
        best === null ||
        ratio < bestRatio - 1e-12 ||
        (Math.abs(ratio - bestRatio) <= 1e-12 &&
          (nextRatio < bestNextRatio - 1e-12 ||
            (Math.abs(nextRatio - bestNextRatio) <= 1e-12 &&
              (e.requestOrder < best.requestOrder ||
                (e.requestOrder === best.requestOrder &&
                  e.householdCode.localeCompare(best.householdCode) < 0)))))
      ) {
        best = e;
        bestRatio = ratio;
        bestNextRatio = nextRatio;
      }
    }

    if (!best) break;
    result.set(best.requestLineId, (result.get(best.requestLineId) ?? 0) + 1);
    remaining -= 1;
  }

  return result;
}

export function runStrategyAllocation(
  snapshot: PlanningSnapshot,
  strategyId: StrategyId,
  eligibleEntries: EligibleRequestEntry[]
): Map<string, number> {
  const allocations = new Map<string, number>();
  for (const entry of eligibleEntries) {
    allocations.set(entry.request.id, 0);
  }

  // Remaining stock per productId (strictly non-negative integer)
  const remainingByProduct = new Map<string, number>();
  for (const inv of snapshot.inventory) {
    remainingByProduct.set(inv.productId, Math.max(0, Math.floor(inv.availableStock)));
  }

  // Group eligible entries by approved priority tier (ascending: 1 = highest priority)
  const priorities = Array.from(
    new Set(eligibleEntries.map((e) => e.household.approvedPriority))
  ).sort((a, b) => a - b);

  if (strategyId === "FCFS") {
    for (const priority of priorities) {
      const tierEntries = eligibleEntries
        .filter((e) => e.household.approvedPriority === priority && !e.blockedReason)
        .sort(
          (a, b) =>
            a.household.requestOrder - b.household.requestOrder ||
            a.household.householdCode.localeCompare(b.household.householdCode) ||
            a.product.id.localeCompare(b.product.id)
        );

      for (const entry of tierEntries) {
        const avail = remainingByProduct.get(entry.product.id) ?? 0;
        const give = Math.min(avail, entry.outstandingDemand);
        if (give > 0) {
          allocations.set(entry.request.id, give);
          remainingByProduct.set(entry.product.id, avail - give);
        }
      }
    }
    return allocations;
  }

  if (strategyId === "BALANCED_PROPORTIONAL" || strategyId === "COORDINATOR_PRIORITY") {
    for (const priority of priorities) {
      const tierEntries = eligibleEntries.filter(
        (e) => e.household.approvedPriority === priority && !e.blockedReason
      );

      // Partition by productId
      const byProduct = new Map<string, EligibleRequestEntry[]>();
      for (const entry of tierEntries) {
        const list = byProduct.get(entry.product.id) ?? [];
        list.push(entry);
        byProduct.set(entry.product.id, list);
      }

      for (const [productId, productEntries] of byProduct.entries()) {
        const avail = remainingByProduct.get(productId) ?? 0;
        if (avail <= 0) continue;

        const productAlloc = allocateProductBalancedDiscrete(
          productEntries.map((pe) => ({
            requestLineId: pe.request.id,
            householdCode: pe.household.householdCode,
            requestOrder: pe.household.requestOrder,
            demand: pe.outstandingDemand,
          })),
          avail
        );

        let used = 0;
        for (const [reqId, qty] of productAlloc.entries()) {
          allocations.set(reqId, qty);
          used += qty;
        }
        remainingByProduct.set(productId, avail - used);
      }
    }
    return allocations;
  }

  // COMPLETE_KIT_FOCUS: bounded deterministic heuristic
  // Within each priority tier, sort households by smallest total remaining demand lines & units,
  // complete entire household kits greedily when all requested products are available,
  // then distribute any leftover stock proportionally among remaining incomplete households.
  for (const priority of priorities) {
    const tierEntries = eligibleEntries.filter(
      (e) => e.household.approvedPriority === priority && !e.blockedReason
    );

    const byHousehold = new Map<string, EligibleRequestEntry[]>();
    for (const entry of tierEntries) {
      const list = byHousehold.get(entry.household.id) ?? [];
      list.push(entry);
      byHousehold.set(entry.household.id, list);
    }

    const householdGroups = Array.from(byHousehold.values()).sort((a, b) => {
      const sumA = a.reduce((s, e) => s + e.outstandingDemand, 0);
      const sumB = b.reduce((s, e) => s + e.outstandingDemand, 0);
      return (
        sumA - sumB ||
        a.length - b.length ||
        a[0].household.requestOrder - b[0].household.requestOrder ||
        a[0].household.householdCode.localeCompare(b[0].household.householdCode)
      );
    });

    const incompleteEntries: EligibleRequestEntry[] = [];

    for (const group of householdGroups) {
      const canCompleteAll = group.every(
        (entry) => (remainingByProduct.get(entry.product.id) ?? 0) >= entry.outstandingDemand
      );
      if (canCompleteAll) {
        for (const entry of group) {
          const avail = remainingByProduct.get(entry.product.id) ?? 0;
          allocations.set(entry.request.id, entry.outstandingDemand);
          remainingByProduct.set(entry.product.id, avail - entry.outstandingDemand);
        }
      } else {
        incompleteEntries.push(...group);
      }
    }

    // Allocate leftover stock proportionally to remaining incomplete households in this tier
    const leftoverByProduct = new Map<string, EligibleRequestEntry[]>();
    for (const entry of incompleteEntries) {
      const list = leftoverByProduct.get(entry.product.id) ?? [];
      list.push(entry);
      leftoverByProduct.set(entry.product.id, list);
    }

    for (const [productId, productEntries] of leftoverByProduct.entries()) {
      const avail = remainingByProduct.get(productId) ?? 0;
      if (avail <= 0) continue;

      const productAlloc = allocateProductBalancedDiscrete(
        productEntries.map((pe) => ({
          requestLineId: pe.request.id,
          householdCode: pe.household.householdCode,
          requestOrder: pe.household.requestOrder,
          demand: pe.outstandingDemand,
        })),
        avail
      );

      let used = 0;
      for (const [reqId, qty] of productAlloc.entries()) {
        allocations.set(reqId, qty);
        used += qty;
      }
      remainingByProduct.set(productId, avail - used);
    }
  }

  return allocations;
}

export function buildInventoryIndex(
  inventory: InventoryBalance[]
): Map<string, InventoryBalance> {
  return new Map(inventory.map((i) => [i.productId, i]));
}
