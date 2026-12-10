import { Type } from "@google/genai";
import {
  MultilingualAppealResponseSchema,
  type MultilingualAppealResponse,
} from "@/lib/schemas/ai";
import type { ShortageItem } from "@/lib/allocation/engine";
import {
  createGeminiClient,
  generateContentWithFreeFallback,
  getGeminiConfig,
} from "./client";

const APPEAL_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    english: { type: Type.STRING },
    sinhala: { type: Type.STRING },
    tamil: { type: Type.STRING },
    verifiedShortagesCited: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    safetyDisclaimer: { type: Type.STRING },
  },
  required: [
    "english",
    "sinhala",
    "tamil",
    "verifiedShortagesCited",
    "safetyDisclaimer",
  ],
};

export async function generateMultilingualAppeal(input: {
  centreName: string;
  shortages: ShortageItem[];
}): Promise<{
  appeal: MultilingualAppealResponse;
  modelId: string;
  durationMs: number;
  usage: { inputTokens: number | null; outputTokens: number | null };
}> {
  const startedAt = performance.now();
  const cfg = getGeminiConfig();
  const ai = createGeminiClient();

  const verifiedList = input.shortages
    .filter((s) => s.netShortage > 0)
    .map((s) => ({
      productName: s.productName,
      neededUnits: s.netShortage,
      distributionUnit: s.distributionUnit,
      baseTotal: Number((s.netShortage * s.packageQuantity).toFixed(2)),
      baseUnit: s.baseUnit,
    }));

  const systemInstruction = [
    "You are Module D (Adaptive Shortage Intelligence) for ReliefKit AI.",
    "Draft clear, respectful, donor-facing humanitarian supply appeals in English, Sinhala (proper Unicode), and Tamil (proper Unicode).",
    "STRICT ACCURACY RULES:",
    "1. Use ONLY the verified product names, exact integer quantities, and exact distribution units provided in the JSON input.",
    "2. NEVER invent extra items, exaggerate shortages, or include personal beneficiary information.",
    "3. Emphasize sealed, unexpired packages matching the exact requested units.",
    "4. If the verified shortage list is empty, thank donors and state that no urgent shortages currently remain.",
  ].join("\n");

  const { response, modelUsed } = await generateContentWithFreeFallback(
    ai,
    {
      contents: [
        {
          role: "user",
          parts: [
            {
              text: JSON.stringify({
                centreName: input.centreName,
                verifiedShortages: verifiedList,
              }),
            },
          ],
        },
      ],
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: APPEAL_SCHEMA,
        temperature: 0.2,
        maxOutputTokens: 2500,
        thinkingConfig: { thinkingBudget: 0 },
      },
    },
    {
      taskProfile: "shortage_appeal",
      timeoutMs: cfg.timeoutMs,
      label: "Gemini Shortage Appeal Generation",
    }
  );

  const rawText = response.text?.trim() ?? "";
  if (!rawText) {
    throw new Error("Gemini returned an empty appeal response.");
  }

  const parsed = JSON.parse(rawText);
  const validated = MultilingualAppealResponseSchema.parse({
    ...parsed,
    modelId: modelUsed,
    mode: "LIVE_GEMINI",
  });

  return {
    appeal: validated,
    modelId: modelUsed,
    durationMs: Math.round(performance.now() - startedAt),
    usage: {
      inputTokens: response.usageMetadata?.promptTokenCount ?? null,
      outputTokens: response.usageMetadata?.candidatesTokenCount ?? null,
    },
  };
}
