"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type {
  AuditEvent,
  Household,
  PlanningSnapshot,
  ReliefKit,
  StrategyId,
  UserRole,
} from "@/lib/schemas/domain";
import type { AllocationAgentRecommendation } from "@/lib/schemas/ai";
import {
  createInitialDemoAudit,
  createInitialDemoKits,
  createInitialDemoSnapshot,
  DEMO_CENTRE_ID,
} from "@/lib/demo/fixtures";
import { simulateAllocation } from "@/lib/allocation/engine";

const DEMO_STORAGE_KEY = "reliefkit_demo_state_v1";

export type AppOperationalMode = "DEMO" | "LIVE";

export interface AuthUserInfo {
  userId: string;
  email: string;
  displayName: string;
  centreId: string;
  centreName: string;
  role: UserRole;
}

export interface SystemHealth {
  databaseStatus: "connected" | "not_configured" | "unreachable" | "checking";
  databaseLatencyMs: number | null;
  liveAiConfigured: boolean;
  modelId: string;
}

interface DemoPersistedState {
  snapshot: PlanningSnapshot;
  kits: ReliefKit[];
  auditEvents: AuditEvent[];
  donationsCount: number;
  usedSubmissionIds: string[];
}

interface ReliefKitContextValue {
  mode: AppOperationalMode;
  setMode: (mode: AppOperationalMode) => void;
  user: AuthUserInfo | null;
  health: SystemHealth;
  loading: boolean;
  snapshot: PlanningSnapshot;
  kits: ReliefKit[];
  auditEvents: AuditEvent[];
  donationsCount: number;
  lastRecommendation: AllocationAgentRecommendation | null;
  setLastRecommendation: (rec: AllocationAgentRecommendation | null) => void;
  refreshLiveState: () => Promise<void>;
  refreshSession: () => Promise<AuthUserInfo | null>;
  signOut: () => Promise<void>;
  resetDemoState: () => void;
  confirmDonationBatch: (input: {
    submissionId: string;
    sourceType: "PHOTO_AI" | "MANUAL";
    notes: string;
    items: Array<{
      productId: string;
      detectedQuantity: number;
      confirmedQuantity: number;
      conditionStatus: "GOOD" | "DAMAGED" | "EXPIRED" | "UNVERIFIED";
      expiryDate?: string | null;
      sourceEvidence: string;
      rejected: boolean;
    }>;
  }) => Promise<{ ok: boolean; message: string }>;
  addHouseholdRequest: (input: {
    householdCode: string;
    reportedHouseholdSize: number;
    approvedPriority: number;
    notes?: string;
    requests: Array<{
      productId: string;
      requestedQuantity: number;
      distributionUnit: string;
      compatibilityTag?: string | null;
      sourceEvidence: string;
    }>;
    constraints: Array<{
      constraintType:
        | "NO_COOKING_FACILITIES"
        | "PRODUCT_COMPATIBILITY"
        | "COORDINATOR_RESTRICTION";
      label: string;
      excludedRequiresCooking: boolean;
      requiredCompatibilityTags: string[];
      sourceEvidence: string;
      approved: boolean;
    }>;
  }) => Promise<{ ok: boolean; message: string }>;
  approveAllocationPlan: (
    strategyId: StrategyId,
    aiRecommendation?: AllocationAgentRecommendation | null
  ) => Promise<{ ok: boolean; message: string }>;
  transitionKit: (
    kitId: string,
    action: "PACK" | "DISTRIBUTE" | "CANCEL" | "TOGGLE_ITEM",
    extra?: { kitItemId?: string; packedChecked?: boolean }
  ) => Promise<{ ok: boolean; message: string }>;
}

const ReliefKitContext = createContext<ReliefKitContextValue | null>(null);

function createFreshDemoState(): DemoPersistedState {
  return {
    snapshot: createInitialDemoSnapshot(),
    kits: createInitialDemoKits(),
    auditEvents: createInitialDemoAudit(),
    donationsCount: 1,
    usedSubmissionIds: ["SEED-SCENARIO-001"],
  };
}

