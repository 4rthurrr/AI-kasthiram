"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileImage,
  Loader2,
  Mic,
  Plus,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { useReliefKit } from "@/components/providers/ReliefKitProvider";
import { RECORDED_DONATION_FIXTURE } from "@/lib/demo/fixtures";
import type { DonationDetectedItem } from "@/lib/schemas/ai";
import type { ConditionStatus } from "@/lib/schemas/domain";
import { Badge, Button, Card } from "@/components/ui/primitives";

type IntakeTab = "voice_text" | "photo";

const DONATION_SAMPLE_NOTES = [
  {
    id: "singlish",
    label: "Singlish Van Drop-Off",
    text: "Kelaniya temple van eken 12L drinking water (24 bottles, exp 2027-06), white rice 1kg packets 10k, cream cracker biscuits 8 packets, saban 6 bars, saha size M pampers 16 pieces genawa. Biscuit packets 2k torn/damaged.",
  },
  {
    id: "sinhala",
    label: "සිංහල පරිත්‍යාගය",
    text: "පරිත්‍යාගශීලීන් විසින් 500ml වතුර බෝතල් 16ක් (කල් ඉකුත් වීම 2027-08), සම්බා හාල් 1kg පැකට් 12ක්, බිස්කට් පැකට් 6ක් සහ සබන් කැට 8ක් ගෙනත් දුන්නා.",
  },
  {
    id: "english",
    label: "English Carton List",
    text: "Received 8 sealed 500ml water bottles (exp 2027-06-30), 6 packets cream cracker biscuits, 4 bars antiseptic soap, and 12 Size M infant diapers.",
  },
];

interface EditableIntakeRow {
  localId: string;
  productId: string;
  detectedName: string;
  detectedQuantity: number;
  confirmedQuantity: number;
  conditionStatus: ConditionStatus;
  expiryDate: string;
  sourceEvidence: string;
  uncertainty: "LOW" | "MEDIUM" | "HIGH";
  missingInformation: string[];
  rejected: boolean;
  isOffCatalog?: boolean;
  boundingBox?: DonationDetectedItem["boundingBox"];
}

/**
 * HTML5 <input type="date"> requires strict YYYY-MM-DD format.
 * Normalizes month-only ("2027-06") or year-only ("2027") expiry values from Gemini
 * so they always display cleanly instead of rendering blank.
 */
function normalizeExpiryForDateInput(raw: string | null | undefined): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{4}-\d{2}$/.test(trimmed)) return `${trimmed}-01`;
  if (/^\d{4}$/.test(trimmed)) return `${trimmed}-12-31`;
  return "";
}

async function compressImageToJpegBase64(file: File): Promise<{
  base64: string;
  dataUrl: string;
  mimeType: string;
}> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1280;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas unavailable"));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
      const base64 = dataUrl.split(",")[1] ?? "";
      resolve({ base64, dataUrl, mimeType: "image/jpeg" });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not decode image"));
    };
    img.src = objectUrl;
  });
}

async function rasterizeImageUrlToJpegBase64(url: string): Promise<{
  base64: string;
  dataUrl: string;
  mimeType: string;
}> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const width = img.naturalWidth || 1000;
      const height = img.naturalHeight || 700;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas unavailable"));
        return;
      }
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
      const base64 = dataUrl.split(",")[1] ?? "";
      resolve({ base64, dataUrl, mimeType: "image/jpeg" });
    };
    img.onerror = () => reject(new Error("Could not load sample image"));
    img.src = url;
  });
}

