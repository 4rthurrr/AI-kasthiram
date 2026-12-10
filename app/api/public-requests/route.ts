import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireAuthenticatedMember } from "@/lib/security/auth";

export const dynamic = "force-dynamic";

const PublicSubmitSchema = z
  .object({
    language: z.enum(["en", "si", "ta", "mixed"]).default("en"),
    householdSize: z.number().int().min(1).max(30),
    messageText: z.string().max(1000).default(""),
    requestedItems: z
      .array(
        z.object({
          sku: z.string().min(1).max(40),
          productId: z.string().uuid().nullable().optional(),
          label: z.string().min(1).max(120),
          quantity: z.number().int().min(1).max(50),
          unit: z.string().min(1).max(40),
          isCustom: z.boolean().optional(),
          category: z.string().max(40).optional(),
        })
      )
      .max(12)
      .default([]),
    noCookingFacilities: z.boolean().default(false),
    needsInfantDiapersSize: z.enum(["M", "L"]).nullable().default(null),
  })
  .refine(
    (d) => d.requestedItems.length > 0 || d.messageText.trim().length >= 4,
    {
      message: "Select at least one supply item or write a short message.",
    }
  );

const ReviewSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["APPROVED", "DISMISSED"]),
});

// Public endpoint: affected families submit anonymous pending requests (NO login required).
// Never mutates operational inventory or households directly — enters PENDING volunteer review queue.
export async function POST(req: Request) {
  try {
    const body = PublicSubmitSchema.parse(await req.json());
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    if (!url || !key) {
      return NextResponse.json(
        { error: "Database intake service is temporarily unavailable." },
        { status: 503 }
      );
    }

    const supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data, error } = await supabase.rpc(
      "submit_public_household_request",
      {
        p_language: body.language,
        p_household_size: body.householdSize,
        p_message_text: body.messageText.trim(),
        p_requested_items: body.requestedItems,
        p_no_cooking_facilities: body.noCookingFacilities,
        p_needs_infant_diapers_size: body.needsInfantDiapersSize,
      }
    );

    if (error) {
      const isLimit = error.message.includes("RATE_LIMIT");
      return NextResponse.json(
        { error: error.message },
        { status: isLimit ? 429 : 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      submission: data,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Please select at least one needed item or describe your need." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Could not submit request. Please try again." },
      { status: 500 }
    );
  }
}

// Authenticated station volunteers/coordinators fetch pending public submissions
export async function GET() {
  const auth = await requireAuthenticatedMember();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { data, error } = await auth.session.supabase
    .from("public_request_submissions")
    .select("*")
    .eq("centre_id", auth.session.centreId)
    .eq("status", "PENDING")
    .order("created_at", { ascending: false })
    .limit(30);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ submissions: data ?? [] });
}

// Authenticated station volunteers/coordinators mark a pending request APPROVED or DISMISSED
export async function PATCH(req: Request) {
  const auth = await requireAuthenticatedMember();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = ReviewSchema.parse(await req.json());
    const { error } = await auth.session.supabase
      .from("public_request_submissions")
      .update({
        status: body.status,
        reviewed_by: auth.session.userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", body.id)
      .eq("centre_id", auth.session.centreId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid review request." }, { status: 400 });
    }
    return NextResponse.json({ error: "Failed to update submission." }, { status: 500 });
  }
}
