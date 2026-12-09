-- ============================================================================
-- Migration 0001: ReliefKit AI Initial Operational Schema
-- Normalized PostgreSQL schema with strict constraints, append-only ledger,
-- anonymized household records, and persistent AI quota tracking.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Relief Centres
create table if not exists public.relief_centres (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  location_label text not null,
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'STANDBY', 'ARCHIVED')),
  inventory_version integer not null default 1 check (inventory_version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Profiles (minimal metadata for authenticated team members)
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Centre Members (role-based access control per relief centre)
create table if not exists public.centre_members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  centre_id uuid not null references public.relief_centres(id) on delete cascade,
  role text not null check (role in ('coordinator', 'volunteer')),
  created_at timestamptz not null default now(),
  unique (user_id, centre_id)
);
create index if not exists idx_centre_members_user on public.centre_members(user_id);
create index if not exists idx_centre_members_centre on public.centre_members(centre_id);

-- 4. Products (normalized distribution units & compatibility attributes)
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  centre_id uuid not null references public.relief_centres(id) on delete cascade,
  sku text not null,
  name text not null,
  category text not null check (category in (
    'STAPLE_FOOD', 'DRINKING_WATER', 'READY_TO_EAT', 'HYGIENE',
    'INFANT_CARE', 'MEDICAL_FIRST_AID', 'SHELTER_NFI', 'OTHER'
  )),
  distribution_unit text not null,
  package_quantity numeric(10, 3) not null check (package_quantity > 0),
  base_unit text not null,
  requires_cooking boolean not null default false,
  compatibility_tag text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (centre_id, sku)
);
create index if not exists idx_products_centre on public.products(centre_id);

