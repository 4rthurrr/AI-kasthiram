-- ============================================================================
-- Migration 0003: OAuth 2.0 Team Email Allowlist & Safe Membership Claim
-- Allows authorized Team HTTP 503 Google OAuth 2.0 users to enter Live Mode
-- while keeping random public OAuth logins strictly isolated from live data.
-- ============================================================================

create table if not exists public.team_oauth_allowlist (
  email text primary key check (email = lower(email)),
  centre_id uuid not null references public.relief_centres(id) on delete cascade,
  role text not null check (role in ('coordinator', 'volunteer')),
  created_at timestamptz not null default now()
);

alter table public.team_oauth_allowlist enable row level security;

-- Allowlist authorized Team HTTP 503 Google accounts
insert into public.team_oauth_allowlist (email, centre_id, role)
values
  ('shanukaamantha35@gmail.com', '11111111-1111-4111-8111-111111111111', 'coordinator'),
  ('shanuka.uni@gmail.com', '11111111-1111-4111-8111-111111111111', 'coordinator')
on conflict (email) do update
  set centre_id = excluded.centre_id,
      role = excluded.role;

-- Safe RPC invoked during OAuth 2.0 PKCE callback to link allowlisted Google users
create or replace function public.claim_oauth_team_membership()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_name text := coalesce(
    auth.jwt() -> 'user_metadata' ->> 'full_name',
    auth.jwt() -> 'user_metadata' ->> 'name',
    split_part(v_email, '@', 1)
  );
  v_allow record;
begin
  if v_user_id is null or length(v_email) = 0 then
    return jsonb_build_object('authorized', false, 'reason', 'UNAUTHENTICATED');
  end if;

  -- Already a member?
  if exists (select 1 from public.centre_members where user_id = v_user_id) then
    return jsonb_build_object('authorized', true, 'already_member', true);
  end if;

  select * into v_allow
  from public.team_oauth_allowlist
  where email = v_email;

  if v_allow is null then
    return jsonb_build_object('authorized', false, 'reason', 'EMAIL_NOT_ALLOWLISTED');
  end if;

  insert into public.profiles (user_id, display_name)
  values (v_user_id, v_name)
  on conflict (user_id) do update set display_name = excluded.display_name;

  insert into public.centre_members (user_id, centre_id, role)
  values (v_user_id, v_allow.centre_id, v_allow.role)
  on conflict (user_id, centre_id) do nothing;

  insert into public.audit_events (centre_id, actor_id, actor_label, action, entity_type, entity_id, metadata)
  values (
    v_allow.centre_id, v_user_id, v_name, 'OAUTH_TEAM_MEMBER_LINKED', 'centre_member', v_user_id,
    jsonb_build_object('provider', 'google_oauth2', 'role', v_allow.role)
  );

  return jsonb_build_object(
    'authorized', true,
    'already_member', false,
    'centre_id', v_allow.centre_id,
    'role', v_allow.role
  );
end;
$$;

revoke all on function public.claim_oauth_team_membership() from public;
grant execute on function public.claim_oauth_team_membership() to authenticated;
