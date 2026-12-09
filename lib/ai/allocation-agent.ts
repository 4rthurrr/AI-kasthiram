import type { Content } from "@google/genai";
import { z } from "zod";
import {
  type AgentToolExecutionEvent,
  type AllocationAgentRecommendation,
  AllocationAgentRecommendationSchema,
} from "@/lib/schemas/ai";
import {
  type AllocationSimulationResult,
  type PlanningSnapshot,
  StrategyIdSchema,
} from "@/lib/schemas/domain";
import {
  createGeminiClient,
  generateContentWithFreeFallback,
  getGeminiConfig,
} from "./client";
import { ALLOCATION_TOOL_DECLARATIONS, AllocationToolExecutor } from "./tools";

const FinalRecommendationJsonSchema = z.object({
  recommendedSimulationId: z.string().min(1),
  recommendedStrategyId: StrategyIdSchema,
  headline: z.string().min(1),
  rationale: z.string().min(1),
  verifiedMetricsCited: z.array(z.string()),
  tradeoffs: z.array(z.string()),
  unresolvedQuestions: z.array(z.string()),
});

/**
 * Module C — Agentic Allocation Brain (Live Gemini Function Calling)
 * Executes a bounded, audited tool-calling loop over an immutable snapshot.
 * Gemini can ONLY invoke read-only planning tools; it can NEVER mutate stock or invent quantities.
 */
