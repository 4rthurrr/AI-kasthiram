"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "motion/react";
import {
  Baby,
  Check,
  CheckCircle2,
  Cookie,
  Copy,
  Droplets,
  Flame,
  HeartHandshake,
  Loader2,
  Mic,
  Minus,
  PackagePlus,
  Plus,
  ShieldCheck,
  Sparkles,
  Square,
  Users,
  Wheat,
  X,
} from "lucide-react";
import { ReliefKitLogo } from "@/components/brand/ReliefKitLogo";
import { GeminiSpark } from "@/components/brand/GeminiSpark";
import { PRODUCT_IDS } from "@/lib/demo/fixtures";
import {
  PUBLIC_INBOX_STORAGE_KEY,
  type LocalPublicSubmission,
} from "@/lib/demo/public-inbox";
import type { HouseholdExtractionResponse } from "@/lib/schemas/ai";

type Lang = "en" | "si" | "ta";

const SAMPLE_PROMPTS: Array<{
  id: string;
  lang: Lang;
  chipLabel: string;
  text: string;
}> = [
  {
    id: "si",
    lang: "si",
    chipLabel: "සිංහල උදාහරණය (කුස්සිය යටවෙලා)",
    text: "අපේ ගෙදර 5 දෙනෙක් ඉන්නවා. ගංවතුර නිසා කුස්සිය යටවෙලා උයන්න බැහැ. බොන්න වතුර ලීටර් 4ක් (500ml බෝතල් 8ක්), බිස්කට් පැකට් 4ක් සහ සබන් කැට 2ක් ඕනේ. අමු හාල් එපා.",
  },
  {
    id: "ta",
    lang: "ta",
    chipLabel: "தமிழ் உதாரணம் (குழந்தை டயப்பர்)",
    text: "எங்கள் வீட்டில் 4 பேர் உள்ளனர். 3 கிலோ அரிசி, 3 லீட்டர் குடிநீர் (6 போத்தல்), மற்றும் குழந்தைக்கு Size M டயப்பர் 8 துண்டுகள் தேவை.",
  },
  {
    id: "en",
    lang: "en",
    chipLabel: "English Example (No Gas + Mosquito Nets)",
    text: "We are 4 people trapped upstairs. Kitchen is flooded so we cannot cook raw rice. Please send 4 litres drinking water, 4 biscuit packets, 8 Size M baby diapers, 2 mosquito nets, and 1 flashlight.",
  },
];

interface CustomRequestedItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  category: string;
  source?: "AI" | "OFFLINE" | "MANUAL";
}

const QUICK_CUSTOM_ITEMS: Array<{
  key: string;
  name: Record<Lang, string>;
  canonicalName: string;
  unit: string;
  category: string;
}> = [
  {
    key: "blankets",
    name: { en: "Blankets", si: "පොරවන", ta: "போர்வைகள்" },
    canonicalName: "Blankets",
    unit: "piece",
    category: "SHELTER_NFI",
  },
  {
    key: "mosquito_net",
    name: { en: "Mosquito Net", si: "මදුරු දැල්", ta: "கொசு வலை" },
    canonicalName: "Mosquito Net",
    unit: "piece",
    category: "SHELTER_NFI",
  },
  {
    key: "flashlight",
    name: { en: "Flashlight / Torch", si: "ටෝච් / විදුලි පන්දම", ta: "டார்ச் லைட்" },
    canonicalName: "Flashlight / Torch",
    unit: "unit",
    category: "SHELTER_NFI",
  },
  {
    key: "sanitary_pads",
    name: { en: "Sanitary Pads", si: "සනීපාරක්ෂක තුවා", ta: "சானிட்டரி நாப்கின்" },
    canonicalName: "Sanitary Pads",
    unit: "packet",
    category: "HYGIENE",
  },
  {
    key: "candles",
    name: { en: "Candles & Matches", si: "ඉටිපන්දම්", ta: "மெழுகுவர்த்தி" },
    canonicalName: "Candles & Matches",
    unit: "pack",
    category: "SHELTER_NFI",
  },
  {
    key: "first_aid",
    name: { en: "Basic First Aid", si: "ප්‍රථමාධාර", ta: "முதலுதவி பெட்டி" },
    canonicalName: "Basic First Aid Kit",
    unit: "kit",
    category: "MEDICAL_FIRST_AID",
  },
];

const COPY: Record<
  Lang,
  {
    badge: string;
    title: string;
    subtitle: string;
    privacy: string;
    aiCardTitle: string;
    aiCardSub: string;
    tapToSpeak: string;
    stopRecording: string;
    recordingHint: string;
    orType: string;
    notePlaceholder: string;
    extractBtn: string;
    extracting: string;
    trySample: string;
    reviewHeading: string;
    reviewSub: string;
    peopleUnit: string;
    noCookingTitle: string;
    noCookingSub: string;
    infantTitle: string;
    infantNone: string;
    submitBtn: string;
    submitting: string;
    successTitle: string;
    successSub: string;
    ticketLabel: string;
    copyCode: string;
    copied: string;
    newRequest: string;
    stationLink: string;
    riceSkippedNote: string;
    items: Record<string, { name: string; unit: string }>;
  }
