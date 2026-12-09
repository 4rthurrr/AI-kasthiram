import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedMember } from "@/lib/security/auth";
import { fetchCentreSnapshot } from "@/lib/repositories/centre-repository";

export const dynamic = "force-dynamic";

const ConfirmDonationSchema = z.object({
  submissionId: z.string().min(4).max(120),
  sourceType: z.enum(["PHOTO_AI", "MANUAL"]).default("PHOTO_AI"),
  notes: z.string().max(500).default(""),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        detectedQuantity: z.number().int().min(0),
        confirmedQuantity: z.number().int().min(0),
        conditionStatus: z.enum(["GOOD", "DAMAGED", "EXPIRED", "UNVERIFIED"]),
        expiryDate: z.string().nullable().optional(),
        sourceEvidence: z.string().max(400).default(""),
        rejected: z.boolean().default(false),
      })
    )
    .min(1),
});

export async function GET() {
  const auth = await requireAuthenticatedMember();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const data = await fetchCentreSnapshot(auth.session);
    return NextResponse.json({
      mode: "LIVE",
      user: {
        displayName: auth.session.displayName,
        role: auth.session.role,
        centreId: auth.session.centreId,
        centreName: auth.session.centreName,
      },
      ...data,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load inventory" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const auth = await requireAuthenticatedMember();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = ConfirmDonationSchema.parse(await req.json());

    const rpcItems = body.items.map((item) => ({
      product_id: item.productId,
      detected_quantity: item.detectedQuantity,
      confirmed_quantity: item.confirmedQuantity,
      condition_status: item.conditionStatus,
      expiry_date: item.expiryDate ?? null,
      source_evidence: item.sourceEvidence,
      rejected: item.rejected,
    }));

    const { data, error } = await auth.session.supabase.rpc(
      "confirm_donation_batch",
      {
        p_centre_id: auth.session.centreId,
        p_submission_id: body.submissionId,
        p_source_type: body.sourceType,
        p_notes: body.notes,
        p_items: rpcItems,
      }
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const updated = await fetchCentreSnapshot(auth.session);
    return NextResponse.json({
      result: data,
      ...updated,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid donation payload", details: err.flatten() },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Donation confirmation failed" },
      { status: 500 }
    );
  }
}