-- 5. Inventory Stock Summary (locked row per product for atomic concurrency control)
-- Reconciles strictly against append-only inventory_movements ledger.
create table if not exists public.inventory_stocks (
  id uuid primary key default gen_random_uuid(),
  centre_id uuid not null references public.relief_centres(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  confirmed_quantity integer not null default 0 check (confirmed_quantity >= 0),
  reserved_quantity integer not null default 0 check (reserved_quantity >= 0),
  distributed_quantity integer not null default 0 check (distributed_quantity >= 0),
  rejected_quantity integer not null default 0 check (rejected_quantity >= 0),
  updated_at timestamptz not null default now(),
  unique (centre_id, product_id),
  check (reserved_quantity + distributed_quantity <= confirmed_quantity)
);
create index if not exists idx_inventory_stocks_centre on public.inventory_stocks(centre_id);

-- 6. Donation Batches (idempotent intake via unique submission_id)
create table if not exists public.donation_batches (
  id uuid primary key default gen_random_uuid(),
  centre_id uuid not null references public.relief_centres(id) on delete cascade,
  submission_id text not null,
  source_type text not null check (source_type in ('PHOTO_AI', 'MANUAL', 'SEED')),
  verification_status text not null default 'PENDING' check (verification_status in ('PENDING', 'CONFIRMED', 'REJECTED')),
  notes text,
  created_by uuid references auth.users(id),
  confirmed_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  unique (centre_id, submission_id)
);
create index if not exists idx_donation_batches_centre on public.donation_batches(centre_id);

-- 7. Donation Items
create table if not exists public.donation_items (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.donation_batches(id) on delete cascade,
  centre_id uuid not null references public.relief_centres(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  detected_quantity integer not null check (detected_quantity >= 0),
  confirmed_quantity integer not null default 0 check (confirmed_quantity >= 0),
  expiry_date date,
  condition_status text not null default 'GOOD' check (condition_status in ('GOOD', 'DAMAGED', 'EXPIRED', 'UNVERIFIED')),
  verification_status text not null default 'PENDING' check (verification_status in ('PENDING', 'CONFIRMED', 'REJECTED')),
  source_evidence text not null default '',
  confirmed_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists idx_donation_items_batch on public.donation_items(batch_id);
create index if not exists idx_donation_items_centre on public.donation_items(centre_id);

-- 8. Inventory Movements (Append-only auditable ledger)
create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  centre_id uuid not null references public.relief_centres(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  movement_type text not null check (movement_type in (
    'RECEIVED', 'RESERVED', 'RELEASED', 'DISTRIBUTED', 'ADJUSTED', 'REJECTED'
  )),
  related_entity_id uuid,
  idempotency_key text not null,
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (centre_id, idempotency_key)
);
create index if not exists idx_inventory_movements_centre_product on public.inventory_movements(centre_id, product_id);

-- 9. Households (Strictly anonymous codes — NO PII)
create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  centre_id uuid not null references public.relief_centres(id) on delete cascade,
  household_code text not null,
  reported_household_size integer not null check (reported_household_size > 0),
  request_order integer not null check (request_order > 0),
  approved_priority integer not null default 2 check (approved_priority between 1 and 5),
  request_status text not null default 'PENDING' check (request_status in (
    'PENDING', 'CONFIRMED', 'PARTIALLY_FULFILLED', 'FULFILLED'
  )),
  notes text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (centre_id, household_code)
);
create index if not exists idx_households_centre on public.households(centre_id);

-- 10. Household Requests
create table if not exists public.household_requests (
  id uuid primary key default gen_random_uuid(),
  centre_id uuid not null references public.relief_centres(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  requested_quantity integer not null check (requested_quantity > 0),
  reserved_quantity integer not null default 0 check (reserved_quantity >= 0),
  fulfilled_quantity integer not null default 0 check (fulfilled_quantity >= 0),
  distribution_unit text not null,
  compatibility_tag text,
  source_evidence text not null default '',
  confirmation_status text not null default 'PENDING' check (confirmation_status in ('PENDING', 'CONFIRMED', 'REJECTED')),
  confirmed_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (reserved_quantity + fulfilled_quantity <= requested_quantity),
  unique (household_id, product_id)
);
create index if not exists idx_household_requests_centre on public.household_requests(centre_id);
create index if not exists idx_household_requests_household on public.household_requests(household_id);

-- 11. Household Operational Constraints
create table if not exists public.household_constraints (
  id uuid primary key default gen_random_uuid(),
  centre_id uuid not null references public.relief_centres(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  constraint_type text not null check (constraint_type in (
    'NO_COOKING_FACILITIES', 'PRODUCT_COMPATIBILITY', 'COORDINATOR_RESTRICTION'
  )),
  label text not null,
  excluded_requires_cooking boolean not null default false,
  required_compatibility_tags text[] not null default '{}',
  source_evidence text not null default '',
  approved boolean not null default false,
  approved_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists idx_household_constraints_household on public.household_constraints(household_id);

-- 12. Allocation Runs (Read-only simulations & approved snapshots)
create table if not exists public.allocation_runs (
  id uuid primary key default gen_random_uuid(),
  centre_id uuid not null references public.relief_centres(id) on delete cascade,
  strategy_id text not null check (strategy_id in (
    'FCFS', 'BALANCED_PROPORTIONAL', 'COMPLETE_KIT_FOCUS', 'COORDINATOR_PRIORITY'
  )),
  inventory_version integer not null check (inventory_version >= 1),
  input_snapshot jsonb not null,
  calculated_metrics jsonb not null,
  validation_status text not null check (validation_status in ('VALID', 'INVALID')),
  ai_recommendation jsonb,
  approved boolean not null default false,
  idempotency_key text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (centre_id, idempotency_key)
);
create index if not exists idx_allocation_runs_centre on public.allocation_runs(centre_id);

-- 13. Relief Kits
create table if not exists public.relief_kits (
  id uuid primary key default gen_random_uuid(),
  centre_id uuid not null references public.relief_centres(id) on delete cascade,
  allocation_run_id uuid references public.allocation_runs(id) on delete set null,
  household_id uuid not null references public.households(id) on delete restrict,
  strategy_id text not null check (strategy_id in (
    'FCFS', 'BALANCED_PROPORTIONAL', 'COMPLETE_KIT_FOCUS', 'COORDINATOR_PRIORITY'
  )),
  status text not null default 'APPROVED' check (status in (
    'DRAFT', 'APPROVED', 'PACKED', 'DISTRIBUTED', 'CANCELLED'
  )),
  approved_by uuid references auth.users(id),
  packed_by uuid references auth.users(id),
  distributed_by uuid references auth.users(id),
  cancelled_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_relief_kits_centre on public.relief_kits(centre_id);
create index if not exists idx_relief_kits_household on public.relief_kits(household_id);

-- 14. Relief Kit Items
create table if not exists public.relief_kit_items (
  id uuid primary key default gen_random_uuid(),
  kit_id uuid not null references public.relief_kits(id) on delete cascade,
  centre_id uuid not null references public.relief_centres(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  request_line_id uuid references public.household_requests(id) on delete set null,
  quantity integer not null check (quantity > 0),
  packed_checked boolean not null default false,
  created_at timestamptz not null default now(),
  unique (kit_id, product_id)
);
create index if not exists idx_relief_kit_items_kit on public.relief_kit_items(kit_id);

-- 15. AI Runs (Sanitized operational telemetry — no PII, no private chain-of-thought)
create table if not exists public.ai_runs (
  id uuid primary key default gen_random_uuid(),
  centre_id uuid references public.relief_centres(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  operation_type text not null check (operation_type in (
    'DONATION_PERCEPTION', 'HOUSEHOLD_UNDERSTANDING', 'ALLOCATION_AGENT', 'SHORTAGE_APPEAL'
  )),
  model_id text not null,
  execution_status text not null check (execution_status in (
    'SUCCESS', 'FAILED', 'RATE_LIMITED', 'QUOTA_BLOCKED', 'TIMEOUT'
  )),
  response_duration_ms integer not null default 0 check (response_duration_ms >= 0),
  tool_call_summary jsonb,
  validation_status text not null default 'PASSED',
  input_tokens integer,
  output_tokens integer,
  created_at timestamptz not null default now()
);
create index if not exists idx_ai_runs_centre_day on public.ai_runs(centre_id, created_at);

-- 16. Persistent AI Quota Counters (Atomic daily rate-limit protection across serverless instances)
create table if not exists public.ai_quota_usage (
  id uuid primary key default gen_random_uuid(),
  quota_date date not null default (now() at time zone 'utc')::date,
  scope_type text not null check (scope_type in ('USER', 'PROJECT')),
  scope_id text not null,
  request_count integer not null default 0 check (request_count >= 0),
  updated_at timestamptz not null default now(),
  unique (quota_date, scope_type, scope_id)
);

-- 17. Audit Events
create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  centre_id uuid not null references public.relief_centres(id) on delete cascade,
  actor_id uuid references auth.users(id),
  actor_label text not null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_audit_events_centre on public.audit_events(centre_id, created_at desc);

-- Updated-at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_relief_centres_updated_at on public.relief_centres;
create trigger trg_relief_centres_updated_at before update on public.relief_centres
for each row execute function public.set_updated_at();

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at before update on public.products
for each row execute function public.set_updated_at();

drop trigger if exists trg_inventory_stocks_updated_at on public.inventory_stocks;
create trigger trg_inventory_stocks_updated_at before update on public.inventory_stocks
for each row execute function public.set_updated_at();

drop trigger if exists trg_households_updated_at on public.households;
create trigger trg_households_updated_at before update on public.households
for each row execute function public.set_updated_at();

drop trigger if exists trg_household_requests_updated_at on public.household_requests;
create trigger trg_household_requests_updated_at before update on public.household_requests
for each row execute function public.set_updated_at();

drop trigger if exists trg_relief_kits_updated_at on public.relief_kits;
create trigger trg_relief_kits_updated_at before update on public.relief_kits
for each row execute function public.set_updated_at();
