import fs from "fs";
import path from "path";
import { simulateAllocation } from "@/lib/allocation/engine";
import {
  DEMO_CENTRE_ID,
  DEMO_PRODUCTS,
  PRODUCT_IDS,
  createInitialDemoSnapshot,
} from "@/lib/demo/fixtures";
import type {
  Household,
  InventoryBalance,
  PlanningSnapshot,
} from "@/lib/schemas/domain";

// Deterministic Mulberry32 PRNG (fixed seed for 100% reproducibility)
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function generateSyntheticScenario(
  scenarioIndex: number,
  rng: () => number
): PlanningSnapshot {
  const householdCount = randInt(rng, 3, 12);
  const activeProducts = DEMO_PRODUCTS.slice(0, 5); // Rice, Water, Biscuits, Soap, Diapers M

  const households: Household[] = [];
  const totalDemandByProduct = new Map<string, number>();

  for (let h = 0; h < householdCount; h++) {
    const hhId = `bench-${scenarioIndex}-hh-${h + 1}`;
    const noCooking = rng() < 0.28;
    const hasInfant = rng() < 0.35;
    const requests = [];

    for (const prod of activeProducts) {
      if (prod.id === PRODUCT_IDS.RICE && noCooking) continue;
      if (prod.id === PRODUCT_IDS.DIAPERS_M && !hasInfant) continue;

      const demandQty =
        prod.id === PRODUCT_IDS.WATER
          ? randInt(rng, 4, 16)
          : prod.id === PRODUCT_IDS.DIAPERS_M
            ? randInt(rng, 6, 16)
            : randInt(rng, 1, 10);

      totalDemandByProduct.set(
        prod.id,
        (totalDemandByProduct.get(prod.id) ?? 0) + demandQty
      );

      requests.push({
        id: `${hhId}-${prod.sku}`,
        householdId: hhId,
        productId: prod.id,
        requestedQuantity: demandQty,
        fulfilledQuantity: 0,
        reservedQuantity: 0,
        distributionUnit: prod.distributionUnit,
        compatibilityTag: prod.compatibilityTag,
        sourceEvidence: "Synthetic benchmark scenario",
        confirmationStatus: "CONFIRMED" as const,
      });
    }

    households.push({
      id: hhId,
      centreId: DEMO_CENTRE_ID,
      householdCode: `HH-${String(h + 1).padStart(2, "0")}`,
      reportedHouseholdSize: randInt(rng, 2, 7),
      requestOrder: h + 1,
      approvedPriority: 2, // Equal approved priority for fair FCFS vs Balanced comparison
      requestStatus: "CONFIRMED",
      requests,
      constraints: noCooking
        ? [
            {
              id: `${hhId}-nocook`,
              householdId: hhId,
              constraintType: "NO_COOKING_FACILITIES",
              label: "No cooking facilities",
              excludedCategories: [],
              excludedRequiresCooking: true,
              requiredCompatibilityTags: [],
              sourceEvidence: "Synthetic benchmark constraint",
              approved: true,
            },
          ]
        : [],
    });
  }

  // Generate mixed scarcity/sufficiency stock ratios (0.35x to 1.25x total demand)
  const inventory: InventoryBalance[] = activeProducts.map((prod) => {
    const demand = totalDemandByProduct.get(prod.id) ?? 0;
    const scarcityFactor = 0.35 + rng() * 0.9;
    const stock = Math.max(0, Math.round(demand * scarcityFactor));
    return {
      productId: prod.id,
      productName: prod.name,
      sku: prod.sku,
      category: prod.category,
      distributionUnit: prod.distributionUnit,
      packageQuantity: prod.packageQuantity,
      baseUnit: prod.baseUnit,
      requiresCooking: prod.requiresCooking,
      compatibilityTag: prod.compatibilityTag,
      confirmedStock: stock,
      reservedStock: 0,
      distributedStock: 0,
      availableStock: stock,
      expiredOrRejectedStock: 0,
    };
  });

  return {
    centreId: DEMO_CENTRE_ID,
    centreName: `Benchmark Scenario #${scenarioIndex + 1}`,
    inventoryVersion: 1,
    capturedAt: new Date().toISOString(),
    products: activeProducts,
    inventory,
    households,
  };
}

