import { NextResponse } from "next/server";
import { z } from "zod";
import {
  logSanitizedAiRun,
  requireAuthenticatedMember,
  reserveLiveAiQuota,
} from "@/lib/security/auth";
import {
  classifyGeminiError,
  getGeminiConfig,
  isLiveAiAvailable,
} from "@/lib/ai/client";
import { runLiveAllocationAgent } from "@/lib/ai/allocation-agent";
import { fetchCentreSnapshot } from "@/lib/repositories/centre-repository";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const RequestSchema = z.object({
  coordinatorGoal: z.string().max(300).optional(),
});

export async function POST(req: Request) {
  const auth = await requireAuthenticatedMember();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (!isLiveAiAvailable()) {
    return NextResponse.json(
      {
        error:
          "Live Gemini AI is not configured on this server. Switch to Public Demo Mode to run the deterministic tool-execution planner.",
        code: "LIVE_AI_UNAVAILABLE",
      },
      { status: 503 }
    );
  }

  const cfg = getGeminiConfig();

  try {
    const body = RequestSchema.parse(await req.json().catch(() => ({})));
    const quota = await reserveLiveAiQuota(auth.session);
    if (!quota.allowed) {
      await logSanitizedAiRun(auth.session, {
        operationType: "ALLOCATION_AGENT",
        modelId: cfg.modelId,
        executionStatus: "QUOTA_BLOCKED",
        responseDurationMs: 0,
        validationStatus: "BLOCKED",
      });
      return NextResponse.json(
        { error: `Daily AI quota limit reached (${quota.reason}).`, code: "QUOTA_BLOCKED" },
        { status: 429 }
      );
    }

    const centreData = await fetchCentreSnapshot(auth.session);
    const result = await runLiveAllocationAgent(
      centreData.snapshot,
      body.coordinatorGoal
    );

    await logSanitizedAiRun(auth.session, {
      operationType: "ALLOCATION_AGENT",
      modelId: result.recommendation.modelId,
      executionStatus: "SUCCESS",
      responseDurationMs: result.recommendation.totalDurationMs,
      toolCallSummary: result.recommendation.toolEvents.map((e) => ({
        round: e.round,
        toolName: e.toolName,
        status: e.status,
        durationMs: e.durationMs,
      })),
      validationStatus: "PASSED",
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
    });

    return NextResponse.json({
      mode: "LIVE_GEMINI",
      quota,
      recommendation: result.recommendation,
      simulations: result.simulations,
      inventoryVersion: centreData.snapshot.inventoryVersion,
    });
  } catch (err) {
    const classified = classifyGeminiError(err);
    await logSanitizedAiRun(auth.session, {
      operationType: "ALLOCATION_AGENT",
      modelId: cfg.modelId,
      executionStatus:
        classified.code === "RATE_LIMITED"
          ? "RATE_LIMITED"
          : classified.code === "TIMEOUT"
            ? "TIMEOUT"
            : "FAILED",
      responseDurationMs: 0,
      validationStatus: "FAILED",
    });
    return NextResponse.json(
      { error: classified.message, code: classified.code },
      { status: classified.status }
    );
  }
}
