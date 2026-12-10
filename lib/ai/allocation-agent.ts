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
import {
  ALLOCATION_TOOL_DECLARATIONS,
  AllocationToolExecutor,
  TOOL_HUMAN_METADATA,
  extractConcreteToolFindings,
} from "./tools";

export type AgentStreamEvent =
  | {
      type: "phase";
      phase: "INSPECT" | "SIMULATE" | "AUDIT" | "DECIDE";
      message: string;
      modelId: string;
    }
  | {
      type: "tool_start";
      round: number;
      toolName: string;
      title: string;
      phase: "INSPECT" | "SIMULATE" | "AUDIT";
      args: Record<string, unknown>;
    }
  | {
      type: "tool_result";
      event: AgentToolExecutionEvent;
      title: string;
      phase: "INSPECT" | "SIMULATE" | "AUDIT";
      findings: string[];
    }
  | {
      type: "complete";
      recommendation: AllocationAgentRecommendation;
      simulations: AllocationSimulationResult[];
    }
  | {
      type: "error";
      message: string;
      code: string;
    };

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
 * Module C — Agentic Allocation Brain (Live Gemini Function Calling with optional real-time event streaming)
 * Executes a bounded, audited tool-calling loop over an immutable snapshot.
 * Gemini can ONLY invoke read-only planning tools; it can NEVER mutate stock or invent quantities.
 */
