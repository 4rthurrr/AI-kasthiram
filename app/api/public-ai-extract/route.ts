import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { isLiveAiAvailable } from "@/lib/ai/client";
import { analyzeHouseholdRequest } from "@/lib/ai/household-understanding";
import { DEMO_PRODUCTS } from "@/lib/demo/fixtures";
import type { HouseholdExtractionResponse } from "@/lib/schemas/ai";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const ALLOWED_AUDIO_MIME = new Set([
  "audio/webm",
  "audio/webm;codecs=opus",
  "audio/ogg",
  "audio/mp4",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
]);

const PublicExtractSchema = z
  .object({
    text: z.string().max(600).optional(),
    audioBase64: z.string().max(2_400_000).optional(),
    audioMimeType: z
      .string()
      .refine((m) => ALLOWED_AUDIO_MIME.has(m.toLowerCase()), {
        message: "Unsupported audio recording format",
      })
      .optional(),
    languageHint: z.enum(["en", "si", "ta"]).default("en"),
  })
  .refine((d) => Boolean(d.text?.trim() || d.audioBase64), {
    message: "Speak a short voice note or type what your family needs.",
  });

/**
 * Clean deterministic offline fallback parser (ONLY used if public daily Gemini budget
 * is exhausted or Gemini is temporarily unreachable — clearly labeled OFFLINE_PARSER).
 */
