import {
  GoogleGenAI,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from "@google/genai";

export type GeminiTaskProfile =
  | "allocation_agent"
  | "donation_vision"
  | "household_intake"
  | "public_request"
  | "shortage_appeal";

// Strict allowlist of active free-tier Flash-class models — never auto-switches to paid models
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
]);

/**
 * Conservative per-model free-tier RPM budgets (leaving safety margin under Google's
 * 5-10 RPM Flash and ~15 RPM Flash-Lite free-tier limits so we proactively rotate
 * BEFORE hitting 429 RESOURCE_EXHAUSTED).
 */
const MODEL_SAFE_RPM: Record<string, number> = {
  "gemini-3.8-flash": 4,
  "gemini-3.7-flash": 4,
  "gemini-3.6-flash": 4,
  "gemini-3.5-flash": 4,
  "gemini-3.5-flash-lite": 12,
  "gemini-3.1-flash-lite": 12,
  "gemini-3-flash-preview": 4,
  "gemini-flash-latest": 4,
  "gemini-flash-lite-latest": 12,
};

/**
 * Task-aware routing pools distribute load across separate per-model free-tier
 * RPM & RPD quota buckets:
 * - Flagship reasoning/vision preserves gemini-3.8-flash / 3.5-flash first.
 * - High-volume public /request & trilingual appeals prefer high-quota Flash-Lite
 *   and balanced Flash pools so they never starve the Allocation Agent's 20 RPD bucket.
 */
function getTaskModelChain(
  taskProfile: GeminiTaskProfile,
  primaryModel: string,
  configuredFallback: string | null
): string[] {
  const baseOrder =
    taskProfile === "allocation_agent" || taskProfile === "donation_vision"
      ? [
          primaryModel,
          configuredFallback ?? "gemini-3.5-flash",
          "gemini-3-flash-preview",
          "gemini-3.7-flash",
          "gemini-3.6-flash",
          "gemini-3.5-flash-lite",
          "gemini-3.1-flash-lite",
          "gemini-flash-latest",
          "gemini-flash-lite-latest",
        ]
      : taskProfile === "public_request"
        ? [
            "gemini-3.5-flash",
            "gemini-3-flash-preview",
            "gemini-3.5-flash-lite",
            "gemini-flash-lite-latest",
            "gemini-3.1-flash-lite",
            "gemini-3.7-flash",
            "gemini-3.6-flash",
            "gemini-flash-latest",
            primaryModel,
          ]
        : [
            "gemini-3.5-flash",
            "gemini-3-flash-preview",
            "gemini-3.5-flash-lite",
            "gemini-flash-lite-latest",
            "gemini-3.7-flash",
            "gemini-3.1-flash-lite",
            "gemini-flash-latest",
            primaryModel,
          ];

  const deduped: string[] = [];
  for (const m of baseOrder) {
    if (m && FREE_FLASH_ALLOWLIST.has(m) && !deduped.includes(m)) {
      deduped.push(m);
    }
  }
  return deduped;
}

// ============================================================================
// Sequential Execution Queue + Per-Model Sliding-Window RPM Balancer
// Guarantees NO parallel Gemini bursts hit the same API key simultaneously.
// ============================================================================
let sequentialQueueTail: Promise<unknown> = Promise.resolve();
let lastCallCompletedAt = 0;
const MIN_GAP_BETWEEN_CALLS_MS = 350;

const modelRecentCalls = new Map<string, number[]>();
const modelCooldownUntil = new Map<string, number>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function enqueueSequentialGeminiCall<T>(fn: () => Promise<T>): Promise<T> {
  const run = sequentialQueueTail.then(async () => {
    const gap = Date.now() - lastCallCompletedAt;
    if (lastCallCompletedAt > 0 && gap < MIN_GAP_BETWEEN_CALLS_MS) {
      await sleep(MIN_GAP_BETWEEN_CALLS_MS - gap);
    }
    try {
      return await fn();
    } finally {
      lastCallCompletedAt = Date.now();
    }
  });
  // Keep queue chain alive even if one call throws
  sequentialQueueTail = run.catch(() => undefined);
  return run;
}

function getModelRecentCount(model: string, now: number): number {
  const windowStart = now - 60_000;
  const recent = (modelRecentCalls.get(model) ?? []).filter((ts) => ts > windowStart);
  modelRecentCalls.set(model, recent);
  return recent.length;
}

