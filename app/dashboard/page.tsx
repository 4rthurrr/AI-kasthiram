"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Box,
  CheckCircle2,
  ClipboardList,
  Database,
  GitFork,
  PackageCheck,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import { useReliefKit } from "@/components/providers/ReliefKitProvider";
import {
  calculateShortageReport,
  simulateAllocation,
} from "@/lib/allocation/engine";
import { Badge, Button, Card, ProgressBar } from "@/components/ui/primitives";
import { formatBaseQuantity, formatPercent } from "@/lib/utils";

export default function DashboardPage() {
  const { mode, health, snapshot, kits, auditEvents, donationsCount } =
    useReliefKit();

  const shortages = useMemo(() => calculateShortageReport(snapshot), [snapshot]);
  const balancedSim = useMemo(
    () => simulateAllocation(snapshot, "BALANCED_PROPORTIONAL"),
    [snapshot]
  );

  const activeShortages = shortages.filter((s) => s.netShortage > 0);
  const approvedKits = kits.filter((k) => k.status === "APPROVED").length;
  const packedKits = kits.filter((k) => k.status === "PACKED").length;
  const distributedKits = kits.filter((k) => k.status === "DISTRIBUTED").length;
  const pendingVerificationCount = snapshot.households.reduce(
    (sum, h) =>
      sum +
      h.requests.filter((r) => r.confirmationStatus === "PENDING").length +
      h.constraints.filter((c) => !c.approved).length,
    0
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Station Overview
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Live stock, family requests, active relief kits, and shortages ({mode === "LIVE" ? "Supabase Live" : "Sandbox"}).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link href="/donations">
            <Button variant="outline" size="sm" className="whitespace-nowrap">
              + Intake Donation
            </Button>
          </Link>
          <Link href="/households">
            <Button variant="outline" size="sm" className="whitespace-nowrap">
              + Add Household
            </Button>
          </Link>
          <Link href="/allocation">
            <Button variant="primary" size="sm" className="whitespace-nowrap">
              <GitFork className="w-4 h-4" />
              Open AI Allocation
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </Link>
        </div>
      </div>

      {/* 4-Agent Live Operational Pipeline Strip */}
      <Card className="p-4 bg-[#071324] text-white border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="text-xs font-bold uppercase tracking-wider text-teal-300 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            AI Relief Workflow
          </div>
          <span className="text-[11px] font-mono-data text-slate-400">
            {mode === "LIVE" && health.liveAiConfigured ? health.modelId : "Sandbox"} · Human approval required
          </span>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {[
            {
              step: "Agent 1 · Vision",
              title: "Donation Perception",
              status: `${donationsCount} batch(es) verified`,
              href: "/donations",
            },
            {
              step: "Agent 2 · Multilingual",
              title: "Household Understanding",
              status: `${snapshot.households.length} families · SI/TA/EN`,
              href: "/households",
            },
            {
              step: "Agent 3 · Tool Calling",
              title: "Allocation Planner",
              status: `Min floor ${formatPercent(balancedSim.summary.minProductHouseholdFulfilment)}`,
              href: "/allocation",
            },
            {
              step: "Agent 4 · Comms",
              title: "Shortage Appeals",
              status:
                activeShortages.length > 0
                  ? `${activeShortages.length} deficit(s) active`
                  : "0 deficits remaining",
              href: "/shortages",
            },
          ].map((a) => (
            <Link
              key={a.href}
              href={a.href}
              className="p-3 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-teal-500/50 transition-all flex flex-col justify-between gap-1.5"
            >
              <div className="text-[10px] font-bold uppercase tracking-wider text-teal-400">
                {a.step}
              </div>
              <div className="font-bold text-white">{a.title}</div>
              <div className="text-[11px] text-slate-300 font-mono-data flex items-center justify-between">
                <span>{a.status}</span>
                <ArrowRight className="w-3 h-3 text-teal-400" />
              </div>
            </Link>
          ))}
        </div>
      </Card>

      {/* KPI Row — All Derived from Actual State */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Active Product SKUs</span>
            <Box className="w-4 h-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono-data text-slate-900">
            {snapshot.inventory.filter((i) => i.confirmedStock > 0).length} /{" "}
            {snapshot.products.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {donationsCount} confirmed donation batch(es)
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Confirmed Households</span>
            <Users className="w-4 h-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono-data text-slate-900">
            {snapshot.households.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {pendingVerificationCount} pending verification items
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Approved / Packed Kits</span>
            <PackageCheck className="w-4 h-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono-data text-slate-900">
            {approvedKits + packedKits}{" "}
            <span className="text-sm font-medium text-emerald-600">
              ({distributedKits} dist.)
            </span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {approvedKits} awaiting packing · {packedKits} packed
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Products in Shortage</span>
            <AlertTriangle
              className={`w-4 h-4 ${
                activeShortages.length > 0 ? "text-amber-600" : "text-emerald-600"
              }`}
            />
          </div>
          <div
            className={`mt-2 text-2xl font-bold font-mono-data ${
              activeShortages.length > 0 ? "text-amber-700" : "text-emerald-700"
            }`}
          >
            {activeShortages.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Min balanced floor:{" "}
            {formatPercent(balancedSim.summary.minProductHouseholdFulfilment)}
          </div>
        </Card>

        <Card className="p-4 bg-[#0B192C] text-white border-slate-800">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
            <span>Platform Telemetry</span>
            <Sparkles className="w-4 h-4 text-teal-400" />
          </div>
          <div className="mt-2 space-y-1 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Database:</span>
              <span className="font-mono-data font-semibold text-emerald-400">
                {health.databaseStatus.toUpperCase()}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Gemini:</span>
              <span className="font-mono-data font-semibold text-teal-300">
                {health.liveAiConfigured ? health.modelId : "DEMO MODE"}
              </span>
            </div>
          </div>
        </Card>
      </div>

      {/* Main Split: Verified Inventory Ledger & Shortages/Audit */}
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Verified Inventory Balances Table */}
        <Card className="lg:col-span-8 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="font-bold text-slate-900">
                Verified Operational Inventory Balances
              </h2>
              <p className="text-xs text-slate-500">
                Unit-separated discrete stocks (never summing incompatible units).
                Version <span className="font-mono-data font-semibold">v{snapshot.inventoryVersion}</span>.
              </p>
            </div>
            <Badge variant="teal">Ledger Reconciled</Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="text-left px-5 py-3">Product & Unit</th>
                  <th className="text-right px-3 py-3">Confirmed</th>
                  <th className="text-right px-3 py-3">Reserved</th>
                  <th className="text-right px-3 py-3">Distributed</th>
                  <th className="text-right px-5 py-3">Available</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {snapshot.inventory.map((inv) => {
                  const shortage = shortages.find(
                    (s) => s.productId === inv.productId
                  );
                  const isScarce = (shortage?.netShortage ?? 0) > 0;
                  return (
                    <tr key={inv.productId} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <div className="font-semibold text-slate-900 flex items-center gap-2">
                          {inv.productName}
                          {inv.requiresCooking && (
                            <Badge variant="neutral" className="text-[10px]">
                              Requires Cooking
                            </Badge>
                          )}
                          {inv.compatibilityTag && (
                            <Badge variant="teal" className="text-[10px]">
                              {inv.compatibilityTag}
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-slate-500">
                          Unit: {inv.distributionUnit} ·{" "}
                          {formatBaseQuantity(
                            inv.availableStock,
                            inv.packageQuantity,
                            inv.baseUnit,
                            inv.distributionUnit
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono-data text-slate-700">
                        {inv.confirmedStock}
                      </td>
                      <td className="px-3 py-3 text-right font-mono-data text-teal-700">
                        {inv.reservedStock}
                      </td>
                      <td className="px-3 py-3 text-right font-mono-data text-emerald-700">
                        {inv.distributedStock}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <span
                          className={`font-mono-data font-bold ${
                            isScarce ? "text-amber-700" : "text-slate-900"
                          }`}
                        >
                          {inv.availableStock}
                        </span>
                        {isScarce && shortage && (
                          <div className="text-[11px] font-semibold text-amber-700">
                            Short {shortage.netShortage}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Right Column: Outstanding Shortages & Active Households */}
        <div className="lg:col-span-4 space-y-6">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-slate-900 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600" />
                Active Shortage Signals
              </h2>
              <Link
                href="/shortages"
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                Draft Appeals →
              </Link>
            </div>
            {activeShortages.length === 0 ? (
              <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                All confirmed household demand is currently covered by verified
                stock.
              </div>
            ) : (
              <div className="space-y-3">
                {activeShortages.map((s) => {
                  const ratio =
                    s.outstandingDemand > 0
                      ? s.availableStock / s.outstandingDemand
                      : 1;
                  return (
                    <div
                      key={s.productId}
                      className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">
                          {s.productName}
                        </span>
                        <Badge variant="amber">
                          Short {s.netShortage} × {s.distributionUnit}
                        </Badge>
                      </div>
                      <ProgressBar ratio={ratio} tone="amber" />
                      <div className="flex justify-between text-[11px] text-slate-600 font-mono-data">
                        <span>
                          Available: {s.availableStock} ({s.availableStock * s.packageQuantity}{" "}
                          {s.baseUnit})
                        </span>
                        <span>
                          Demand: {s.outstandingDemand} ({s.outstandingDemand * s.packageQuantity}{" "}
                          {s.baseUnit})
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-slate-900 flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-teal-600" />
                Operational Audit Trail
              </h2>
              <Database className="w-4 h-4 text-slate-400" />
            </div>
            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {auditEvents.slice(0, 8).map((ev) => (
                <div
                  key={ev.id}
                  className="text-xs p-2.5 rounded-lg bg-slate-50 border border-slate-100"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-data font-bold text-slate-800">
                      {ev.action}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono-data" suppressHydrationWarning>
                      {ev.createdAt.slice(11, 19)} UTC
                    </span>
                  </div>
                  <div className="text-slate-600 mt-0.5">
                    Actor: <span className="font-medium">{ev.actorLabel}</span> ·{" "}
                    {ev.entityType}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      {/* Anonymized Households Summary Strip */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-bold text-slate-900">
              Active Anonymized Households (Privacy-Safe Codes)
            </h2>
            <p className="text-xs text-slate-500">
              No personal names, national IDs, or precise residential addresses are
              stored.
            </p>
          </div>
          <Link
            href="/households"
            className="text-xs font-semibold text-teal-700 hover:underline"
          >
            Manage Requirements →
          </Link>
        </div>
        <div className="grid md:grid-cols-3 gap-4">
          {snapshot.households.map((hh) => {
            const hhAllocs = balancedSim.allocations.filter(
              (a) => a.householdId === hh.id && !a.blockedByConstraint
            );
            const avgRatio =
              hhAllocs.length > 0
                ? hhAllocs.reduce((s, a) => s + a.fulfilmentRatio, 0) /
                  hhAllocs.length
                : 1;
            return (
              <div
                key={hh.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-data font-bold text-sm px-2 py-0.5 rounded bg-[#0B192C] text-white">
                      {hh.householdCode}
                    </span>
                    <span className="text-xs text-slate-600">
                      Size {hh.reportedHouseholdSize} · Priority {hh.approvedPriority}
                    </span>
                  </div>
                  <Badge variant="neutral">{hh.requestStatus}</Badge>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {hh.constraints
                    .filter((c) => c.approved)
                    .map((c) => (
                      <Badge key={c.id} variant="amber" className="text-[10px]">
                        {c.label}
                      </Badge>
                    ))}
                  {hh.constraints.filter((c) => c.approved).length === 0 && (
                    <span className="text-[11px] text-slate-400">
                      No special operational exclusions
                    </span>
                  )}
                </div>
                <div className="space-y-1 pt-1">
                  <div className="flex justify-between text-[11px] text-slate-600">
                    <span>Balanced Est. Line Fulfilment</span>
                    <span className="font-mono-data font-semibold">
                      {formatPercent(avgRatio)}
                    </span>
                  </div>
                  <ProgressBar
                    ratio={avgRatio}
                    tone={avgRatio >= 0.999 ? "emerald" : "teal"}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
