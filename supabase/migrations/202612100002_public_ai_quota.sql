-- ============================================================================
-- Migration 0005: Atomic Public AI Quota Guard for /request Voice & Text Intake
-- Caps anonymous public Gemini extractions cleanly (default 30/day UTC) using
-- row-level locking so public visitors can experience real Gemini Voice/Text
-- auto-fill without ever exhausting the station's Live Mode daily budget.
-- ============================================================================

create or replace function public.reserve_public_ai_quota(p_daily_limit integer default 30)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'utc')::date;
  v_limit integer := greatest(1, least(coalesce(p_daily_limit, 30), 60));
  v_count integer;
begin
  insert into public.ai_quota_usage (quota_date, scope_type, scope_id, request_count)
  values (v_today, 'PROJECT', 'public_request_portal', 0)
  on conflict (quota_date, scope_type, scope_id) do nothing;

  select request_count into v_count
  from public.ai_quota_usage
  where quota_date = v_today
    and scope_type = 'PROJECT'
    and scope_id = 'public_request_portal'
  for update;

  if v_count >= v_limit then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'PUBLIC_DAILY_AI_QUOTA_REACHED',
      'count', v_count,
      'limit', v_limit
    );
  end if;

  update public.ai_quota_usage
  set request_count = request_count + 1,
      updated_at = now()
  where quota_date = v_today
    and scope_type = 'PROJECT'
    and scope_id = 'public_request_portal';

  return jsonb_build_object(
    'allowed', true,
    'count', v_count + 1,
    'limit', v_limit
  );
end;
$$;

revoke all on function public.reserve_public_ai_quota(integer) from public;
grant execute on function public.reserve_public_ai_quota(integer) to anon, authenticated;