> = {
  en: {
    badge: "AI-First · No Login Needed · Free Flood Relief",
    title: "Just Speak or Type — AI Builds Your Family Kit",
    subtitle:
      "Record a short voice note or write in English, Sinhala, or Tamil. Google Gemini listens, detects flooding constraints, and fills your relief kit automatically.",
    privacy: "Privacy safe: Never mention your full name, NIC number, or exact street address.",
    aiCardTitle: "Tell ReliefKit AI What Happened",
    aiCardSub: "Speak up to 25 seconds or type naturally in any language",
    tapToSpeak: "Tap to Speak Voice Note",
    stopRecording: "Stop & Auto-Fill with AI",
    recordingHint: "Listening... speak naturally in Sinhala, Tamil, or English",
    orType: "Or type in your own words:",
    notePlaceholder:
      "Example: We are 5 people, kitchen is flooded so no cooking, need water, biscuits & Size M diapers...",
    extractBtn: "Auto-Fill My Relief Kit with AI",
    extracting: "Gemini AI is listening & building your kit...",
    trySample: "Or test 1-tap example:",
    reviewHeading: "Review & Adjust Your Family Kit",
    reviewSub: "Check what AI filled (or adjust manually with + / −) before sending.",
    peopleUnit: "people",
    noCookingTitle: "We cannot cook right now",
    noCookingSub: "Flooded kitchen / no gas — skips raw rice automatically",
    infantTitle: "Baby diapers needed?",
    infantNone: "None",
    submitBtn: "Confirm & Send Relief Request",
    submitting: "Sending to relief station...",
    successTitle: "Request Received by Relief Station",
    successSub:
      "Screenshot or copy this anonymous relief code and show it when collecting your family's kit at Kelaniya Community Hall.",
    ticketLabel: "Your Anonymous Relief Code",
    copyCode: "Copy Code",
    copied: "Copied",
    newRequest: "Submit Another Family Request",
    stationLink: "Station Command",
    riceSkippedNote: "Auto-skipped because 'Cannot cook right now' is on",
    items: {
      WATER: { name: "Drinking Water (500 ml)", unit: "bottles" },
      BISCUITS: { name: "Biscuits (Ready-to-eat)", unit: "packets" },
      RICE: { name: "Rice (1 kg sealed)", unit: "kg packets" },
      SOAP: { name: "Hygiene Soap", unit: "bars" },
      DIAPERS: { name: "Infant Diapers", unit: "pieces" },
    },
  },
  si: {
    badge: "AI සහාය · පිවිසුමක් අවශ්‍ය නැත · නොමිලේ",
    title: "කතා කරන්න හෝ ලියන්න — AI ඔබේ සහන මල්ල සකසයි",
    subtitle:
      "කෙටි හඬ පණිවිඩයක් හෝ සිංහල, දෙමළ, ඉංග්‍රීසි පණිවිඩයක් දෙන්න. Google Gemini එය තේරුම් ගෙන අවශ්‍ය භාණ්ඩ ස්වයංක්‍රීයව තෝරයි.",
    privacy: "පෞද්ගලිකත්වය සුරකින්න: ඔබේ නම, හැඳුනුම්පත් අංකය හෝ ලිපිනය නොකියන්න.",
    aiCardTitle: "ඔබේ අවශ්‍යතාව AI වෙත කියන්න",
    aiCardSub: "තත්පර 25ක් දක්වා හඬ පණිවිඩයක් හෝ කෙටි සටහනක්",
    tapToSpeak: "හඬ පණිවිඩයක් පටිගත කරන්න",
    stopRecording: "නවත්වා AI මගින් පුරවන්න",
    recordingHint: "අසමින් සිටී... සිංහල, දෙමළ හෝ ඉංග්‍රීසියෙන් කතා කරන්න",
    orType: "නැතහොත් මෙහි ලියන්න:",
    notePlaceholder: "උදා: අපේ ගෙදර 5 දෙනෙක්, කුස්සිය යටවෙලා උයන්න බැහැ, වතුර සහ බිස්කට් ඕනේ...",
    extractBtn: "AI මගින් අවශ්‍ය භාණ්ඩ ස්වයංක්‍රීයව තෝරන්න",
    extracting: "Gemini AI ඔබේ පණිවිඩය තේරුම් ගනිමින්...",
    trySample: "එක් ක්ලික් උදාහරණයක් අත්හදා බලන්න:",
    reviewHeading: "ඔබේ සහන මල්ල පරීක්ෂා කරන්න",
    reviewSub: "AI පුරවන ලද ප්‍රමාණ පරීක්ෂා කර අවශ්‍ය නම් වෙනස් කරන්න.",
    peopleUnit: "දෙනෙක්",
    noCookingTitle: "අපට දැන් උයන්න බැහැ",
    noCookingSub: "කුස්සිය යටවෙලා / ගෑස් නැහැ — අමු හාල් ඉවත් කෙරේ",
    infantTitle: "ළදරු ඩයපර් අවශ්‍යද?",
    infantNone: "අවශ්‍ය නැත",
    submitBtn: "තහවුරු කර ඉල්ලීම යවන්න",
    submitting: "යවමින් පවතී...",
    successTitle: "ඔබේ ඉල්ලීම ලැබුණා",
    successSub:
      "මෙම රහස්‍ය අංකය සුරකින්න. කැලණිය ප්‍රජා ශාලාවෙන් සහන මල්ල ලබාගැනීමේදී මෙය පෙන්වන්න.",
    ticketLabel: "ඔබේ සහන අංකය",
    copyCode: "පිටපත් කරන්න",
    copied: "පිටපත් කළා",
    newRequest: "තවත් ඉල්ලීමක් යවන්න",
    stationLink: "මධ්‍යස්ථානය",
    riceSkippedNote: "'උයන්න බැහැ' නිසා අමු හාල් ඉවත් කළා",
    items: {
      WATER: { name: "බොන වතුර (500 ml)", unit: "බෝතල්" },
      BISCUITS: { name: "බිස්කට් (සූදානම්)", unit: "පැකට්" },
      RICE: { name: "හාල් (1 kg පැකට්)", unit: "කිලෝ" },
      SOAP: { name: "සබන්", unit: "කැට" },
      DIAPERS: { name: "ළදරු ඩයපර්", unit: "කෑලි" },
    },
  },
  ta: {
    badge: "AI உதவி · உள்நுழைவு தேவையில்லை · இலவசம்",
    title: "பேசுங்கள் அல்லது எழுதுங்கள் — AI உங்கள் பொதியைத் தயாரிக்கும்",
    subtitle:
      "தமிழ், சிங்களம் அல்லது ஆங்கிலத்தில் குரல் பதிவு அல்லது செய்தி அனுப்புங்கள். Google Gemini தானாகவே பொருட்களையும் கட்டுப்பாடுகளையும் நிரப்பும்.",
    privacy: "தனியுரிமை பாதுகாப்பு: பெயர், அடையாள அட்டை எண் அல்லது முகவரியைச் சொல்ல வேண்டாம்.",
    aiCardTitle: "உங்கள் தேவையை AI-இடம் சொல்லுங்கள்",
    aiCardSub: "25 வினாடிகள் வரை குரல் பதிவு அல்லது சுருக்கமான செய்தி",
    tapToSpeak: "குரல் பதிவு செய்ய தட்டவும்",
    stopRecording: "நிறுத்தி AI மூலம் நிரப்புக",
    recordingHint: "கேட்கிறது... தமிழ், சிங்களம் அல்லது ஆங்கிலத்தில் பேசுங்கள்",
    orType: "அல்லது இங்கே எழுதுங்கள்:",
    notePlaceholder: "எ.கா: எங்கள் வீட்டில் 4 பேர், சமைக்க முடியாது, குடிநீர் மற்றும் பிஸ்கட் தேவை...",
    extractBtn: "AI மூலம் பொருட்களைத் தானாக நிரப்புக",
    extracting: "Gemini AI உங்கள் செய்தியைப் புரிந்துகொள்கிறது...",
    trySample: "உடனடி உதாரணத்தை முயற்சிக்கவும்:",
    reviewHeading: "உங்கள் நிவாரணப் பொதியைச் சரிபார்க்கவும்",
    reviewSub: "AI நிரப்பிய அளவுகளைச் சரிபார்த்து தேவையானால் மாற்றவும்.",
    peopleUnit: "நபர்கள்",
    noCookingTitle: "தற்போது சமைக்க முடியாது",
    noCookingSub: "சமையலறை வெள்ளம் / எரிவாயு இல்லை — அரிசி தவிர்க்கப்படும்",
    infantTitle: "குழந்தை டயப்பர் தேவையா?",
    infantNone: "தேவையில்லை",
    submitBtn: "உறுதிப்படுத்தி கோரிக்கையை அனுப்புக",
    submitting: "அனுப்பப்படுகிறது...",
    successTitle: "உங்கள் கோரிக்கை பெறப்பட்டது",
    successSub:
      "இந்த இரகசியக் குறியீட்டைச் சேமிக்கவும். களனி சமூக மண்டபத்தில் பொதியைப் பெறும்போது காட்டவும்.",
    ticketLabel: "உங்கள் நிவாரணக் குறியீடு",
    copyCode: "நகலெடு",
    copied: "நகலெடுக்கப்பட்டது",
    newRequest: "மற்றொரு கோரிக்கை அனுப்புக",
    stationLink: "நிலையம்",
    riceSkippedNote: "'சமைக்க முடியாது' என்பதால் அரிசி தவிர்க்கப்பட்டது",
    items: {
      WATER: { name: "குடிநீர் (500 ml)", unit: "போத்தல்கள்" },
      BISCUITS: { name: "பிஸ்கட் (உடனடி)", unit: "பாக்கெட்" },
      RICE: { name: "அரிசி (1 kg)", unit: "கிலோ" },
      SOAP: { name: "சோப்பு", unit: "கட்டிகள்" },
      DIAPERS: { name: "குழந்தை டயப்பர்", unit: "துண்டுகள்" },
    },
  },
};

