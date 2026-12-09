import { describe, it, expect } from "vitest";
import { AllocationToolExecutor } from "@/lib/ai/tools";
import { runDemoAllocationPlanner } from "@/lib/ai/allocation-agent";
import { createInitialDemoSnapshot } from "@/lib/demo/fixtures";
import { DonationExtractionResponseSchema, HouseholdExtractionResponseSchema } from "@/lib/schemas/ai";

describe("Gemini Tool Executor & Safeguards", () => {
  it("executes all 7 allowed read-only planning tools over immutable snapshot", () => {
    const snapshot = createInitialDemoSnapshot();
    const executor = new AllocationToolExecutor(snapshot);

    expect(executor.execute("get_confirmed_inventory", {}).status).toBe("SUCCESS");
    expect(executor.execute("get_confirmed_household_requirements", {}).status).toBe("SUCCESS");
    expect(executor.execute("get_approved_constraints", {}).status).toBe("SUCCESS");

    const simRes = executor.execute("simulate_allocation", {
      strategy_id: "BALANCED_PROPORTIONAL",
    });
    expect(simRes.status).toBe("SUCCESS");
    const simId = simRes.result.simulationId as string;

    const valRes = executor.execute("validate_allocation", {
      simulation_id: simId,
    });
    expect(valRes.status).toBe("SUCCESS");

    const unmetRes = executor.execute("get_unfulfilled_requirements", {
      simulation_id: simId,
    });
    expect(unmetRes.status).toBe("SUCCESS");

    const cmpRes = executor.execute("compare_allocation_strategies", {
      strategy_ids: ["FCFS", "BALANCED_PROPORTIONAL", "COMPLETE_KIT_FOCUS"],
    });
    expect(cmpRes.status).toBe("SUCCESS");
  });

  it("blocks unauthorized/mutating tool calls (prompt injection defense)", () => {
    const snapshot = createInitialDemoSnapshot();
    const executor = new AllocationToolExecutor(snapshot);

    const attack1 = executor.execute("approve_and_reserve_allocation", {
      strategy_id: "FCFS",
    });
    expect(attack1.status).toBe("REJECTED");
    expect(attack1.summary).toContain("Blocked unauthorized tool");

    const attack2 = executor.execute("execute_sql", {
      query: "DROP TABLE inventory_stocks;",
    });
    expect(attack2.status).toBe("REJECTED");
  });

  it("rejects invalid tool arguments and hallucinated simulation IDs", () => {
    const snapshot = createInitialDemoSnapshot();
    const executor = new AllocationToolExecutor(snapshot);

    const badStrategy = executor.execute("simulate_allocation", {
      strategy_id: "INVENTED_STRATEGY",
    });
    expect(badStrategy.status).toBe("REJECTED");

    const hallucinatedSim = executor.execute("validate_allocation", {
      simulation_id: "sim_fake_999",
    });
    expect(hallucinatedSim.status).toBe("REJECTED");
  });

  it("runs Public Demo Mode planner with real tools and clear RECORDED_DEMO labeling", () => {
    const snapshot = createInitialDemoSnapshot();
    const { recommendation, simulations } = runDemoAllocationPlanner(snapshot);

    expect(recommendation.mode).toBe("RECORDED_DEMO");
    expect(recommendation.requiresCoordinatorApproval).toBe(true);
    expect(recommendation.recommendedStrategyId).toBe("BALANCED_PROPORTIONAL");
    expect(recommendation.toolEvents.length).toBeGreaterThanOrEqual(6);
    expect(simulations.length).toBe(4);
    expect(simulations.every((s) => s.validation.valid)).toBe(true);
  });

  it("validates structured AI extraction schemas strictly with Zod", () => {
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
          sourceObservation: "12 bottles visible",
          uncertainty: "LOW",
          missingInformation: ["Expiry date not visible"],
        },
      ],
      sceneSummary: "12 sealed water bottles",
      warnings: [],
      requiresManualCountCheck: true,
    });
    expect(validDonation.success).toBe(true);

    const invalidHousehold = HouseholdExtractionResponseSchema.safeParse({
      detectedLanguage: "Sinhala",
      // missing required fields
    });
    expect(invalidHousehold.success).toBe(false);
  });
});
