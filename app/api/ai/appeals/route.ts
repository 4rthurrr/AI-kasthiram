import { NextResponse } from "next/server";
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
import { generateMultilingualAppeal } from "@/lib/ai/shortage-intelligence";
import { fetchCentreSnapshot } from "@/lib/repositories/centre-repository";
import { calculateShortageReport } from "@/lib/allocation/engine";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST() {
  const auth = await requireAuthenticatedMember();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (!isLiveAiAvailable()) {
    return NextResponse.json(
      {
        error:
          "Live Gemini AI is not configured on this server. Switch to Public Demo Mode for verified multilingual templates.",
        code: "LIVE_AI_UNAVAILABLE",
      },
      { status: 503 }
    );
  }

  const cfg = getGeminiConfig();

  try {
    const quota = await reserveLiveAiQuota(auth.session);
    if (!quota.allowed) {
      await logSanitizedAiRun(auth.session, {
        operationType: "SHORTAGE_APPEAL",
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
    const shortages = calculateShortageReport(centreData.snapshot);

    const result = await generateMultilingualAppeal({
      centreName: centreData.snapshot.centreName,
      shortages,
    });

    await logSanitizedAiRun(auth.session, {
      operationType: "SHORTAGE_APPEAL",
      modelId: result.modelId,
      executionStatus: "SUCCESS",
      responseDurationMs: result.durationMs,
      validationStatus: "PASSED",
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
    });

    return NextResponse.json({
      mode: "LIVE_GEMINI",
      quota,
      appeal: result.appeal,
      shortages,
    });
  } catch (err) {
    const classified = classifyGeminiError(err);
    await logSanitizedAiRun(auth.session, {
      operationType: "SHORTAGE_APPEAL",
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
