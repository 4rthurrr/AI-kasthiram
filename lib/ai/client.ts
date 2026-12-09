import { GoogleGenAI, type GenerateContentParameters, type GenerateContentResponse } from "@google/genai";

// Strict allowlist of free-tier Flash-class models — never auto-switches to paid models
const FREE_FLASH_ALLOWLIST = new Set([
  "gemini-3.8-flash",
  "gemini-3.7-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3-flash-preview",
  "gemini-flash-latest",
  "gemini-flash-lite-latest",
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
]);

export interface GeminiRuntimeConfig {
  apiKeyConfigured: boolean;
  liveAiEnabled: boolean;
  modelId: string;
  fallbackModelId: string | null;
  maxToolRounds: number;
  timeoutMs: number;
}

export function getGeminiConfig(): GeminiRuntimeConfig {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? "";
  const liveAiEnabled =
    (process.env.LIVE_AI_ENABLED ?? "true").toLowerCase() !== "false";
  const modelId = process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
  const rawFallback =
    process.env.GEMINI_FALLBACK_MODEL?.trim() || "gemini-3.5-flash";
  const fallbackModelId =
    rawFallback &&
    rawFallback !== modelId &&
    FREE_FLASH_ALLOWLIST.has(rawFallback)
      ? rawFallback
      : null;

  const maxToolRounds = Math.min(
    10,
    Math.max(2, Number(process.env.AI_MAX_TOOL_ROUNDS ?? 6))
  );
  const timeoutMs = Math.min(
    55_000,
    Math.max(5_000, Number(process.env.AI_TIMEOUT_MS ?? 45_000))
  );

  return {
    apiKeyConfigured: apiKey.length > 0,
    liveAiEnabled,
    modelId,
    fallbackModelId,
    maxToolRounds,
    timeoutMs,
  };
}

export function isLiveAiAvailable(): boolean {
  const cfg = getGeminiConfig();
  return cfg.apiKeyConfigured && cfg.liveAiEnabled;
}

export function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured on the server. Add a free-tier Google AI Studio key or switch to Public Demo Mode."
    );
  }
  return new GoogleGenAI({ apiKey });
}

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label = "Gemini API request"
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${label} timed out after ${timeoutMs} ms`)),
          timeoutMs
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function isTransientHighDemandError(err: unknown): boolean {
  const lower = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    lower.includes("503") ||
    lower.includes("unavailable") ||
    lower.includes("high demand") ||
    lower.includes("overloaded") ||
    lower.includes("timed out") ||
    lower.includes("timeout")
  );
}

/**
 * Calls Gemini with primary free-tier model (e.g., gemini-3.8-flash) and transparently
 * falls back ONLY on transient 503/timeout congestion to an allowlisted free-tier Flash
 * model (e.g., gemini-3.5-flash). Always reports the exact modelId that actually executed.
 */
export async function generateContentWithFreeFallback(
  ai: GoogleGenAI,
  paramsWithoutModel: Omit<GenerateContentParameters, "model">,
  options: {
    primaryModel?: string;
    fallbackModel?: string | null;
    timeoutMs: number;
    label: string;
  }
): Promise<{
  response: GenerateContentResponse;
  modelUsed: string;
  fallbackTriggered: boolean;
}> {
  const cfg = getGeminiConfig();
  const primary = options.primaryModel ?? cfg.modelId;
  const fallback =
    options.fallbackModel !== undefined ? options.fallbackModel : cfg.fallbackModelId;

  const primaryTimeout = fallback
    ? Math.min(18_000, Math.max(8_000, Math.floor(options.timeoutMs * 0.45)))
    : options.timeoutMs;

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        ...paramsWithoutModel,
        model: primary,
      }),
      primaryTimeout,
      `${options.label} (${primary})`
    );
    return { response, modelUsed: primary, fallbackTriggered: false };
  } catch (primaryErr) {
    if (!fallback || !isTransientHighDemandError(primaryErr)) {
      throw primaryErr;
    }
    const fallbackTimeout = Math.max(10_000, options.timeoutMs - primaryTimeout + 5_000);
    const response = await withTimeout(
      ai.models.generateContent({
        ...paramsWithoutModel,
        model: fallback,
      }),
      fallbackTimeout,
      `${options.label} (${fallback} fallback)`
    );
    return { response, modelUsed: fallback, fallbackTriggered: true };
  }
}

export function classifyGeminiError(err: unknown): {
  status: number;
  code: "RATE_LIMITED" | "TIMEOUT" | "AUTH_INVALID" | "MODEL_UNAVAILABLE" | "AI_ERROR";
  message: string;
} {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes("429") || lower.includes("resource_exhausted") || lower.includes("rate limit") || lower.includes("quota")) {
    return {
      status: 429,
      code: "RATE_LIMITED",
      message:
        "Gemini free-tier rate limit reached. Wait briefly or switch to Public Demo Mode — no paid upgrade will occur.",
    };
  }
  if (lower.includes("timed out") || lower.includes("timeout")) {
    return {
      status: 504,
      code: "TIMEOUT",
      message: "Gemini API request exceeded the bounded timeout window.",
    };
  }
  if (lower.includes("401") || lower.includes("403") || lower.includes("api key") || lower.includes("permission")) {
    return {
      status: 503,
      code: "AUTH_INVALID",
      message: "Gemini API credentials are missing or invalid on the server.",
    };
  }
  if (lower.includes("404") || lower.includes("not found")) {
    return {
      status: 503,
      code: "MODEL_UNAVAILABLE",
      message: `Configured GEMINI_MODEL (${getGeminiConfig().modelId}) was not found. Update GEMINI_MODEL to an active free-tier Flash model.`,
    };
  }
  return {
    status: 502,
    code: "AI_ERROR",
    message: "Gemini API call failed cleanly. You can retry or switch to Public Demo Mode.",
  };
}
