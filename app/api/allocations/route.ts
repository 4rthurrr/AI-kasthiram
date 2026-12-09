import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedMember } from "@/lib/security/auth";
import { fetchCentreSnapshot } from "@/lib/repositories/centre-repository";
import { simulateAllocation } from "@/lib/allocation/engine";
import { StrategyIdSchema } from "@/lib/schemas/domain";

export const dynamic = "force-dynamic";

const ApproveAllocationSchema = z.object({
  strategyId: StrategyIdSchema,
  expectedInventoryVersion: z.number().int().positive(),
  idempotencyKey: z.string().min(6).max(120),
  aiRecommendation: z.record(z.unknown()).nullable().optional(),
});

export async function POST(req: Request) {
  // Coordinator-only operational gate
  const auth = await requireAuthenticatedMember("coordinator");
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = ApproveAllocationSchema.parse(await req.json());

    // Fetch authoritative live snapshot from Supabase & deterministically re-compute + validate
    const current = await fetchCentreSnapshot(auth.session);
    if (current.snapshot.inventoryVersion !== body.expectedInventoryVersion) {
      return NextResponse.json(
        {
          error: `Inventory version changed (expected v${body.expectedInventoryVersion}, current v${current.snapshot.inventoryVersion}). Re-simulate before approving.`,
          code: "STALE_INVENTORY",
        },
        { status: 409 }
      );
    }

    const sim = simulateAllocation(current.snapshot, body.strategyId);
    if (!sim.validation.valid) {
      return NextResponse.json(
        {
          error: "Allocation plan failed independent validation invariants.",
          issues: sim.validation.issues,
        },
        { status: 422 }
      );
    }

    const planLines = sim.allocations
      .filter((a) => a.allocatedQuantity > 0 && !a.blockedByConstraint)
      .map((a) => ({
        household_id: a.householdId,
        request_line_id: a.requestLineId,
        product_id: a.productId,
        quantity: a.allocatedQuantity,
      }));

    if (planLines.length === 0) {
      return NextResponse.json(
        { error: "No positive allocations available to reserve." },
        { status: 400 }
      );
    }

    // Atomic transactional PostgreSQL RPC with FOR UPDATE locking
    const { data, error } = await auth.session.supabase.rpc(
      "approve_and_reserve_allocation",
      {
        p_centre_id: auth.session.centreId,
        p_strategy_id: body.strategyId,
        p_expected_inventory_version: body.expectedInventoryVersion,
        p_idempotency_key: body.idempotencyKey,
        p_input_snapshot: {
          inventoryVersion: current.snapshot.inventoryVersion,
          householdsCount: current.snapshot.households.length,
        },
        p_calculated_metrics: {
          summary: sim.summary,
          productMetrics: sim.productMetrics,
        },
        p_ai_recommendation: body.aiRecommendation ?? null,
        p_plan: planLines,
      }
    );

    if (error) {
      const isConflict =
        error.message.includes("STALE_INVENTORY") ||
        error.message.includes("INSUFFICIENT_STOCK") ||
        error.message.includes("OVER_ALLOCATION");
      return NextResponse.json(
        { error: error.message },
        { status: isConflict ? 409 : 400 }
      );
    }

    const updated = await fetchCentreSnapshot(auth.session);
    return NextResponse.json({
      approvalResult: data,
      simulation: sim,
      ...updated,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid approval payload", details: err.flatten() },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Allocation approval failed" },
      { status: 500 }
    );
  }
}
