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
import { analyzeHouseholdRequest } from "@/lib/ai/household-understanding";
import { fetchCentreSnapshot } from "@/lib/repositories/centre-repository";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const ALLOWED_MEDIA_MIME = new Set([
  "audio/webm",
  "audio/mp3",
  "audio/mpeg",
  "audio/wav",
  "audio/ogg",
  "audio/mp4",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const RequestSchema = z
  .object({
    text: z.string().max(2000).optional(),
    mediaBase64: z.string().max(3_200_000).optional(),
    mediaMimeType: z
      .string()
      .refine((m) => ALLOWED_MEDIA_MIME.has(m), {
        message: "Unsupported audio/image MIME type",
      })
      .optional(),
    suggestedCode: z
      .string()
      .min(2)
      .max(24)
      .regex(/^[A-Za-z0-9_-]+$/)
      .default("HH-NEW"),
  })
  .refine((d) => Boolean(d.text?.trim() || d.mediaBase64), {
    message: "Provide multilingual text, audio, or a handwritten request image.",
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
          "Live Gemini AI is not configured on this server. Switch to Public Demo Mode to test recorded Sinhala/Tamil/code-mix samples.",
        code: "LIVE_AI_UNAVAILABLE",
      },
      { status: 503 }
    );
  }

  const cfg = getGeminiConfig();

  try {
    const body = RequestSchema.parse(await req.json());
    const quota = await reserveLiveAiQuota(auth.session);
    if (!quota.allowed) {
      await logSanitizedAiRun(auth.session, {
        operationType: "HOUSEHOLD_UNDERSTANDING",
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
    const catalogDescription = centreData.snapshot.products
      .map(
        (p) =>
          `${p.name} [unit: ${p.distributionUnit}, ${p.packageQuantity} ${p.baseUnit}${p.compatibilityTag ? `, tag: ${p.compatibilityTag}` : ""}]`
      )
      .join("; ");

    const result = await analyzeHouseholdRequest({
      text: body.text,
      mediaBase64: body.mediaBase64,
      mediaMimeType: body.mediaMimeType,
      suggestedCode: body.suggestedCode.toUpperCase(),
      catalogDescription,
    });

    await logSanitizedAiRun(auth.session, {
      operationType: "HOUSEHOLD_UNDERSTANDING",
      modelId: result.modelId,
      executionStatus: "SUCCESS",
      responseDurationMs: result.durationMs,
      validationStatus: "PASSED",
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
    });

    return NextResponse.json({
      mode: "LIVE_GEMINI",
      modelId: result.modelId,
      durationMs: result.durationMs,
      quota,
      extraction: result.extraction,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid household extraction request.", details: err.flatten() },
        { status: 400 }
      );
    }
    const classified = classifyGeminiError(err);
    await logSanitizedAiRun(auth.session, {
      operationType: "HOUSEHOLD_UNDERSTANDING",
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