export function ReliefKitProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<AppOperationalMode>("DEMO");
  const [user, setUser] = useState<AuthUserInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [lastRecommendation, setLastRecommendation] =
    useState<AllocationAgentRecommendation | null>(null);

  const [health, setHealth] = useState<SystemHealth>({
    databaseStatus: "checking",
    databaseLatencyMs: null,
    liveAiConfigured: false,
    modelId: "gemini-3.8-flash",
  });

  // Isolated Demo Sandbox State
  const [demoState, setDemoState] = useState<DemoPersistedState>(() =>
    createFreshDemoState()
  );

  // Live Operational State (sourced strictly from Supabase)
  const [liveSnapshot, setLiveSnapshot] = useState<PlanningSnapshot | null>(null);
  const [liveKits, setLiveKits] = useState<ReliefKit[]>([]);
  const [liveAudit, setLiveAudit] = useState<AuditEvent[]>([]);
  const [liveDonationsCount, setLiveDonationsCount] = useState(0);

  // Hydrate demo state from browser localStorage on client mount
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(DEMO_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as DemoPersistedState;
        if (parsed?.snapshot?.products?.length) {
          setDemoState(parsed);
        }
      }
    } catch {
      // ignore corrupted local storage
    }
  }, []);

  const persistDemo = useCallback((next: DemoPersistedState) => {
    setDemoState(next);
    try {
      window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }, []);

  const refreshHealth = useCallback(async () => {
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setHealth({
          databaseStatus: data.database?.status ?? "unreachable",
          databaseLatencyMs: data.database?.latencyMs ?? null,
          liveAiConfigured: Boolean(data.ai?.liveAiConfigured),
          modelId: data.ai?.modelId ?? "gemini-3.8-flash",
        });
      }
    } catch {
      setHealth((prev) => ({ ...prev, databaseStatus: "unreachable" }));
    }
  }, []);

  const refreshLiveState = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/inventory", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setLiveSnapshot(data.snapshot);
        setLiveKits(data.kits ?? []);
        setLiveAudit(data.auditEvents ?? []);
        setLiveDonationsCount(data.recentDonationsCount ?? 0);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data.authenticated && data.user) {
          setUser(data.user);
          setModeState("LIVE");
          return data.user as AuthUserInfo;
        }
      }
    } catch {
      // fall back to unauthenticated
    }
    setUser(null);
    return null;
  }, []);

  useEffect(() => {
    void refreshHealth();
    void refreshSession().then((u) => {
      if (u) {
        setModeState("LIVE");
        void refreshLiveState();
      }
    });
  }, [refreshHealth, refreshSession, refreshLiveState]);

  const setMode = useCallback(
    (nextMode: AppOperationalMode) => {
      if (nextMode === "LIVE" && !user) {
        return;
      }
      setModeState(nextMode);
      setLastRecommendation(null);
      if (nextMode === "LIVE") {
        void refreshLiveState();
      }
    },
    [user, refreshLiveState]
  );

  const signOut = useCallback(async () => {
    await fetch("/api/auth/session", { method: "DELETE" });
    setUser(null);
    setLiveSnapshot(null);
    setModeState("DEMO");
    setLastRecommendation(null);
  }, []);

  const resetDemoState = useCallback(() => {
    const fresh = createFreshDemoState();
    persistDemo(fresh);
    setLastRecommendation(null);
  }, [persistDemo]);

  // Mutation 1: Confirm Donation Batch
  const confirmDonationBatch: ReliefKitContextValue["confirmDonationBatch"] =
    useCallback(
      async (input) => {
        if (mode === "LIVE") {
          const res = await fetch("/api/inventory", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(input),
          });
          const data = await res.json();
          if (!res.ok) {
            return { ok: false, message: data.error ?? "Failed to confirm donation." };
          }
          setLiveSnapshot(data.snapshot);
          setLiveKits(data.kits ?? []);
          setLiveAudit(data.auditEvents ?? []);
          setLiveDonationsCount(data.recentDonationsCount ?? 0);
          return {
            ok: true,
            message: data.result?.idempotent_replay
              ? "Duplicate submission prevented (idempotent replay)."
              : `Donation batch persisted to Supabase (inventory v${data.snapshot.inventoryVersion}).`,
          };
        }

        // Isolated Public Demo Mode update
        if (demoState.usedSubmissionIds.includes(input.submissionId)) {
          return {
            ok: true,
            message: "Duplicate intake prevented by submission ID idempotency check.",
          };
        }

        const nextInv = demoState.snapshot.inventory.map((bal) => {
          const match = input.items.find((i) => i.productId === bal.productId);
          if (!match) return bal;
          const isRejected =
            match.rejected ||
            match.conditionStatus === "EXPIRED" ||
            match.conditionStatus === "DAMAGED";
          if (isRejected) {
            return {
              ...bal,
              expiredOrRejectedStock:
                bal.expiredOrRejectedStock + match.detectedQuantity,
            };
          }
          return {
            ...bal,
            confirmedStock: bal.confirmedStock + match.confirmedQuantity,
            availableStock: bal.availableStock + match.confirmedQuantity,
          };
        });

        const nextVersion = demoState.snapshot.inventoryVersion + 1;
        const nextAudit: AuditEvent = {
          id: `audit-${Date.now()}`,
          centreId: DEMO_CENTRE_ID,
          actorLabel: "Demo Volunteer",
          action: "DONATION_BATCH_CONFIRMED",
          entityType: "donation_batch",
          entityId: input.submissionId,
          metadata: {
            submissionId: input.submissionId,
            confirmedLines: input.items.filter((i) => !i.rejected && i.confirmedQuantity > 0).length,
            inventoryVersion: nextVersion,
          },
          createdAt: new Date().toISOString(),
        };

        persistDemo({
          ...demoState,
          snapshot: {
            ...demoState.snapshot,
            inventoryVersion: nextVersion,
            capturedAt: new Date().toISOString(),
            inventory: nextInv,
          },
          auditEvents: [nextAudit, ...demoState.auditEvents].slice(0, 30),
          donationsCount: demoState.donationsCount + 1,
          usedSubmissionIds: [...demoState.usedSubmissionIds, input.submissionId],
        });

        return {
          ok: true,
          message: `Confirmed in Public Demo Sandbox (inventory v${nextVersion}).`,
        };
      },
      [mode, demoState, persistDemo]
    );

  // Mutation 2: Add Verified Household Request
  const addHouseholdRequest: ReliefKitContextValue["addHouseholdRequest"] =
    useCallback(
      async (input) => {
        if (mode === "LIVE") {
          const res = await fetch("/api/households", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(input),
          });
          const data = await res.json();
          if (!res.ok) {
            return { ok: false, message: data.error ?? "Failed to save household." };
          }
          setLiveSnapshot(data.snapshot);
          setLiveKits(data.kits ?? []);
          setLiveAudit(data.auditEvents ?? []);
          return { ok: true, message: `Household ${input.householdCode} saved to Supabase.` };
        }

        const code = input.householdCode.trim().toUpperCase();
        if (
          demoState.snapshot.households.some(
            (h) => h.householdCode.toUpperCase() === code
          )
        ) {
          return {
            ok: false,
            message: `Household code ${code} already exists in this demo session.`,
          };
        }

        const hhId = `demo-hh-${Date.now()}`;
        const nextOrder =
          Math.max(0, ...demoState.snapshot.households.map((h) => h.requestOrder)) + 1;

        const newHousehold: Household = {
          id: hhId,
          centreId: DEMO_CENTRE_ID,
          householdCode: code,
          reportedHouseholdSize: input.reportedHouseholdSize,
          requestOrder: nextOrder,
          approvedPriority: input.approvedPriority,
          requestStatus: "CONFIRMED",
          notes: input.notes,
          requests: input.requests.map((r, idx) => ({
            id: `demo-req-${Date.now()}-${idx}`,
            householdId: hhId,
            productId: r.productId,
            requestedQuantity: r.requestedQuantity,
            fulfilledQuantity: 0,
            reservedQuantity: 0,
            distributionUnit: r.distributionUnit,
            compatibilityTag: r.compatibilityTag ?? null,
            sourceEvidence: r.sourceEvidence,
            confirmationStatus: "CONFIRMED",
          })),
          constraints: input.constraints.map((c, idx) => ({
            id: `demo-con-${Date.now()}-${idx}`,
            householdId: hhId,
            constraintType: c.constraintType,
            label: c.label,
            excludedCategories: [],
            excludedRequiresCooking: c.excludedRequiresCooking,
            requiredCompatibilityTags: c.requiredCompatibilityTags,
            sourceEvidence: c.sourceEvidence,
            approved: c.approved,
          })),
        };

        const nextAudit: AuditEvent = {
          id: `audit-${Date.now()}`,
          centreId: DEMO_CENTRE_ID,
          actorLabel: "Demo Volunteer",
          action: "HOUSEHOLD_CONFIRMED",
          entityType: "household",
          entityId: hhId,
          metadata: {
            householdCode: code,
            requestLines: newHousehold.requests.length,
            constraints: newHousehold.constraints.length,
          },
          createdAt: new Date().toISOString(),
        };

        persistDemo({
          ...demoState,
          snapshot: {
            ...demoState.snapshot,
            capturedAt: new Date().toISOString(),
            households: [...demoState.snapshot.households, newHousehold],
          },
          auditEvents: [nextAudit, ...demoState.auditEvents].slice(0, 30),
        });

        return {
          ok: true,
          message: `Household ${code} confirmed in Public Demo Sandbox.`,
        };
      },
      [mode, demoState, persistDemo]
    );

  // Mutation 3: Coordinator Approval & Stock Reservation
  const approveAllocationPlan: ReliefKitContextValue["approveAllocationPlan"] =
    useCallback(
      async (strategyId, aiRec) => {
        if (mode === "LIVE") {
          if (!liveSnapshot) {
            return { ok: false, message: "Live snapshot not loaded." };
          }
          const res = await fetch("/api/allocations", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              strategyId,
              expectedInventoryVersion: liveSnapshot.inventoryVersion,
              idempotencyKey: `alloc-${strategyId}-v${liveSnapshot.inventoryVersion}-${Date.now()}`,
              aiRecommendation: aiRec ?? null,
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            return {
              ok: false,
              message: data.error ?? "Allocation approval failed.",
            };
          }
          setLiveSnapshot(data.snapshot);
          setLiveKits(data.kits ?? []);
          setLiveAudit(data.auditEvents ?? []);
          return {
            ok: true,
            message: `Allocation approved & stock transactionally reserved in Supabase (inventory v${data.snapshot.inventoryVersion}).`,
          };
        }

        // Public Demo Mode local reservation
        const sim = simulateAllocation(demoState.snapshot, strategyId);
        if (!sim.validation.valid) {
          return {
            ok: false,
            message: "Allocation plan failed validation invariants.",
          };
        }

        const positiveLines = sim.allocations.filter(
          (a) => a.allocatedQuantity > 0 && !a.blockedByConstraint
        );
        if (positiveLines.length === 0) {
          return {
            ok: false,
            message: "No remaining unfulfilled demand or available stock to reserve.",
          };
        }

        // Reserve stock locally
        const reservedByProduct = new Map<string, number>();
        const reservedByReq = new Map<string, number>();
        for (const line of positiveLines) {
          reservedByProduct.set(
            line.productId,
            (reservedByProduct.get(line.productId) ?? 0) + line.allocatedQuantity
          );
          reservedByReq.set(
            line.requestLineId,
            (reservedByReq.get(line.requestLineId) ?? 0) + line.allocatedQuantity
          );
        }

        const nextInv = demoState.snapshot.inventory.map((bal) => {
          const addRes = reservedByProduct.get(bal.productId) ?? 0;
          if (addRes === 0) return bal;
          return {
            ...bal,
            reservedStock: bal.reservedStock + addRes,
            availableStock: Math.max(0, bal.availableStock - addRes),
          };
        });

        const nextHouseholds = demoState.snapshot.households.map((hh) => ({
          ...hh,
          requests: hh.requests.map((r) => {
            const addRes = reservedByReq.get(r.id) ?? 0;
            return addRes > 0 ? { ...r, reservedQuantity: r.reservedQuantity + addRes } : r;
          }),
        }));

        // Build relief kits grouped by household
        const hhIds = Array.from(new Set(positiveLines.map((l) => l.householdId)));
        const nowIso = new Date().toISOString();
        const runId = `demo-run-${Date.now()}`;
        const prodMap = new Map(demoState.snapshot.products.map((p) => [p.id, p]));

        const newKits: ReliefKit[] = hhIds.map((hhId) => {
          const hh = nextHouseholds.find((h) => h.id === hhId)!;
          const hhLines = positiveLines.filter((l) => l.householdId === hhId);
          const kitId = `kit-${hh.householdCode.toLowerCase()}-${Date.now().toString().slice(-4)}`;

          const outstandingItems = hh.requests
            .filter((r) => r.confirmationStatus === "CONFIRMED")
            .map((r) => {
              const shortage = Math.max(
                0,
                r.requestedQuantity - r.fulfilledQuantity - r.reservedQuantity
              );
              const p = prodMap.get(r.productId);
              return {
                productId: r.productId,
                productName: p?.name ?? "Item",
                shortageQuantity: shortage,
                distributionUnit: p?.distributionUnit ?? r.distributionUnit,
                packageQuantity: p?.packageQuantity ?? 1,
                baseUnit: p?.baseUnit ?? "unit",
              };
            })
            .filter((o) => o.shortageQuantity > 0);

          return {
            id: kitId,
            centreId: DEMO_CENTRE_ID,
            allocationRunId: runId,
            householdId: hhId,
            householdCode: hh.householdCode,
            status: "APPROVED",
            strategyId,
            createdAt: nowIso,
            updatedAt: nowIso,
            items: hhLines.map((l, idx) => ({
              id: `${kitId}-item-${idx}`,
              kitId,
              productId: l.productId,
              productName: l.productName,
              quantity: l.allocatedQuantity,
              distributionUnit: l.distributionUnit,
              packageQuantity: l.packageQuantity,
              baseUnit: l.baseUnit,
              packedChecked: false,
            })),
            outstandingItems,
          };
        });

        const nextVersion = demoState.snapshot.inventoryVersion + 1;
        const nextAudit: AuditEvent = {
          id: `audit-${Date.now()}`,
          centreId: DEMO_CENTRE_ID,
          actorLabel: "Demo Coordinator",
          action: "ALLOCATION_APPROVED",
          entityType: "allocation_run",
          entityId: runId,
          metadata: {
            strategyId,
            kitsCreated: newKits.length,
            inventoryVersion: nextVersion,
          },
          createdAt: nowIso,
        };

        persistDemo({
          ...demoState,
          snapshot: {
            ...demoState.snapshot,
            inventoryVersion: nextVersion,
            capturedAt: nowIso,
            inventory: nextInv,
            households: nextHouseholds,
          },
          kits: [...newKits, ...demoState.kits],
          auditEvents: [nextAudit, ...demoState.auditEvents].slice(0, 30),
        });

        return {
          ok: true,
          message: `Approved ${newKits.length} relief kit(s) & reserved stock in Public Demo Sandbox (v${nextVersion}).`,
        };
      },
      [mode, liveSnapshot, demoState, persistDemo]
    );

  // Mutation 4: Kit Lifecycle Transitions
  const transitionKit: ReliefKitContextValue["transitionKit"] = useCallback(
    async (kitId, action, extra) => {
      if (mode === "LIVE") {
        const res = await fetch("/api/kits", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kitId,
            action,
            kitItemId: extra?.kitItemId,
            packedChecked: extra?.packedChecked,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          return { ok: false, message: data.error ?? "Kit transition failed." };
        }
        setLiveSnapshot(data.snapshot);
        setLiveKits(data.kits ?? []);
        setLiveAudit(data.auditEvents ?? []);
        return { ok: true, message: `Kit updated (${action}) in Supabase.` };
      }

      const target = demoState.kits.find((k) => k.id === kitId);
      if (!target) return { ok: false, message: "Kit not found." };

      const nowIso = new Date().toISOString();

      if (action === "TOGGLE_ITEM" && extra?.kitItemId) {
        const nextKits = demoState.kits.map((k) =>
          k.id !== kitId
            ? k
            : {
                ...k,
                items: k.items.map((it) =>
                  it.id === extra.kitItemId
                    ? { ...it, packedChecked: Boolean(extra.packedChecked) }
                    : it
                ),
              }
        );
        persistDemo({ ...demoState, kits: nextKits });
        return { ok: true, message: "Checklist updated." };
      }

      if (action === "PACK") {
        if (target.status !== "APPROVED") {
          return { ok: false, message: "Only APPROVED kits can be packed." };
        }
        const nextKits = demoState.kits.map((k) =>
          k.id !== kitId
            ? k
            : {
                ...k,
                status: "PACKED" as const,
                updatedAt: nowIso,
                items: k.items.map((it) => ({ ...it, packedChecked: true })),
              }
        );
        persistDemo({
          ...demoState,
          kits: nextKits,
          auditEvents: [
            {
              id: `audit-${Date.now()}`,
              centreId: DEMO_CENTRE_ID,
              actorLabel: "Demo Volunteer",
              action: "KIT_PACKED",
              entityType: "relief_kit",
              entityId: kitId,
              metadata: { householdCode: target.householdCode },
              createdAt: nowIso,
            },
            ...demoState.auditEvents,
          ].slice(0, 30),
        });
        return { ok: true, message: `Kit for ${target.householdCode} marked PACKED.` };
      }

      if (action === "DISTRIBUTE") {
        if (target.status !== "APPROVED" && target.status !== "PACKED") {
          return { ok: false, message: `Cannot distribute kit in status ${target.status}.` };
        }
        const qtyByProd = new Map(target.items.map((i) => [i.productId, i.quantity]));
        const nextInv = demoState.snapshot.inventory.map((bal) => {
          const q = qtyByProd.get(bal.productId) ?? 0;
          if (!q) return bal;
          return {
            ...bal,
            reservedStock: Math.max(0, bal.reservedStock - q),
            distributedStock: bal.distributedStock + q,
          };
        });
        const nextHouseholds = demoState.snapshot.households.map((hh) => {
          if (hh.id !== target.householdId) return hh;
          const nextReqs = hh.requests.map((r) => {
            const q = qtyByProd.get(r.productId) ?? 0;
            if (!q) return r;
            return {
              ...r,
              reservedQuantity: Math.max(0, r.reservedQuantity - q),
              fulfilledQuantity: r.fulfilledQuantity + q,
            };
          });
          const allDone = nextReqs.every(
            (r) => r.fulfilledQuantity >= r.requestedQuantity
          );
          return {
            ...hh,
            requestStatus: allDone
              ? ("FULFILLED" as const)
              : ("PARTIALLY_FULFILLED" as const),
            requests: nextReqs,
          };
        });
        const nextKits = demoState.kits.map((k) =>
          k.id !== kitId
            ? k
            : { ...k, status: "DISTRIBUTED" as const, updatedAt: nowIso }
        );
        persistDemo({
          ...demoState,
          snapshot: {
            ...demoState.snapshot,
            inventoryVersion: demoState.snapshot.inventoryVersion + 1,
            inventory: nextInv,
            households: nextHouseholds,
          },
          kits: nextKits,
          auditEvents: [
            {
              id: `audit-${Date.now()}`,
              centreId: DEMO_CENTRE_ID,
              actorLabel: "Demo Coordinator",
              action: "KIT_DISTRIBUTED",
              entityType: "relief_kit",
              entityId: kitId,
              metadata: { householdCode: target.householdCode },
              createdAt: nowIso,
            },
            ...demoState.auditEvents,
          ].slice(0, 30),
        });
        return {
          ok: true,
          message: `Kit for ${target.householdCode} distributed; reservation consumed once.`,
        };
      }

      if (action === "CANCEL") {
        if (target.status !== "APPROVED" && target.status !== "PACKED") {
          return {
            ok: false,
            message: "Distributed or already cancelled kits cannot be cancelled.",
          };
        }
        const qtyByProd = new Map(target.items.map((i) => [i.productId, i.quantity]));
        const nextInv = demoState.snapshot.inventory.map((bal) => {
          const q = qtyByProd.get(bal.productId) ?? 0;
          if (!q) return bal;
          return {
            ...bal,
            reservedStock: Math.max(0, bal.reservedStock - q),
            availableStock: bal.availableStock + q,
          };
        });
        const nextHouseholds = demoState.snapshot.households.map((hh) => {
          if (hh.id !== target.householdId) return hh;
          return {
            ...hh,
            requests: hh.requests.map((r) => {
              const q = qtyByProd.get(r.productId) ?? 0;
              return q
                ? { ...r, reservedQuantity: Math.max(0, r.reservedQuantity - q) }
                : r;
            }),
          };
        });
        const nextKits = demoState.kits.map((k) =>
          k.id !== kitId
            ? k
            : { ...k, status: "CANCELLED" as const, updatedAt: nowIso }
        );
        persistDemo({
          ...demoState,
          snapshot: {
            ...demoState.snapshot,
            inventoryVersion: demoState.snapshot.inventoryVersion + 1,
            inventory: nextInv,
            households: nextHouseholds,
          },
          kits: nextKits,
          auditEvents: [
            {
              id: `audit-${Date.now()}`,
              centreId: DEMO_CENTRE_ID,
              actorLabel: "Demo Coordinator",
              action: "KIT_CANCELLED",
              entityType: "relief_kit",
              entityId: kitId,
              metadata: { householdCode: target.householdCode },
              createdAt: nowIso,
            },
            ...demoState.auditEvents,
          ].slice(0, 30),
        });
        return {
          ok: true,
          message: `Cancelled kit for ${target.householdCode}; reserved stock released back to pool.`,
        };
      }

      return { ok: false, message: "Unsupported kit action." };
    },
    [mode, demoState, persistDemo]
  );

  const activeSnapshot =
    mode === "LIVE" && liveSnapshot ? liveSnapshot : demoState.snapshot;
  const activeKits = mode === "LIVE" ? liveKits : demoState.kits;
  const activeAudit = mode === "LIVE" ? liveAudit : demoState.auditEvents;
  const activeDonationsCount =
    mode === "LIVE" ? liveDonationsCount : demoState.donationsCount;

  const value = useMemo<ReliefKitContextValue>(
    () => ({
      mode,
      setMode,
      user,
      health,
      loading,
      snapshot: activeSnapshot,
      kits: activeKits,
      auditEvents: activeAudit,
      donationsCount: activeDonationsCount,
      lastRecommendation,
      setLastRecommendation,
      refreshLiveState,
      refreshSession,
      signOut,
      resetDemoState,
      confirmDonationBatch,
      addHouseholdRequest,
      approveAllocationPlan,
      transitionKit,
    }),
    [
      mode,
      setMode,
      user,
      health,
      loading,
      activeSnapshot,
      activeKits,
      activeAudit,
      activeDonationsCount,
      lastRecommendation,
      refreshLiveState,
      refreshSession,
      signOut,
      resetDemoState,
      confirmDonationBatch,
      addHouseholdRequest,
      approveAllocationPlan,
      transitionKit,
    ]
  );

  return (
    <ReliefKitContext.Provider value={value}>
      {children}
    </ReliefKitContext.Provider>
  );
}

export function useReliefKit() {
  const ctx = useContext(ReliefKitContext);
  if (!ctx) {
    throw new Error("useReliefKit must be used inside ReliefKitProvider");
  }
  return ctx;
}
