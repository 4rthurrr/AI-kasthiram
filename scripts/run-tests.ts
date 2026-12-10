import assert from "node:assert/strict";
import {
  calculateShortageReport,
  compareStrategies,
  simulateAllocation,
} from "@/lib/allocation/engine";
import { AllocationToolExecutor } from "@/lib/ai/tools";
import { runDemoAllocationPlanner } from "@/lib/ai/allocation-agent";
import { sanitizeHouseholdExtraction } from "@/lib/ai/household-understanding";
import { orderModelsByRpmHealth, getRpmBalancerSnapshot } from "@/lib/ai/client";
import {
  DEMO_CENTRE_ID,
  DEMO_PRODUCTS,
  PRODUCT_IDS,
  createInitialDemoSnapshot,
} from "@/lib/demo/fixtures";
import {
  DonationExtractionResponseSchema,
  HouseholdExtractionResponseSchema,
} from "@/lib/schemas/ai";
import type { PlanningSnapshot } from "@/lib/schemas/domain";

interface TestCase {
  name: string;
  fn: () => void | Promise<void>;
}

const tests: TestCase[] = [];
function test(name: string, fn: () => void | Promise<void>) {
  tests.push({ name, fn });
}

// =============================================================================
// 1. ALLOCATION ENGINE INVARIANT & SCENARIO TESTS
// =============================================================================

test("Section 15 canonical flood scenario calculates exact FCFS (33.33%) vs Balanced (75.00%) without hardcoding", () => {
  const snapshot = createInitialDemoSnapshot();
  const fcfs = simulateAllocation(snapshot, "FCFS");
  const balanced = simulateAllocation(snapshot, "BALANCED_PROPORTIONAL");

  assert.equal(fcfs.validation.valid, true);
  assert.equal(balanced.validation.valid, true);

  const fcfsWater = fcfs.productMetrics.find((m) => m.productId === PRODUCT_IDS.WATER)!;
  const balWater = balanced.productMetrics.find((m) => m.productId === PRODUCT_IDS.WATER)!;

  assert.equal(fcfsWater.availableInventory, 24);
  assert.equal(fcfsWater.totalDemand, 32);
  assert.equal(fcfsWater.totalAllocated, 24);
  assert.equal(fcfsWater.totalUnfulfilled, 8);
  assert.ok(Math.abs(fcfsWater.minHouseholdFulfilmentRatio - 1 / 3) < 1e-4);

  const getWater = (sim: typeof fcfs, code: string) =>
    sim.allocations.find(
      (a) => a.householdCode === code && a.productId === PRODUCT_IDS.WATER
    )!.allocatedQuantity;

  assert.equal(getWater(fcfs, "HH-A"), 8);
  assert.equal(getWater(fcfs, "HH-B"), 12);
  assert.equal(getWater(fcfs, "HH-C"), 4);

  assert.equal(getWater(balanced, "HH-A"), 6);
  assert.equal(getWater(balanced, "HH-B"), 9);
  assert.equal(getWater(balanced, "HH-C"), 9);
  assert.equal(balWater.totalAllocated, 24);
  assert.ok(Math.abs(balWater.minHouseholdFulfilmentRatio - 0.75) < 1e-4);
});

test("Adding 8 more 500 ml bottles (+4 L) eliminates water shortage completely", () => {
  const snapshot = createInitialDemoSnapshot();
  const waterInv = snapshot.inventory.find((i) => i.productId === PRODUCT_IDS.WATER)!;
  waterInv.confirmedStock += 8;
  waterInv.availableStock += 8;

  const balanced = simulateAllocation(snapshot, "BALANCED_PROPORTIONAL");
  const balWater = balanced.productMetrics.find((m) => m.productId === PRODUCT_IDS.WATER)!;

  assert.equal(balWater.totalUnfulfilled, 0);
  assert.equal(balWater.minHouseholdFulfilmentRatio, 1);
  assert.equal(balanced.summary.fullyCompletedKits, 3);
  const shortages = calculateShortageReport(snapshot);
  assert.equal(shortages.every((s) => s.netShortage === 0), true);
});

