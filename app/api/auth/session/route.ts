import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAuthenticatedMember } from "@/lib/security/auth";

export const dynamic = "force-dynamic";

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export async function GET() {
  const auth = await requireAuthenticatedMember();
  if (!auth.ok) {
    return NextResponse.json({
      authenticated: false,
      user: null,
    });
  }
  return NextResponse.json({
    authenticated: true,
    user: {
      userId: auth.session.userId,
      email: auth.session.email,
      displayName: auth.session.displayName,
      centreId: auth.session.centreId,
      centreName: auth.session.centreName,
      role: auth.session.role,
    },
  });
}

export async function POST(req: Request) {
  try {
    const body = LoginSchema.parse(await req.json());
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Supabase is not configured on this server." },
        { status: 503 }
      );
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: body.email,
      password: body.password,
    });

    if (error) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const member = await requireAuthenticatedMember();
    if (!member.ok) {
      await supabase.auth.signOut();
      return NextResponse.json({ error: member.error }, { status: member.status });
    }

    return NextResponse.json({
      authenticated: true,
      user: {
        userId: member.session.userId,
        email: member.session.email,
        displayName: member.session.displayName,
        centreId: member.session.centreId,
        centreName: member.session.centreName,
        role: member.session.role,
      },
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid login input." }, { status: 400 });
    }
    return NextResponse.json({ error: "Sign-in failed." }, { status: 500 });
  }
}

export async function DELETE() {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    await supabase.auth.signOut();
  }
  return NextResponse.json({ authenticated: false });
}
