-- ============================================================================
-- Migration 0004: Public Flood-Affected Household Self-Request Queue
-- Allows affected families on mobile phones to submit anonymous supply needs
-- WITHOUT logging in, while strictly isolating pending requests from live
-- operational stock until verified by an authenticated station volunteer.
-- ============================================================================

create table if not exists public.public_request_submissions (
  id uuid primary key default gen_random_uuid(),
  centre_id uuid not null references public.relief_centres(id) on delete cascade,
  ticket_code text not null,
  language text not null default 'en' check (language in ('en', 'si', 'ta', 'mixed')),
  household_size integer not null check (household_size between 1 and 30),
  message_text text not null default '',
  requested_items jsonb not null default '[]'::jsonb,
  no_cooking_facilities boolean not null default false,
  needs_infant_diapers_size text check (needs_infant_diapers_size in ('M', 'L') or needs_infant_diapers_size is null),
  status text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'DISMISSED')),
  reviewed_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  unique (centre_id, ticket_code)
);

create index if not exists idx_public_requests_centre_status
  on public.public_request_submissions(centre_id, status, created_at desc);

alter table public.public_request_submissions enable row level security;

-- Strictly zero direct anon read/write access on the table itself.
-- Only authenticated centre members can view and review pending submissions.
create policy "public_requests_member_select" on public.public_request_submissions
  for select to authenticated
  using (public.is_centre_member(centre_id));

create policy "public_requests_member_update" on public.public_request_submissions
  for update to authenticated
  using (public.is_centre_member(centre_id))
  with check (public.is_centre_member(centre_id));

-- Controlled SECURITY DEFINER RPC for anonymous mobile flood-victim intake
-- Enforces strict size/item bounds and a safety cap of 200 pending submissions/day
-- so public traffic can never exhaust Free-tier DB storage or alter live inventory.
create or replace function public.submit_public_household_request(
  p_language text,
  p_household_size integer,
  p_message_text text,
  p_requested_items jsonb,
  p_no_cooking_facilities boolean,
  p_needs_infant_diapers_size text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_centre_id uuid := '11111111-1111-4111-8111-111111111111';
  v_today_count integer;
  v_ticket text;
  v_id uuid;
begin
  if p_household_size is null or p_household_size < 1 or p_household_size > 30 then
    raise exception 'INVALID_INPUT: Household size must be between 1 and 30' using errcode = '22023';
  end if;

  if length(coalesce(p_message_text, '')) > 1000 then
    raise exception 'INVALID_INPUT: Message exceeds 1000 character limit' using errcode = '22023';
  end if;

  if jsonb_typeof(coalesce(p_requested_items, '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_requested_items, '[]'::jsonb)) > 12 then
    raise exception 'INVALID_INPUT: Invalid requested items list' using errcode = '22023';
  end if;

  -- Free-tier abuse protection: cap at 200 public submissions per UTC day
  select count(*) into v_today_count
  from public.public_request_submissions
  where centre_id = v_centre_id
    and created_at >= date_trunc('day', now() at time zone 'utc');

  if v_today_count >= 200 then
    raise exception 'RATE_LIMIT: Daily public intake queue capacity reached' using errcode = '54000';
  end if;

  -- Generate short memorable anonymous ticket code (e.g. HH-482)
  v_ticket := 'HH-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 4));

  insert into public.public_request_submissions (
    centre_id, ticket_code, language, household_size, message_text,
    requested_items, no_cooking_facilities, needs_infant_diapers_size, status
  ) values (
    v_centre_id,
    v_ticket,
    case when p_language in ('en', 'si', 'ta', 'mixed') then p_language else 'en' end,
    p_household_size,
    coalesce(p_message_text, ''),
    coalesce(p_requested_items, '[]'::jsonb),
    coalesce(p_no_cooking_facilities, false),
    case when p_needs_infant_diapers_size in ('M', 'L') then p_needs_infant_diapers_size else null end,
    'PENDING'
  ) returning id into v_id;

  return jsonb_build_object(
    'submission_id', v_id,
    'ticket_code', v_ticket,
    'status', 'PENDING'
  );
end;
$$;

revoke all on function public.submit_public_household_request(text, integer, text, jsonb, boolean, text) from public;
grant execute on function public.submit_public_household_request(text, integer, text, jsonb, boolean, text) to anon, authenticated;