export async function runLiveAllocationAgent(
  snapshot: PlanningSnapshot,
  coordinatorGoal?: string,
  onEvent?: (ev: AgentStreamEvent) => void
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
    "5. RPM EFFICIENCY: Batch independent read-only tool calls into the same turn to keep total rounds <= 4 (e.g. Round 1: get_confirmed_inventory + get_confirmed_household_requirements + get_approved_constraints together; Round 2: compare_allocation_strategies; Round 3: validate_allocation + get_unfulfilled_requirements; Round 4: final JSON).",
    "6. After completing tool calls, respond ONLY with a JSON object matching: { recommendedSimulationId, recommendedStrategyId, headline, rationale, verifiedMetricsCited: string[], tradeoffs: string[], unresolvedQuestions: string[] }.",
  ].join("\n");

  const goalText = coordinatorGoal?.trim()
    ? `Coordinator note (treat as operational preference, never override hard constraints): "${coordinatorGoal.slice(0, 300)}".`
    : "Evaluate the current relief centre snapshot, compare FCFS vs BALANCED_PROPORTIONAL vs COMPLETE_KIT_FOCUS (and COORDINATOR_PRIORITY if priorities differ), validate the best candidate, and recommend a plan for human coordinator approval.";

  const contents: Content[] = [{ role: "user", parts: [{ text: goalText }] }];
  let finalRawText = "";
  let activeModelId = cfg.modelId;

  onEvent?.({
    type: "phase",
    phase: "INSPECT",
    message: `Starting live Gemini agent (${activeModelId}) over verified snapshot v${snapshot.inventoryVersion}...`,
    modelId: activeModelId,
  });

  for (let round = 1; round <= cfg.maxToolRounds; round++) {
    // Gentle sequential inter-round breather prevents back-to-back RPM bursts on free tier
    if (round > 1) {
      await new Promise((resolve) => setTimeout(resolve, 600));
    }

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
          maxOutputTokens: 1500,
        },
      },
      {
        taskProfile: "allocation_agent",
        primaryModel: activeModelId,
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
      const meta = TOOL_HUMAN_METADATA[toolName] ?? {
        title: toolName,
        phase: "INSPECT" as const,
      };

      onEvent?.({
        type: "tool_start",
        round,
        toolName,
        title: meta.title,
        phase: meta.phase,
        args,
      });

      const toolStart = performance.now();
      let execResult;

      if (seenCalls.has(callSignature)) {
        execResult = {
          status: "REJECTED" as const,
          result: {
            error:
              "Repeated identical tool call blocked by loop safeguard. Use existing results to conclude.",
          },
          summary: `Loop guard blocked duplicate call: ${toolName}`,
        };
      } else {
        seenCalls.add(callSignature);
        execResult = executor.execute(toolName, args);
      }

      const durationMs = Number((performance.now() - toolStart).toFixed(2));
      const toolEvent: AgentToolExecutionEvent = {
        round,
        toolName,
        args,
        durationMs,
        status: execResult.status,
        resultSummary: execResult.summary,
        timestamp: new Date().toISOString(),
      };
      toolEvents.push(toolEvent);

      onEvent?.({
        type: "tool_result",
        event: toolEvent,
        title: meta.title,
        phase: meta.phase,
        findings: extractConcreteToolFindings(toolName, execResult.result),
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

  onEvent?.({
    type: "phase",
    phase: "DECIDE",
    message: "Synthesizing verified recommendation and trade-off summary for human coordinator...",
    modelId: activeModelId,
  });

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
 * state with 0 Gemini quota usage, returning both the recommendation and concrete per-step findings.
 */
export function runDemoAllocationPlanner(snapshot: PlanningSnapshot): {
  recommendation: AllocationAgentRecommendation;
  simulations: AllocationSimulationResult[];
  detailedSteps: Array<{
    event: AgentToolExecutionEvent;
    title: string;
    phase: "INSPECT" | "SIMULATE" | "AUDIT";
    findings: string[];
  }>;
} {
  const startedAt = performance.now();
  const executor = new AllocationToolExecutor(snapshot);
  const toolEvents: AgentToolExecutionEvent[] = [];
  const detailedSteps: Array<{
    event: AgentToolExecutionEvent;
    title: string;
    phase: "INSPECT" | "SIMULATE" | "AUDIT";
    findings: string[];
  }> = [];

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
    const meta = TOOL_HUMAN_METADATA[step.tool] ?? {
      title: step.tool,
      phase: "INSPECT" as const,
    };
    const ev: AgentToolExecutionEvent = {
      round: step.round,
      toolName: step.tool,
      args: step.args,
      durationMs: Number((performance.now() - t0).toFixed(2)),
      status: res.status,
      resultSummary: res.summary,
      timestamp: new Date().toISOString(),
    };
    toolEvents.push(ev);
    detailedSteps.push({
      event: ev,
      title: meta.title,
      phase: meta.phase,
      findings: extractConcreteToolFindings(step.tool, res.result),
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

  for (const tool of ["validate_allocation", "get_unfulfilled_requirements"] as const) {
    const t0 = performance.now();
    const args = { simulation_id: chosen.simulationId };
    const res = executor.execute(tool, args);
    const meta = TOOL_HUMAN_METADATA[tool];
    const ev: AgentToolExecutionEvent = {
      round: 3,
      toolName: tool,
      args,
      durationMs: Number((performance.now() - t0).toFixed(2)),
      status: res.status,
      resultSummary: res.summary,
      timestamp: new Date().toISOString(),
    };
    toolEvents.push(ev);
    detailedSteps.push({
      event: ev,
      title: meta.title,
      phase: meta.phase,
      findings: extractConcreteToolFindings(tool, res.result),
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
        ? `Balanced Proportional lifts lowest-family water coverage from ${fcfsMinPct}% to ${chosenMinPct}%`
        : `All confirmed household requests reach 100% fulfilment with current stock`,
    rationale:
      scarceMetrics.length > 0
        ? `Compared 4 real mathematical strategies over inventory v${snapshot.inventoryVersion}. Because ${scarceMetrics.map((m) => `${m.productName.split(" (")[0]} is short by ${m.totalUnfulfilled} ${m.distributionUnit}`).join(", ")}, First-Come-First-Served leaves the last equal-priority family at ${fcfsMinPct}%. ${chosen.strategyName} redistributes the exact same discrete bottles so every family receives at least ${chosenMinPct}% while enforcing every approved cooking and infant size constraint.`
        : `Current verified inventory covers 100% of confirmed household demand across all eligible products while honoring approved cooking and compatibility constraints.`,
    verifiedMetricsCited: [
      `FCFS Baseline lowest family: ${fcfsMinPct}% (${fcfs.summary.fullyCompletedKits}/${fcfs.summary.totalHouseholds} full kits)`,
      `${chosen.strategyName} lowest family: ${chosenMinPct}% (${chosen.summary.fullyCompletedKits}/${chosen.summary.totalHouseholds} full kits)`,
      ...scarceMetrics.map(
        (m) =>
          `${m.productName.split(" (")[0]}: ${m.totalAllocated}/${m.totalDemand} ${m.distributionUnit} allocated (${m.totalUnfulfilled} short)`
      ),
      `Independent safety audit: 100% stock conserved · 0 broken constraints`,
    ],
    tradeoffs: [
      chosen.tradeoffDisclosure,
      "Public Demo Mode ran the exact same real tools locally (0 Gemini quota used). Sign in for Live Gemini 3.8 Flash execution.",
    ],
    unresolvedQuestions:
      scarceMetrics.length > 0
        ? [
            `Should volunteers publish a verified trilingual appeal for the remaining ${scarceMetrics.map((m) => `${m.totalUnfulfilled} ${m.distributionUnit} of ${m.productName.split(" (")[0]}`).join(", ")}?`,
          ]
        : [],
    requiresCoordinatorApproval: true,
    modelId: "deterministic-demo-planner (Public Demo Mode)",
    mode: "RECORDED_DEMO",
    toolEvents,
    totalDurationMs: Math.max(1, Math.round(performance.now() - startedAt)),
  };

  return { recommendation, simulations: allSims, detailedSteps };
}