function recordModelCall(model: string): void {
  const now = Date.now();
  const windowStart = now - 60_000;
  const recent = (modelRecentCalls.get(model) ?? []).filter((ts) => ts > windowStart);
  recent.push(now);
  modelRecentCalls.set(model, recent);
}

/**
 * Picks models ordered by health:
 * 1. Not in cooldown AND under its safe 60-second RPM ceiling (preferred!)
 * 2. Not in cooldown (slightly paced if needed)
 * 3. Remaining fallback models as last resort
 */
export function orderModelsByRpmHealth(
  candidates: string[],
  now = Date.now()
): Array<{ model: string; waitMs: number }> {
  const healthyUnderRpm: Array<{ model: string; waitMs: number }> = [];
  const nearRpmLimit: Array<{ model: string; waitMs: number }> = [];
  const coolingDown: Array<{ model: string; waitMs: number }> = [];

  for (const model of candidates) {
    const cooldownEnd = modelCooldownUntil.get(model) ?? 0;
    if (cooldownEnd > now) {
      coolingDown.push({ model, waitMs: 0 });
      continue;
    }

    const safeRpm = MODEL_SAFE_RPM[model] ?? 4;
    const recentCount = getModelRecentCount(model, now);
    if (recentCount < safeRpm) {
      healthyUnderRpm.push({ model, waitMs: 0 });
    } else {
      // Compute minimal wait until oldest call exits the 60s window (capped at 4s)
      const oldest = (modelRecentCalls.get(model) ?? [])[0] ?? now;
      const waitMs = Math.min(4_000, Math.max(800, 60_000 - (now - oldest)));
      nearRpmLimit.push({ model, waitMs });
    }
  }

  return [...healthyUnderRpm, ...nearRpmLimit, ...coolingDown];
}

