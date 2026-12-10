"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  GitFork,
  PackageCheck,
  Printer,
  QrCode,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import { useReliefKit } from "@/components/providers/ReliefKitProvider";
import type { ReliefKit } from "@/lib/schemas/domain";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { KitQrCode } from "@/components/packing/KitQrCode";
import { formatBaseQuantity } from "@/lib/utils";

export default function PackingStationPage() {
  const { mode, user, kits, transitionKit, snapshot } = useReliefKit();
  const [busyKitId, setBusyKitId] = useState<string | null>(null);
  const [printKit, setPrintKit] = useState<ReliefKit | null>(null);
  const [showLabelModal, setShowLabelModal] = useState(false);
  const [scannedKitCode, setScannedKitCode] = useState<string | null>(null);
  const [originUrl, setOriginUrl] = useState<string>("https://reliefkit-ai.vercel.app");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const isCoordinator = mode === "DEMO" || user?.role === "coordinator";

  useEffect(() => {
    if (typeof window === "undefined") return;
    setOriginUrl(window.location.origin);
    const params = new URLSearchParams(window.location.search);
    const scanned = params.get("kit");
    if (scanned) {
      setScannedKitCode(scanned.trim().toUpperCase());
    }
  }, []);

  function getKitQrUrl(householdCode: string): string {
    return `${originUrl}/packing?kit=${encodeURIComponent(householdCode)}`;
  }

  async function runAction(
    kitId: string,
    action: "PACK" | "DISTRIBUTE" | "CANCEL" | "TOGGLE_ITEM",
    extra?: { kitItemId?: string; packedChecked?: boolean }
  ) {
    setBusyKitId(kitId);
    setFeedback(null);
    try {
      const res = await transitionKit(kitId, action, extra);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
    } finally {
      setBusyKitId(null);
    }
  }

  function handleOpenLabelModal(kit: ReliefKit) {
    setPrintKit(kit);
    setShowLabelModal(true);
  }

  function handleTriggerPrint() {
    setTimeout(() => window.print(), 80);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 no-print">
        <div>
          <Badge variant="teal">
            <PackageCheck className="w-3.5 h-3.5" />
            Transactional Reservation Lifecycle
          </Badge>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Smart Packing Station
          </h1>
          <p className="text-sm text-slate-600">
            Approval reserves stock · Packing confirms physical assembly ·
            Distribution consumes reservations exactly once · Cancellation
            releases undistributed stock.
          </p>
        </div>

        <Link href="/allocation">
          <Button variant="navy" size="sm">
            <GitFork className="w-4 h-4 text-teal-300" />
            Generate New Kits in Allocation Command
          </Button>
        </Link>
      </div>

      {scannedKitCode && (
        <div className="p-3.5 rounded-xl border bg-teal-50 border-teal-200 text-teal-900 text-xs flex items-center justify-between gap-2 no-print">
          <span className="flex items-center gap-2 font-semibold">
            <QrCode className="w-4 h-4 text-teal-700 shrink-0" />
            QR Label Scanned: Highlighting Household{" "}
            <strong className="font-mono-data">{scannedKitCode}</strong>
          </span>
          <button
            type="button"
            onClick={() => setScannedKitCode(null)}
            className="text-teal-700 hover:text-teal-950 font-semibold cursor-pointer"
          >
            Clear
          </button>
        </div>
      )}

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs no-print ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-rose-50 border-rose-200 text-rose-900"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {kits.length === 0 ? (
        <Card className="p-12 text-center space-y-3 no-print">
          <PackageCheck className="w-10 h-10 text-slate-300 mx-auto" />
          <h2 className="text-base font-bold text-slate-800">
            No Approved Relief Kits Yet
          </h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Go to the Agentic Allocation Command Center, review the validated
            strategy, and click <strong>Approve & Reserve Kits</strong> to
            generate personalized household packing slips here.
          </p>
          <div className="pt-2">
            <Link href="/allocation">
              <Button variant="primary">Open Allocation Command Center</Button>
            </Link>
          </div>
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5 no-print">
          {kits.map((kit) => {
            const busy = busyKitId === kit.id;
            const statusVariant =
              kit.status === "DISTRIBUTED"
                ? "emerald"
                : kit.status === "PACKED"
                  ? "teal"
                  : kit.status === "CANCELLED"
                    ? "red"
                    : "amber";

            const isScannedMatch =
              scannedKitCode !== null &&
              kit.householdCode.toUpperCase() === scannedKitCode;

            return (
              <Card
                key={kit.id}
                className={`p-5 flex flex-col justify-between space-y-4 transition-all ${
                  isScannedMatch
                    ? "ring-2 ring-teal-500 border-teal-400 shadow-md"
                    : ""
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-data text-base font-extrabold px-2.5 py-0.5 rounded bg-[#0B192C] text-white">
                          {kit.householdCode}
                        </span>
                        <Badge variant={statusVariant}>{kit.status}</Badge>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 font-mono-data">
                        Strategy: {kit.strategyId} · {kit.items.length} line(s)
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenLabelModal(kit)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-teal-50 hover:border-teal-300 text-slate-700 text-xs font-semibold cursor-pointer transition-colors"
                      title="View & Print Scannable QR Kit Label"
                    >
                      <QrCode className="w-4 h-4 text-teal-700" />
                      <span>QR Label</span>
                    </button>
                  </div>

                  {/* Interactive Packing Checklist */}
                  <div className="space-y-1.5">
                    {kit.items.map((item) => (
                      <label
                        key={item.id}
                        className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border text-xs cursor-pointer ${
                          item.packedChecked
                            ? "bg-emerald-50/60 border-emerald-200 line-through text-slate-500"
                            : "bg-slate-50/70 border-slate-200 text-slate-800"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            disabled={
                              busy ||
                              kit.status === "DISTRIBUTED" ||
                              kit.status === "CANCELLED"
                            }
                            checked={item.packedChecked}
                            onChange={(e) =>
                              void runAction(kit.id, "TOGGLE_ITEM", {
                                kitItemId: item.id,
                                packedChecked: e.target.checked,
                              })
                            }
                          />
                          <span className="truncate font-medium">
                            {item.productName}
                          </span>
                        </div>
                        <span className="font-mono-data font-bold shrink-0">
                          {formatBaseQuantity(
                            item.quantity,
                            item.packageQuantity,
                            item.baseUnit,
                            item.distributionUnit
                          )}
                        </span>
                      </label>
                    ))}
                  </div>

                  {/* Outstanding Shortage Reminder */}
                  {kit.outstandingItems.length > 0 &&
                    kit.status !== "CANCELLED" && (
                      <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 space-y-1">
                        <div className="font-bold flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Remaining Outstanding Balance (Due on Resupply)
                        </div>
                        {kit.outstandingItems.map((o) => (
                          <div key={o.productId} className="font-mono-data">
                            • {o.productName}:{" "}
                            {formatBaseQuantity(
                              o.shortageQuantity,
                              o.packageQuantity,
                              o.baseUnit,
                              o.distributionUnit
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                </div>

                {/* State Transition Controls */}
                <div className="pt-3 border-t border-slate-200 flex flex-wrap gap-2">
                  {kit.status === "APPROVED" && (
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={busy}
                      onClick={() => void runAction(kit.id, "PACK")}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Mark Packed
                    </Button>
                  )}

                  {(kit.status === "APPROVED" || kit.status === "PACKED") &&
                    isCoordinator && (
                      <>
                        <Button
                          size="sm"
                          variant="navy"
                          disabled={busy}
                          onClick={() => void runAction(kit.id, "DISTRIBUTE")}
                        >
                          <Truck className="w-3.5 h-3.5 text-teal-300" />
                          Confirm Distributed
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => void runAction(kit.id, "CANCEL")}
                          className="text-rose-700 border-rose-200 hover:bg-rose-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Cancel & Release
                        </Button>
                      </>
                    )}

                  {kit.status === "DISTRIBUTED" && (
                    <span className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" />
                      Reservation consumed · Audit recorded
                    </span>
                  )}

                  {kit.status === "CANCELLED" && (
                    <span className="text-xs font-semibold text-rose-700">
                      Cancelled · Reserved stock released back to pool
                    </span>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Interactive Scannable QR & Printable Label Modal */}
      {showLabelModal && printKit && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 no-print"
          onClick={() => setShowLabelModal(false)}
        >
          <div
            className="bg-white rounded-2xl border-2 border-slate-900 max-w-lg w-full p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b-2 border-slate-900 pb-4">
              <div className="space-y-1">
                <div className="text-[11px] uppercase font-bold tracking-wider text-teal-700">
                  ReliefKit AI · Scannable Packing Label
                </div>
                <div className="text-2xl font-extrabold font-mono-data text-slate-900">
                  {printKit.householdCode}
                </div>
                <div className="text-xs font-mono-data text-slate-600">
                  {snapshot.centreName} · {printKit.status}
                </div>
                <div className="text-[11px] text-slate-500">
                  Scan QR at handover to open this kit checklist instantly.
                </div>
              </div>
              <div className="flex flex-col items-center gap-1">
                <KitQrCode
                  value={getKitQrUrl(printKit.householdCode)}
                  size={108}
                  label={`QR code for ${printKit.householdCode}`}
                />
                <span className="text-[10px] font-mono-data text-slate-500">
                  Scan to verify
                </span>
              </div>
            </div>

            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-300 text-slate-500">
                  <th className="text-left py-1.5">Item</th>
                  <th className="text-right py-1.5">Quantity</th>
                  <th className="text-right py-1.5">Check</th>
                </tr>
              </thead>
              <tbody>
                {printKit.items.map((it) => (
                  <tr key={it.id} className="border-b border-slate-100">
                    <td className="py-1.5 font-medium text-slate-800">
                      {it.productName}
                    </td>
                    <td className="py-1.5 text-right font-mono-data font-bold text-slate-900">
                      {formatBaseQuantity(
                        it.quantity,
                        it.packageQuantity,
                        it.baseUnit,
                        it.distributionUnit
                      )}
                    </td>
                    <td className="py-1.5 text-right font-mono-data text-slate-500">
                      {it.packedChecked ? "[✓]" : "[ ]"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="text-[11px] text-slate-500 bg-slate-50 rounded-lg p-2.5 border border-slate-200">
              Anonymous household code only (zero PII). Verify sealed packages
              and expiry dates prior to handover.
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowLabelModal(false)}
              >
                <X className="w-4 h-4" />
                Close
              </Button>
              <Button variant="navy" size="sm" onClick={handleTriggerPrint}>
                <Printer className="w-4 h-4 text-teal-300" />
                Print Bag Label
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Label Sheet (Visible Only During Print) */}
      {printKit && (
        <div className="hidden print-only p-8 border-2 border-slate-900 rounded-xl max-w-lg mx-auto space-y-4">
          <div className="flex items-center justify-between border-b-2 border-slate-900 pb-3">
            <div>
              <div className="text-xs uppercase font-bold">
                ReliefKit AI · Packing Station Label
              </div>
              <div className="text-2xl font-extrabold font-mono-data">
                HOUSEHOLD: {printKit.householdCode}
              </div>
              <div className="text-xs font-mono-data mt-1">
                {snapshot.centreName} · Status: {printKit.status}
              </div>
            </div>
            <KitQrCode
              value={getKitQrUrl(printKit.householdCode)}
              size={96}
              label={`Print QR code for ${printKit.householdCode}`}
            />
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-400">
                <th className="text-left py-1.5">Item</th>
                <th className="text-right py-1.5">Quantity</th>
                <th className="text-right py-1.5">Check</th>
              </tr>
            </thead>
            <tbody>
              {printKit.items.map((it) => (
                <tr key={it.id} className="border-b border-slate-200">
                  <td className="py-1.5">{it.productName}</td>
                  <td className="py-1.5 text-right font-mono-data font-bold">
                    {formatBaseQuantity(
                      it.quantity,
                      it.packageQuantity,
                      it.baseUnit,
                      it.distributionUnit
                    )}
                  </td>
                  <td className="py-1.5 text-right font-mono-data">[ ]</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="text-[11px] text-slate-600 pt-2">
            Anonymous ID only — verify sealed packages and expiry dates prior to
            handover.
          </div>
        </div>
      )}
    </div>
  );
}