export default function PublicFloodRequestPage() {
  const [lang, setLang] = useState<Lang>("en");
  const [naturalText, setNaturalText] = useState("");

  // Voice recording state
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // AI extraction state
  const [extracting, setExtracting] = useState(false);
  const [aiResult, setAiResult] = useState<{
    mode: "LIVE_GEMINI" | "OFFLINE_PARSER";
    modelId: string;
    durationMs: number;
    extraction: HouseholdExtractionResponse;
    actionsTaken: string[];
  } | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  // Form state (auto-filled by AI, always human-editable before submit)
  const [householdSize, setHouseholdSize] = useState(4);
  const [noCooking, setNoCooking] = useState(false);
  const [diaperSize, setDiaperSize] = useState<"M" | "L" | null>(null);
  const [counts, setCounts] = useState({
    WATER: 6,
    BISCUITS: 2,
    RICE: 3,
    SOAP: 2,
    DIAPERS: 0,
  });
  const [customItems, setCustomItems] = useState<CustomRequestedItem[]>([]);
  const [newCustomName, setNewCustomName] = useState("");
  const [newCustomQty, setNewCustomQty] = useState(1);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedTicket, setSubmittedTicket] = useState<{
    ticketCode: string;
    savedToCloud: boolean;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const t = COPY[lang];

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  function applyExtractionToKit(
    extraction: HouseholdExtractionResponse,
    meta: { mode: "LIVE_GEMINI" | "OFFLINE_PARSER"; modelId: string; durationMs: number }
  ) {
    const actions: string[] = [];

    if (extraction.explicitlyReportedHouseholdSize) {
      const sz = Math.max(1, Math.min(20, extraction.explicitlyReportedHouseholdSize));
      setHouseholdSize(sz);
      actions.push(`Family size → ${sz}`);
    }

    const hasNoCook = extraction.operationalConstraints.some(
      (c) => c.excludedRequiresCooking || c.constraintType === "NO_COOKING_FACILITIES"
    );
    setNoCooking(hasNoCook);
    if (hasNoCook) {
      actions.push("Flooded kitchen detected → Auto-skipped uncooked rice");
    }

    let nextDiaperSize: "M" | "L" | null = null;
    const nextCounts = { WATER: 0, BISCUITS: 0, RICE: 0, SOAP: 0, DIAPERS: 0 };
    const nextCustom: CustomRequestedItem[] = [];

    for (const [idx, item] of extraction.requestedItems.entries()) {
      const lower = item.productName.toLowerCase();
      if (
        item.normalizedCategory === "DRINKING_WATER" ||
        /\bwater\b|වතුර|குடிநீர்/i.test(lower)
      ) {
        nextCounts.WATER = Math.max(1, Math.min(30, item.requestedQuantity));
      } else if (
        lower.includes("biscuit") ||
        lower.includes("cracker") ||
        lower.includes("බිස්කට්") ||
        lower.includes("பிஸ்கட்")
      ) {
        nextCounts.BISCUITS = Math.max(1, Math.min(20, item.requestedQuantity));
      } else if (
        lower.includes("rice") ||
        lower.includes("හාල්") ||
        lower.includes("සහල්") ||
        lower.includes("அரிசி")
      ) {
        if (!hasNoCook) {
          nextCounts.RICE = Math.max(1, Math.min(20, item.requestedQuantity));
        }
      } else if (
        lower.includes("soap") ||
        lower.includes("සබන්") ||
        lower.includes("சோப்பு")
      ) {
        nextCounts.SOAP = Math.max(1, Math.min(15, item.requestedQuantity));
      } else if (
        lower.includes("diaper") ||
        lower.includes("pamper") ||
        lower.includes("nappy") ||
        lower.includes("ඩයපර්") ||
        lower.includes("டயப்பர்")
      ) {
        nextCounts.DIAPERS = Math.max(1, Math.min(30, item.requestedQuantity));
        const tag = (item.compatibilityTag ?? "").toLowerCase();
        nextDiaperSize = tag.includes("-l") || lower.includes("size l") ? "L" : "M";
      } else if (nextCustom.length < 7) {
        // Preserve ANY extra item beyond the 5 core station supplies!
        const trimmedName = item.productName.trim();
        if (
          trimmedName &&
          !nextCustom.some(
            (c) => c.name.toLowerCase() === trimmedName.toLowerCase()
          )
        ) {
          nextCustom.push({
            id: `ai-custom-${Date.now()}-${idx}`,
            name: trimmedName.slice(0, 80),
            quantity: Math.max(1, Math.min(20, item.requestedQuantity || 1)),
            unit: (item.unit || "item").slice(0, 30),
            category: item.normalizedCategory || "OTHER",
            source: meta.mode === "LIVE_GEMINI" ? "AI" : "OFFLINE",
          });
        }
      }
    }

    // Check constraints for diaper size too
    for (const c of extraction.operationalConstraints) {
      const tag = (c.requiredCompatibilityTag ?? "").toLowerCase();
      if (tag.includes("diaper-size-m")) nextDiaperSize = "M";
      if (tag.includes("diaper-size-l")) nextDiaperSize = "L";
    }

    if (nextDiaperSize) {
      setDiaperSize(nextDiaperSize);
      if (nextCounts.DIAPERS === 0) nextCounts.DIAPERS = 8;
      actions.push(`Infant detected → Selected Size ${nextDiaperSize} diapers (${nextCounts.DIAPERS})`);
    } else {
      setDiaperSize(null);
    }

    setCounts(nextCounts);
    setCustomItems(nextCustom);

    const filledSummary = [
      nextCounts.WATER > 0 ? `${nextCounts.WATER} water` : null,
      nextCounts.BISCUITS > 0 ? `${nextCounts.BISCUITS} biscuits` : null,
      nextCounts.RICE > 0 ? `${nextCounts.RICE} kg rice` : null,
      nextCounts.SOAP > 0 ? `${nextCounts.SOAP} soap` : null,
    ].filter(Boolean);
    if (filledSummary.length > 0) {
      actions.push(`Auto-filled standard stock → ${filledSummary.join(", ")}`);
    }
    if (nextCustom.length > 0) {
      actions.push(
        `Extra custom needs detected → ${nextCustom
          .map((c) => `${c.quantity}× ${c.name}`)
          .join(", ")}`
      );
    }

    setAiResult({
      ...meta,
      extraction,
      actionsTaken: actions,
    });
  }

  async function runAiExtraction(payload: {
    text?: string;
    audioBase64?: string;
    audioMimeType?: string;
  }) {
    setExtracting(true);
    setAiError(null);
    try {
      const res = await fetch("/api/public-ai-extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          languageHint: lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error ?? "AI extraction failed. You can still tap items below.");
        return;
      }
      applyExtractionToKit(data.extraction, {
        mode: data.mode,
        modelId: data.modelId,
        durationMs: data.durationMs,
      });
    } catch {
      setAiError("Network error contacting AI assistant. You can still adjust supplies manually below.");
    } finally {
      setExtracting(false);
    }
  }

  async function toggleVoiceRecording() {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    setAiError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "audio/mp4";

      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (blob.size > 1_800_000) {
          setAiError("Voice note was slightly too long (> 1.8 MB). Please keep voice notes under 25 seconds.");
          return;
        }
        const buf = await blob.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let binary = "";
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
        const audioBase64 = btoa(binary);
        await runAiExtraction({
          audioBase64,
          audioMimeType: mimeType,
          text: naturalText.trim() || undefined,
        });
      };

      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordSeconds(0);

      timerRef.current = setInterval(() => {
        setRecordSeconds((sec) => {
          if (sec + 1 >= 25) {
            recorder.stop();
            setRecording(false);
            if (timerRef.current) clearInterval(timerRef.current);
            return 25;
          }
          return sec + 1;
        });
      }, 1000);
    } catch {
      setAiError(
        "Microphone access is unavailable in this browser. Type your request below or tap one of the 1-tap Sinhala/Tamil/English examples!"
      );
    }
  }

  function handleToggleNoCooking() {
    setNoCooking((prev) => {
      const next = !prev;
      if (next) {
        setCounts((c) => ({ ...c, RICE: 0, BISCUITS: Math.max(c.BISCUITS, 4) }));
      }
      return next;
    });
  }

  function handleSelectDiaperSize(size: "M" | "L" | null) {
    setDiaperSize(size);
    setCounts((c) => ({
      ...c,
      DIAPERS: size ? Math.max(c.DIAPERS, 8) : 0,
    }));
  }

  function adjustCount(key: keyof typeof counts, delta: number) {
    setCounts((prev) => ({
      ...prev,
      [key]: Math.max(0, Math.min(30, prev[key] + delta)),
    }));
  }

  function addCustomItem(
    name: string,
    qty = 1,
    unit = "item",
    category = "OTHER"
  ) {
    const clean = name.trim().slice(0, 80);
    if (!clean) return;
    setCustomItems((prev) => {
      const existingIdx = prev.findIndex(
        (item) => item.name.toLowerCase() === clean.toLowerCase()
      );
      if (existingIdx >= 0) {
        return prev.map((item, idx) =>
          idx === existingIdx
            ? { ...item, quantity: Math.min(30, item.quantity + qty) }
            : item
        );
      }
      if (prev.length >= 7) return prev;
      return [
        ...prev,
        {
          id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: clean,
          quantity: Math.max(1, Math.min(30, qty)),
          unit,
          category,
          source: "MANUAL",
        },
      ];
    });
  }

  function adjustCustomItemQty(id: string, delta: number) {
    setCustomItems((prev) =>
      prev
        .map((item) =>
          item.id === id
            ? { ...item, quantity: Math.min(30, item.quantity + delta) }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  }

  function removeCustomItem(id: string) {
    setCustomItems((prev) => prev.filter((item) => item.id !== id));
  }

  function handleAddManualCustomItem() {
    if (!newCustomName.trim()) return;
    addCustomItem(newCustomName, newCustomQty, "item", "OTHER");
    setNewCustomName("");
    setNewCustomQty(1);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);

    const requestedItems: LocalPublicSubmission["requested_items"] = [];
    if (counts.WATER > 0) {
      requestedItems.push({
        sku: "WATER-500ML",
        productId: PRODUCT_IDS.WATER,
        label: "Bottled Drinking Water (500 ml sealed)",
        quantity: counts.WATER,
        unit: "500 ml bottle",
      });
    }
    if (counts.BISCUITS > 0) {
      requestedItems.push({
        sku: "BISC-PKT",
        productId: PRODUCT_IDS.BISCUITS,
        label: "Cream Cracker Biscuits (Ready-to-eat)",
        quantity: counts.BISCUITS,
        unit: "packet",
      });
    }
    if (!noCooking && counts.RICE > 0) {
      requestedItems.push({
        sku: "RICE-1KG",
        productId: PRODUCT_IDS.RICE,
        label: "White Samba Rice (1 kg sealed packet)",
        quantity: counts.RICE,
        unit: "1 kg packet",
      });
    }
    if (counts.SOAP > 0) {
      requestedItems.push({
        sku: "SOAP-BAR",
        productId: PRODUCT_IDS.SOAP,
        label: "Antiseptic Hygiene Soap",
        quantity: counts.SOAP,
        unit: "bar",
      });
    }
    if (diaperSize && counts.DIAPERS > 0) {
      requestedItems.push({
        sku: diaperSize === "M" ? "DIAPER-M" : "DIAPER-L",
        productId: diaperSize === "M" ? PRODUCT_IDS.DIAPERS_M : PRODUCT_IDS.DIAPERS_L,
        label:
          diaperSize === "M"
            ? "Infant Diapers — Size M"
            : "Infant Diapers — Size L",
        quantity: counts.DIAPERS,
        unit: "piece",
      });
    }

    // Append open-ended custom items requested beyond the 5 standard supplies (capped to 12 total)
    for (const [idx, custom] of customItems.entries()) {
      if (requestedItems.length >= 12) break;
      requestedItems.push({
        sku: `CUSTOM-${idx + 1}`,
        productId: null,
        label: custom.name,
        quantity: custom.quantity,
        unit: custom.unit,
        isCustom: true,
        category: custom.category,
      });
    }

    const messageSummary =
      aiResult?.extraction.translatedEnglishSummary || naturalText.trim();

    if (requestedItems.length === 0 && messageSummary.length < 4) {
      setSubmitError("Please use AI Voice/Text above or select at least one supply item.");
      return;
    }

    setSubmitting(true);
    try {
      let ticketCode = `HH-${Math.floor(100 + Math.random() * 900)}`;
      let submissionId = `local-${Date.now()}`;
      let savedToCloud = false;

      try {
        const res = await fetch("/api/public-requests", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            language: lang,
            householdSize,
            messageText: messageSummary,
            requestedItems,
            noCookingFacilities: noCooking,
            needsInfantDiapersSize: diaperSize,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          ticketCode = data.submission?.ticket_code ?? ticketCode;
          submissionId = data.submission?.submission_id ?? submissionId;
          savedToCloud = true;
        }
      } catch {
        // Fallback to local inbox
      }

      try {
        const existingRaw = window.localStorage.getItem(PUBLIC_INBOX_STORAGE_KEY);
        const existing: LocalPublicSubmission[] = existingRaw
          ? JSON.parse(existingRaw)
          : [];
        const entry: LocalPublicSubmission = {
          id: submissionId,
          ticket_code: ticketCode,
          language: lang,
          household_size: householdSize,
          message_text: messageSummary,
          requested_items: requestedItems,
          no_cooking_facilities: noCooking,
          needs_infant_diapers_size: diaperSize,
          status: "PENDING",
          created_at: new Date().toISOString(),
        };
        window.localStorage.setItem(
          PUBLIC_INBOX_STORAGE_KEY,
          JSON.stringify([entry, ...existing].slice(0, 20))
        );
      } catch {
        // ignore storage errors
      }

      setSubmittedTicket({ ticketCode, savedToCloud });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f6f8fb] flex flex-col">
      {/* Clean Mobile-First Header */}
      <header className="bg-[#071324] text-white px-4 py-3.5 sticky top-0 z-20 shadow-sm">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-2">
          <Link href="/">
            <ReliefKitLogo size={30} light />
          </Link>
          <Link
            href="/allocation"
            className="text-xs font-semibold text-teal-300 hover:text-white px-2.5 py-1.5 rounded-lg bg-slate-800/80 border border-slate-700"
          >
            {t.stationLink}
          </Link>
        </div>
      </header>

      <main className="flex-1 px-4 py-5 max-w-lg w-full mx-auto space-y-5">
        {/* Big Language Switcher */}
        <div className="grid grid-cols-3 gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs">
          {(
            [
              { code: "en", label: "English" },
              { code: "si", label: "සිංහල" },
              { code: "ta", label: "தமிழ்" },
            ] as const
          ).map((item) => (
            <button
              key={item.code}
              type="button"
              onClick={() => setLang(item.code)}
              className={`py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                lang === item.code
                  ? "bg-teal-600 text-white shadow-sm"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {submittedTicket ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-2xl border-2 border-emerald-400 p-6 text-center space-y-5 shadow-md"
          >
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div className="space-y-1.5">
              <h1 className="text-2xl font-extrabold text-slate-900">
                {t.successTitle}
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                {t.successSub}
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-[#071324] text-white space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-teal-300">
                {t.ticketLabel}
              </div>
              <div className="text-4xl font-extrabold font-mono-data tracking-widest text-white">
                {submittedTicket.ticketCode}
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(submittedTicket.ticketCode);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-xs font-bold text-white cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copied ? t.copied : t.copyCode}
                </button>
              </div>
            </div>

            <div className="text-xs text-slate-500 flex items-center justify-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              {submittedTicket.savedToCloud
                ? "Queued safely in station volunteer review inbox (Supabase)."
                : "Saved to local station review queue."}
            </div>

            <div className="pt-2 flex flex-col gap-2.5">
              <Link
                href="/households"
                className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm text-center"
              >
                Open Volunteer Verification Inbox →
              </Link>
              <button
                type="button"
                onClick={() => {
                  setSubmittedTicket(null);
                  setAiResult(null);
                  setAiError(null);
                  setSubmitError(null);
                  setNaturalText("");
                  setHouseholdSize(4);
                  setNoCooking(false);
                  setDiaperSize(null);
                  setCounts({ WATER: 6, BISCUITS: 2, RICE: 3, SOAP: 2, DIAPERS: 0 });
                  setCustomItems([]);
                }}
                className="w-full py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-sm cursor-pointer"
              >
                {t.newRequest}
              </button>
            </div>
          </motion.div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* ===============================================================
                HERO: AI-FIRST VOICE & MULTILINGUAL TEXT ASSISTANT
               =============================================================== */}
            <section className="rounded-2xl bg-[#071324] text-white p-5 space-y-4 shadow-lg border border-teal-500/30">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-500/20 text-teal-300 border border-teal-400/30 text-[11px] font-bold">
                  <GeminiSpark size={13} />
                  {t.badge}
                </div>
                <h1 className="text-xl sm:text-2xl font-extrabold leading-tight">
                  {t.title}
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {t.subtitle}
                </p>
              </div>

              {/* Giant Friendly Voice Note Button */}
              <button
                type="button"
                disabled={extracting}
                onClick={() => void toggleVoiceRecording()}
                className={`w-full py-4 px-4 rounded-2xl font-extrabold text-sm sm:text-base flex items-center justify-center gap-3 transition-all cursor-pointer shadow-md ${
                  recording
                    ? "bg-rose-600 hover:bg-rose-500 text-white ring-4 ring-rose-500/30"
                    : "bg-teal-500 hover:bg-teal-400 text-[#071324]"
                }`}
              >
                {recording ? (
                  <>
                    <Square className="w-5 h-5 fill-current animate-pulse" />
                    <span>
                      {t.stopRecording} ({recordSeconds}s / 25s)
                    </span>
                  </>
                ) : (
                  <>
                    <Mic className="w-5 h-5" />
                    <span>{t.tapToSpeak}</span>
                  </>
                )}
              </button>

              {recording && (
                <div className="text-center text-xs text-rose-300 font-medium animate-pulse">
                  {t.recordingHint}
                </div>
              )}

              {/* Or Type Naturally */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-300">
                  {t.orType}
                </label>
                <textarea
                  rows={3}
                  value={naturalText}
                  onChange={(e) => setNaturalText(e.target.value)}
                  placeholder={t.notePlaceholder}
                  className="w-full p-3 rounded-xl bg-slate-900/90 border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-400"
                />

                {/* 1-Tap Realistic Multilingual Examples */}
                <div className="space-y-1.5">
                  <div className="text-[11px] text-slate-400 font-medium">
                    {t.trySample}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {SAMPLE_PROMPTS.map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        disabled={extracting}
                        onClick={() => {
                          setLang(sp.lang);
                          setNaturalText(sp.text);
                          void runAiExtraction({ text: sp.text });
                        }}
                        className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-teal-200 border border-slate-700 cursor-pointer transition-colors"
                      >
                        {sp.chipLabel}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={extracting || !naturalText.trim()}
                onClick={() => void runAiExtraction({ text: naturalText.trim() })}
                className="w-full py-3 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-50 text-[#071324] font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                {extracting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                    {t.extracting}
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-teal-600" />
                    {t.extractBtn}
                  </>
                )}
              </button>

              <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                <span>{t.privacy}</span>
              </div>
            </section>

            {/* AI Error Notice (Never blocks manual completion) */}
            {aiError && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium">
                {aiError}
              </div>
            )}

            {/* ===============================================================
                LIVE "WHAT AI UNDERSTOOD & AUTO-FILLED" REASONING CARD
               =============================================================== */}
            <AnimatePresence>
              {aiResult && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-white rounded-2xl border-2 border-teal-400 p-4 space-y-3 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                      <GeminiSpark size={16} />
                      <span>AI Understood &amp; Auto-Filled Your Kit</span>
                    </div>
                    <span
                      className={`text-[10px] font-mono-data font-bold px-2 py-0.5 rounded-full border ${
                        aiResult.mode === "LIVE_GEMINI"
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : "bg-amber-50 text-amber-800 border-amber-200"
                      }`}
                    >
                      {aiResult.mode === "LIVE_GEMINI"
                        ? `${aiResult.modelId} · ${aiResult.durationMs}ms`
                        : "Offline Parser"}
                    </span>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                    <strong>Detected ({aiResult.extraction.detectedLanguage}):</strong>{" "}
                    {aiResult.extraction.translatedEnglishSummary}
                  </p>

                  <div className="space-y-1.5">
                    {aiResult.actionsTaken.map((act, i) => (
                      <div
                        key={i}
                        className="flex items-center gap-2 text-xs font-semibold text-teal-900"
                      >
                        <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                        <span>{act}</span>
                      </div>
                    ))}
                  </div>

                  {(aiResult.extraction.ambiguities.length > 0 ||
                    aiResult.extraction.clarificationQuestions.length > 0) && (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1 text-[11px] text-amber-950">
                      <div className="font-bold text-amber-900">
                        Please Double-Check Below:
                      </div>
                      {aiResult.extraction.clarificationQuestions
                        .slice(0, 3)
                        .map((q, idx) => (
                          <div key={`q-${idx}`}>• {q}</div>
                        ))}
                      {aiResult.extraction.clarificationQuestions.length === 0 &&
                        aiResult.extraction.ambiguities
                          .slice(0, 2)
                          .map((a, idx) => <div key={`a-${idx}`}>• {a}</div>)}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* ===============================================================
                CLEAN HUMAN REVIEW & ADJUSTMENT SECTION
               =============================================================== */}
            <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-bold text-slate-900 text-base">
                    {t.reviewHeading}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">{t.reviewSub}</p>
                </div>
                {aiResult && (
                  <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
                    AI Auto-Filled
                  </span>
                )}
              </div>

              {/* Compact Household Size & Situation Row */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                  <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5 pl-1 shrink-0">
                    <Users className="w-4 h-4 text-teal-600 shrink-0" />
                    Family Size
                  </span>
                  <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setHouseholdSize((s) => Math.max(1, s - 1))}
                      className="w-9 h-9 rounded-lg bg-white border border-slate-300 flex items-center justify-center cursor-pointer shrink-0"
                      aria-label="Decrease family size"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="font-mono-data font-extrabold text-sm sm:text-base min-w-[78px] px-1 whitespace-nowrap text-center text-slate-900">
                      {householdSize} {t.peopleUnit}
                    </span>
                    <button
                      type="button"
                      onClick={() => setHouseholdSize((s) => Math.min(20, s + 1))}
                      className="w-9 h-9 rounded-lg bg-teal-600 text-white flex items-center justify-center cursor-pointer shrink-0"
                      aria-label="Increase family size"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* No Cooking Toggle */}
                <button
                  type="button"
                  onClick={handleToggleNoCooking}
                  className={`w-full text-left p-3.5 rounded-xl border-2 transition-all flex items-center justify-between gap-3 cursor-pointer ${
                    noCooking
                      ? "bg-amber-50 border-amber-500"
                      : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        noCooking
                          ? "bg-amber-500 text-white"
                          : "bg-white text-slate-500 border border-slate-200"
                      }`}
                    >
                      <Flame className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-xs sm:text-sm text-slate-900">
                        {t.noCookingTitle}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        {t.noCookingSub}
                      </div>
                    </div>
                  </div>
                  <div
                    className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      noCooking
                        ? "bg-amber-500 border-amber-500 text-white"
                        : "border-slate-300 bg-white"
                    }`}
                  >
                    {noCooking && <Check className="w-3.5 h-3.5" />}
                  </div>
                </button>

                {/* Diaper Size Selector */}
                <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Baby className="w-4 h-4 text-teal-600" />
                    {t.infantTitle}
                  </span>
                  <div className="flex gap-1.5">
                    {(
                      [
                        { val: null, label: t.infantNone },
                        { val: "M", label: "Size M" },
                        { val: "L", label: "Size L" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={String(opt.val)}
                        type="button"
                        onClick={() => handleSelectDiaperSize(opt.val)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                          diaperSize === opt.val
                            ? "bg-teal-600 text-white border-teal-600"
                            : "bg-white text-slate-700 border-slate-300"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Supply Stepper Cards */}
              <div className="space-y-2.5 pt-1">
                {(
                  [
                    { key: "WATER", icon: Droplets, color: "text-sky-600 bg-sky-50" },
                    { key: "BISCUITS", icon: Cookie, color: "text-amber-600 bg-amber-50" },
                    {
                      key: "RICE",
                      icon: Wheat,
                      color: "text-emerald-700 bg-emerald-50",
                      disabled: noCooking,
                    },
                    { key: "SOAP", icon: Sparkles, color: "text-teal-600 bg-teal-50" },
                    ...(diaperSize
                      ? [
                          {
                            key: "DIAPERS" as const,
                            icon: Baby,
                            color: "text-indigo-600 bg-indigo-50",
                          },
                        ]
                      : []),
                  ] as Array<{
                    key: keyof typeof counts;
                    icon: React.ComponentType<{ className?: string }>;
                    color: string;
                    disabled?: boolean;
                  }>
                ).map((item) => {
                  const Icon = item.icon;
                  const labelInfo = t.items[item.key];
                  const qty = counts[item.key];
                  return (
                    <div
                      key={item.key}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-2.5 ${
                        item.disabled
                          ? "bg-slate-100 border-slate-200 opacity-60"
                          : qty > 0
                            ? "bg-teal-50/40 border-teal-300"
                            : "bg-white border-slate-200"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${item.color}`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-xs sm:text-sm text-slate-900 truncate">
                            {labelInfo.name}
                            {item.key === "DIAPERS" && diaperSize
                              ? ` (Size ${diaperSize})`
                              : ""}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {item.disabled ? t.riceSkippedNote : labelInfo.unit}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={item.disabled || qty <= 0}
                          onClick={() => adjustCount(item.key, -1)}
                          className="w-9 h-9 rounded-lg bg-white border border-slate-300 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                          aria-label={`Remove ${labelInfo.name}`}
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="w-7 text-center font-mono-data font-extrabold text-sm text-slate-900">
                          {qty}
                        </span>
                        <button
                          type="button"
                          disabled={item.disabled}
                          onClick={() => adjustCount(item.key, 1)}
                          className="w-9 h-9 rounded-lg bg-teal-600 text-white flex items-center justify-center disabled:opacity-40 cursor-pointer"
                          aria-label={`Add ${labelInfo.name}`}
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              {/* Open-Ended Custom Items Beyond Standard Station Stock */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                      <PackagePlus className="w-4 h-4 text-teal-600 shrink-0" />
                      <span>
                        {lang === "si"
                          ? "වෙනත් අවශ්‍ය ද්‍රව්‍ය (ඕනෑම දෙයක් එක් කරන්න)"
                          : lang === "ta"
                            ? "வேறு தேவையான பொருட்கள் (எதையும் சேர்க்கலாம்)"
                            : "Need Something Else? (Any Other Item)"}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {lang === "si"
                        ? "ඉහත ලැයිස්තුවේ නැති ඕනෑම අවශ්‍යතාවයක් AI මගින් හෝ පහතින් එක් කරන්න."
                        : lang === "ta"
                          ? "மேலே இல்லாத எந்தப் பொருளையும் AI மூலம் அல்லது கீழே சேர்க்கலாம்."
                          : "Speak/type anything above or add any extra item below (blankets, mosquito nets, torches, pads, etc.)."}
                    </p>
                  </div>
                  {customItems.length > 0 && (
                    <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                      {customItems.length} Extra
                    </span>
                  )}
                </div>

                {/* Active Custom Items List */}
                {customItems.length > 0 && (
                  <div className="space-y-2">
                    {customItems.map((ci) => (
                      <div
                        key={ci.id}
                        className="p-2.5 rounded-xl border border-amber-300 bg-amber-50/50 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-xs sm:text-sm text-slate-900 truncate">
                              {ci.name}
                            </span>
                            {ci.source === "AI" ? (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-teal-100 text-teal-800">
                                AI Extracted
                              </span>
                            ) : ci.source === "OFFLINE" ? (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                Offline Parsed
                              </span>
                            ) : null}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {ci.unit} · Custom request for volunteers
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => adjustCustomItemQty(ci.id, -1)}
                            className="w-8 h-8 rounded-lg bg-white border border-slate-300 flex items-center justify-center cursor-pointer"
                            aria-label={`Decrease ${ci.name}`}
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-6 text-center font-mono-data font-extrabold text-xs text-slate-900">
                            {ci.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustCustomItemQty(ci.id, 1)}
                            className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center cursor-pointer"
                            aria-label={`Increase ${ci.name}`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeCustomItem(ci.id)}
                            className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                            aria-label={`Remove ${ci.name}`}
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* 1-Tap Quick Common Flood Extra Chips */}
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_CUSTOM_ITEMS.map((quick) => (
                    <button
                      key={quick.key}
                      type="button"
                      onClick={() =>
                        addCustomItem(
                          quick.canonicalName,
                          1,
                          quick.unit,
                          quick.category
                        )
                      }
                      className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-teal-50 text-slate-700 hover:text-teal-800 border border-slate-200 hover:border-teal-300 transition-colors cursor-pointer"
                    >
                      + {quick.name[lang]}
                    </button>
                  ))}
                </div>

                {/* Free-Text Custom Item Adder */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newCustomName}
                    onChange={(e) => setNewCustomName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddManualCustomItem();
                      }
                    }}
                    maxLength={80}
                    placeholder={
                      lang === "si"
                        ? "වෙනත් දෙයක් ලියන්න (උදා: පැදුර, ළදරු ඇඳුම්)..."
                        : lang === "ta"
                          ? "வேறு பொருளை எழுதுங்கள் (எ.கா: பாய், உடைகள்)..."
                          : "Type any other needed item (e.g. sleeping mat, baby clothes)..."
                    }
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={newCustomQty}
                    onChange={(e) =>
                      setNewCustomQty(
                        Math.max(1, Math.min(30, parseInt(e.target.value || "1", 10)))
                      )
                    }
                    aria-label="Custom item quantity"
                    className="w-14 px-2 py-2 rounded-xl border border-slate-300 text-xs font-mono-data font-bold text-center text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={handleAddManualCustomItem}
                    disabled={!newCustomName.trim() || customItems.length >= 7}
                    className="px-3 py-2 rounded-xl bg-[#0B192C] hover:bg-slate-800 text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-40"
                  >
                    + Add
                  </button>
                </div>

                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Extra items outside standard station stock are flagged for
                  volunteers &amp; public donor appeals. Medical requests are
                  routed to qualified medical staff (AI never prescribes
                  medication).
                </p>
              </div>
            </section>

            {submitError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
                {submitError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-4 rounded-2xl bg-teal-600 hover:bg-teal-700 active:scale-[0.99] text-white text-base font-extrabold shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <HeartHandshake className="w-5 h-5" />
              {submitting ? t.submitting : t.submitBtn}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
