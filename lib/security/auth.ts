import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { UserRole } from "@/lib/schemas/domain";

export interface AuthorizedSession {
  userId: string;
  email: string;
  displayName: string;
  centreId: string;
  centreName: string;
  role: UserRole;
  supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>;
}

export async function requireAuthenticatedMember(
  requiredRole?: UserRole
): Promise<
  | { ok: true; session: AuthorizedSession }
  | { ok: false; status: number; error: string }
> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return {
      ok: false,
      status: 503,
      error: "Supabase environment is not configured.",
    };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      status: 401,
      error: "Authentication required. Sign in to use Live Operational Mode.",
    };
  }

  const { data: membership, error: memberError } = await supabase
    .from("centre_members")
    .select("centre_id, role, relief_centres(id, name)")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (memberError || !membership) {
    return {
      ok: false,
      status: 403,
      error: "Authenticated account is not assigned to an active relief centre.",
    };
  }

  const role = membership.role as UserRole;
  if (requiredRole === "coordinator" && role !== "coordinator") {
    return {
      ok: false,
      status: 403,
      error: "Coordinator permission is required for this operational action.",
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("user_id", user.id)
    .maybeSingle();

  const centreRelation = membership.relief_centres as unknown as
    | { id: string; name: string }
    | Array<{ id: string; name: string }>
    | null;
  const centreName = Array.isArray(centreRelation)
    ? centreRelation[0]?.name ?? "Relief Centre"
    : centreRelation?.name ?? "Relief Centre";

  return {
    ok: true,
    session: {
      userId: user.id,
      email: user.email ?? "",
      displayName: profile?.display_name ?? user.email ?? "Team Member",
      centreId: membership.centre_id as string,
      centreName,
      role,
      supabase,
    },
  };
}

export async function reserveLiveAiQuota(
  session: AuthorizedSession
): Promise<{
  allowed: boolean;
  reason?: string;
  userCount?: number;
  userLimit?: number;
  projectCount?: number;
  projectLimit?: number;
}> {
  const userLimit = Number(process.env.AI_MAX_REQUESTS_PER_USER_PER_DAY ?? 25);
  const projectLimit = Number(
    process.env.AI_MAX_REQUESTS_PER_PROJECT_PER_DAY ?? 100
  );

  const { data, error } = await session.supabase.rpc("reserve_ai_quota", {
    p_centre_id: session.centreId,
    p_user_limit: userLimit,
    p_project_limit: projectLimit,
  });

  if (error || !data) {
    return {
      allowed: false,
      reason: error?.message ?? "QUOTA_CHECK_FAILED",
    };
  }

  const res = data as {
    allowed: boolean;
    reason?: string;
    user_count?: number;
    user_limit?: number;
    project_count?: number;
    project_limit?: number;
  };

  return {
    allowed: Boolean(res.allowed),
    reason: res.reason,
    userCount: res.user_count,
    userLimit: res.user_limit,
    projectCount: res.project_count,
    projectLimit: res.project_limit,
  };
}

export async function logSanitizedAiRun(
  session: AuthorizedSession,
  payload: {
    operationType:
      | "DONATION_PERCEPTION"
      | "HOUSEHOLD_UNDERSTANDING"
      | "ALLOCATION_AGENT"
      | "SHORTAGE_APPEAL";
    modelId: string;
    executionStatus:
      | "SUCCESS"
      | "FAILED"
      | "RATE_LIMITED"
      | "QUOTA_BLOCKED"
      | "TIMEOUT";
    responseDurationMs: number;
    toolCallSummary?: unknown;
    validationStatus?: string;
    inputTokens?: number | null;
    outputTokens?: number | null;
  }
) {
  await session.supabase.from("ai_runs").insert({
    centre_id: session.centreId,
    user_id: session.userId,
    operation_type: payload.operationType,
    model_id: payload.modelId,
    execution_status: payload.executionStatus,
    response_duration_ms: Math.max(0, Math.round(payload.responseDurationMs)),
    tool_call_summary: payload.toolCallSummary ?? null,
    validation_status: payload.validationStatus ?? "PASSED",
    input_tokens: payload.inputTokens ?? null,
    output_tokens: payload.outputTokens ?? null,
  });
}