export default function DonationsIntakePage() {
  const { mode, snapshot, confirmDonationBatch, setMode } = useReliefKit();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [intakeTab, setIntakeTab] = useState<IntakeTab>("voice_text");
  const [freehandText, setFreehandText] = useState("");
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState<string>("image/jpeg");
  const [volunteerNote, setVolunteerNote] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [aiMeta, setAiMeta] = useState<{
    mode: "LIVE_GEMINI" | "RECORDED_DEMO";
    modelId: string;
    sceneSummary: string;
    warnings: string[];
  } | null>(null);
  const [rows, setRows] = useState<EditableIntakeRow[]>([]);
  const [detectedBoxes, setDetectedBoxes] = useState<
    Array<{
      id: string;
      label: string;
      box: NonNullable<DonationDetectedItem["boundingBox"]>;
    }>
  >([]);
  const [submissionId, setSubmissionId] = useState<string>("DON-BATCH-001");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  function matchProduct(
    name: string,
    category: string,
    tag: string | null
  ): { productId: string; matched: boolean } {
    const lower = name.toLowerCase();
    const byTag = tag
      ? snapshot.products.find((p) => p.compatibilityTag === tag)
      : undefined;
    if (byTag) return { productId: byTag.id, matched: true };

    const byName = snapshot.products.find(
      (p) =>
        p.name.toLowerCase().includes(lower) ||
        lower.includes(p.name.toLowerCase().split(" ")[0])
    );
    if (byName) return { productId: byName.id, matched: true };

    const byCat = snapshot.products.find((p) => p.category === category);
    if (byCat) return { productId: byCat.id, matched: true };

    return { productId: snapshot.products[0]?.id ?? "", matched: false };
  }

  function populateRowsFromExtraction(
    items: DonationDetectedItem[],
    meta: {
      mode: "LIVE_GEMINI" | "RECORDED_DEMO";
      modelId: string;
      sceneSummary: string;
      warnings: string[];
    }
  ) {
    setAiMeta(meta);
    setSubmissionId(`DON-${Date.now()}`);

    // Preserve EVERY individual bounding box on the photograph (e.g. 6 individual water bottles!)
    const boxes: Array<{
      id: string;
      label: string;
      box: NonNullable<DonationDetectedItem["boundingBox"]>;
    }> = [];
    items.forEach((item, idx) => {
      if (item.boundingBox) {
        boxes.push({
          id: `box-${Date.now()}-${idx}`,
          label:
            item.visibleQuantity > 1
              ? `${item.visibleQuantity}× ${item.productName.split(" ")[0]}`
              : `#${idx + 1} ${item.productName.split(" ")[0]}`,
          box: item.boundingBox,
        });
      }
    });
    setDetectedBoxes(boxes);

    // Consolidate identical detected products (e.g. 6 separate 1-bottle detections -> 1 editable row with qty 6)
    const grouped = new Map<string, EditableIntakeRow & { detectionCount: number }>();

    items.forEach((item, idx) => {
      const { productId: matchedProductId, matched } = matchProduct(
        item.productName,
        item.normalizedCategory,
        item.compatibilityTag
      );
      const normalizedExpiry = normalizeExpiryForDateInput(item.visibleExpiry);
      const groupKey = `${matchedProductId}|${item.observableCondition}|${normalizedExpiry}|${item.productName.toLowerCase().trim()}`;
      const existing = grouped.get(groupKey);
      if (existing) {
        existing.detectedQuantity += item.visibleQuantity;
        existing.confirmedQuantity += item.visibleQuantity;
        existing.detectionCount += 1;
        existing.missingInformation = Array.from(
          new Set([...existing.missingInformation, ...item.missingInformation])
        );
        existing.sourceEvidence = `${existing.detectionCount} individual detections combined (e.g. ${item.sourceObservation})`;
        if (
          item.uncertainty === "HIGH" ||
          (item.uncertainty === "MEDIUM" && existing.uncertainty === "LOW")
        ) {
          existing.uncertainty = item.uncertainty;
        }
      } else {
        grouped.set(groupKey, {
          localId: `row-${Date.now()}-${idx}`,
          productId: matchedProductId,
          detectedName: item.productName,
          detectedQuantity: item.visibleQuantity,
          confirmedQuantity: item.visibleQuantity,
          conditionStatus: item.observableCondition,
          expiryDate: normalizedExpiry,
          sourceEvidence: item.sourceObservation,
          uncertainty: item.uncertainty,
          missingInformation: item.missingInformation,
          rejected:
            item.observableCondition === "EXPIRED" ||
            item.observableCondition === "DAMAGED",
          isOffCatalog: !matched,
          boundingBox: item.boundingBox,
          detectionCount: 1,
        });
      }
    });

    setRows(Array.from(grouped.values()));
  }

  async function handleFileSelect(file: File | undefined) {
    if (!file) return;
    setFeedback(null);
    setRows([]);
    setDetectedBoxes([]);
    setAiMeta(null);
    try {
      const compressed = await compressImageToJpegBase64(file);
      if (compressed.base64.length > 3_000_000) {
        setFeedback({
          type: "error",
          text: "Compressed image is still too large (> 2.2 MB). Please use a smaller photograph.",
        });
        return;
      }
      setPreviewUrl(compressed.dataUrl);
      setImageBase64(compressed.base64);
      setImageMime(compressed.mimeType);
      setFeedback({
        type: "info",
        text: "Photo ready. Click 'Extract with Gemini Vision' below to detect and count items.",
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Failed to read image file. Supported formats: JPEG, PNG, WebP.",
      });
    }
  }

  async function handleLoadSamplePhoto() {
    setFeedback(null);
    setRows([]);
    setDetectedBoxes([]);
    setAiMeta(null);
    try {
      const rasterized = await rasterizeImageUrlToJpegBase64(
        "/sample-donation-photo.jpg"
      );
      setPreviewUrl(rasterized.dataUrl);
      setImageBase64(rasterized.base64);
      setImageMime(rasterized.mimeType);
      setVolunteerNote("");
      setFeedback({
        type: "info",
        text: "Loaded real sample donation photograph. Click 'Extract with Gemini Vision' below to count items live.",
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Could not load the sample photograph in this browser.",
      });
    }
  }

  async function runAiDonationExtraction(payload: {
    text?: string;
    audioBase64?: string;
    audioMimeType?: string;
    base64Data?: string;
    mimeType?: string;
  }) {
    setFeedback(null);
    setAnalyzing(true);
    try {
      const endpoint =
        mode === "LIVE" ? "/api/ai/donations" : "/api/public-ai-donations";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          volunteerNote: volunteerNote.trim() || undefined,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        if (mode === "DEMO" && payload.base64Data && !previewUrl?.startsWith("data:image/jpeg") && res.status === 429) {
          populateRowsFromExtraction(RECORDED_DONATION_FIXTURE.items, {
            mode: "RECORDED_DEMO",
            modelId: "sample-vision-output (Offline Fallback)",
            sceneSummary: RECORDED_DONATION_FIXTURE.sceneSummary,
            warnings: RECORDED_DONATION_FIXTURE.warnings,
          });
          return;
        }
        setFeedback({
          type: "error",
          text:
            data.error ??
            "Live Gemini could not extract donations right now. Retry or add items manually on the right.",
        });
        return;
      }

      const rawCount = data.extraction.items.length;
      const totalUnits = data.extraction.items.reduce(
        (sum: number, i: DonationDetectedItem) => sum + (i.visibleQuantity || 0),
        0
      );
      populateRowsFromExtraction(data.extraction.items, {
        mode: "LIVE_GEMINI",
        modelId: data.modelId,
        sceneSummary: data.extraction.sceneSummary,
        warnings: data.extraction.warnings,
      });
      setFeedback({
        type: "success",
        text: `Live Gemini (${data.modelId}) extracted ${totalUnits} unit(s) across ${rawCount} line(s) in ${data.durationMs} ms. Review and confirm below.`,
      });
    } finally {
      setAnalyzing(false);
    }
  }

  async function toggleVoiceRecording() {
    setFeedback(null);
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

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
          setFeedback({
            type: "error",
            text: "Voice note exceeded 1.8 MB. Please keep recordings under 25 seconds.",
          });
          return;
        }
        const buf = await blob.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let binary = "";
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
        const audioBase64 = btoa(binary);
        await runAiDonationExtraction({
          audioBase64,
          audioMimeType: mimeType,
          text: freehandText.trim() || undefined,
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
      setFeedback({
        type: "error",
        text: "Microphone unavailable in this browser. Type your donation list below or tap one of the quick samples.",
      });
    }
  }

  async function handleAnalyzeText() {
    if (!freehandText.trim()) {
      setFeedback({
        type: "error",
        text: "Speak a voice note or type the donated items first.",
      });
      return;
    }
    await runAiDonationExtraction({ text: freehandText.trim() });
  }

  async function handleAnalyzePhoto() {
    let activeBase64 = imageBase64;
    let activeMime = imageMime;
    if (!activeBase64) {
      try {
        const rasterized = await rasterizeImageUrlToJpegBase64(
          "/sample-donation-photo.jpg"
        );
        setPreviewUrl(rasterized.dataUrl);
        setImageBase64(rasterized.base64);
        setImageMime(rasterized.mimeType);
        activeBase64 = rasterized.base64;
        activeMime = rasterized.mimeType;
      } catch {
        setFeedback({
          type: "error",
          text: "Upload or capture a physical donation photograph first.",
        });
        return;
      }
    }

    await runAiDonationExtraction({
      base64Data: activeBase64,
      mimeType: activeMime,
    });
  }

  function handleAddManualRow() {
    const firstProd = snapshot.products[0];
    if (!firstProd) return;
    setRows((prev) => [
      ...prev,
      {
        localId: `manual-${Date.now()}`,
        productId: firstProd.id,
        detectedName: firstProd.name,
        detectedQuantity: 1,
        confirmedQuantity: 1,
        conditionStatus: "GOOD",
        expiryDate: "",
        sourceEvidence: "Manual volunteer count at packing station",
        uncertainty: "LOW",
        missingInformation: [],
        rejected: false,
      },
    ]);
  }

  async function handleConfirmBatch() {
    if (rows.length === 0) return;
    setConfirming(true);
    setFeedback(null);
    try {
      const res = await confirmDonationBatch({
        submissionId,
        sourceType: aiMeta ? "PHOTO_AI" : "MANUAL",
        notes: volunteerNote || aiMeta?.sceneSummary || "Verified intake batch",
        items: rows.map((r) => ({
          productId: r.productId,
          detectedQuantity: r.detectedQuantity,
          confirmedQuantity: r.rejected ? 0 : Math.max(0, r.confirmedQuantity),
          conditionStatus: r.conditionStatus,
          expiryDate: r.expiryDate || null,
          sourceEvidence: r.sourceEvidence,
          rejected: r.rejected,
        })),
      });
      setFeedback({
        type: res.ok ? "success" : "error",
        text: res.message,
      });
      if (res.ok) {
        setSubmissionId(`DON-${Date.now()}`);
        setRows([]);
        setDetectedBoxes([]);
        setFreehandText("");
      }
    } finally {
      setConfirming(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Donation Intake
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Speak a voice note or type donated items in Sinhala, Tamil, Singlish, or English — or attach an optional photo — then verify before committing to stock.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={handleAddManualRow}>
          <Plus className="w-4 h-4" />
          Add Manual Item Line
        </Button>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : feedback.type === "error"
                ? "bg-rose-50 border-rose-200 text-rose-900"
                : "bg-amber-50 border-amber-200 text-amber-900"
          }`}
        >
          <span>{feedback.text}</span>
          {feedback.type === "error" && mode === "LIVE" && (
            <Button size="sm" variant="outline" onClick={() => setMode("DEMO")}>
              Switch to Sandbox
            </Button>
          )}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Primary Voice & Freehand Text Intake + Optional Photo Tab */}
        <Card className="lg:col-span-5 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-slate-900 text-sm">
              1. Log Incoming Donations
            </h2>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
              <button
                type="button"
                onClick={() => setIntakeTab("voice_text")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                  intakeTab === "voice_text"
                    ? "bg-[#0B192C] text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Mic className="w-3.5 h-3.5" />
                Voice &amp; Text
              </button>
              <button
                type="button"
                onClick={() => setIntakeTab("photo")}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                  intakeTab === "photo"
                    ? "bg-[#0B192C] text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                Photo (Optional)
              </button>
            </div>
          </div>

          {intakeTab === "voice_text" ? (
            <div className="space-y-3.5">
              {/* Big Primary Voice Note Recorder */}
              <button
                type="button"
                disabled={analyzing}
                onClick={() => void toggleVoiceRecording()}
                className={`w-full py-3.5 px-4 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2.5 transition-all cursor-pointer shadow-xs ${
                  recording
                    ? "bg-rose-600 hover:bg-rose-500 text-white ring-4 ring-rose-500/20"
                    : "bg-teal-600 hover:bg-teal-700 text-white"
                }`}
              >
                {recording ? (
                  <>
                    <Square className="w-4 h-4 fill-current animate-pulse" />
                    <span>Stop &amp; Extract Voice Note ({recordSeconds}s / 25s)</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" />
                    <span>Tap to Speak Donation List (EN · සිං · தமி · Singlish)</span>
                  </>
                )}
              </button>

              {/* Freehand Multilingual Text Area */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Or type freehand donation list:
                </label>
                <textarea
                  rows={4}
                  value={freehandText}
                  onChange={(e) => setFreehandText(e.target.value)}
                  placeholder="e.g., Donor van brought 24 x 500ml water bottles (exp 2027-06), 10 kg rice, 8 biscuit packets (2 torn/damaged), 6 soap bars, and 16 Size M diapers..."
                  className="w-full p-3 rounded-xl border border-slate-300 text-xs sm:text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              {/* 1-Tap Quick Samples */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-slate-500">
                  Quick sample drop-offs:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DONATION_SAMPLE_NOTES.map((sample) => (
                    <button
                      key={sample.id}
                      type="button"
                      disabled={analyzing}
                      onClick={() => {
                        setFreehandText(sample.text);
                        void runAiDonationExtraction({ text: sample.text });
                      }}
                      className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-teal-50 text-slate-700 hover:text-teal-800 border border-slate-200 hover:border-teal-300 transition-colors cursor-pointer"
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>
              </div>

              <Button
                variant="navy"
                className="w-full"
                onClick={() => void handleAnalyzeText()}
                disabled={analyzing || !freehandText.trim()}
              >
                {analyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-teal-300" />
                    Extracting with Gemini AI...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-teal-300" />
                    Extract Donations with Gemini AI
                  </>
                )}
              </Button>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleFileSelect(e.dataTransfer.files?.[0]);
                }}
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 hover:border-teal-500 rounded-xl p-6 text-center cursor-pointer transition-colors bg-slate-50/70"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => void handleFileSelect(e.target.files?.[0])}
                />
                {previewUrl ? (
                  <div className="relative inline-block max-w-full">
                    <img
                      src={previewUrl}
                      alt="Uploaded physical donation preview"
                      className="block max-w-full max-h-72 w-auto h-auto rounded-lg border border-slate-200 bg-white"
                    />
                    {/* Pixel-accurate Gemini Vision bounding-box overlays */}
                    {detectedBoxes.map((b) => (
                      <div
                        key={b.id}
                        style={{
                          top: `${b.box.ymin / 10}%`,
                          left: `${b.box.xmin / 10}%`,
                          height: `${(b.box.ymax - b.box.ymin) / 10}%`,
                          width: `${(b.box.xmax - b.box.xmin) / 10}%`,
                        }}
                        className="absolute border-2 border-teal-400 bg-teal-500/15 rounded pointer-events-none"
                      >
                        <span className="bg-[#0B192C]/90 text-teal-300 text-[10px] font-mono-data px-1 py-0.5 rounded-br leading-none inline-block">
                          {b.label}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-2 py-4">
                    <div className="w-12 h-12 rounded-full bg-teal-50 text-teal-700 mx-auto flex items-center justify-center">
                      <Upload className="w-6 h-6" />
                    </div>
                    <div className="text-sm font-semibold text-slate-800">
                      Drop donation photo or tap smartphone camera
                    </div>
                    <p className="text-xs text-slate-500">
                      Optional visual check — automatically compressed to JPEG. Raw photos are not permanently stored.
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void handleLoadSamplePhoto()}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100 transition-colors cursor-pointer"
                >
                  <FileImage className="w-3.5 h-3.5" />
                  1-Click: Load Real Sample Photo
                </button>
                <span className="text-[11px] text-slate-500">
                  Or upload any real photo.
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Optional Context Note
                </label>
                <input
                  type="text"
                  value={volunteerNote}
                  onChange={(e) => setVolunteerNote(e.target.value)}
                  placeholder="e.g., Donor drop-off carton from Kelaniya Temple"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <Button
                variant="navy"
                className="w-full"
                onClick={handleAnalyzePhoto}
                disabled={analyzing}
              >
                {analyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-teal-300" />
                    Analyzing Photo with Gemini Vision...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-teal-300" />
                    Extract Items with Live Gemini Vision
                  </>
                )}
              </Button>
            </div>
          )}

          {aiMeta && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900">
                  AI Extraction Summary
                </span>
                <Badge
                  variant={aiMeta.mode === "LIVE_GEMINI" ? "emerald" : "amber"}
                >
                  {aiMeta.mode === "LIVE_GEMINI"
                    ? `LIVE (${aiMeta.modelId})`
                    : "SANDBOX SAMPLE"}
                </Badge>
              </div>
              <p className="text-slate-700 leading-relaxed">
                <strong>Observed:</strong> {aiMeta.sceneSummary}
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900">
                  <div className="font-bold">High Clarity</div>
                  <div>
                    {rows.filter((r) => r.uncertainty === "LOW").length} high-clarity item(s)
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                  <div className="font-bold">Refused to Guess</div>
                  <div>
                    {rows.reduce((s, r) => s + r.missingInformation.length, 0)} missing detail(s) flagged
                  </div>
                </div>
              </div>
              {aiMeta.warnings.map((w, idx) => (
                <div
                  key={idx}
                  className="text-amber-800 flex items-start gap-1.5 text-[11px]"
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Right: Human Verification Queue */}
        <Card className="lg:col-span-7 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-bold text-slate-900 text-sm">
                2. Volunteer Verification Queue
              </h2>
              <p className="text-xs text-slate-500">
                Unverified, expired, or damaged items never enter allocatable
                stock. Batch ID:{" "}
                <span className="font-mono-data font-semibold">
                  {submissionId}
                </span>
              </p>
            </div>
          </div>

          {rows.length === 0 ? (
            <div className="py-14 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/50 space-y-2">
              <FileImage className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-600">
                No extracted donation lines yet
              </p>
              <p className="text-xs text-slate-500">
                Speak a voice note, type donated items on the left, attach an
                optional photo, or click &quot;Add Manual Item Line&quot; above.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {rows.map((row) => (
                <div
                  key={row.localId}
                  className={`p-4 rounded-xl border space-y-3 ${
                    row.rejected
                      ? "bg-rose-50/50 border-rose-200"
                      : "bg-white border-slate-200"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          row.uncertainty === "LOW"
                            ? "emerald"
                            : row.uncertainty === "MEDIUM"
                              ? "amber"
                              : "red"
                        }
                      >
                        Uncertainty: {row.uncertainty}
                      </Badge>
                      <span className="text-xs text-slate-500">
                        Detected: {row.detectedQuantity} × {row.detectedName}
                      </span>
                      {row.isOffCatalog && (
                        <Badge variant="amber">Off-Catalog — Verify Mapping</Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={row.rejected}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((r) =>
                                r.localId === row.localId
                                  ? { ...r, rejected: e.target.checked }
                                  : r
                              )
                            )
                          }
                        />
                        Reject Item
                      </label>
                      <button
                        onClick={() =>
                          setRows((prev) =>
                            prev.filter((r) => r.localId !== row.localId)
                          )
                        }
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        aria-label="Remove row"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Normalized Catalog Product
                      </label>
                      <select
                        value={row.productId}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r) =>
                              r.localId === row.localId
                                ? { ...r, productId: e.target.value }
                                : r
                            )
                          )
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                      >
                        {snapshot.products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.distributionUnit})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Confirmed Qty
                      </label>
                      <input
                        type="number"
                        min={0}
                        disabled={row.rejected}
                        value={row.confirmedQuantity}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r) =>
                              r.localId === row.localId
                                ? {
                                    ...r,
                                    confirmedQuantity: Math.max(
                                      0,
                                      parseInt(e.target.value || "0", 10)
                                    ),
                                  }
                                : r
                            )
                          )
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono-data"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Condition
                      </label>
                      <select
                        value={row.conditionStatus}
                        onChange={(e) => {
                          const cond = e.target.value as ConditionStatus;
                          setRows((prev) =>
                            prev.map((r) =>
                              r.localId === row.localId
                                ? {
                                    ...r,
                                    conditionStatus: cond,
                                    rejected:
                                      cond === "EXPIRED" || cond === "DAMAGED"
                                        ? true
                                        : r.rejected,
                                  }
                                : r
                            )
                          );
                        }}
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                      >
                        <option value="GOOD">GOOD</option>
                        <option value="UNVERIFIED">UNVERIFIED</option>
                        <option value="DAMAGED">DAMAGED</option>
                        <option value="EXPIRED">EXPIRED</option>
                      </select>
                    </div>

                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Expiry (if visible)
                      </label>
                      <input
                        type="date"
                        value={row.expiryDate}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r) =>
                              r.localId === row.localId
                                ? { ...r, expiryDate: e.target.value }
                                : r
                            )
                          )
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-mono-data"
                      />
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-600 bg-slate-50 px-3 py-2 rounded-lg">
                    <strong>Source Observation:</strong> {row.sourceEvidence}
                    {row.missingInformation.length > 0 && (
                      <div className="text-amber-700 mt-1">
                        <strong>Missing / Check:</strong>{" "}
                        {row.missingInformation.join(" · ")}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
                <span className="text-xs text-slate-500">
                  Idempotent batch commit prevents duplicate stock intake.
                </span>
                <Button
                  variant="primary"
                  onClick={handleConfirmBatch}
                  disabled={confirming}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {confirming
                    ? "Committing Batch..."
                    : mode === "LIVE"
                      ? "Confirm & Save to Stock"
                      : "Confirm & Add to Sandbox Stock"}
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
