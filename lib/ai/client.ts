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

function isFallbackEligibleError(err: unknown): boolean {
  const lower = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    lower.includes("429") ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota") ||
    lower.includes("503") ||
    lower.includes("500") ||
    lower.includes("404") ||
    lower.includes("not_found") ||
    lower.includes("not found") ||
    lower.includes("no longer available") ||
    lower.includes("unavailable") ||
    lower.includes("high demand") ||
    lower.includes("overloaded") ||
    lower.includes("timed out") ||
    lower.includes("timeout")
  );
}

function isQuotaExhaustedError(err: unknown): boolean {
  const lower = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return lower.includes("429") || lower.includes("resource_exhausted") || lower.includes("quota");
}

// Short in-memory cooldown so once a free-tier model hits its per-model RPD limit (e.g. 20/day),
// subsequent requests skip straight to the next free-tier Flash model without waiting.
const modelCooldownUntil = new Map<string, number>();

// Active verified free-tier Flash fallback chain (excludes deprecated 2.5 models)
const SECONDARY_FREE_FLASH_CHAIN = [
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.7-flash",
  "gemini-flash-latest",
];

/**
 * Calls Gemini with primary free-tier model (e.g., gemini-3.8-flash) and transparently
 * falls back ONLY on transient 503/429/timeout/deprecation errors through strictly allowlisted
 * free-tier Flash models (gemini-3.5-flash -> gemini-3.5-flash-lite -> gemini-3.7-flash).
 * Always reports the exact modelId that actually executed. Never uses paid models.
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
  const configuredFallback =
    options.fallbackModel !== undefined ? options.fallbackModel : cfg.fallbackModelId;

  const allCandidates: string[] = [primary];
  if (configuredFallback && !allCandidates.includes(configuredFallback) && FREE_FLASH_ALLOWLIST.has(configuredFallback)) {
    allCandidates.push(configuredFallback);
  }
  for (const m of SECONDARY_FREE_FLASH_CHAIN) {
    if (!allCandidates.includes(m) && FREE_FLASH_ALLOWLIST.has(m)) {
      allCandidates.push(m);
    }
  }

  const now = Date.now();
  const activeCandidates = allCandidates.filter(
    (m) => (modelCooldownUntil.get(m) ?? 0) <= now
  );
  const candidates = activeCandidates.length > 0 ? activeCandidates : allCandidates;

  let lastErr: unknown;
  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    const isLast = i === candidates.length - 1;
    const stepTimeout = isLast
      ? Math.max(10_000, Math.min(20_000, options.timeoutMs))
      : Math.min(10_000, Math.max(6_500, Math.floor(options.timeoutMs * 0.25)));

    try {
      const nextConfig =
        model.includes("lite") && paramsWithoutModel.config && "thinkingConfig" in paramsWithoutModel.config
          ? (() => {
              const copy = { ...paramsWithoutModel.config };
              delete (copy as Record<string, unknown>).thinkingConfig;
              return copy;
            })()
          : paramsWithoutModel.config;

      const response = await withTimeout(
        ai.models.generateContent({
          ...paramsWithoutModel,
          config: nextConfig,
          model,
        }),
        stepTimeout,
        `${options.label} (${model})`
      );
      return { response, modelUsed: model, fallbackTriggered: model !== primary };
    } catch (err) {
      lastErr = err;
      if (isQuotaExhaustedError(err)) {
        modelCooldownUntil.set(model, Date.now() + 10 * 60 * 1000);
      }
      const errMsg = (err instanceof Error ? err.message : String(err)).toLowerCase();
      // If a model rejects thinkingConfig with INVALID_ARGUMENT, retry once without thinkingConfig
      if (
        errMsg.includes("invalid_argument") &&
        paramsWithoutModel.config &&
        "thinkingConfig" in paramsWithoutModel.config
      ) {
        try {
          const strippedConfig = { ...paramsWithoutModel.config };
          delete (strippedConfig as Record<string, unknown>).thinkingConfig;
          const retryRes = await withTimeout(
            ai.models.generateContent({
              ...paramsWithoutModel,
              config: strippedConfig,
              model,
            }),
            stepTimeout,
            `${options.label} (${model})`
          );
          return { response: retryRes, modelUsed: model, fallbackTriggered: model !== primary };
        } catch (retryErr) {
          lastErr = retryErr;
          if (isQuotaExhaustedError(retryErr)) {
            modelCooldownUntil.set(model, Date.now() + 10 * 60 * 1000);
          }
          if (isLast || !isFallbackEligibleError(retryErr)) {
            throw retryErr;
          }
          continue;
        }
      }
      if (isLast || !isFallbackEligibleError(err)) {
        throw err;
      }
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error("All free-tier Gemini models unavailable");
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
