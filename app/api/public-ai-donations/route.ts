import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { classifyGeminiError, isLiveAiAvailable } from "@/lib/ai/client";
import { analyzeDonationImage } from "@/lib/ai/donation-perception";
import { DEMO_PRODUCTS } from "@/lib/demo/fixtures";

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

const PublicDonationExtractSchema = z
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
      message: "Speak a voice note, type donated items, or upload an optional photo.",
    }
  );

/**
 * Quota-protected public read-only Gemini Vision endpoint for real uploaded photos in Sandbox mode.
 * - Never writes to Supabase operational inventory (read-only analysis only).
 * - Protected by atomic Supabase `reserve_public_ai_quota` (shared 30/day free-tier safety cap)
 *   and the sequential RPM-balanced Flash router.
 */
export async function POST(req: Request) {
  if (!isLiveAiAvailable()) {
    return NextResponse.json(
      {
        error: "Live Gemini Vision is not configured on this server.",
        code: "LIVE_AI_UNAVAILABLE",
      },
      { status: 503 }
    );
  }

  try {
    const body = PublicDonationExtractSchema.parse(await req.json());

    // Enforce atomic public daily AI quota BEFORE invoking Gemini
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (url && key) {
      const supabase = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const dailyLimit = Number(
        process.env.AI_MAX_PUBLIC_REQUESTS_PER_DAY ?? 30
      );
      const { data, error } = await supabase.rpc("reserve_public_ai_quota", {
        p_daily_limit: dailyLimit,
      });
      if (error || !(data as { allowed?: boolean } | null)?.allowed) {
        return NextResponse.json(
          {
            error:
              "Public daily Vision quota reached. Sign in to Live Mode or verify items manually below.",
            code: "PUBLIC_QUOTA_REACHED",
          },
          { status: 429 }
        );
      }
    }

    const catalogNames = DEMO_PRODUCTS.map((p) => p.name);
    const result = await analyzeDonationImage({
      text: body.text,
      audioBase64: body.audioBase64,
      audioMimeType: body.audioMimeType,
      base64Data: body.base64Data,
      mimeType: body.mimeType,
      catalogNames,
      volunteerNote: body.volunteerNote,
    });

    return NextResponse.json({
      mode: "LIVE_GEMINI",
      modelId: result.modelId,
      durationMs: result.durationMs,
      extraction: result.extraction,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid image upload (JPEG, PNG, or WebP under 2.4 MB required)." },
        { status: 400 }
      );
    }
    const classified = classifyGeminiError(err);
    return NextResponse.json(
      { error: classified.message, code: classified.code },
      { status: classified.status }
    );
  }
}
