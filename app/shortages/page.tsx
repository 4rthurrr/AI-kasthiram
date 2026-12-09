"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Droplets,
  Megaphone,
  Sparkles,
} from "lucide-react";
import { useReliefKit } from "@/components/providers/ReliefKitProvider";
import { calculateShortageReport } from "@/lib/allocation/engine";
import { buildRecordedAppealFromShortages } from "@/lib/demo/fixtures";
import type { MultilingualAppealResponse } from "@/lib/schemas/ai";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { formatBaseQuantity } from "@/lib/utils";

export default function ShortagesPage() {
  const { mode, snapshot, confirmDonationBatch, setMode } = useReliefKit();
  const shortages = useMemo(() => calculateShortageReport(snapshot), [snapshot]);
  const activeShortages = shortages.filter((s) => s.netShortage > 0);

  const [generating, setGenerating] = useState(false);
  const [appeal, setAppeal] = useState<MultilingualAppealResponse | null>(null);
  const [copiedLang, setCopiedLang] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  async function handleGenerateAppeals() {
    setGenerating(true);
    setFeedback(null);
    try {
      if (mode === "LIVE") {
        const res = await fetch("/api/ai/appeals", { method: "POST" });
        const data = await res.json();
        if (!res.ok) {
          setFeedback({
            type: "error",
            text: `${data.error ?? "Live Gemini appeal generation failed."} Switch to Public Demo Mode to preview verified multilingual drafts.`,
          });
          return;
        }
        setAppeal(data.appeal);
        setFeedback({
          type: "success",
          text: `Generated verified English, Sinhala, and Tamil appeals via Live Gemini (${data.appeal.modelId}). Review before sharing externally.`,
        });
        return;
      }

      const demoAppeal = buildRecordedAppealFromShortages(
        shortages,
        snapshot.centreName
      );
      setAppeal(demoAppeal);
      setFeedback({
        type: "info",
        text: "Generated verified English, Sinhala, and Tamil donor appeal drafts from live sandbox shortage counts (0 Gemini quota used).",
      });
    } finally {
      setGenerating(false);
    }
  }

  async function handleSimulateResupply() {
    const waterProd = snapshot.products.find(
      (p) => p.sku === "WATER-500ML" || p.category === "DRINKING_WATER"
    );
    if (!waterProd) return;
    const res = await confirmDonationBatch({
      submissionId: `RESUPPLY-WATER-${Date.now()}`,
      sourceType: "MANUAL",
      notes: "Resupply demonstration: +8 sealed 500 ml water bottles (+4 L)",
      items: [
        {
          productId: waterProd.id,
          detectedQuantity: 8,
          confirmedQuantity: 8,
          conditionStatus: "GOOD",
          sourceEvidence: "Resupply drop-off: 8 × 500 ml sealed water bottles",
          rejected: false,
        },
      ],
    });
    setFeedback({
      type: res.ok ? "success" : "error",
      text: res.ok
        ? "Confirmed +8 × 500 ml water bottles (+4 L). Shortage ledger recalculated immediately!"
        : res.message,
    });
    setAppeal(null);
  }

  function handleCopy(lang: string, text: string) {
    void navigator.clipboard.writeText(text);
    setCopiedLang(lang);
    setTimeout(() => setCopiedLang(null), 1800);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <Badge variant="teal">
            <Megaphone className="w-3.5 h-3.5" />
            Module D · Adaptive Shortage Intelligence
          </Badge>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Shortage Intelligence & Multilingual Donor Appeals
          </h1>
          <p className="text-sm text-slate-600">
            Unmet household demand grouped strictly by product and discrete
            unit. Appeals never auto-publish and always cite verified figures.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={handleSimulateResupply}>
            <Droplets className="w-4 h-4 text-teal-600" />
            Simulate +8 Water Bottles (+4 L)
          </Button>
          <Button
            variant="navy"
            size="sm"
            onClick={handleGenerateAppeals}
            disabled={generating}
          >
            <Sparkles className="w-4 h-4 text-teal-300" />
            {generating
              ? "Drafting Multilingual Appeals..."
              : mode === "LIVE"
                ? "Generate Live Gemini Appeals"
                : "Generate Multilingual Appeals (Demo)"}
          </Button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : feedback.type === "error"
                ? "bg-rose-50 border-rose-200 text-rose-900"
                : "bg-teal-50 border-teal-200 text-teal-900"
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

      {/* Shortage Ledger Table */}
      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-slate-900 text-sm">
              Product-Level Shortage & Coverage Matrix (Inventory v
              {snapshot.inventoryVersion})
            </h2>
            <p className="text-xs text-slate-500">
              {activeShortages.length === 0
                ? "Zero unmet product shortages — all confirmed household demand covered."
                : `${activeShortages.length} product(s) currently require donor resupply.`}
            </p>
          </div>
          <Badge variant={activeShortages.length > 0 ? "amber" : "emerald"}>
            {activeShortages.length > 0
              ? `${activeShortages.length} Active Shortage(s)`
              : "Fully Covered"}
          </Badge>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
              <tr>
                <th className="text-left px-5 py-3">Product & Unit</th>
                <th className="text-right px-3 py-3">Requested</th>
                <th className="text-right px-3 py-3">Fulfilled</th>
                <th className="text-right px-3 py-3">Reserved</th>
                <th className="text-right px-3 py-3">Available Stock</th>
                <th className="text-right px-5 py-3">Net Shortage / Surplus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shortages.map((s) => (
                <tr key={s.productId} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3">
                    <div className="font-bold text-slate-900">{s.productName}</div>
                    <div className="text-slate-500">
                      Unit: {s.distributionUnit}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right font-mono-data">
                    {s.requestedTotal}
                  </td>
                  <td className="px-3 py-3 text-right font-mono-data text-emerald-700">
                    {s.alreadyFulfilledTotal}
                  </td>
                  <td className="px-3 py-3 text-right font-mono-data text-teal-700">
                    {s.committedReservedTotal}
                  </td>
                  <td className="px-3 py-3 text-right font-mono-data font-bold">
                    {s.availableStock}
                  </td>
                  <td className="px-5 py-3 text-right">
                    {s.netShortage > 0 ? (
                      <Badge variant="amber" className="font-mono-data">
                        <AlertTriangle className="w-3 h-3" />
                        NEED{" "}
                        {formatBaseQuantity(
                          s.netShortage,
                          s.packageQuantity,
                          s.baseUnit,
                          s.distributionUnit
                        )}
                      </Badge>
                    ) : (
                      <Badge variant="emerald" className="font-mono-data">
                        <CheckCircle2 className="w-3 h-3" />
                        +{s.remainingSurplus} surplus
                      </Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Multilingual Donor Appeals */}
      {appeal && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-slate-900 text-base">
              Verified Donor Appeal Drafts (Review & Copy — Never Auto-Published)
            </h2>
            <Badge
              variant={appeal.mode === "LIVE_GEMINI" ? "emerald" : "amber"}
            >
              {appeal.modelId}
            </Badge>
          </div>

          <div className="grid lg:grid-cols-3 gap-4">
            {[
              { key: "English", title: "English", body: appeal.english },
              { key: "Sinhala", title: "සිංහල (Sinhala)", body: appeal.sinhala },
              { key: "Tamil", title: "தமிழ் (Tamil)", body: appeal.tamil },
            ].map((lang) => (
              <Card key={lang.key} className="p-5 flex flex-col justify-between space-y-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-slate-900 text-sm">
                      {lang.title}
                    </h3>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleCopy(lang.key, lang.body)}
                    >
                      {copiedLang === lang.key ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </>
                      )}
                    </Button>
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-xs text-slate-700 leading-relaxed bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                    {lang.body}
                  </pre>
                </div>
                <div className="text-[11px] text-slate-500">
                  {appeal.safetyDisclaimer}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
