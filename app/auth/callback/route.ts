import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") || "/dashboard";

  if (!code) {
    return NextResponse.redirect(`${origin}/auth?error=missing_oauth_code`);
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.redirect(`${origin}/auth?error=supabase_not_configured`);
  }

  const { error: exchangeError } =
    await supabase.auth.exchangeCodeForSession(code);

  if (exchangeError) {
    return NextResponse.redirect(`${origin}/auth?error=oauth_exchange_failed`);
  }

  // Verify email against Team HTTP 503 allowlist so public OAuth users cannot mutate live stock
  const { data: claimData, error: claimError } = await supabase.rpc(
    "claim_oauth_team_membership"
  );

  const authorized =
    !claimError &&
    Boolean((claimData as { authorized?: boolean } | null)?.authorized);

  if (!authorized) {
    await supabase.auth.signOut();
    return NextResponse.redirect(`${origin}/auth?error=email_not_allowlisted`);
  }

  const safeNext = next.startsWith("/") ? next : "/dashboard";
  return NextResponse.redirect(`${origin}${safeNext}`);
}
