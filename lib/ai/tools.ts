import { Type, type FunctionDeclaration } from "@google/genai";
import { z } from "zod";
import {
  calculateShortageReport,
  compareStrategies,
  simulateAllocation,
} from "@/lib/allocation/engine";
import {
  type AllocationSimulationResult,
  type PlanningSnapshot,
  StrategyIdSchema,
} from "@/lib/schemas/domain";

export const ALLOWED_ALLOCATION_TOOLS = new Set([
  "get_confirmed_inventory",
  "get_confirmed_household_requirements",
  "get_approved_constraints",
  "simulate_allocation",
  "compare_allocation_strategies",
  "validate_allocation",
  "get_unfulfilled_requirements",
]);

export const ALLOCATION_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "get_confirmed_inventory",
    description:
      "Inspect verified, allocatable physical inventory balances (product IDs, names, available discrete units, package sizes, and cooking/compatibility attributes) from the immutable operational snapshot.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "get_confirmed_household_requirements",
    description:
      "Inspect confirmed, anonymized household demand lines (household codes, approved priorities, requested quantities, already fulfilled/reserved quantities, and outstanding discrete units).",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "get_approved_constraints",
    description:
      "Inspect human-approved operational constraints per household (such as no cooking facilities or required product compatibility tags like diaper size).",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "simulate_allocation",
    description:
      "Execute the deterministic mathematical allocation engine for a single strategy without modifying database state. Returns a simulation_id, product metrics, minimum household fulfilment, completed kits, and validation status.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        strategy_id: {
          type: Type.STRING,
          enum: [
            "FCFS",
            "BALANCED_PROPORTIONAL",
            "COMPLETE_KIT_FOCUS",
            "COORDINATOR_PRIORITY",
          ],
          description: "Deterministic strategy identifier to simulate.",
        },
      },
      required: ["strategy_id"],
    },
  },
  {
    name: "compare_allocation_strategies",
    description:
      "Simulate and compare multiple deterministic allocation strategies side-by-side over the same snapshot to evaluate trade-offs in minimum household fulfilment, completed kits, and unmet demand.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        strategy_ids: {
          type: Type.ARRAY,
          items: {
            type: Type.STRING,
            enum: [
              "FCFS",
              "BALANCED_PROPORTIONAL",
              "COMPLETE_KIT_FOCUS",
              "COORDINATOR_PRIORITY",
            ],
          },
          description: "List of 2 to 4 strategies to compare.",
        },
      },
      required: ["strategy_ids"],
    },
  },
  {
    name: "validate_allocation",
    description:
      "Independently audit a previously simulated allocation plan by simulation_id for inventory conservation, non-negative stock, constraint compliance, and priority ordering.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        simulation_id: {
          type: Type.STRING,
          description: "The simulation_id returned by simulate_allocation or compare_allocation_strategies.",
        },
      },
      required: ["simulation_id"],
    },
  },
  {
    name: "get_unfulfilled_requirements",
    description:
      "Retrieve remaining unmet household product shortages for a specific simulation_id (or baseline shortage report if omitted).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        simulation_id: {
          type: Type.STRING,
          description: "Simulation ID to inspect unmet demand for.",
        },
      },
      required: ["simulation_id"],
    },
  },
];

const SimulateArgsSchema = z.object({
  strategy_id: StrategyIdSchema,
});

const CompareArgsSchema = z.object({
  strategy_ids: z.array(StrategyIdSchema).min(1).max(4),
});

const SimIdArgsSchema = z.object({
  simulation_id: z.string().min(1).max(120),
});

export class AllocationToolExecutor {
  private readonly snapshot: PlanningSnapshot;
  public readonly simulations = new Map<string, AllocationSimulationResult>();

  constructor(snapshot: PlanningSnapshot) {
    this.snapshot = snapshot;
  }

