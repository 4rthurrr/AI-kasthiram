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
import { analyzeDonationImage } from "@/lib/ai/donation-perception";
import { fetchCentreSnapshot } from "@/lib/repositories/centre-repository";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const ALLOWED_IMAGE_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const ALLOWED_AUDIO_MIME = new Set([
  "audio/webm",
  "audio/webm;codecs=opus",
  "audio/ogg",
  "audio/mp4",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
]);

const RequestSchema = z
  .object({
    text: z.string().max(1000).optional(),
    audioBase64: z.string().max(2_400_000).optional(),
    audioMimeType: z
      .string()
      .refine((m) => ALLOWED_AUDIO_MIME.has(m.toLowerCase()), {
        message: "Unsupported audio recording format",
      })
      .optional(),
    base64Data: z.string().min(20).max(3_200_000).optional(),
    mimeType: z
      .string()
      .refine((m) => ALLOWED_IMAGE_MIME.has(m), {
        message: "Only JPEG, PNG, and WebP images are supported",
      })
      .optional(),
    volunteerNote: z.string().max(400).optional(),
  })
  .refine(
    (d) =>
      Boolean(
        d.text?.trim() ||
          (d.audioBase64 && d.audioMimeType) ||
          (d.base64Data && d.mimeType)
      ),
    {
      message: "Provide a voice note, freehand donation list, or photo.",
    }
  );

export async function POST(req: Request) {
  const auth = await requireAuthenticatedMember();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (!isLiveAiAvailable()) {
    return NextResponse.json(
      {
        error:
          "Live Gemini AI is not configured on this server (GEMINI_API_KEY missing or disabled). Switch to Public Demo Mode to inspect recorded examples.",
        code: "LIVE_AI_UNAVAILABLE",
      },
      { status: 503 }
    );
  }

  const cfg = getGeminiConfig();

  try {
    const body = RequestSchema.parse(await req.json());

    // Atomic DB-backed quota check BEFORE calling Gemini
    const quota = await reserveLiveAiQuota(auth.session);
    if (!quota.allowed) {
      await logSanitizedAiRun(auth.session, {
        operationType: "DONATION_PERCEPTION",
        modelId: cfg.modelId,
        executionStatus: "QUOTA_BLOCKED",
        responseDurationMs: 0,
        validationStatus: "BLOCKED",
      });
      return NextResponse.json(
        {
          error: `Daily free-tier safety budget reached (${quota.reason}). Switch to Public Demo Mode or wait until UTC midnight.`,
          code: "QUOTA_BLOCKED",
          quota,
        },
        { status: 429 }
      );
    }

    const centreData = await fetchCentreSnapshot(auth.session);
    const catalogNames = centreData.snapshot.products.map((p) => p.name);

    const result = await analyzeDonationImage({
      text: body.text,
      audioBase64: body.audioBase64,
      audioMimeType: body.audioMimeType,
      base64Data: body.base64Data,
      mimeType: body.mimeType,
      catalogNames,
      volunteerNote: body.volunteerNote,
    });

    await logSanitizedAiRun(auth.session, {
      operationType: "DONATION_PERCEPTION",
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
        { error: "Invalid image upload payload (check format & 2.5 MB limit).", details: err.flatten() },
        { status: 400 }
      );
    }
    const classified = classifyGeminiError(err);
    await logSanitizedAiRun(auth.session, {
      operationType: "DONATION_PERCEPTION",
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
