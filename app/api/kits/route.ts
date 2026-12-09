import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedMember } from "@/lib/security/auth";
import { fetchCentreSnapshot } from "@/lib/repositories/centre-repository";

export const dynamic = "force-dynamic";

const KitActionSchema = z.object({
  kitId: z.string().uuid(),
  action: z.enum(["PACK", "DISTRIBUTE", "CANCEL", "TOGGLE_ITEM"]),
  kitItemId: z.string().uuid().optional(),
  packedChecked: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  const auth = await requireAuthenticatedMember();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = KitActionSchema.parse(await req.json());
    const { supabase } = auth.session;

    if (body.action === "TOGGLE_ITEM") {
      if (!body.kitItemId || typeof body.packedChecked !== "boolean") {
        return NextResponse.json(
          { error: "kitItemId and packedChecked are required" },
          { status: 400 }
        );
      }
      const { error } = await supabase
        .from("relief_kit_items")
        .update({ packed_checked: body.packedChecked })
        .eq("id", body.kitItemId)
        .eq("kit_id", body.kitId);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
    } else if (body.action === "PACK") {
      const { error } = await supabase.rpc("mark_kit_packed", {
        p_kit_id: body.kitId,
      });
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
    } else if (body.action === "DISTRIBUTE") {
      if (auth.session.role !== "coordinator") {
        return NextResponse.json(
          { error: "Coordinator permission required to mark kit distributed." },
          { status: 403 }
        );
      }
      const { error } = await supabase.rpc("mark_kit_distributed", {
        p_kit_id: body.kitId,
      });
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
    } else if (body.action === "CANCEL") {
      if (auth.session.role !== "coordinator") {
        return NextResponse.json(
          { error: "Coordinator permission required to cancel reserved kits." },
          { status: 403 }
        );
      }
      const { error } = await supabase.rpc("cancel_undistributed_kit", {
        p_kit_id: body.kitId,
      });
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
    }

    const updated = await fetchCentreSnapshot(auth.session);
    return NextResponse.json(updated);
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid kit action", details: err.flatten() },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Kit transition failed" },
      { status: 500 }
    );
  }
}