function deterministicTrilingualFallback(
  text: string,
  langHint: "en" | "si" | "ta"
): HouseholdExtractionResponse {
  const lower = text.toLowerCase();
  const noCook =
    /no\s*cook|cannot\s*cook|can't\s*cook|flooded\s*kitchen|no\s*gas|uyanna\s*b[ae]|kussiya\s*yata|gas\s*na|උයන්න\s*බැ|කුස්සිය\s*යට|ගෑස්\s*නැ|සமைக்க\s*முடிய|சமைக்க\s*முடிய|அடுப்பு/i.test(
      text
    );

  const wantsDiapersM = /size\s*m|m\s*diaper|diaper.*m|ඩයපර්.*m|டயப்பர்.*m/i.test(text);
  const wantsDiapersL = !wantsDiapersM && /size\s*l|l\s*diaper|diaper.*l/i.test(text);
  const wantsDiapersAny = /diaper|baby|infant|baba|ඩයපර්|බබා|ළදරු|டயப்பர்|குழந்தை/i.test(text);

  const sizeMatch = text.match(/(\d+)\s*(people|members|persons|family|denek|janayak|දෙනෙක්|පවුලේ|பேர்)/i);
  const familySize = sizeMatch
    ? Math.max(1, Math.min(20, parseInt(sizeMatch[1], 10)))
    : 4;

  const items: HouseholdExtractionResponse["requestedItems"] = [];

  if (/water|wathura|bonna|වතුර|බොන්න|குடிநீர்|தண்ணீர்|litre|liter|bottle/i.test(text) || items.length === 0) {
    const literMatch = text.match(/(\d+)\s*(?:k\b)?\s*(l\b|litre|liter|ලීටර්|லீட்டர்)/i);
    const bottleMatch = text.match(/(\d+)\s*(?:k\b)?\s*(bottle|bothal|බෝතල්|போத்தல்)/i);
    const qty = bottleMatch
      ? parseInt(bottleMatch[1], 10)
      : literMatch
        ? parseInt(literMatch[1], 10) * 2
        : 6;
    items.push({
      productName: "Bottled Drinking Water (500 ml sealed)",
      normalizedCategory: "DRINKING_WATER",
      requestedQuantity: Math.max(2, Math.min(24, qty)),
      unit: "500 ml bottle",
      compatibilityTag: null,
      sourceEvidence: "Matched water requirement from family message",
      uncertainty: "MEDIUM",
    });
  }

  if (/biscuit|ready|eat|බිස්කට්|பிஸ்கட்/i.test(text) || noCook) {
    const bMatch =
      text.match(/biscuits?\s*(?:packet|pkt)?\s*(\d+)/i) ??
      text.match(/(\d+)\s*(?:k\b)?\s*(?:biscuit|packet|පැකට්|பாக்கெட்)/i);
    items.push({
      productName: "Cream Cracker Biscuits (Ready-to-eat)",
      normalizedCategory: "READY_TO_EAT",
      requestedQuantity: bMatch ? Math.max(1, Math.min(12, parseInt(bMatch[1], 10))) : noCook ? 4 : 2,
      unit: "packet",
      compatibilityTag: null,
      sourceEvidence: noCook
        ? "Ready-to-eat biscuits suggested due to no cooking access"
        : "Matched biscuit request from family message",
      uncertainty: "MEDIUM",
    });
  }

  if (!noCook && /rice|haal|sahal|හාල්|සහල්|அரிசி/i.test(text)) {
    const rMatch = text.match(/(\d+)\s*(?:k\b)?\s*(kg|kilo|කිලෝ|கிலோ)/i);
    items.push({
      productName: "White Samba Rice (1 kg sealed packet)",
      normalizedCategory: "STAPLE_FOOD",
      requestedQuantity: rMatch ? Math.max(1, Math.min(15, parseInt(rMatch[1], 10))) : 4,
      unit: "1 kg packet",
      compatibilityTag: null,
      sourceEvidence: "Matched rice request from family message",
      uncertainty: "MEDIUM",
    });
  }

  if (/soap|saban|hygiene|සබන්|சோப்பு/i.test(text)) {
    items.push({
      productName: "Antiseptic Hygiene Soap",
      normalizedCategory: "HYGIENE",
      requestedQuantity: 2,
      unit: "bar",
      compatibilityTag: null,
      sourceEvidence: "Matched hygiene soap request",
      uncertainty: "MEDIUM",
    });
  }

  if (wantsDiapersM || wantsDiapersL || wantsDiapersAny) {
    const size = wantsDiapersL ? "L" : "M";
    const dMatch =
      text.match(/diapers?\s*(?:size\s*[ml]\s*)?(\d+)/i) ??
      text.match(/(\d+)\s*(?:k\b)?\s*(?:size\s*[ml]\s*)?diapers?/i);
    items.push({
      productName: size === "M" ? "Infant Diapers — Size M" : "Infant Diapers — Size L",
      normalizedCategory: "INFANT_CARE",
      requestedQuantity: dMatch ? Math.max(1, Math.min(30, parseInt(dMatch[1], 10))) : 8,
      unit: "piece",
      compatibilityTag: size === "M" ? "diaper-size-m" : "diaper-size-l",
      sourceEvidence: `Matched infant diaper request (Size ${size})`,
      uncertainty: wantsDiapersM || wantsDiapersL ? "LOW" : "MEDIUM",
    });
  }

  // Open-ended extra flood relief items (beyond the 5 standard pre-stocked items, incl. Singlish)
  const extraMatchers: Array<{
    regex: RegExp;
    name: string;
    category: HouseholdExtractionResponse["requestedItems"][number]["normalizedCategory"];
    unit: string;
    defaultQty: number;
  }> = [
    { regex: /mosquito\s*nets?|maduru\s*d[ae]l|මදුරු\s*දැල|கொசு\s*வலை/i, name: "Mosquito Net", category: "SHELTER_NFI", unit: "piece", defaultQty: 2 },
    { regex: /blankets?|bed\s*sheets?|porawana|පොරවන|ඇඳ\s*ඇතිරිලි|போர்வை/i, name: "Blankets", category: "SHELTER_NFI", unit: "piece", defaultQty: 2 },
    { regex: /torch(?:es)?|flash\s*lights?|ටෝච්|විදුලි\s*පන්දම|டார்ச்/i, name: "Flashlight / Torch", category: "SHELTER_NFI", unit: "unit", defaultQty: 1 },
    { regex: /sanitary\s*pads?|pads|සනීපාරක්ෂක|நாப்கின்/i, name: "Sanitary Pads", category: "HYGIENE", unit: "packet", defaultQty: 2 },
    { regex: /candles?|matches|itipandam|ඉටිපන්දම්|ගිනිපෙට්ටි|மெழுகுவர்த்தி/i, name: "Candles & Matches", category: "SHELTER_NFI", unit: "pack", defaultQty: 2 },
    { regex: /first\s*aid|bandage|panadol|medicine|beheth|ors|ප්‍රථමාධාර|බෙහෙත්|முதலுதவி/i, name: "Basic First Aid / Medical Review", category: "MEDICAL_FIRST_AID", unit: "kit", defaultQty: 1 },
    { regex: /sleeping\s*mats?|padura|\bmat\b|පැදුර|பாய்/i, name: "Sleeping Mat", category: "SHELTER_NFI", unit: "piece", defaultQty: 2 },
  ];

  for (const matcher of extraMatchers) {
    if (matcher.regex.test(text)) {
      const beforeMatch = text.match(new RegExp(`(\\d+)\\s*(?:k\\b|x\\s*)?${matcher.regex.source}`, "i"));
      const afterMatch = text.match(new RegExp(`${matcher.regex.source}\\s*(\\d+)`, "i"));
      const parsedQty = beforeMatch?.[1] ?? afterMatch?.[1];
      items.push({
        productName: matcher.name,
        normalizedCategory: matcher.category,
        requestedQuantity: parsedQty ? Math.max(1, Math.min(20, parseInt(parsedQty, 10))) : matcher.defaultQty,
        unit: matcher.unit,
        compatibilityTag: null,
        sourceEvidence: `Detected extra non-catalog need (${matcher.name}) in family message`,
        uncertainty: "LOW",
      });
    }
  }

  const constraints: HouseholdExtractionResponse["operationalConstraints"] = [];
  if (noCook) {
    constraints.push({
      constraintType: "NO_COOKING_FACILITIES",
      label: "No cooking facilities — exclude uncooked staples",
      excludedRequiresCooking: true,
      requiredCompatibilityTag: null,
      sourceEvidence: "Detected flooded kitchen / no cooking access in message",
    });
  }
  if (wantsDiapersM || wantsDiapersL) {
    const tag = wantsDiapersL ? "diaper-size-l" : "diaper-size-m";
    constraints.push({
      constraintType: "PRODUCT_COMPATIBILITY",
      label: `Infant diapers must be Size ${wantsDiapersL ? "L" : "M"} only`,
      excludedRequiresCooking: false,
      requiredCompatibilityTag: tag,
      sourceEvidence: `Explicit diaper size detected in message`,
    });
  }

  const detectedLang = /[\u0D80-\u0DFF]/.test(text)
    ? "Sinhala (si-LK)"
    : /[\u0B80-\u0BFF]/.test(text)
      ? "Tamil (ta-LK)"
      : /\b(api|ape|gedara|denek|wathura|uyanna|kussiya|maduru|innawa|naha|baa)\b/i.test(
            lower
          )
        ? "Singlish (si-en)"
        : langHint === "si"
          ? "Sinhala"
          : langHint === "ta"
            ? "Tamil"
            : "English";

  return {
    detectedLanguage: detectedLang,
    suggestedHouseholdCode: "HH-PUB",
    explicitlyReportedHouseholdSize: familySize,
    requestedItems: items,
    operationalConstraints: constraints,
    ambiguities: [],
    clarificationQuestions: [],
    translatedEnglishSummary: text.trim().slice(0, 220),
  };
}

