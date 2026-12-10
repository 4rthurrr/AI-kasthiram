"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Inbox,
  Mic,
  Plus,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { useReliefKit } from "@/components/providers/ReliefKitProvider";
import { RECORDED_HOUSEHOLD_SAMPLES } from "@/lib/demo/fixtures";
import {
  PUBLIC_INBOX_STORAGE_KEY,
  type LocalPublicSubmission,
} from "@/lib/demo/public-inbox";
import type { HouseholdExtractionResponse } from "@/lib/schemas/ai";
import type { ConstraintType } from "@/lib/schemas/domain";
import { Badge, Button, Card } from "@/components/ui/primitives";

interface EditableReqLine {
  localId: string;
  productId: string;
  requestedQuantity: number;
  distributionUnit: string;
  compatibilityTag: string | null;
  sourceEvidence: string;
}

interface EditableConstraint {
  localId: string;
  constraintType: ConstraintType;
  label: string;
  excludedRequiresCooking: boolean;
  requiredCompatibilityTags: string[];
  sourceEvidence: string;
  approved: boolean;
}

export default function HouseholdsPage() {
  const { mode, snapshot, addHouseholdRequest, setMode } = useReliefKit();
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [rawText, setRawText] = useState("");
  const [mediaFile, setMediaFile] = useState<{
    name: string;
    mimeType: string;
    base64: string;
  } | null>(null);
  const [recording, setRecording] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);

  const [householdCode, setHouseholdCode] = useState(
    `HH-${String.fromCharCode(65 + snapshot.households.length)}`
  );
  const [householdSize, setHouseholdSize] = useState(4);
  const [approvedPriority, setApprovedPriority] = useState(2);
  const [notes, setNotes] = useState("");
  const [extractionMeta, setExtractionMeta] = useState<{
    mode: "LIVE_GEMINI" | "RECORDED_DEMO";
    modelId: string;
    detectedLanguage: string;
    translatedSummary: string;
    ambiguities: string[];
    clarificationQuestions: string[];
  } | null>(null);
  const [reqLines, setReqLines] = useState<EditableReqLine[]>([]);
  const [constraints, setConstraints] = useState<EditableConstraint[]>([]);
  const [incomingPublic, setIncomingPublic] = useState<LocalPublicSubmission[]>([]);
  const [refreshingInbox, setRefreshingInbox] = useState(false);
  const [activeSubmissionId, setActiveSubmissionId] = useState<string | null>(null);
  const [pendingCustomItems, setPendingCustomItems] = useState<
    Array<{ label: string; quantity: number; unit: string; category?: string }>
  >([]);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  async function loadPublicInbox() {
    setRefreshingInbox(true);
    try {
      if (mode === "LIVE") {
        try {
          const res = await fetch("/api/public-requests", { cache: "no-store" });
          if (res.ok) {
            const data = await res.json();
            setIncomingPublic(data.submissions ?? []);
            return;
          }
        } catch {
          // ignore network errors
        }
      }
      try {
        const raw = window.localStorage.getItem(PUBLIC_INBOX_STORAGE_KEY);
        const list: LocalPublicSubmission[] = raw ? JSON.parse(raw) : [];
        setIncomingPublic(list.filter((item) => item.status === "PENDING"));
      } catch {
        setIncomingPublic([]);
      }
    } finally {
      setRefreshingInbox(false);
    }
  }

  // Load pending flood-victim submissions from public /request portal
  useEffect(() => {
    void loadPublicInbox();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  function loadPublicSubmissionIntoEditor(sub: LocalPublicSubmission) {
    setActiveSubmissionId(sub.id);
    setHouseholdCode(sub.ticket_code);
    setHouseholdSize(sub.household_size);
    setRawText(sub.message_text || "");
    setNotes(
      sub.message_text
        ? `Public mobile request (${sub.language}): ${sub.message_text}`
        : `Public mobile request (${sub.language}) via /request portal`
    );

    const mappedReqs: EditableReqLine[] = [];
    const customOffCatalog: Array<{
      label: string;
      quantity: number;
      unit: string;
      category?: string;
    }> = [];

    for (const [idx, it] of sub.requested_items.entries()) {
      const prod = !it.isCustom
        ? snapshot.products.find(
            (p) => (it.productId && p.id === it.productId) || p.sku === it.sku
          )
        : undefined;
      if (prod) {
        mappedReqs.push({
          localId: `pub-req-${Date.now()}-${idx}`,
          productId: prod.id,
          requestedQuantity: it.quantity,
          distributionUnit: prod.distributionUnit,
          compatibilityTag: prod.compatibilityTag,
          sourceEvidence: `Submitted via public mobile portal (${sub.ticket_code})`,
        });
      } else {
        customOffCatalog.push({
          label: it.label,
          quantity: it.quantity,
          unit: it.unit,
          category: it.category,
        });
      }
    }

    setReqLines(mappedReqs);
    setPendingCustomItems(customOffCatalog);

    if (customOffCatalog.length > 0) {
      const customSummary = customOffCatalog
        .map((c) => `${c.quantity}× ${c.label} (${c.unit})`)
        .join(", ");
      setNotes((prev) =>
        `${prev} | Custom off-catalog requests: ${customSummary}`.slice(0, 600)
      );
    }

    const mappedConstraints: EditableConstraint[] = [];
    if (sub.no_cooking_facilities) {
      mappedConstraints.push({
        localId: `pub-con-cook-${Date.now()}`,
        constraintType: "NO_COOKING_FACILITIES",
        label: "No cooking facilities — exclude uncooked staples",
        excludedRequiresCooking: true,
        requiredCompatibilityTags: [],
        sourceEvidence: `Family selected 'Cannot cook right now' on mobile portal (${sub.ticket_code})`,
        approved: false,
      });
    }
    if (sub.needs_infant_diapers_size) {
      const tag =
        sub.needs_infant_diapers_size === "M" ? "diaper-size-m" : "diaper-size-l";
      mappedConstraints.push({
        localId: `pub-con-diaper-${Date.now()}`,
        constraintType: "PRODUCT_COMPATIBILITY",
        label: `Infant diapers must be Size ${sub.needs_infant_diapers_size} only`,
        excludedRequiresCooking: false,
        requiredCompatibilityTags: [tag],
        sourceEvidence: `Family selected Size ${sub.needs_infant_diapers_size} diapers on mobile portal (${sub.ticket_code})`,
        approved: false,
      });
    }
    setConstraints(mappedConstraints);
    setFeedback({
      type: "info",
      text: `Loaded public mobile request ${sub.ticket_code} into verification queue. Review items & check Approve on constraints before saving.`,
    });
  }

  async function markPublicSubmissionReviewed(
    subId: string,
    status: "APPROVED" | "DISMISSED"
  ) {
    if (mode === "LIVE" && !subId.startsWith("local-")) {
      await fetch("/api/public-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: subId, status }),
      });
    }
    try {
      const raw = window.localStorage.getItem(PUBLIC_INBOX_STORAGE_KEY);
      if (raw) {
        const list: LocalPublicSubmission[] = JSON.parse(raw);
        const updated = list.map((s) => (s.id === subId ? { ...s, status } : s));
        window.localStorage.setItem(PUBLIC_INBOX_STORAGE_KEY, JSON.stringify(updated));
      }
    } catch {
      // ignore
    }
    setIncomingPublic((prev) => prev.filter((s) => s.id !== subId));
  }

  function matchProduct(name: string, category: string, tag: string | null) {
    if (tag) {
      const tagged = snapshot.products.find((p) => p.compatibilityTag === tag);
      if (tagged) return tagged;
    }
    const lower = name.toLowerCase();
    return (
      snapshot.products.find(
        (p) =>
          p.name.toLowerCase().includes(lower) ||
          lower.includes(p.name.toLowerCase().split(" ")[0])
      ) ??
      snapshot.products.find((p) => p.category === category) ??
      snapshot.products[0]
    );
  }

  function applyExtraction(
    ext: HouseholdExtractionResponse,
    meta: { mode: "LIVE_GEMINI" | "RECORDED_DEMO"; modelId: string }
  ) {
    const nextCode = `HH-${String.fromCharCode(65 + snapshot.households.length)}`;
    setHouseholdCode(ext.suggestedHouseholdCode || nextCode);
    setHouseholdSize(ext.explicitlyReportedHouseholdSize ?? 4);
    setNotes(ext.translatedEnglishSummary);
    setExtractionMeta({
      ...meta,
      detectedLanguage: ext.detectedLanguage,
      translatedSummary: ext.translatedEnglishSummary,
      ambiguities: ext.ambiguities,
      clarificationQuestions: ext.clarificationQuestions,
    });
    setReqLines(
      ext.requestedItems.map((it, idx) => {
        const prod = matchProduct(
          it.productName,
          it.normalizedCategory,
          it.compatibilityTag
        );
        return {
          localId: `req-${Date.now()}-${idx}`,
          productId: prod.id,
          requestedQuantity: Math.max(1, it.requestedQuantity),
          distributionUnit: prod.distributionUnit,
          compatibilityTag: it.compatibilityTag ?? prod.compatibilityTag,
          sourceEvidence: it.sourceEvidence,
        };
      })
    );
    setConstraints(
      ext.operationalConstraints.map((c, idx) => ({
        localId: `con-${Date.now()}-${idx}`,
        constraintType: c.constraintType,
        label: c.label,
        excludedRequiresCooking: c.excludedRequiresCooking,
        requiredCompatibilityTags: c.requiredCompatibilityTag
          ? [c.requiredCompatibilityTag]
          : [],
        sourceEvidence: c.sourceEvidence,
        approved: false, // Explicit human approval toggle required!
      }))
    );
  }

  async function handleMediaUpload(file: File | undefined) {
    if (!file) return;
    if (file.size > 2_500_000) {
      setFeedback({
        type: "error",
        text: "File exceeds 2.5 MB limit (Vercel serverless payload safety).",
      });
      return;
    }
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    setMediaFile({
      name: file.name,
      mimeType: file.type || "audio/webm",
      base64: btoa(binary),
    });
  }

  async function toggleAudioRecording() {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const file = new File([blob], "voice-request.webm", {
          type: "audio/webm",
        });
        await handleMediaUpload(file);
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setFeedback({
        type: "error",
        text: "Microphone permission unavailable in this browser. You can upload an audio file or paste multilingual text instead.",
      });
    }
  }

  function loadRecordedSample(key: keyof typeof RECORDED_HOUSEHOLD_SAMPLES) {
    const sample = RECORDED_HOUSEHOLD_SAMPLES[key];
    setRawText(sample.input);
    applyExtraction(sample.extraction, {
      mode: "RECORDED_DEMO",
      modelId: "sandbox-sample (Offline)",
    });
    setFeedback({
      type: "info",
      text: `Loaded recorded ${sample.label} example. Explicitly review & approve constraints before saving.`,
    });
  }

  async function handleExtract() {
    setFeedback(null);
    setExtracting(true);
    try {
      if (mode === "LIVE") {
        const res = await fetch("/api/ai/households", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: rawText || undefined,
            mediaBase64: mediaFile?.base64,
            mediaMimeType: mediaFile?.mimeType,
            suggestedCode: householdCode,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setFeedback({
            type: "error",
            text: `${data.error ?? "Live extraction failed."} Switch to Sandbox or load a multilingual sample.`,
          });
          return;
        }
        applyExtraction(data.extraction, {
          mode: "LIVE_GEMINI",
          modelId: data.modelId,
        });
        setFeedback({
          type: "success",
          text: `Live Gemini (${data.modelId}) extracted ${data.extraction.requestedItems.length} item(s) in ${data.durationMs} ms. Review and explicitly approve constraints.`,
        });
        return;
      }

      // Sandbox Mode: STILL run live quota-protected Gemini on real typed text or voice recordings!
      if (rawText.trim() || (mediaFile && mediaFile.mimeType.startsWith("audio/"))) {
        try {
          const res = await fetch("/api/public-ai-extract", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: rawText.trim() || undefined,
              audioBase64: mediaFile?.mimeType.startsWith("audio/") ? mediaFile.base64 : undefined,
              audioMimeType: mediaFile?.mimeType.startsWith("audio/") ? mediaFile.mimeType : undefined,
              languageHint: /[\u0D80-\u0DFF]/.test(rawText)
                ? "si"
                : /[\u0B80-\u0BFF]/.test(rawText)
                  ? "ta"
                  : "en",
            }),
          });
          if (res.ok) {
            const data = await res.json();
            applyExtraction(data.extraction, {
              mode: data.mode === "LIVE_GEMINI" ? "LIVE_GEMINI" : "RECORDED_DEMO",
              modelId: data.modelId,
            });
            setFeedback({
              type: data.mode === "LIVE_GEMINI" ? "success" : "info",
              text:
                data.mode === "LIVE_GEMINI"
                  ? `Live Gemini (${data.modelId}) extracted ${data.extraction.requestedItems.length} item(s) in ${data.durationMs} ms. Review and approve constraints below.`
                  : `Parsed ${data.extraction.requestedItems.length} item(s) with offline fallback parser. Review and approve constraints below.`,
            });
            return;
          }
        } catch {
          // Fall through cleanly to local sample match
        }
      }

      // Offline fallback sample match
      if (rawText.includes("අපේ") || rawText.includes("හාල්") || rawText.includes("වතුර")) {
        loadRecordedSample("SINHALA");
      } else if (rawText.includes("அரிசி") || rawText.includes("குடிநீர்")) {
        loadRecordedSample("TAMIL");
      } else {
        loadRecordedSample("CODEMIX");
      }
    } finally {
      setExtracting(false);
    }
  }

  async function handleSaveHousehold() {
    if (reqLines.length === 0) {
      setFeedback({
        type: "error",
        text: "Add at least one confirmed product request line.",
      });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const res = await addHouseholdRequest({
        householdCode,
        reportedHouseholdSize: householdSize,
        approvedPriority,
        notes,
        requests: reqLines.map((r) => ({
          productId: r.productId,
          requestedQuantity: r.requestedQuantity,
          distributionUnit: r.distributionUnit,
          compatibilityTag: r.compatibilityTag,
          sourceEvidence: r.sourceEvidence,
        })),
        constraints: constraints.map((c) => ({
          constraintType: c.constraintType,
          label: c.label,
          excludedRequiresCooking: c.excludedRequiresCooking,
          requiredCompatibilityTags: c.requiredCompatibilityTags,
          sourceEvidence: c.sourceEvidence,
          approved: c.approved,
        })),
      });
      setFeedback({
        type: res.ok ? "success" : "error",
        text: res.message,
      });
      if (res.ok) {
        if (activeSubmissionId) {
          await markPublicSubmissionReviewed(activeSubmissionId, "APPROVED");
          setActiveSubmissionId(null);
        }
        setReqLines([]);
        setConstraints([]);
        setPendingCustomItems([]);
        setRawText("");
        setMediaFile(null);
        setHouseholdCode(`HH-${String.fromCharCode(66 + snapshot.households.length)}`);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Family Requests
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Review incoming mobile aid tickets or extract needs from Sinhala, Tamil, and English messages. Anonymous codes only.
        </p>
      </div>

      {/* Incoming Public Mobile Victim Requests Inbox */}
      <Card className="p-4 border-teal-300 bg-teal-50/40 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Inbox className="w-4 h-4 text-teal-700" />
            <h2 className="font-bold text-slate-900 text-sm">
              Incoming Flood-Victim Mobile Requests ({incomingPublic.length} Pending Review)
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void loadPublicInbox()}
              disabled={refreshingInbox}
            >
              {refreshingInbox ? "Refreshing..." : "Refresh Inbox"}
            </Button>
            <Link
              href="/request"
              className="text-xs font-semibold text-teal-700 hover:underline"
            >
              Family Portal (/request) →
            </Link>
          </div>
        </div>

        {incomingPublic.length === 0 ? (
          <p className="text-xs text-slate-600">
            No pending mobile submissions right now. Affected families can submit
            anonymous supply requests in Sinhala, Tamil, or English at{" "}
            <Link href="/request" className="font-semibold text-teal-700 underline">
              /request
            </Link>{" "}
            without logging in — they appear here for volunteer verification
            before entering allocation.
          </p>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
            {incomingPublic.map((sub) => (
              <div
                key={sub.id}
                className="p-3.5 rounded-xl bg-white border border-teal-200 space-y-2 text-xs shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono-data font-extrabold text-sm text-[#0B192C]">
                    {sub.ticket_code}
                  </span>
                  <Badge variant="amber">
                    Size {sub.household_size} · {sub.language.toUpperCase()}
                  </Badge>
                </div>
                <div className="text-slate-700 space-y-0.5">
                  {sub.requested_items.map((it, idx) => (
                    <div key={idx} className="font-mono-data flex items-center gap-1.5 flex-wrap">
                      <span>
                        • {it.label.split(" (")[0]}: {it.quantity} {it.unit}
                      </span>
                      {(it.isCustom || !it.productId) && (
                        <span className="text-[10px] font-sans font-bold px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-200">
                          Custom
                        </span>
                      )}
                    </div>
                  ))}
                  {sub.message_text && (
                    <p className="text-slate-600 italic pt-1">
                      &ldquo;{sub.message_text}&rdquo;
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-1">
                  {sub.no_cooking_facilities && (
                    <Badge variant="amber" className="text-[10px]">
                      Cannot Cook
                    </Badge>
                  )}
                  {sub.needs_infant_diapers_size && (
                    <Badge variant="teal" className="text-[10px]">
                      Diapers Size {sub.needs_infant_diapers_size}
                    </Badge>
                  )}
                </div>
                <div className="pt-2 border-t border-slate-100 flex gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    className="flex-1"
                    onClick={() => loadPublicSubmissionIntoEditor(sub)}
                  >
                    Review & Verify
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void markPublicSubmissionReviewed(sub.id, "DISMISSED")}
                  >
                    Dismiss
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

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
        {/* Left: Input */}
        <Card className="lg:col-span-5 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-slate-900 text-sm">
              1. Multilingual Text, Audio, or Handwritten Note
            </h2>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              Object.keys(RECORDED_HOUSEHOLD_SAMPLES) as Array<
                keyof typeof RECORDED_HOUSEHOLD_SAMPLES
              >
            ).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => loadRecordedSample(key)}
                className="text-[11px] font-semibold px-2.5 py-1 rounded-md bg-slate-100 hover:bg-teal-50 hover:text-teal-800 border border-slate-200 cursor-pointer"
              >
                Sample: {key}
              </button>
            ))}
          </div>

          <textarea
            rows={5}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Paste Sinhala (සිංහල), Tamil (தமிழ்), English, or Singlish household request here — never include real beneficiary names or NIC numbers..."
            className="w-full p-3 rounded-xl border border-slate-300 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-teal-500"
          />

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={mediaInputRef}
              type="file"
              accept="audio/*,image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => void handleMediaUpload(e.target.files?.[0])}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => mediaInputRef.current?.click()}
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Audio / Photo Note
            </Button>
            <Button
              type="button"
              size="sm"
              variant={recording ? "danger" : "outline"}
              onClick={() => void toggleAudioRecording()}
            >
              {recording ? (
                <>
                  <Square className="w-3.5 h-3.5" />
                  Stop Recording
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5" />
                  Record Voice
                </>
              )}
            </Button>
          </div>

          {mediaFile && (
            <div className="p-2.5 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-900 flex items-center justify-between">
              <span className="truncate font-medium">
                Attached: {mediaFile.name} ({mediaFile.mimeType})
              </span>
              <button
                onClick={() => setMediaFile(null)}
                className="text-rose-600 hover:underline font-semibold ml-2 cursor-pointer"
              >
                Remove
              </button>
            </div>
          )}

          <Button
            variant="navy"
            className="w-full"
            onClick={handleExtract}
            disabled={extracting || (!rawText.trim() && !mediaFile)}
          >
            <Sparkles className="w-4 h-4 text-teal-300" />
            {extracting
              ? "Extracting Multilingual Needs..."
              : "Extract with Gemini AI"}
          </Button>

          {extractionMeta && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900">
                  Multilingual Agent Evidence Trace ({extractionMeta.detectedLanguage})
                </span>
                <Badge
                  variant={
                    extractionMeta.mode === "LIVE_GEMINI" ? "emerald" : "amber"
                  }
                >
                  {extractionMeta.mode === "LIVE_GEMINI"
                    ? "LIVE GEMINI"
                    : "RECORDED SAMPLE"}
                </Badge>
              </div>
              <p className="text-slate-700 leading-relaxed">
                <strong>English Translation:</strong>{" "}
                {extractionMeta.translatedSummary}
              </p>
              {(reqLines.length > 0 || constraints.length > 0) && (
                <div className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-teal-700">
                    Source Phrase → Extracted Actionable Rule
                  </div>
                  {constraints.map((c) => (
                    <div key={c.localId} className="text-[11px] text-amber-900">
                      <span className="italic">&ldquo;{c.sourceEvidence}&rdquo;</span>{" "}
                      <span className="font-bold text-teal-700">→</span>{" "}
                      <strong>{c.label}</strong>
                    </div>
                  ))}
                  {reqLines.slice(0, 3).map((r) => (
                    <div key={r.localId} className="text-[11px] text-slate-700">
                      <span className="italic">&ldquo;{r.sourceEvidence}&rdquo;</span>{" "}
                      <span className="font-bold text-teal-700">→</span>{" "}
                      <span className="font-mono-data font-semibold">
                        {r.requestedQuantity} × {r.distributionUnit}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {extractionMeta.clarificationQuestions.length > 0 && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
                  <div className="font-bold text-[11px] flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" />
                    AI Clarification Questions for Volunteer
                  </div>
                  {extractionMeta.clarificationQuestions.map((q, i) => (
                    <div key={i}>• {q}</div>
                  ))}
                </div>
              )}
            </div>
          )}
        </Card>

        {/* Right: Editable Verification & Explicit Constraint Approval */}
        <Card className="lg:col-span-7 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold text-slate-900 text-sm">
                2. Verify Anonymous Household & Approve Constraints
              </h2>
              <p className="text-xs text-slate-500">
                Gemini never assigns priority autonomously — coordinator
                controls priority tier (1=elevated, 3=secondary).
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const p = snapshot.products[0];
                if (!p) return;
                setReqLines((prev) => [
                  ...prev,
                  {
                    localId: `manual-req-${Date.now()}`,
                    productId: p.id,
                    requestedQuantity: 1,
                    distributionUnit: p.distributionUnit,
                    compatibilityTag: p.compatibilityTag,
                    sourceEvidence: "Manual volunteer entry",
                  },
                ]);
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              Add Line
            </Button>
          </div>

          {pendingCustomItems.length > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs space-y-1.5">
              <div className="font-bold text-amber-950">
                Custom / Off-Catalog Items Requested (Not in Standard 5-Item Stock)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {pendingCustomItems.map((ci, i) => (
                  <span
                    key={i}
                    className="font-mono-data font-semibold px-2 py-0.5 rounded-md bg-white border border-amber-300 text-amber-900"
                  >
                    {ci.quantity}× {ci.label} ({ci.unit})
                  </span>
                ))}
              </div>
              <p className="text-[11px] text-amber-800">
                Preserved automatically in the household&apos;s verified notes so
                volunteers can source them or include them in donor appeals (not
                misclassified as standard stock).
              </p>
            </div>
          )}

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Anonymous Code (No PII)
              </label>
              <input
                type="text"
                value={householdCode}
                onChange={(e) => setHouseholdCode(e.target.value.toUpperCase())}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-mono-data font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Reported Household Size
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={householdSize}
                onChange={(e) =>
                  setHouseholdSize(Math.max(1, parseInt(e.target.value || "1", 10)))
                }
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-mono-data"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Coordinator Priority (1–3)
              </label>
              <select
                value={approvedPriority}
                onChange={(e) => setApprovedPriority(Number(e.target.value))}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value={1}>Priority 1 (Elevated — Coordinator)</option>
                <option value={2}>Priority 2 (Standard Equal Tier)</option>
                <option value={3}>Priority 3 (Secondary)</option>
              </select>
            </div>
          </div>

          {/* Requested Product Lines */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Requested Products
            </div>
            {reqLines.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                Extract a multilingual request or add product lines manually.
              </div>
            ) : (
              reqLines.map((line) => (
                <div
                  key={line.localId}
                  className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 grid sm:grid-cols-12 gap-2 items-center"
                >
                  <div className="sm:col-span-6">
                    <select
                      value={line.productId}
                      onChange={(e) => {
                        const prod = snapshot.products.find(
                          (p) => p.id === e.target.value
                        );
                        setReqLines((prev) =>
                          prev.map((r) =>
                            r.localId === line.localId && prod
                              ? {
                                  ...r,
                                  productId: prod.id,
                                  distributionUnit: prod.distributionUnit,
                                  compatibilityTag: prod.compatibilityTag,
                                }
                              : r
                          )
                        );
                      }}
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
                    <input
                      type="number"
                      min={1}
                      value={line.requestedQuantity}
                      onChange={(e) =>
                        setReqLines((prev) =>
                          prev.map((r) =>
                            r.localId === line.localId
                              ? {
                                  ...r,
                                  requestedQuantity: Math.max(
                                    1,
                                    parseInt(e.target.value || "1", 10)
                                  ),
                                }
                              : r
                          )
                        )
                      }
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-mono-data bg-white"
                    />
                  </div>
                  <div className="sm:col-span-3 text-[11px] text-slate-600 truncate">
                    {line.distributionUnit}
                  </div>
                  <div className="sm:col-span-1 text-right">
                    <button
                      onClick={() =>
                        setReqLines((prev) =>
                          prev.filter((r) => r.localId !== line.localId)
                        )
                      }
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="sm:col-span-12 text-[11px] text-slate-500">
                    Evidence: {line.sourceEvidence}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Explicit Operational Constraints */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Operational Constraints (Explicit Human Approval)
              </span>
              <button
                type="button"
                onClick={() =>
                  setConstraints((prev) => [
                    ...prev,
                    {
                      localId: `con-manual-${Date.now()}`,
                      constraintType: "NO_COOKING_FACILITIES",
                      label: "No cooking facilities — exclude uncooked staples",
                      excludedRequiresCooking: true,
                      requiredCompatibilityTags: [],
                      sourceEvidence: "Manually verified by volunteer",
                      approved: true,
                    },
                  ])
                }
                className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
              >
                + Add No-Cooking Constraint
              </button>
            </div>

            {constraints.map((con) => (
              <div
                key={con.localId}
                className={`p-3 rounded-lg border text-xs flex items-start justify-between gap-3 ${
                  con.approved
                    ? "bg-emerald-50/70 border-emerald-200"
                    : "bg-amber-50/70 border-amber-200"
                }`}
              >
                <div className="space-y-1">
                  <div className="font-bold text-slate-900">{con.label}</div>
                  <div className="text-[11px] text-slate-600">
                    Evidence: {con.sourceEvidence}
                  </div>
                </div>
                <label className="inline-flex items-center gap-1.5 font-bold text-slate-800 shrink-0 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={con.approved}
                    onChange={(e) =>
                      setConstraints((prev) =>
                        prev.map((c) =>
                          c.localId === con.localId
                            ? { ...c, approved: e.target.checked }
                            : c
                        )
                      )
                    }
                  />
                  Approve
                </label>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
            <span className="text-xs text-slate-500 inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
              Only human-confirmed requirements enter allocation.
            </span>
            <Button
              variant="primary"
              onClick={handleSaveHousehold}
              disabled={saving || reqLines.length === 0}
            >
              <CheckCircle2 className="w-4 h-4" />
              {saving
                ? "Saving..."
                : mode === "LIVE"
                  ? "Confirm & Save Household"
                  : "Confirm & Save to Sandbox"}
            </Button>
          </div>
        </Card>
      </div>

      {/* Existing Confirmed Households List */}
      <Card className="p-5 space-y-3">
        <h2 className="font-bold text-slate-900 text-sm">
          Confirmed Centre Households ({snapshot.households.length})
        </h2>
        <div className="grid md:grid-cols-3 gap-4">
          {snapshot.households.map((hh) => (
            <div
              key={hh.id}
              className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono-data font-bold text-slate-900">
                  {hh.householdCode} (Size {hh.reportedHouseholdSize})
                </span>
                <Badge variant="neutral">Priority {hh.approvedPriority}</Badge>
              </div>
              <ul className="space-y-1 text-slate-700">
                {hh.requests.map((r) => {
                  const p = snapshot.products.find((pr) => pr.id === r.productId);
                  return (
                    <li key={r.id} className="flex justify-between font-mono-data">
                      <span className="font-sans truncate pr-2">
                        {p?.name.split(" (")[0] ?? "Item"}
                      </span>
                      <span className="shrink-0">
                        {r.requestedQuantity} × {r.distributionUnit}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {hh.constraints.filter((c) => c.approved).length > 0 && (
                <div className="pt-1.5 border-t border-slate-200 flex flex-wrap gap-1">
                  {hh.constraints
                    .filter((c) => c.approved)
                    .map((c) => (
                      <Badge key={c.id} variant="amber" className="text-[10px]">
                        {c.label}
                      </Badge>
                    ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