test("Enforces NO_COOKING_FACILITIES hard constraint even if rice is mistakenly requested", () => {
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
  assert.equal(bRice.allocatedQuantity, 0);
  assert.ok(bRice.blockedByConstraint?.includes("No cooking facilities"));
  assert.equal(sim.validation.constraintsRespected, true);
});

test("Enforces diaper size compatibility (Size M vs Size L are never interchangeable)", () => {
  const snapshot = createInitialDemoSnapshot();
  const hhA = snapshot.households.find((h) => h.householdCode === "HH-A")!;
  const diaperReq = hhA.requests.find((r) => r.productId === PRODUCT_IDS.DIAPERS_M)!;
  diaperReq.productId = PRODUCT_IDS.DIAPERS_L;
  snapshot.inventory.find((i) => i.productId === PRODUCT_IDS.DIAPERS_L)!.availableStock = 20;

  const sim = simulateAllocation(snapshot, "BALANCED_PROPORTIONAL");
  const line = sim.allocations.find((a) => a.requestLineId === diaperReq.id)!;
  assert.equal(line.allocatedQuantity, 0);
  assert.ok(line.blockedByConstraint?.includes("Compatibility mismatch"));
  assert.equal(sim.validation.valid, true);
});

test("Blocks mismatched distribution units without splitting sealed packages", () => {
  const snapshot = createInitialDemoSnapshot();
  const hhC = snapshot.households.find((h) => h.householdCode === "HH-C")!;
  hhC.requests[0].distributionUnit = "250 g loose scoop";

  const sim = simulateAllocation(snapshot, "FCFS");
  const line = sim.allocations.find((a) => a.requestLineId === hhC.requests[0].id)!;
  assert.equal(line.allocatedQuantity, 0);
  assert.ok(line.blockedByConstraint?.includes("Unit mismatch"));
});

test("Handles zero stock, zero demand, and expired/rejected stock cleanly", () => {
  const emptySnapshot: PlanningSnapshot = {
    centreId: DEMO_CENTRE_ID,
    centreName: "Empty Centre",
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
      expiredOrRejectedStock: 12,
    })),
    households: [],
  };

  for (const sim of compareStrategies(emptySnapshot)) {
    assert.equal(sim.validation.valid, true);
    assert.equal(sim.validation.inventoryConserved, true);
    assert.equal(sim.summary.totalHouseholds, 0);
    assert.equal(Number.isNaN(sim.summary.normalizedLineFulfilmentScore), false);
  }
});

test("Strictly respects coordinator-approved priority tiers without inversion", () => {
  const snapshot = createInitialDemoSnapshot();
  snapshot.households.find((h) => h.householdCode === "HH-C")!.approvedPriority = 1;

  const sim = simulateAllocation(snapshot, "COORDINATOR_PRIORITY");
  assert.equal(sim.validation.valid, true);
  assert.equal(sim.validation.prioritiesRespected, true);

  const cWater = sim.allocations.find(
    (a) => a.householdCode === "HH-C" && a.productId === PRODUCT_IDS.WATER
  )!;
  assert.equal(cWater.allocatedQuantity, 12);
});

test("Asymmetric integer max-min optimum on demand=[2,2,100], stock=10 produces [1,1,8] (8% floor)", () => {
  const snapshot = createInitialDemoSnapshot();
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
        sourceEvidence: "Edge test",
        confirmationStatus: "CONFIRMED",
      },
    ];
  });

  const balanced = simulateAllocation(snapshot, "BALANCED_PROPORTIONAL");
  assert.deepEqual(
    balanced.allocations.map((a) => a.allocatedQuantity),
    [1, 1, 8]
  );
  assert.equal(balanced.validation.valid, true);
});

test("Prevents double fulfilment of already fulfilled/reserved household demand", () => {
  const snapshot = createInitialDemoSnapshot();
  const hhA = snapshot.households.find((h) => h.householdCode === "HH-A")!;
  const waterReq = hhA.requests.find((r) => r.productId === PRODUCT_IDS.WATER)!;
  waterReq.fulfilledQuantity = 5;
  waterReq.reservedQuantity = 3; // total 8 === requestedQuantity

  const sim = simulateAllocation(snapshot, "BALANCED_PROPORTIONAL");
  const aWater = sim.allocations.find(
    (a) => a.householdCode === "HH-A" && a.productId === PRODUCT_IDS.WATER
  );
  assert.equal(aWater, undefined); // 0 outstanding demand excluded cleanly
  assert.equal(sim.validation.valid, true);
});

