import { describe, it, expect } from "vitest";
import {
  calculateShortageReport,
  compareStrategies,
  simulateAllocation,
} from "@/lib/allocation/engine";
import {
  DEMO_CENTRE_ID,
  DEMO_PRODUCTS,
  PRODUCT_IDS,
  createInitialDemoSnapshot,
} from "@/lib/demo/fixtures";
import type { PlanningSnapshot } from "@/lib/schemas/domain";

describe("Deterministic Allocation Engine", () => {
  it("computes exact Section 15 flood scenario results without hardcoding", () => {
    const snapshot = createInitialDemoSnapshot();

    const fcfs = simulateAllocation(snapshot, "FCFS");
    const balanced = simulateAllocation(snapshot, "BALANCED_PROPORTIONAL");

    expect(fcfs.validation.valid).toBe(true);
    expect(balanced.validation.valid).toBe(true);

    // Water: 24 bottles (12 L) available vs 32 bottles (16 L) demand => 8 bottles (4 L) shortage
    const fcfsWater = fcfs.productMetrics.find(
      (m) => m.productId === PRODUCT_IDS.WATER
    )!;
    const balWater = balanced.productMetrics.find(
      (m) => m.productId === PRODUCT_IDS.WATER
    )!;

    expect(fcfsWater.availableInventory).toBe(24);
    expect(fcfsWater.totalDemand).toBe(32);
    expect(fcfsWater.totalAllocated).toBe(24);
    expect(fcfsWater.totalUnfulfilled).toBe(8);
    expect(fcfsWater.minHouseholdFulfilmentRatio).toBeCloseTo(1 / 3, 4);

    // FCFS individual water allocations: A=8 (4L), B=12 (6L), C=4 (2L)
    const getWater = (sim: typeof fcfs, code: string) =>
      sim.allocations.find(
        (a) => a.householdCode === code && a.productId === PRODUCT_IDS.WATER
      )!.allocatedQuantity;

    expect(getWater(fcfs, "HH-A")).toBe(8);
    expect(getWater(fcfs, "HH-B")).toBe(12);
    expect(getWater(fcfs, "HH-C")).toBe(4);

    // Balanced Proportional individual water allocations: A=6 (3L), B=9 (4.5L), C=9 (4.5L)
    expect(getWater(balanced, "HH-A")).toBe(6);
    expect(getWater(balanced, "HH-B")).toBe(9);
    expect(getWater(balanced, "HH-C")).toBe(9);
    expect(balWater.totalAllocated).toBe(24);
    expect(balWater.minHouseholdFulfilmentRatio).toBeCloseTo(0.75, 4);
  });

  it("eliminates the 4 L water shortage when 8 additional 500 ml bottles arrive", () => {
    const snapshot = createInitialDemoSnapshot();
    const waterInv = snapshot.inventory.find(
      (i) => i.productId === PRODUCT_IDS.WATER
    )!;
    waterInv.confirmedStock += 8;
    waterInv.availableStock += 8;

    const balanced = simulateAllocation(snapshot, "BALANCED_PROPORTIONAL");
    const balWater = balanced.productMetrics.find(
      (m) => m.productId === PRODUCT_IDS.WATER
    )!;

    expect(balWater.totalUnfulfilled).toBe(0);
    expect(balWater.minHouseholdFulfilmentRatio).toBe(1);
    expect(balanced.summary.fullyCompletedKits).toBe(3);

    const shortages = calculateShortageReport(snapshot);
    expect(shortages.every((s) => s.netShortage === 0)).toBe(true);
  });

  it("enforces NO_COOKING_FACILITIES constraint even if rice is mistakenly requested", () => {
    const snapshot = createInitialDemoSnapshot();
    const hhB = snapshot.households.find((h) => h.householdCode === "HH-B")!;
    hhB.requests.push({
      id: "req-b-rice-err",
      householdId: hhB.id,
      productId: PRODUCT_IDS.RICE,
      requestedQuantity: 4,
      fulfilledQuantity: 0,
      reservedQuantity: 0,
      distributionUnit: "1 kg packet",
      compatibilityTag: null,
      sourceEvidence: "Mistakenly added rice",
      confirmationStatus: "CONFIRMED",
    });

    const sim = simulateAllocation(snapshot, "BALANCED_PROPORTIONAL");
    const bRice = sim.allocations.find(
      (a) => a.householdCode === "HH-B" && a.productId === PRODUCT_IDS.RICE
    )!;

    expect(bRice.allocatedQuantity).toBe(0);
    expect(bRice.blockedByConstraint).toContain("No cooking facilities");
    expect(sim.validation.constraintsRespected).toBe(true);
  });

  it("enforces product compatibility (Size M vs Size L diapers)", () => {
    const snapshot = createInitialDemoSnapshot();
    const hhA = snapshot.households.find((h) => h.householdCode === "HH-A")!;
    // Replace Size M request with mismatched Size L product while keeping Size M tag
    const diaperReq = hhA.requests.find(
      (r) => r.productId === PRODUCT_IDS.DIAPERS_M
    )!;
    diaperReq.productId = PRODUCT_IDS.DIAPERS_L;
    snapshot.inventory.find(
      (i) => i.productId === PRODUCT_IDS.DIAPERS_L
    )!.availableStock = 20;

    const sim = simulateAllocation(snapshot, "BALANCED_PROPORTIONAL");
    const line = sim.allocations.find((a) => a.requestLineId === diaperReq.id)!;
    expect(line.allocatedQuantity).toBe(0);
    expect(line.blockedByConstraint).toContain("Compatibility mismatch");
    expect(sim.validation.valid).toBe(true);
  });

  it("rejects mismatched distribution units without dividing sealed packages", () => {
    const snapshot = createInitialDemoSnapshot();
    const hhC = snapshot.households.find((h) => h.householdCode === "HH-C")!;
    hhC.requests[0].distributionUnit = "250 g loose scoop";

    const sim = simulateAllocation(snapshot, "FCFS");
    const line = sim.allocations.find(
      (a) => a.requestLineId === hhC.requests[0].id
    )!;
    expect(line.allocatedQuantity).toBe(0);
    expect(line.blockedByConstraint).toContain("Unit mismatch");
  });

  it("handles zero stock and zero demand cleanly without division by zero", () => {
    const emptySnapshot: PlanningSnapshot = {
      centreId: DEMO_CENTRE_ID,
      centreName: "Empty Test Centre",
      inventoryVersion: 1,
      capturedAt: new Date().toISOString(),
      products: DEMO_PRODUCTS,
      inventory: DEMO_PRODUCTS.map((p) => ({
        productId: p.id,
        productName: p.name,
        sku: p.sku,
        category: p.category,
        distributionUnit: p.distributionUnit,
        packageQuantity: p.packageQuantity,
        baseUnit: p.baseUnit,
        requiresCooking: p.requiresCooking,
        compatibilityTag: p.compatibilityTag,
        confirmedStock: 0,
        reservedStock: 0,
        distributedStock: 0,
        availableStock: 0,
        expiredOrRejectedStock: 5,
      })),
      households: [],
    };

    const sims = compareStrategies(emptySnapshot);
    for (const sim of sims) {
      expect(sim.validation.valid).toBe(true);
      expect(sim.validation.inventoryConserved).toBe(true);
      expect(sim.summary.totalHouseholds).toBe(0);
      expect(Number.isNaN(sim.summary.normalizedLineFulfilmentScore)).toBe(false);
    }
  });

  it("respects approved coordinator priority tiers strictly", () => {
    const snapshot = createInitialDemoSnapshot();
    // Elevate HH-C to Priority 1 (highest) while HH-A and HH-B remain Priority 2
    snapshot.households.find((h) => h.householdCode === "HH-C")!.approvedPriority = 1;

    const sim = simulateAllocation(snapshot, "COORDINATOR_PRIORITY");
    expect(sim.validation.valid).toBe(true);
    expect(sim.validation.prioritiesRespected).toBe(true);

    // HH-C demands 12 water bottles out of 24 available -> must receive all 12 first
    const cWater = sim.allocations.find(
      (a) => a.householdCode === "HH-C" && a.productId === PRODUCT_IDS.WATER
    )!;
    expect(cWater.allocatedQuantity).toBe(12);

    // Remaining 12 bottles shared proportionally between HH-A (8) and HH-B (12) -> total 20 -> 60%: A=5, B=7 or A=5, B=7
    const aWater = sim.allocations.find(
      (a) => a.householdCode === "HH-A" && a.productId === PRODUCT_IDS.WATER
    )!;
    const bWater = sim.allocations.find(
      (a) => a.householdCode === "HH-B" && a.productId === PRODUCT_IDS.WATER
    )!;
    expect(aWater.allocatedQuantity + bWater.allocatedQuantity).toBe(12);
  });

  it("finds exact global max-min integer optimum on asymmetric demand edge case [2, 2, 100] with stock 10", () => {
    const snapshot = createInitialDemoSnapshot();
    // Simplify to only water with demands 2, 2, 100 and stock 10
    snapshot.inventory.forEach((i) => {
      i.availableStock = i.productId === PRODUCT_IDS.WATER ? 10 : 0;
    });
    const demands = [2, 2, 100];
    snapshot.households.forEach((h, idx) => {
      h.requests = [
        {
          id: `edge-water-${idx}`,
          householdId: h.id,
          productId: PRODUCT_IDS.WATER,
          requestedQuantity: demands[idx],
          fulfilledQuantity: 0,
          reservedQuantity: 0,
          distributionUnit: "500 ml bottle",
          compatibilityTag: null,
          sourceEvidence: "Edge case",
          confirmationStatus: "CONFIRMED",
        },
      ];
    });

    const balanced = simulateAllocation(snapshot, "BALANCED_PROPORTIONAL");
    const allocs = balanced.allocations.map((a) => a.allocatedQuantity);
    expect(allocs).toEqual([1, 1, 8]); // Min ratio = 8/100 = 8% (strictly beats naive floor [1, 0, 9] = 0%)
    expect(balanced.validation.valid).toBe(true);
  });

  it("is 100% deterministic across repeated executions", () => {
    const snapshot = createInitialDemoSnapshot();
    const run1 = simulateAllocation(snapshot, "BALANCED_PROPORTIONAL", "fixed");
    const run2 = simulateAllocation(snapshot, "BALANCED_PROPORTIONAL", "fixed");
    expect(run1.allocations).toEqual(run2.allocations);
    expect(run1.productMetrics).toEqual(run2.productMetrics);
  });
});