  public execute(
    toolName: string,
    rawArgs: Record<string, unknown>
  ): {
    status: "SUCCESS" | "REJECTED" | "ERROR";
    result: Record<string, unknown>;
    summary: string;
  } {
    if (!ALLOWED_ALLOCATION_TOOLS.has(toolName)) {
      return {
        status: "REJECTED",
        result: {
          error: `Tool "${toolName}" is not in the read-only planning allowlist. Stock mutations require human coordinator approval.`,
        },
        summary: `Blocked unauthorized tool call: ${toolName}`,
      };
    }

    try {
      switch (toolName) {
        case "get_confirmed_inventory": {
          const items = this.snapshot.inventory.map((i) => ({
            productId: i.productId,
            productName: i.productName,
            availableStock: i.availableStock,
            distributionUnit: i.distributionUnit,
            baseTotal: Number((i.availableStock * i.packageQuantity).toFixed(2)),
            baseUnit: i.baseUnit,
            requiresCooking: i.requiresCooking,
            compatibilityTag: i.compatibilityTag,
          }));
          return {
            status: "SUCCESS",
            result: {
              inventoryVersion: this.snapshot.inventoryVersion,
              products: items,
            },
            summary: `Inspected ${items.length} verified inventory SKUs (v${this.snapshot.inventoryVersion})`,
          };
        }

        case "get_confirmed_household_requirements": {
          const households = this.snapshot.households.map((h) => ({
            householdCode: h.householdCode,
            reportedSize: h.reportedHouseholdSize,
            approvedPriority: h.approvedPriority,
            requestOrder: h.requestOrder,
            requests: h.requests
              .filter((r) => r.confirmationStatus === "CONFIRMED")
              .map((r) => ({
                productId: r.productId,
                outstandingDemand: Math.max(
                  0,
                  r.requestedQuantity - r.fulfilledQuantity - r.reservedQuantity
                ),
                distributionUnit: r.distributionUnit,
                compatibilityTag: r.compatibilityTag,
              })),
          }));
          return {
            status: "SUCCESS",
            result: { households },
            summary: `Loaded confirmed requirements for ${households.length} anonymized households`,
          };
        }

        case "get_approved_constraints": {
          const constraints = this.snapshot.households.flatMap((h) =>
            h.constraints
              .filter((c) => c.approved)
              .map((c) => ({
                householdCode: h.householdCode,
                constraintType: c.constraintType,
                label: c.label,
                excludedRequiresCooking: c.excludedRequiresCooking,
                requiredCompatibilityTags: c.requiredCompatibilityTags,
              }))
          );
          return {
            status: "SUCCESS",
            result: { approvedConstraints: constraints },
            summary: `Verified ${constraints.length} human-approved operational constraints`,
          };
        }

        case "simulate_allocation": {
          const parsed = SimulateArgsSchema.safeParse(rawArgs);
          if (!parsed.success) {
            return {
              status: "REJECTED",
              result: { error: "Invalid strategy_id argument", details: parsed.error.flatten() },
              summary: "Rejected simulate_allocation due to invalid strategy_id",
            };
          }
          const sim = simulateAllocation(this.snapshot, parsed.data.strategy_id);
          this.simulations.set(sim.simulationId, sim);
          return {
            status: "SUCCESS",
            result: summarizeSimulationForLlm(sim),
            summary: `Simulated ${sim.strategyId} (${sim.simulationId}) — min fulfilment ${(sim.summary.minProductHouseholdFulfilment * 100).toFixed(2)}%, valid=${sim.validation.valid}`,
          };
        }

        case "compare_allocation_strategies": {
          const parsed = CompareArgsSchema.safeParse(rawArgs);
          if (!parsed.success) {
            return {
              status: "REJECTED",
              result: { error: "Invalid strategy_ids array", details: parsed.error.flatten() },
              summary: "Rejected compare_allocation_strategies due to invalid arguments",
            };
          }
          const sims = compareStrategies(this.snapshot, parsed.data.strategy_ids);
          for (const sim of sims) {
            this.simulations.set(sim.simulationId, sim);
          }
          return {
            status: "SUCCESS",
            result: {
              comparisons: sims.map(summarizeSimulationForLlm),
            },
            summary: `Compared ${sims.map((s) => s.strategyId).join(" vs ")}`,
          };
        }

        case "validate_allocation": {
          const parsed = SimIdArgsSchema.safeParse(rawArgs);
          if (!parsed.success) {
            return {
              status: "REJECTED",
              result: { error: "Missing or invalid simulation_id" },
              summary: "Rejected validate_allocation due to invalid simulation_id",
            };
          }
          const sim = this.simulations.get(parsed.data.simulation_id);
          if (!sim) {
            return {
              status: "REJECTED",
              result: {
                error: `Unknown simulation_id "${parsed.data.simulation_id}". Call simulate_allocation first.`,
              },
              summary: `Rejected validate_allocation: unknown simulation_id`,
            };
          }
          return {
            status: "SUCCESS",
            result: {
              simulationId: sim.simulationId,
              validation: sim.validation,
            },
            summary: `Validated ${sim.simulationId}: valid=${sim.validation.valid}, conserved=${sim.validation.inventoryConserved}`,
          };
        }

        case "get_unfulfilled_requirements": {
          const parsed = SimIdArgsSchema.safeParse(rawArgs);
          if (!parsed.success) {
            return {
              status: "REJECTED",
              result: { error: "Missing simulation_id" },
              summary: "Rejected get_unfulfilled_requirements: invalid args",
            };
          }
          const sim = this.simulations.get(parsed.data.simulation_id);
          if (!sim) {
            return {
              status: "REJECTED",
              result: { error: `Unknown simulation_id "${parsed.data.simulation_id}"` },
              summary: `Rejected get_unfulfilled_requirements: unknown simulation_id`,
            };
          }
          const unmetByProduct = sim.productMetrics
            .filter((m) => m.totalUnfulfilled > 0)
            .map((m) => ({
              productName: m.productName,
              unfulfilledUnits: m.totalUnfulfilled,
              distributionUnit: m.distributionUnit,
              unfulfilledBaseQty: Number((m.totalUnfulfilled * m.packageQuantity).toFixed(2)),
              baseUnit: m.baseUnit,
            }));
          const overallShortages = calculateShortageReport(this.snapshot).filter(
            (s) => s.netShortage > 0
          );
          return {
            status: "SUCCESS",
            result: {
              simulationId: sim.simulationId,
              unmetByProduct,
              overallNetShortages: overallShortages.map((s) => ({
                productName: s.productName,
                netShortage: s.netShortage,
                distributionUnit: s.distributionUnit,
              })),
            },
            summary: `Found ${unmetByProduct.length} product(s) with unmet demand in ${sim.simulationId}`,
          };
        }

        default:
          return {
            status: "REJECTED",
            result: { error: "Unknown tool" },
            summary: `Blocked unknown tool ${toolName}`,
          };
      }
    } catch (err) {
      return {
        status: "ERROR",
        result: { error: err instanceof Error ? err.message : "Tool execution failed" },
        summary: `Error executing ${toolName}`,
      };
    }
  }
}