export async function runLiveAllocationAgent(
  snapshot: PlanningSnapshot,
  coordinatorGoal?: string
): Promise<{
  recommendation: AllocationAgentRecommendation;
  simulations: AllocationSimulationResult[];
  usage: { inputTokens: number | null; outputTokens: number | null };
}> {
  const startedAt = performance.now();
  const cfg = getGeminiConfig();
  const ai = createGeminiClient();
  const executor = new AllocationToolExecutor(snapshot);
  const toolEvents: AgentToolExecutionEvent[] = [];
  const seenCalls = new Set<string>();

  let totalInputTokens = 0;
  let totalOutputTokens = 0;

  const systemInstruction = [
    "You are Module C (Agentic Allocation Brain) for ReliefKit AI.",
    "You MUST use the provided real planning tools to inspect confirmed inventory, household requests, approved constraints, simulate strategies, compare trade-offs, and validate the recommended simulation.",
    "STRICT SAFETY & INTEGRITY RULES:",
    "1. NEVER invent allocation quantities or override human-approved constraints or priorities.",
    "2. You MUST execute compare_allocation_strategies or simulate_allocation and validate_allocation before giving your final recommendation.",
    "3. Your recommendedSimulationId MUST match a real simulationId returned by a tool call in this session.",
    "4. Always cite exact verified metrics returned by the tools (do not sum incompatible units like litres + kg + soap bars).",
    "5. After completing tool calls, respond ONLY with a JSON object matching: { recommendedSimulationId, recommendedStrategyId, headline, rationale, verifiedMetricsCited: string[], tradeoffs: string[], unresolvedQuestions: string[] }.",
  ].join("\n");

  const goalText = coordinatorGoal?.trim()
    ? `Coordinator note (treat as operational preference, never override hard constraints): "${coordinatorGoal.slice(0, 300)}".`
    : "Evaluate the current relief centre snapshot, compare FCFS vs BALANCED_PROPORTIONAL vs COMPLETE_KIT_FOCUS (and COORDINATOR_PRIORITY if priorities differ), validate the best candidate, and recommend a plan for human coordinator approval.";

  const contents: Content[] = [{ role: "user", parts: [{ text: goalText }] }];
  let finalRawText = "";
  let activeModelId = cfg.modelId;

  for (let round = 1; round <= cfg.maxToolRounds; round++) {
    const elapsed = performance.now() - startedAt;
    if (elapsed >= cfg.timeoutMs) {
      throw new Error(`Allocation agent timed out during round ${round}`);
    }

    const remainingTimeout = Math.max(8_000, cfg.timeoutMs - elapsed);
    const { response, modelUsed } = await generateContentWithFreeFallback(
      ai,
      {
        contents,
        config: {
          systemInstruction,
          tools: [{ functionDeclarations: ALLOCATION_TOOL_DECLARATIONS }],
          temperature: 0.1,
          maxOutputTokens: 1200,
        },
      },
      {
        primaryModel: activeModelId,
        fallbackModel: activeModelId === cfg.modelId ? cfg.fallbackModelId : null,
        timeoutMs: remainingTimeout,
        label: `Gemini Allocation Agent round ${round}`,
      }
    );
    activeModelId = modelUsed;

    totalInputTokens += response.usageMetadata?.promptTokenCount ?? 0;
    totalOutputTokens += response.usageMetadata?.candidatesTokenCount ?? 0;

    const candidateContent = response.candidates?.[0]?.content;
    const functionCalls = response.functionCalls ?? [];

    if (functionCalls.length === 0) {
      finalRawText = response.text?.trim() ?? "";
      break;
    }

    if (candidateContent) {
      contents.push(candidateContent);
    }

    const functionResponseParts = [];

    for (const call of functionCalls) {
      const toolName = call.name ?? "unknown_tool";
      const args = (call.args ?? {}) as Record<string, unknown>;
      const callSignature = `${toolName}:${JSON.stringify(args)}`;

      const toolStart = performance.now();
      let execResult;

      if (seenCalls.has(callSignature)) {
        execResult = {
          status: "REJECTED" as const,
          result: {
            error: "Repeated identical tool call blocked by loop safeguard. Use existing results to conclude.",
          },
          summary: `Loop guard blocked duplicate call: ${toolName}`,
        };
      } else {
        seenCalls.add(callSignature);
        execResult = executor.execute(toolName, args);
      }

      const durationMs = Number((performance.now() - toolStart).toFixed(2));
      toolEvents.push({
        round,
        toolName,
        args,
        durationMs,
        status: execResult.status,
        resultSummary: execResult.summary,
        timestamp: new Date().toISOString(),
      });

      functionResponseParts.push({
        functionResponse: {
          name: toolName,
          response: execResult.result,
        },
      });
    }

    contents.push({
      role: "user",
      parts: functionResponseParts,
    });
  }

  // Ensure baseline & balanced simulations exist in cache even if model stopped early
  if (executor.simulations.size === 0) {
    executor.execute("compare_allocation_strategies", {
      strategy_ids: ["FCFS", "BALANCED_PROPORTIONAL", "COMPLETE_KIT_FOCUS"],
    });
  }

  const allSims = Array.from(executor.simulations.values());
  const defaultBest =
    allSims.find(
      (s) => s.strategyId === "BALANCED_PROPORTIONAL" && s.validation.valid
    ) ??
    allSims.find((s) => s.validation.valid) ??
    allSims[0];

  // Parse final JSON cleanly (strip optional markdown fences)
  let parsedFinal: z.infer<typeof FinalRecommendationJsonSchema> | null = null;
  if (finalRawText) {
    try {
      const cleaned = finalRawText
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();
      const firstBrace = cleaned.indexOf("{");
      const lastBrace = cleaned.lastIndexOf("}");
      if (firstBrace >= 0 && lastBrace > firstBrace) {
        const jsonObj = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
        const res = FinalRecommendationJsonSchema.safeParse(jsonObj);
        if (res.success && executor.simulations.has(res.data.recommendedSimulationId)) {
          parsedFinal = res.data;
        }
      }
    } catch {
      parsedFinal = null;
    }
  }

  const chosenSim = parsedFinal
    ? executor.simulations.get(parsedFinal.recommendedSimulationId) ?? defaultBest
    : defaultBest;

  const recommendation: AllocationAgentRecommendation =
    AllocationAgentRecommendationSchema.parse({
      recommendedSimulationId: chosenSim.simulationId,
      recommendedStrategyId: chosenSim.strategyId,
      headline:
        parsedFinal?.headline ??
        `Recommended ${chosenSim.strategyName} (${chosenSim.simulationId})`,
      rationale:
        parsedFinal?.rationale ??
        `Verified via deterministic simulation tools over inventory v${snapshot.inventoryVersion}. Minimum product household fulfilment is ${(chosenSim.summary.minProductHouseholdFulfilment * 100).toFixed(2)}% with ${chosenSim.summary.fullyCompletedKits}/${chosenSim.summary.totalHouseholds} fully completed kits.`,
      verifiedMetricsCited:
        parsedFinal?.verifiedMetricsCited?.length
          ? parsedFinal.verifiedMetricsCited
          : [
              `Minimum household product fulfilment: ${(chosenSim.summary.minProductHouseholdFulfilment * 100).toFixed(2)}%`,
              `Fully completed kits: ${chosenSim.summary.fullyCompletedKits}/${chosenSim.summary.totalHouseholds}`,
              `Validation passed: inventoryConserved=${chosenSim.validation.inventoryConserved}`,
            ],
      tradeoffs:
        parsedFinal?.tradeoffs?.length
          ? parsedFinal.tradeoffs
          : [chosenSim.tradeoffDisclosure],
      unresolvedQuestions: parsedFinal?.unresolvedQuestions ?? [],
      requiresCoordinatorApproval: true,
      modelId: activeModelId,
      mode: "LIVE_GEMINI",
      toolEvents,
      totalDurationMs: Math.round(performance.now() - startedAt),
    });

  return {
    recommendation,
    simulations: allSims,
    usage: {
      inputTokens: totalInputTokens || null,
      outputTokens: totalOutputTokens || null,
    },
  };
}

