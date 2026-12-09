import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedMember } from "@/lib/security/auth";
import { fetchCentreSnapshot } from "@/lib/repositories/centre-repository";

export const dynamic = "force-dynamic";

const CreateHouseholdSchema = z.object({
  householdCode: z
    .string()
    .min(2)
    .max(30)
    .regex(/^[A-Za-z0-9_-]+$/, "Use anonymous alphanumeric codes only (e.g., HH-D)"),
  reportedHouseholdSize: z.number().int().min(1).max(30),
  approvedPriority: z.number().int().min(1).max(5).default(2),
  notes: z.string().max(400).optional(),
  requests: z
    .array(
      z.object({
        productId: z.string().uuid(),
        requestedQuantity: z.number().int().positive(),
        distributionUnit: z.string().min(1),
        compatibilityTag: z.string().nullable().optional(),
        sourceEvidence: z.string().max(300).default(""),
      })
    )
    .min(1),
  constraints: z
    .array(
      z.object({
        constraintType: z.enum([
          "NO_COOKING_FACILITIES",
          "PRODUCT_COMPATIBILITY",
          "COORDINATOR_RESTRICTION",
        ]),
        label: z.string().min(2).max(200),
        excludedRequiresCooking: z.boolean().default(false),
        requiredCompatibilityTags: z.array(z.string()).default([]),
        sourceEvidence: z.string().max(300).default(""),
        approved: z.boolean().default(true),
      })
    )
    .default([]),
});

export async function POST(req: Request) {
  const auth = await requireAuthenticatedMember();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = CreateHouseholdSchema.parse(await req.json());
    const { supabase, centreId, userId } = auth.session;

    // Determine next request order
    const { data: existing } = await supabase
      .from("households")
      .select("request_order")
      .eq("centre_id", centreId)
      .order("request_order", { ascending: false })
      .limit(1);

    const nextOrder = (existing?.[0]?.request_order ?? 0) + 1;

    const { data: hh, error: hhErr } = await supabase
      .from("households")
      .insert({
        centre_id: centreId,
        household_code: body.householdCode.toUpperCase(),
        reported_household_size: body.reportedHouseholdSize,
        request_order: nextOrder,
        approved_priority:
          auth.session.role === "coordinator" ? body.approvedPriority : 2,
        request_status: "CONFIRMED",
        notes: body.notes ?? null,
        created_by: userId,
      })
      .select("id")
      .single();

    if (hhErr || !hh) {
      return NextResponse.json(
        { error: hhErr?.message ?? "Failed to create household" },
        { status: 400 }
      );
    }

    const reqRows = body.requests.map((r) => ({
      centre_id: centreId,
      household_id: hh.id,
      product_id: r.productId,
      requested_quantity: r.requestedQuantity,
      distribution_unit: r.distributionUnit,
      compatibility_tag: r.compatibilityTag ?? null,
      source_evidence: r.sourceEvidence,
      confirmation_status: "CONFIRMED",
      confirmed_by: userId,
    }));

    const { error: reqErr } = await supabase
      .from("household_requests")
      .insert(reqRows);
    if (reqErr) {
      return NextResponse.json({ error: reqErr.message }, { status: 400 });
    }

    if (body.constraints.length > 0) {
      const conRows = body.constraints.map((c) => ({
        centre_id: centreId,
        household_id: hh.id,
        constraint_type: c.constraintType,
        label: c.label,
        excluded_requires_cooking: c.excludedRequiresCooking,
        required_compatibility_tags: c.requiredCompatibilityTags,
        source_evidence: c.sourceEvidence,
        approved: c.approved,
        approved_by: c.approved ? userId : null,
      }));
      const { error: conErr } = await supabase
        .from("household_constraints")
        .insert(conRows);
      if (conErr) {
        return NextResponse.json({ error: conErr.message }, { status: 400 });
      }
    }

    const updated = await fetchCentreSnapshot(auth.session);
    return NextResponse.json({ householdId: hh.id, ...updated });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid household payload", details: err.flatten() },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save household" },
      { status: 500 }
    );
  }
}