export const TOOL_HUMAN_METADATA: Record<
  string,
  { title: string; phase: "INSPECT" | "SIMULATE" | "AUDIT" }
> = {
  get_confirmed_inventory: {
    title: "Inspected Verified Physical Stock",
    phase: "INSPECT",
  },
  get_confirmed_household_requirements: {
    title: "Read Anonymized Family Requests",
    phase: "INSPECT",
  },
  get_approved_constraints: {
    title: "Checked Family Safety & Cooking Rules",
    phase: "INSPECT",
  },
  simulate_allocation: {
    title: "Simulated Mathematical Allocation",
    phase: "SIMULATE",
  },
  compare_allocation_strategies: {
    title: "Compared Fairness Across Strategies",
    phase: "SIMULATE",
  },
  validate_allocation: {
    title: "Audited Conservation & Constraint Rules",
    phase: "AUDIT",
  },
  get_unfulfilled_requirements: {
    title: "Calculated Remaining Supply Deficits",
    phase: "AUDIT",
  },
};

/**
 * Extracts plain-English, verifiable observations directly from real tool outputs
 * so users see concrete evidence of what the agent discovered at every step.
 */
export function extractConcreteToolFindings(
  toolName: string,
  result: Record<string, unknown>
): string[] {
  try {
    if (toolName === "get_confirmed_inventory") {
      const products = (result.products as Array<{
        productName: string;
        availableStock: number;
        distributionUnit: string;
        baseTotal: number;
        baseUnit: string;
      }>) ?? [];
      const active = products.filter((p) => p.availableStock > 0);
      return active.slice(0, 4).map(
        (p) =>
          `${p.productName.split(" (")[0]}: ${p.availableStock} ${p.distributionUnit} (${p.baseTotal} ${p.baseUnit})`
      );
    }

    if (toolName === "get_confirmed_household_requirements") {
      const households = (result.households as Array<{
        householdCode: string;
        reportedSize: number;
        requests: Array<unknown>;
      }>) ?? [];
      return households.map(
        (h) =>
          `${h.householdCode} (family of ${h.reportedSize}): ${h.requests.length} verified supply request(s)`
      );
    }

    if (toolName === "get_approved_constraints") {
      const cons = (result.approvedConstraints as Array<{
        householdCode: string;
        label: string;
      }>) ?? [];
      if (cons.length === 0) return ["No special exclusions active."];
      return cons.map((c) => `${c.householdCode} → ${c.label}`);
    }

    if (toolName === "compare_allocation_strategies") {
      const comps = (result.comparisons as Array<{
        strategyId: string;
        summary: {
          minProductHouseholdFulfilmentPct: number;
          fullyCompletedKits: number;
          totalHouseholds: number;
        };
      }>) ?? [];
      return comps.map(
        (c) =>
          `${c.strategyId}: lowest family gets ${c.summary.minProductHouseholdFulfilmentPct}% · ${c.summary.fullyCompletedKits}/${c.summary.totalHouseholds} full kits`
      );
    }

    if (toolName === "simulate_allocation") {
      const summary = result.summary as
        | {
            minProductHouseholdFulfilmentPct: number;
            fullyCompletedKits: number;
            totalHouseholds: number;
          }
        | undefined;
      if (!summary) return [];
      return [
        `Strategy ${String(result.strategyId)}: lowest family floor = ${summary.minProductHouseholdFulfilmentPct}%, ${summary.fullyCompletedKits}/${summary.totalHouseholds} complete kits`,
      ];
    }

    if (toolName === "validate_allocation") {
      const v = result.validation as
        | {
            valid: boolean;
            inventoryConserved: boolean;
            noNegativeStock: boolean;
            constraintsRespected: boolean;
            prioritiesRespected: boolean;
          }
        | undefined;
      if (!v) return [];
      return [
        `Stock conserved: ${v.inventoryConserved ? "PASS" : "FAIL"} · Zero negative stock: ${v.noNegativeStock ? "PASS" : "FAIL"}`,
        `Family constraints honored: ${v.constraintsRespected ? "PASS" : "FAIL"} · Priority order: ${v.prioritiesRespected ? "PASS" : "FAIL"}`,
      ];
    }

    if (toolName === "get_unfulfilled_requirements") {
      const unmet = (result.unmetByProduct as Array<{
        productName: string;
        unfulfilledUnits: number;
        distributionUnit: string;
        unfulfilledBaseQty: number;
        baseUnit: string;
      }>) ?? [];
      if (unmet.length === 0) {
        return ["0 remaining supply deficits — all family requests covered."];
      }
      return unmet.map(
        (u) =>
          `Shortage: ${u.productName.split(" (")[0]} needs +${u.unfulfilledUnits} ${u.distributionUnit} (${u.unfulfilledBaseQty} ${u.baseUnit})`
      );
    }
  } catch {
    return [];
  }
  return [];
}