/**
 * Deterministic Tool-Execution Demo Runner for Public Demo Mode.
 * Executes the EXACT same real AllocationToolExecutor tools against the visitor's live sandbox
 * state with 0 Gemini quota usage, clearly labeled as mode: "RECORDED_DEMO".
 */
export function runDemoAllocationPlanner(snapshot: PlanningSnapshot): {
  recommendation: AllocationAgentRecommendation;
  simulations: AllocationSimulationResult[];
} {
  const startedAt = performance.now();
  const executor = new AllocationToolExecutor(snapshot);
  const toolEvents: AgentToolExecutionEvent[] = [];

  const steps: Array<{ round: number; tool: string; args: Record<string, unknown> }> = [
    { round: 1, tool: "get_confirmed_inventory", args: {} },
    { round: 1, tool: "get_confirmed_household_requirements", args: {} },
    { round: 1, tool: "get_approved_constraints", args: {} },
    {
      round: 2,
      tool: "compare_allocation_strategies",
      args: {
        strategy_ids: [
          "FCFS",
          "BALANCED_PROPORTIONAL",
          "COMPLETE_KIT_FOCUS",
          "COORDINATOR_PRIORITY",
        ],
      },
    },
  ];

  for (const step of steps) {
    const t0 = performance.now();
    const res = executor.execute(step.tool, step.args);
    toolEvents.push({
      round: step.round,
      toolName: step.tool,
      args: step.args,
      durationMs: Number((performance.now() - t0).toFixed(2)),
      status: res.status,
      resultSummary: res.summary,
      timestamp: new Date().toISOString(),
    });
  }

  const allSims = Array.from(executor.simulations.values());
  const fcfs = allSims.find((s) => s.strategyId === "FCFS")!;
  const balanced = allSims.find((s) => s.strategyId === "BALANCED_PROPORTIONAL")!;
  const hasMixedPriorities =
    new Set(snapshot.households.map((h) => h.approvedPriority)).size > 1;
  const chosen = hasMixedPriorities
    ? allSims.find((s) => s.strategyId === "COORDINATOR_PRIORITY") ?? balanced
    : balanced;

  // Round 3: validate & inspect shortages on recommended simulation
  for (const tool of ["validate_allocation", "get_unfulfilled_requirements"] as const) {
    const t0 = performance.now();
    const args = { simulation_id: chosen.simulationId };
    const res = executor.execute(tool, args);
    toolEvents.push({
      round: 3,
      toolName: tool,
      args,
      durationMs: Number((performance.now() - t0).toFixed(2)),
      status: res.status,
      resultSummary: res.summary,
      timestamp: new Date().toISOString(),
    });
  }

  const scarceMetrics = chosen.productMetrics.filter((m) => m.totalUnfulfilled > 0);
  const fcfsMinPct = (fcfs.summary.minProductHouseholdFulfilment * 100).toFixed(2);
  const chosenMinPct = (chosen.summary.minProductHouseholdFulfilment * 100).toFixed(2);

  const recommendation: AllocationAgentRecommendation = {
    recommendedSimulationId: chosen.simulationId,
    recommendedStrategyId: chosen.strategyId,
    headline: hasMixedPriorities
      ? `Coordinator Priority Tiered selected (${chosenMinPct}% min floor across tiers)`
      : scarceMetrics.length > 0
        ? `Balanced Proportional raises minimum household fulfilment from ${fcfsMinPct}% to ${chosenMinPct}%`
        : `All confirmed household requests can be 100% fulfilled with current verified stock`,
    rationale:
      scarceMetrics.length > 0
        ? `Public Demo Mode deterministic tool trace: Compared 4 allocation strategies over inventory v${snapshot.inventoryVersion}. Under scarcity (${scarceMetrics.map((m) => `${m.productName}: ${m.totalUnfulfilled} ${m.distributionUnit} short`).join("; ")}), ${chosen.strategyName} lifts the lowest household fulfilment from ${fcfsMinPct}% (FCFS baseline) to ${chosenMinPct}% while allocating the exact same total physical units and respecting all approved household constraints.`
        : `Public Demo Mode deterministic tool trace: Current verified inventory covers 100% of confirmed household demand across all eligible products while respecting approved cooking and compatibility constraints.`,
    verifiedMetricsCited: [
      `FCFS Baseline min household fulfilment: ${fcfsMinPct}% (${fcfs.summary.fullyCompletedKits}/${fcfs.summary.totalHouseholds} complete kits)`,
      `${chosen.strategyName} min household fulfilment: ${chosenMinPct}% (${chosen.summary.fullyCompletedKits}/${chosen.summary.totalHouseholds} complete kits)`,
      ...scarceMetrics.map(
        (m) =>
          `${m.productName}: ${m.totalAllocated}/${m.totalDemand} ${m.distributionUnit} allocated (${m.totalUnfulfilled} short)`
      ),
      `Independent validation: valid=${chosen.validation.valid}, inventoryConserved=${chosen.validation.inventoryConserved}`,
    ],
    tradeoffs: [
      chosen.tradeoffDisclosure,
      "Public Demo Mode ran real deterministic tools locally (0 Gemini quota used). Sign in to Live Mode to execute live Gemini function calling.",
    ],
    unresolvedQuestions:
      scarceMetrics.length > 0
        ? [
            `Should a multilingual donor appeal be drafted immediately for the remaining ${scarceMetrics.map((m) => `${m.totalUnfulfilled} ${m.distributionUnit} of ${m.productName}`).join(", ")}?`,
          ]
        : [],
    requiresCoordinatorApproval: true,
    modelId: "deterministic-demo-planner (Public Demo Mode)",
    mode: "RECORDED_DEMO",
    toolEvents,
    totalDurationMs: Math.max(1, Math.round(performance.now() - startedAt)),
  };

  return { recommendation, simulations: allSims };
}