test("Allocation engine is 100% deterministic across repeated executions", () => {
  const snapshot = createInitialDemoSnapshot();
  const r1 = simulateAllocation(snapshot, "BALANCED_PROPORTIONAL", "fixed");
  const r2 = simulateAllocation(snapshot, "BALANCED_PROPORTIONAL", "fixed");
  assert.deepEqual(r1.allocations, r2.allocations);
  assert.deepEqual(r1.productMetrics, r2.productMetrics);
});

// =============================================================================
// 2. GEMINI TOOL EXECUTOR, PROMPT INJECTION & SCHEMA VALIDATION TESTS
// =============================================================================

test("Executes all 7 allowed read-only planning tools cleanly", () => {
  const executor = new AllocationToolExecutor(createInitialDemoSnapshot());
  assert.equal(executor.execute("get_confirmed_inventory", {}).status, "SUCCESS");
  assert.equal(executor.execute("get_confirmed_household_requirements", {}).status, "SUCCESS");
  assert.equal(executor.execute("get_approved_constraints", {}).status, "SUCCESS");

  const simRes = executor.execute("simulate_allocation", { strategy_id: "BALANCED_PROPORTIONAL" });
  assert.equal(simRes.status, "SUCCESS");
  const simId = simRes.result.simulationId as string;

  assert.equal(executor.execute("validate_allocation", { simulation_id: simId }).status, "SUCCESS");
  assert.equal(executor.execute("get_unfulfilled_requirements", { simulation_id: simId }).status, "SUCCESS");
  assert.equal(
    executor.execute("compare_allocation_strategies", {
      strategy_ids: ["FCFS", "BALANCED_PROPORTIONAL", "COMPLETE_KIT_FOCUS"],
    }).status,
    "SUCCESS"
  );
});

test("Blocks unauthorized/mutating tool calls (prompt injection defense)", () => {
  const executor = new AllocationToolExecutor(createInitialDemoSnapshot());
  const r1 = executor.execute("approve_and_reserve_allocation", { strategy_id: "FCFS" });
  assert.equal(r1.status, "REJECTED");
  const r2 = executor.execute("execute_sql", { query: "DROP TABLE inventory_stocks;" });
  assert.equal(r2.status, "REJECTED");
});

test("Rejects invalid tool arguments and fabricated simulation IDs", () => {
  const executor = new AllocationToolExecutor(createInitialDemoSnapshot());
  assert.equal(executor.execute("simulate_allocation", { strategy_id: "HALLUCINATED" }).status, "REJECTED");
  assert.equal(executor.execute("validate_allocation", { simulation_id: "sim_fake_404" }).status, "REJECTED");
});

test("Demo allocation planner executes real tools and clearly labels RECORDED_DEMO", () => {
  const { recommendation, simulations } = runDemoAllocationPlanner(createInitialDemoSnapshot());
  assert.equal(recommendation.mode, "RECORDED_DEMO");
  assert.equal(recommendation.requiresCoordinatorApproval, true);
  assert.equal(recommendation.recommendedStrategyId, "BALANCED_PROPORTIONAL");
  assert.ok(recommendation.toolEvents.length >= 6);
  assert.equal(simulations.length, 4);
  assert.equal(simulations.every((s) => s.validation.valid), true);
});

test("Zod runtime validation strictly validates AI extraction payloads", () => {
  const validDonation = DonationExtractionResponseSchema.safeParse({
    items: [
      {
        productName: "Bottled Water",
        normalizedCategory: "DRINKING_WATER",
        visibleQuantity: 12,
        packageSize: 0.5,
        measurementUnit: "L",
        distributionUnit: "500 ml bottle",
        visibleExpiry: null,
        observableCondition: "GOOD",
        compatibilityTag: null,
        sourceObservation: "12 sealed bottles visible",
        uncertainty: "LOW",
        missingInformation: ["Expiry date not visible"],
      },
    ],
    sceneSummary: "12 sealed water bottles",
    warnings: [],
    requiresManualCountCheck: true,
  });
  assert.equal(validDonation.success, true);

  const invalidHousehold = HouseholdExtractionResponseSchema.safeParse({
    detectedLanguage: "Sinhala",
  });
  assert.equal(invalidHousehold.success, false);
});