function summarizeSimulationForLlm(sim: AllocationSimulationResult) {
  return {
    simulationId: sim.simulationId,
    strategyId: sim.strategyId,
    strategyName: sim.strategyName,
    valid: sim.validation.valid,
    summary: {
      fullyCompletedKits: sim.summary.fullyCompletedKits,
      totalHouseholds: sim.summary.totalHouseholds,
      minProductHouseholdFulfilmentPct: Number(
        (sim.summary.minProductHouseholdFulfilment * 100).toFixed(2)
      ),
      normalizedLineFulfilmentPct: Number(
        (sim.summary.normalizedLineFulfilmentScore * 100).toFixed(2)
      ),
      scarceProductsCount: sim.summary.scarceProductsCount,
    },
    scarceProductBreakdown: sim.productMetrics
      .filter((m) => m.totalDemand > 0)
      .map((m) => ({
        productName: m.productName,
        available: `${m.availableInventory} ${m.distributionUnit}`,
        demand: `${m.totalDemand} ${m.distributionUnit}`,
        allocated: `${m.totalAllocated} ${m.distributionUnit}`,
        unfulfilled: `${m.totalUnfulfilled} ${m.distributionUnit}`,
        minHouseholdFulfilmentPct: Number((m.minHouseholdFulfilmentRatio * 100).toFixed(2)),
      })),
    tradeoffDisclosure: sim.tradeoffDisclosure,
  };
}