function runBenchmark() {
  const SEED = 20261209;
  const SCENARIO_COUNT = 120;
  const rng = mulberry32(SEED);

  let balancedBetterMinFulfilment = 0;
  let equalMinFulfilment = 0;
  let balancedWorseMinFulfilment = 0;

  let fcfsMoreCompleteKits = 0;
  let completeKitFocusMoreCompleteKits = 0;
  let equalCompleteKits = 0;

  let invalidAllocationCount = 0;
  let inventoryConservationPasses = 0;

  let sumFcfsMin = 0;
  let sumBalancedMin = 0;
  let sumCompleteFocusMin = 0;

  let sumFcfsKits = 0;
  let sumBalancedKits = 0;
  let sumCompleteFocusKits = 0;

  let totalCalcMs = 0;

  const sampleScenarios = [];

  for (let i = 0; i < SCENARIO_COUNT; i++) {
    const snap = generateSyntheticScenario(i, rng);
    const fcfs = simulateAllocation(snap, "FCFS");
    const balanced = simulateAllocation(snap, "BALANCED_PROPORTIONAL");
    const completeFocus = simulateAllocation(snap, "COMPLETE_KIT_FOCUS");

    totalCalcMs +=
      fcfs.calculationDurationMs +
      balanced.calculationDurationMs +
      completeFocus.calculationDurationMs;

    for (const sim of [fcfs, balanced, completeFocus]) {
      if (!sim.validation.valid) invalidAllocationCount++;
      if (sim.validation.inventoryConserved) inventoryConservationPasses++;
    }

    const fMin = fcfs.summary.minProductHouseholdFulfilment;
    const bMin = balanced.summary.minProductHouseholdFulfilment;
    const cMin = completeFocus.summary.minProductHouseholdFulfilment;

    sumFcfsMin += fMin;
    sumBalancedMin += bMin;
    sumCompleteFocusMin += cMin;

    sumFcfsKits += fcfs.summary.fullyCompletedKits;
    sumBalancedKits += balanced.summary.fullyCompletedKits;
    sumCompleteFocusKits += completeFocus.summary.fullyCompletedKits;

    if (bMin > fMin + 1e-9) balancedBetterMinFulfilment++;
    else if (Math.abs(bMin - fMin) <= 1e-9) equalMinFulfilment++;
    else balancedWorseMinFulfilment++;

    if (completeFocus.summary.fullyCompletedKits > fcfs.summary.fullyCompletedKits) {
      completeKitFocusMoreCompleteKits++;
    } else if (
      completeFocus.summary.fullyCompletedKits < fcfs.summary.fullyCompletedKits
    ) {
      fcfsMoreCompleteKits++;
    } else {
      equalCompleteKits++;
    }

    if (i < 12) {
      sampleScenarios.push({
        scenario: `S-${String(i + 1).padStart(3, "0")}`,
        households: snap.households.length,
        fcfsMinPct: Number((fMin * 100).toFixed(2)),
        balancedMinPct: Number((bMin * 100).toFixed(2)),
        completeFocusMinPct: Number((cMin * 100).toFixed(2)),
        fcfsCompleteKits: fcfs.summary.fullyCompletedKits,
        balancedCompleteKits: balanced.summary.fullyCompletedKits,
        completeFocusKits: completeFocus.summary.fullyCompletedKits,
      });
    }
  }

  // Also run the exact canonical Section 15 flood demo scenario
  const demoSnap = createInitialDemoSnapshot();
  const demoFcfs = simulateAllocation(demoSnap, "FCFS");
  const demoBalanced = simulateAllocation(demoSnap, "BALANCED_PROPORTIONAL");
  const demoWaterFcfs = demoFcfs.productMetrics.find(
    (m) => m.productId === PRODUCT_IDS.WATER
  )!;
  const demoWaterBal = demoBalanced.productMetrics.find(
    (m) => m.productId === PRODUCT_IDS.WATER
  )!;

  const report = {
    generatedAt: new Date().toISOString(),
    methodology:
      "Synthetic seeded benchmark (Mulberry32 PRNG, seed=20261209). 120 scenarios with 3–12 households, realistic no-cooking/infant constraints, and 0.35x–1.25x scarcity ratios. Synthetic software benchmark only — not real-world humanitarian field outcomes.",
    seed: SEED,
    scenarioCount: SCENARIO_COUNT,
    totalSimulationsEvaluated: SCENARIO_COUNT * 3,
    canonicalScenario: {
      waterAvailableLiters: demoWaterFcfs.availableInventory * 0.5,
      waterDemandLiters: demoWaterFcfs.totalDemand * 0.5,
      waterShortageLiters: demoWaterFcfs.totalUnfulfilled * 0.5,
      fcfsMinWaterFulfilmentPct: Number(
        (demoWaterFcfs.minHouseholdFulfilmentRatio * 100).toFixed(2)
      ),
      balancedMinWaterFulfilmentPct: Number(
        (demoWaterBal.minHouseholdFulfilmentRatio * 100).toFixed(2)
      ),
      totalWaterAllocatedEqual:
        demoWaterFcfs.totalAllocated === demoWaterBal.totalAllocated,
    },
    aggregates: {
      avgFcfsMinFulfilmentPct: Number(
        ((sumFcfsMin / SCENARIO_COUNT) * 100).toFixed(2)
      ),
      avgBalancedMinFulfilmentPct: Number(
        ((sumBalancedMin / SCENARIO_COUNT) * 100).toFixed(2)
      ),
      avgCompleteFocusMinFulfilmentPct: Number(
        ((sumCompleteFocusMin / SCENARIO_COUNT) * 100).toFixed(2)
      ),
      avgFcfsCompleteKits: Number((sumFcfsKits / SCENARIO_COUNT).toFixed(2)),
      avgBalancedCompleteKits: Number(
        (sumBalancedKits / SCENARIO_COUNT).toFixed(2)
      ),
      avgCompleteFocusKits: Number(
        (sumCompleteFocusKits / SCENARIO_COUNT).toFixed(2)
      ),
      balancedVsFcfsMinFulfilment: {
        favorable: balancedBetterMinFulfilment,
        equal: equalMinFulfilment,
        unfavorable: balancedWorseMinFulfilment,
      },
      completeFocusVsFcfsKits: {
        completeFocusHigher: completeKitFocusMoreCompleteKits,
        equal: equalCompleteKits,
        fcfsHigher: fcfsMoreCompleteKits,
      },
      invalidAllocationCount,
      inventoryConservationPassRatePct: Number(
        ((inventoryConservationPasses / (SCENARIO_COUNT * 3)) * 100).toFixed(2)
      ),
      avgSimulationDurationMs: Number(
        (totalCalcMs / (SCENARIO_COUNT * 3)).toFixed(3)
      ),
    },
    sampleScenarios,
  };

  const outPath = path.resolve(process.cwd(), "public/benchmark-results.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), "utf-8");

  console.log("Benchmark complete. Saved to public/benchmark-results.json");
  console.log(JSON.stringify(report.canonicalScenario, null, 2));
  console.log(JSON.stringify(report.aggregates, null, 2));
}

runBenchmark();