export function getRpmBalancerSnapshot(): {
  modelsTracked: Array<{
    model: string;
    recentCallsLast60s: number;
    safeRpmLimit: number;
    coolingDownSeconds: number;
  }>;
} {
  const now = Date.now();
  return {
    modelsTracked: Array.from(FREE_FLASH_ALLOWLIST).map((model) => {
      const cd = modelCooldownUntil.get(model) ?? 0;
      return {
        model,
        recentCallsLast60s: getModelRecentCount(model, now),
        safeRpmLimit: MODEL_SAFE_RPM[model] ?? 4,
        coolingDownSeconds: cd > now ? Math.ceil((cd - now) / 1000) : 0,
      };
    }),
  };
}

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

  // Default 4 tool rounds (down from 6) to stay well within free-tier RPM while executing all 7 tools
  const maxToolRounds = Math.min(
    6,
    Math.max(2, Number(process.env.AI_MAX_TOOL_ROUNDS ?? 4))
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

function applyCooldownForError(model: string, err: unknown): void {
  const lower = (err instanceof Error ? err.message : String(err)).toLowerCase();
  const now = Date.now();

  if (lower.includes("per day") || lower.includes("requestsperday") || lower.includes("rpd")) {
    // Daily per-model RPD cap reached (e.g. 20/day on gemini-3.8-flash) -> 30-min cooldown
    modelCooldownUntil.set(model, now + 30 * 60 * 1000);
  } else if (lower.includes("429") || lower.includes("resource_exhausted") || lower.includes("quota")) {
    // Per-minute RPM spike -> 65-second cooldown so the 60s window resets cleanly
    modelCooldownUntil.set(model, now + 65 * 1000);
  } else if (lower.includes("404") || lower.includes("no longer available")) {
    // Deprecated / unavailable model -> 60-min cooldown
    modelCooldownUntil.set(model, now + 60 * 60 * 1000);
  } else if (lower.includes("503") || lower.includes("high demand") || lower.includes("overloaded")) {
    // Temporary congestion -> 30-second cooldown
    modelCooldownUntil.set(model, now + 30 * 1000);
  }
}

/**
 * Sequential, RPM-balanced Gemini invocation:
 * - Serializes all calls through a single queue (zero parallel bursts).
 * - Routes by taskProfile across separate free-tier Flash / Flash-Lite RPM & RPD pools.
 * - Proactively rotates away from models near their safe 60s RPM cap or in 429/503 cooldown.
 * - Automatically strips thinkingConfig for -lite models.
 * - Strictly enforces FREE_FLASH_ALLOWLIST (USD 0.00, never switches to paid models).
 */
export async function generateContentWithFreeFallback(
  ai: GoogleGenAI,
  paramsWithoutModel: Omit<GenerateContentParameters, "model">,
  options: {
    taskProfile?: GeminiTaskProfile;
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
  return enqueueSequentialGeminiCall(async () => {
    const cfg = getGeminiConfig();
    const primary = options.primaryModel ?? cfg.modelId;
    const configuredFallback =
      options.fallbackModel !== undefined ? options.fallbackModel : cfg.fallbackModelId;

    const rawChain = getTaskModelChain(
      options.taskProfile ?? "household_intake",
      primary,
      configuredFallback
    );
    const orderedPlan = orderModelsByRpmHealth(rawChain);
    const preferredFirst = rawChain[0] ?? primary;

    let lastErr: unknown;
    for (let i = 0; i < orderedPlan.length; i++) {
      const { model, waitMs } = orderedPlan[i];
      const isLast = i === orderedPlan.length - 1;
      const stepTimeout = isLast
        ? Math.max(10_000, Math.min(20_000, options.timeoutMs))
        : Math.min(10_000, Math.max(6_500, Math.floor(options.timeoutMs * 0.25)));

      if (waitMs > 0) {
        await sleep(waitMs);
      }

      try {
        const nextConfig =
          model.includes("lite") &&
          paramsWithoutModel.config &&
          "thinkingConfig" in paramsWithoutModel.config
            ? (() => {
                const copy = { ...paramsWithoutModel.config };
                delete (copy as Record<string, unknown>).thinkingConfig;
                return copy;
              })()
            : paramsWithoutModel.config;

        recordModelCall(model);
        const response = await withTimeout(
          ai.models.generateContent({
            ...paramsWithoutModel,
            config: nextConfig,
            model,
          }),
          stepTimeout,
          `${options.label} (${model})`
        );
        return {
          response,
          modelUsed: model,
          fallbackTriggered: model !== preferredFirst,
        };
      } catch (err) {
        lastErr = err;
        applyCooldownForError(model, err);

        const errMsg = (err instanceof Error ? err.message : String(err)).toLowerCase();
        if (
          errMsg.includes("invalid_argument") &&
          paramsWithoutModel.config &&
          "thinkingConfig" in paramsWithoutModel.config
        ) {
          try {
            const strippedConfig = { ...paramsWithoutModel.config };
            delete (strippedConfig as Record<string, unknown>).thinkingConfig;
            recordModelCall(model);
            const retryRes = await withTimeout(
              ai.models.generateContent({
                ...paramsWithoutModel,
                config: strippedConfig,
                model,
              }),
              stepTimeout,
              `${options.label} (${model})`
            );
            return {
              response: retryRes,
              modelUsed: model,
              fallbackTriggered: model !== preferredFirst,
            };
          } catch (retryErr) {
            lastErr = retryErr;
            applyCooldownForError(model, retryErr);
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

    throw lastErr instanceof Error
      ? lastErr
      : new Error("All free-tier Gemini models unavailable");
  });
}

export function classifyGeminiError(err: unknown): {
  status: number;
  message: string;
  code: string;
} {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();

  if (lower.includes("api_key") || lower.includes("401") || lower.includes("permission")) {
    return {
      status: 503,
      code: "AI_AUTH_ERROR",
      message:
        "Gemini API credentials are missing or invalid. Verify GEMINI_API_KEY or switch to Public Demo Mode.",
    };
  }
  if (lower.includes("429") || lower.includes("quota") || lower.includes("resource_exhausted")) {
    return {
      status: 429,
      code: "AI_RATE_LIMIT",
      message:
        "Gemini Free Tier rate limit reached across active Flash models. Please wait ~60 seconds or switch to Public Demo Mode (0 quota).",
    };
  }
  if (lower.includes("timed out") || lower.includes("timeout")) {
    return {
      status: 504,
      code: "AI_TIMEOUT",
      message:
        "Gemini request timed out. Retry once or continue in deterministic Public Demo Mode.",
    };
  }
  return {
    status: 502,
    code: "AI_UPSTREAM_ERROR",
    message: `Gemini request failed: ${msg.slice(0, 180)}`,
  };
}
