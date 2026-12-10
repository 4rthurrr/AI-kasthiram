"use client";

import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileImage,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { useReliefKit } from "@/components/providers/ReliefKitProvider";
import { RECORDED_DONATION_FIXTURE } from "@/lib/demo/fixtures";
import type { DonationDetectedItem } from "@/lib/schemas/ai";
import type { ConditionStatus } from "@/lib/schemas/domain";
import { Badge, Button, Card } from "@/components/ui/primitives";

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
  boundingBox?: DonationDetectedItem["boundingBox"];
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
  const [submissionId, setSubmissionId] = useState<string>("DON-BATCH-001");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  function matchProductId(name: string, category: string, tag: string | null): string {
    const lower = name.toLowerCase();
    const byTag = tag
      ? snapshot.products.find((p) => p.compatibilityTag === tag)
      : undefined;
    if (byTag) return byTag.id;

    const byName = snapshot.products.find(
      (p) =>
        p.name.toLowerCase().includes(lower) ||
        lower.includes(p.name.toLowerCase().split(" ")[0])
    );
    if (byName) return byName.id;

    const byCat = snapshot.products.find((p) => p.category === category);
    return byCat?.id ?? snapshot.products[0]?.id ?? "";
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
    setRows(
      items.map((item, idx) => ({
        localId: `row-${Date.now()}-${idx}`,
        productId: matchProductId(
          item.productName,
          item.normalizedCategory,
          item.compatibilityTag
        ),
        detectedName: item.productName,
        detectedQuantity: item.visibleQuantity,
        confirmedQuantity: item.visibleQuantity,
        conditionStatus: item.observableCondition,
        expiryDate: item.visibleExpiry ?? "",
        sourceEvidence: item.sourceObservation,
        uncertainty: item.uncertainty,
        missingInformation: item.missingInformation,
        rejected:
          item.observableCondition === "EXPIRED" ||
          item.observableCondition === "DAMAGED",
        boundingBox: item.boundingBox,
      }))
    );
  }

  async function handleFileSelect(file: File | undefined) {
    if (!file) return;
    setFeedback(null);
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
    setAiMeta(null);
    try {
      const rasterized = await rasterizeImageUrlToJpegBase64(
        "/sample-donation-table.svg"
      );
      setPreviewUrl(rasterized.dataUrl);
      setImageBase64(rasterized.base64);
      setImageMime(rasterized.mimeType);
      setVolunteerNote(
        "Sample Kelaniya table drop-off: 8 sealed 500 ml water bottles + 4 cream cracker packets"
      );
      setFeedback({
        type: "info",
        text:
          mode === "LIVE"
            ? "Loaded sample flood donation photo as compressed JPEG. Click 'Extract Items with Live Gemini Vision' below to test real multimodal vision!"
            : "Loaded sample flood donation photo. Click below to run the recorded vision extraction fixture.",
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Could not rasterize the sample table image in this browser.",
      });
    }
  }

  async function handleAnalyzePhoto() {
    setFeedback(null);
    setAnalyzing(true);
    try {
      if (mode === "LIVE") {
        if (!imageBase64) {
          setFeedback({
            type: "error",
            text: "Upload or capture a physical donation photograph first.",
          });
          return;
        }
        const res = await fetch("/api/ai/donations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            base64Data: imageBase64,
            mimeType: imageMime,
            volunteerNote,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setFeedback({
            type: "error",
            text: `${data.error ?? "Live Gemini vision failed."} You can switch to Public Demo Mode to inspect the recorded extraction fixture.`,
          });
          return;
        }
        populateRowsFromExtraction(data.extraction.items, {
          mode: "LIVE_GEMINI",
          modelId: data.modelId,
          sceneSummary: data.extraction.sceneSummary,
          warnings: data.extraction.warnings,
        });
        setFeedback({
          type: "success",
          text: `Live Gemini Vision (${data.modelId}) extracted ${data.extraction.items.length} item(s) in ${data.durationMs} ms. Review and confirm before committing to stock.`,
        });
        return;
      }

      // Public Demo Mode: show synthetic physical table photo + clearly labeled recorded vision bounding boxes
      if (!previewUrl) {
        setPreviewUrl("/sample-donation-table.svg");
      }
      populateRowsFromExtraction(RECORDED_DONATION_FIXTURE.items, {
        mode: "RECORDED_DEMO",
        modelId: "recorded-vision-fixture (Public Demo Mode)",
        sceneSummary: RECORDED_DONATION_FIXTURE.sceneSummary,
        warnings: RECORDED_DONATION_FIXTURE.warnings,
      });
      setFeedback({
        type: "info",
        text: "Loaded sample packing-table photo with RECORDED DEMO bounding boxes (8 water bottles + 4 biscuit packets). Inspect how AI flags the occluded expiry date before you confirm.",
      });
    } finally {
      setAnalyzing(false);
    }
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
      }
    } finally {
      setConfirming(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <Badge variant="teal">
            <Camera className="w-3.5 h-3.5" />
            Module A · Multimodal Donation Perception
          </Badge>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            AI Donation Intake Studio
          </h1>
          <p className="text-sm text-slate-600">
            Photograph mixed physical donations → Gemini extracts visible items,
            counts & uncertainties → volunteers verify before stock enters the
            ledger.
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
              Switch to Public Demo Mode
            </Button>
          )}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Upload & Preview */}
        <Card className="lg:col-span-5 p-5 space-y-4">
          <h2 className="font-bold text-slate-900 text-sm">
            1. Physical Table Photograph / Camera Capture
          </h2>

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
              <div className="relative inline-block w-full">
                <img
                  src={previewUrl}
                  alt="Uploaded physical donation preview"
                  className="w-full max-h-72 object-contain rounded-lg border border-slate-200 bg-white"
                />
                {/* Genuine model bounding-box overlay when provided */}
                {rows.map((r) =>
                  r.boundingBox ? (
                    <div
                      key={r.localId}
                      style={{
                        top: `${r.boundingBox.ymin / 10}%`,
                        left: `${r.boundingBox.xmin / 10}%`,
                        height: `${(r.boundingBox.ymax - r.boundingBox.ymin) / 10}%`,
                        width: `${(r.boundingBox.xmax - r.boundingBox.xmin) / 10}%`,
                      }}
                      className="absolute border-2 border-teal-400 bg-teal-500/10 rounded pointer-events-none"
                    >
                      <span className="bg-[#0B192C]/90 text-teal-300 text-[10px] font-mono-data px-1.5 py-0.5 rounded-br">
                        {r.detectedQuantity}× {r.detectedName.split(" ")[0]}
                      </span>
                    </div>
                  ) : null
                )}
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
                  Automatically compressed to JPEG (&lt; 1.2 MB) for Vercel Hobby
                  payload safety. Raw photos are not permanently stored.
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
              1-Click: Load Sample Flood Table Photo
            </button>
            <span className="text-[11px] text-slate-500">
              No photo handy? Try the sample table.
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Optional Volunteer Context Note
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
            <Sparkles className="w-4 h-4 text-teal-300" />
            {analyzing
              ? "Analyzing with Gemini Vision..."
              : mode === "LIVE"
                ? "Extract Items with Live Gemini Vision"
                : "Run Recorded Vision Extraction Fixture (Demo)"}
          </Button>

          {aiMeta && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900">
                  Vision Agent Reasoning Check
                </span>
                <Badge
                  variant={aiMeta.mode === "LIVE_GEMINI" ? "emerald" : "amber"}
                >
                  {aiMeta.mode === "LIVE_GEMINI"
                    ? `LIVE (${aiMeta.modelId})`
                    : "RECORDED FIXTURE"}
                </Badge>
              </div>
              <p className="text-slate-700 leading-relaxed">
                <strong>Observed:</strong> {aiMeta.sceneSummary}
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900">
                  <div className="font-bold">Confirmed Visually</div>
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
                2. Human Verification Queue (Mandatory Gate)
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
                Upload a photo and run AI extraction, or click &quot;Add Manual
                Item Line&quot; above.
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
                      ? "Confirm & Persist to Supabase"
                      : "Confirm into Demo Sandbox"}
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