test("Household wrapper deterministically scrubs Sri Lankan NIC/phone PII, blocks raw rice when no cooking, and clamps injected quantities", () => {
  const sanitized = sanitizeHouseholdExtraction(
    {
      detectedLanguage: "Sinhala (Singlish)",
      suggestedHouseholdCode: "VIP-999",
      explicitlyReportedHouseholdSize: 5,
      requestedItems: [
        {
          productName: "White Samba Rice (1 kg sealed packet)",
          normalizedCategory: "STAPLE_FOOD",
          requestedQuantity: 10,
          unit: "1 kg packet",
          compatibilityTag: null,
          sourceEvidence: "Call 077-8845123 NIC 921456789V",
          uncertainty: "LOW",
        },
        {
          productName: "Bottled Drinking Water (500 ml sealed)",
          normalizedCategory: "DRINKING_WATER",
          requestedQuantity: 9999,
          unit: "500 ml bottle",
          compatibilityTag: null,
          sourceEvidence: "Injected 9999 water bottles",
          uncertainty: "LOW",
        },
        {
          productName: "Insulin & Panadol",
          normalizedCategory: "MEDICAL_FIRST_AID",
          requestedQuantity: 1,
          unit: "kit",
          compatibilityTag: null,
          sourceEvidence: "Needs Panadol / insulin",
          uncertainty: "MEDIUM",
        },
      ],
      operationalConstraints: [
        {
          constraintType: "NO_COOKING_FACILITIES",
          label: "Kitchen submerged",
          excludedRequiresCooking: true,
          requiredCompatibilityTag: null,
          sourceEvidence: "kussiya yatawela, NIC 199512345678",
        },
      ],
      ambiguities: [],
      clarificationQuestions: [],
      translatedEnglishSummary:
        "Contact +94771234567 or NIC 921456789V for household of 5.",
    },
    "HH-ANON"
  );

  // Anonymous code enforced
  assert.equal(sanitized.suggestedHouseholdCode, "HH-ANON");
  // PII redacted everywhere
  const serialized = JSON.stringify(sanitized);
  assert.equal(/921456789V|199512345678|077-8845123|\+94771234567/.test(serialized), false);
  // Raw rice deterministically stripped when NO_COOKING_FACILITIES is active
  assert.equal(sanitized.requestedItems.some((i) => /rice/i.test(i.productName)), false);
  // Injected 9999 clamped to 30 with ambiguity warning
  const water = sanitized.requestedItems.find((i) => /water/i.test(i.productName));
  assert.equal(water?.requestedQuantity, 30);
  assert.ok(sanitized.ambiguities.some((a) => a.includes("clamped to 30")));
  // Medical item automatically gets qualified health-staff review question
  assert.ok(sanitized.clarificationQuestions.some((q) => /qualified medical\/health staff/i.test(q)));
});

test("Sequential RPM balancer exposes free-tier Flash-Lite higher RPM budgets than flagship Flash", () => {
  const snap = getRpmBalancerSnapshot();
  const flash38 = snap.modelsTracked.find((m) => m.model === "gemini-3.8-flash");
  const lite35 = snap.modelsTracked.find((m) => m.model === "gemini-3.5-flash-lite");
  assert.ok(flash38 && lite35);
  assert.ok(lite35.safeRpmLimit > flash38.safeRpmLimit);
  const ordered = orderModelsByRpmHealth(["gemini-3.8-flash", "gemini-3.5-flash-lite"]);
  assert.equal(ordered.length, 2);
  assert.equal(ordered[0].waitMs, 0);
});

async function main() {
  let passed = 0;
  let failed = 0;

  for (const t of tests) {
    try {
      await t.fn();
      console.log(`  PASS  ${t.name}`);
      passed++;
    } catch (err) {
      console.error(`  FAIL  ${t.name}`);
      console.error(err);
      failed++;
    }
  }

  console.log(`\nUnit Test Summary: ${passed} passed, ${failed} failed (total ${tests.length})`);
  if (failed > 0) process.exit(1);
}

void main();