export async function POST(req: Request) {
  try {
    const body = PublicExtractSchema.parse(await req.json());
    const catalogDescription = DEMO_PRODUCTS.map(
      (p) =>
        `${p.name} [unit: ${p.distributionUnit}, ${p.packageQuantity} ${p.baseUnit}${p.compatibilityTag ? `, tag: ${p.compatibilityTag}` : ""}]`
    ).join("; ");

    // 1. Check live Gemini availability + atomic public daily quota (strictly separate from team quota)
    let canUseLiveGemini = isLiveAiAvailable();
    if (canUseLiveGemini) {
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
          canUseLiveGemini = false;
        }
      }
    }

    // 2. Call Live Google Gemini (Voice Note Audio OR Multilingual Text)
    if (canUseLiveGemini) {
      try {
        // Normalize codec suffix like "audio/webm;codecs=opus" -> "audio/webm" for Gemini inlineData
        const cleanMime = body.audioMimeType
          ? body.audioMimeType.split(";")[0].trim()
          : undefined;

        const result = await analyzeHouseholdRequest({
          text: body.text,
          mediaBase64: body.audioBase64,
          mediaMimeType: cleanMime,
          suggestedCode: "HH-PUB",
          catalogDescription,
          taskProfile: "public_request",
        });

        return NextResponse.json({
          mode: "LIVE_GEMINI",
          modelId: result.modelId,
          durationMs: result.durationMs,
          extraction: result.extraction,
        });
      } catch {
        // If audio failed and there's no text, return explicit error; if text exists, fall back cleanly
        if (!body.text?.trim()) {
          return NextResponse.json(
            {
              error:
                "Voice extraction timed out on Gemini. Please tap the items below or try typing a short note.",
            },
            { status: 503 }
          );
        }
      }
    }

    // 3. Honest Offline Deterministic Fallback (when public daily Gemini budget is reached or text-only fallback)
    if (!body.text?.trim()) {
      return NextResponse.json(
        {
          error:
            "Daily free-tier public voice AI budget reached. Please type a short note or tap the supplies below.",
        },
        { status: 429 }
      );
    }

    const fallback = deterministicTrilingualFallback(
      body.text,
      body.languageHint
    );
    return NextResponse.json({
      mode: "OFFLINE_PARSER",
      modelId: "deterministic-trilingual-parser (Quota Protected)",
      durationMs: 2,
      extraction: fallback,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Please record a short voice note (< 25s) or type a brief message." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Could not process request. You can still tap items manually below." },
      { status: 500 }
    );
  }
}
