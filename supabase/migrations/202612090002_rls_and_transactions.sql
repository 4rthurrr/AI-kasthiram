-- ============================================================================
-- Migration 0002: Row Level Security (RLS) & Transactional Inventory Functions
-- Enforces centre-level isolation, role checks, row-level locking (FOR UPDATE),
-- idempotency keys, optimistic inventory_version checks, and atomic AI quota.
-- ============================================================================

-- Helper functions for RLS membership checks (SECURITY DEFINER with locked search_path)
create or replace function public.is_centre_member(p_centre_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.centre_members cm
    where cm.centre_id = p_centre_id
      and cm.user_id = auth.uid()
  );
$$;

create or replace function public.is_centre_coordinator(p_centre_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.centre_members cm
    where cm.centre_id = p_centre_id
      and cm.user_id = auth.uid()
      and cm.role = 'coordinator'
  );
$$;

revoke all on function public.is_centre_member(uuid) from public;
grant execute on function public.is_centre_member(uuid) to authenticated;

revoke all on function public.is_centre_coordinator(uuid) from public;
grant execute on function public.is_centre_coordinator(uuid) to authenticated;

-- Enable RLS on ALL operational tables
alter table public.relief_centres enable row level security;
alter table public.profiles enable row level security;
alter table public.centre_members enable row level security;
alter table public.products enable row level security;
alter table public.inventory_stocks enable row level security;
alter table public.donation_batches enable row level security;
alter table public.donation_items enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.households enable row level security;
alter table public.household_requests enable row level security;
alter table public.household_constraints enable row level security;
alter table public.allocation_runs enable row level security;
alter table public.relief_kits enable row level security;
alter table public.relief_kit_items enable row level security;
alter table public.ai_runs enable row level security;
alter table public.ai_quota_usage enable row level security;
alter table public.audit_events enable row level security;

-- RLS Policies: Strict isolation by relief centre & authenticated membership
-- Public/anon users have ZERO access to operational tables.

create policy "profiles_self_select" on public.profiles
  for select to authenticated using (user_id = auth.uid());
create policy "profiles_self_upsert" on public.profiles
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "centre_members_select_own" on public.centre_members
  for select to authenticated using (user_id = auth.uid() or public.is_centre_coordinator(centre_id));

create policy "relief_centres_member_select" on public.relief_centres
  for select to authenticated using (public.is_centre_member(id));

create policy "products_member_select" on public.products
  for select to authenticated using (public.is_centre_member(centre_id));
create policy "products_coordinator_write" on public.products
  for all to authenticated
  using (public.is_centre_coordinator(centre_id))
  with check (public.is_centre_coordinator(centre_id));

create policy "inventory_stocks_member_select" on public.inventory_stocks
  for select to authenticated using (public.is_centre_member(centre_id));

create policy "donation_batches_member_select" on public.donation_batches
  for select to authenticated using (public.is_centre_member(centre_id));
create policy "donation_batches_member_insert" on public.donation_batches
  for insert to authenticated with check (public.is_centre_member(centre_id));

create policy "donation_items_member_select" on public.donation_items
  for select to authenticated using (public.is_centre_member(centre_id));
create policy "donation_items_member_insert" on public.donation_items
  for insert to authenticated with check (public.is_centre_member(centre_id));

create policy "inventory_movements_member_select" on public.inventory_movements
  for select to authenticated using (public.is_centre_member(centre_id));

create policy "households_member_select" on public.households
  for select to authenticated using (public.is_centre_member(centre_id));
create policy "households_member_insert" on public.households
  for insert to authenticated with check (public.is_centre_member(centre_id));
create policy "households_coordinator_update" on public.households
  for update to authenticated
  using (public.is_centre_coordinator(centre_id))
  with check (public.is_centre_coordinator(centre_id));

create policy "household_requests_member_select" on public.household_requests
  for select to authenticated using (public.is_centre_member(centre_id));
create policy "household_requests_member_write" on public.household_requests
  for all to authenticated
  using (public.is_centre_member(centre_id))
  with check (public.is_centre_member(centre_id));

create policy "household_constraints_member_select" on public.household_constraints
  for select to authenticated using (public.is_centre_member(centre_id));
create policy "household_constraints_member_write" on public.household_constraints
  for all to authenticated
  using (public.is_centre_member(centre_id))
  with check (public.is_centre_member(centre_id));

create policy "allocation_runs_member_select" on public.allocation_runs
  for select to authenticated using (public.is_centre_member(centre_id));
create policy "allocation_runs_member_insert" on public.allocation_runs
  for insert to authenticated with check (public.is_centre_member(centre_id));

create policy "relief_kits_member_select" on public.relief_kits
  for select to authenticated using (public.is_centre_member(centre_id));

create policy "relief_kit_items_member_select" on public.relief_kit_items
  for select to authenticated using (public.is_centre_member(centre_id));
create policy "relief_kit_items_member_update" on public.relief_kit_items
  for update to authenticated
  using (public.is_centre_member(centre_id))
  with check (public.is_centre_member(centre_id));

create policy "ai_runs_member_select" on public.ai_runs
  for select to authenticated using (centre_id is not null and public.is_centre_member(centre_id));
create policy "ai_runs_member_insert" on public.ai_runs
  for insert to authenticated with check (centre_id is not null and public.is_centre_member(centre_id));

create policy "audit_events_member_select" on public.audit_events
  for select to authenticated using (public.is_centre_member(centre_id));

-- ============================================================================
-- TRANSACTIONAL RPC FUNCTIONS
-- All stock mutations pass through these atomic, locked functions.
-- ============================================================================

-- 1. get_inventory_balances(p_centre_id)
create or replace function public.get_inventory_balances(p_centre_id uuid)
returns table (
  product_id uuid,
  sku text,
  product_name text,
  category text,
  distribution_unit text,
  package_quantity numeric,
  base_unit text,
  requires_cooking boolean,
  compatibility_tag text,
  confirmed_stock integer,
  reserved_stock integer,
  distributed_stock integer,
  available_stock integer,
  rejected_stock integer,
  inventory_version integer
)
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.is_centre_member(p_centre_id) then
    raise exception 'UNAUTHORIZED: User is not a member of this relief centre' using errcode = '42501';
  end if;

  return query
  select
    p.id as product_id,
    p.sku,
    p.name as product_name,
    p.category,
    p.distribution_unit,
    p.package_quantity,
    p.base_unit,
    p.requires_cooking,
    p.compatibility_tag,
    coalesce(s.confirmed_quantity, 0) as confirmed_stock,
    coalesce(s.reserved_quantity, 0) as reserved_stock,
    coalesce(s.distributed_quantity, 0) as distributed_stock,
    (coalesce(s.confirmed_quantity, 0) - coalesce(s.reserved_quantity, 0) - coalesce(s.distributed_quantity, 0)) as available_stock,
    coalesce(s.rejected_quantity, 0) as rejected_stock,
    rc.inventory_version
  from public.products p
  join public.relief_centres rc on rc.id = p.centre_id
  left join public.inventory_stocks s on s.product_id = p.id and s.centre_id = p.centre_id
  where p.centre_id = p_centre_id
    and p.active = true
  order by p.name;
end;
$$;

-- 2. confirm_donation_batch: atomic, idempotent intake confirmation
-- p_items jsonb array: [{ product_id, detected_quantity, confirmed_quantity, condition_status, expiry_date, source_evidence, rejected }]
create or replace function public.confirm_donation_batch(
  p_centre_id uuid,
  p_submission_id text,
  p_source_type text,
  p_notes text,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing_batch_id uuid;
  v_batch_id uuid;
  v_item jsonb;
  v_product_id uuid;
  v_detected integer;
  v_confirmed integer;
  v_condition text;
  v_expiry date;
  v_evidence text;
  v_rejected boolean;
  v_new_version integer;
  v_added_count integer := 0;
begin
  if v_user_id is null or not public.is_centre_member(p_centre_id) then
    raise exception 'UNAUTHORIZED: Active centre membership required' using errcode = '42501';
  end if;

  if p_submission_id is null or length(trim(p_submission_id)) = 0 then
    raise exception 'INVALID_INPUT: submission_id is required' using errcode = '22023';
  end if;

  -- Idempotency check
  select id into v_existing_batch_id
  from public.donation_batches
  where centre_id = p_centre_id and submission_id = p_submission_id;

  if v_existing_batch_id is not null then
    select inventory_version into v_new_version from public.relief_centres where id = p_centre_id;
    return jsonb_build_object(
      'batch_id', v_existing_batch_id,
      'idempotent_replay', true,
      'inventory_version', v_new_version
    );
  end if;

  -- Lock centre row to serialize inventory version increments
  update public.relief_centres
  set inventory_version = inventory_version + 1
  where id = p_centre_id
  returning inventory_version into v_new_version;

  insert into public.donation_batches (
    centre_id, submission_id, source_type, verification_status, notes, created_by, confirmed_by, confirmed_at
  ) values (
    p_centre_id, p_submission_id, p_source_type, 'CONFIRMED', p_notes, v_user_id, v_user_id, now()
  ) returning id into v_batch_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_product_id := (v_item->>'product_id')::uuid;
    v_detected := coalesce((v_item->>'detected_quantity')::integer, 0);
    v_confirmed := coalesce((v_item->>'confirmed_quantity')::integer, 0);
    v_condition := coalesce(v_item->>'condition_status', 'GOOD');
    v_expiry := nullif(v_item->>'expiry_date', '')::date;
    v_evidence := coalesce(v_item->>'source_evidence', '');
    v_rejected := coalesce((v_item->>'rejected')::boolean, false)
                  or v_condition in ('EXPIRED', 'DAMAGED')
                  or (v_expiry is not null and v_expiry < current_date);

    -- Verify product belongs to centre
    if not exists (select 1 from public.products where id = v_product_id and centre_id = p_centre_id) then
      raise exception 'INVALID_PRODUCT: Product does not belong to centre' using errcode = '23503';
    end if;

    insert into public.donation_items (
      batch_id, centre_id, product_id, detected_quantity, confirmed_quantity,
      expiry_date, condition_status, verification_status, source_evidence, confirmed_by
    ) values (
      v_batch_id, p_centre_id, v_product_id, v_detected,
      case when v_rejected then 0 else v_confirmed end,
      v_expiry, v_condition,
      case when v_rejected then 'REJECTED' else 'CONFIRMED' end,
      v_evidence, v_user_id
    );

    -- Ensure inventory_stocks row exists and lock it
    insert into public.inventory_stocks (centre_id, product_id)
    values (p_centre_id, v_product_id)
    on conflict (centre_id, product_id) do nothing;

    perform 1 from public.inventory_stocks
    where centre_id = p_centre_id and product_id = v_product_id
    for update;

    if v_rejected then
      if v_detected > 0 then
        update public.inventory_stocks
        set rejected_quantity = rejected_quantity + v_detected
        where centre_id = p_centre_id and product_id = v_product_id;

        insert into public.inventory_movements (
          centre_id, product_id, quantity, movement_type, related_entity_id, idempotency_key, notes, created_by
        ) values (
          p_centre_id, v_product_id, v_detected, 'REJECTED', v_batch_id,
          'donation:' || p_submission_id || ':rej:' || v_product_id::text,
          'Rejected during intake (' || v_condition || ')', v_user_id
        );
      end if;
    elsif v_confirmed > 0 then
      update public.inventory_stocks
      set confirmed_quantity = confirmed_quantity + v_confirmed
      where centre_id = p_centre_id and product_id = v_product_id;

      insert into public.inventory_movements (
        centre_id, product_id, quantity, movement_type, related_entity_id, idempotency_key, notes, created_by
      ) values (
        p_centre_id, v_product_id, v_confirmed, 'RECEIVED', v_batch_id,
        'donation:' || p_submission_id || ':rcv:' || v_product_id::text,
        'Confirmed intake batch', v_user_id
      );
      v_added_count := v_added_count + 1;
    end if;
  end loop;

  insert into public.audit_events (centre_id, actor_id, actor_label, action, entity_type, entity_id, metadata)
  values (
    p_centre_id, v_user_id, coalesce((select display_name from public.profiles where user_id = v_user_id), 'Member'),
    'DONATION_BATCH_CONFIRMED', 'donation_batch', v_batch_id,
    jsonb_build_object('submission_id', p_submission_id, 'confirmed_lines', v_added_count, 'inventory_version', v_new_version)
  );

  return jsonb_build_object(
    'batch_id', v_batch_id,
    'idempotent_replay', false,
    'confirmed_lines', v_added_count,
    'inventory_version', v_new_version
  );
end;
$$;

-- 3. approve_and_reserve_allocation: atomic coordinator-only reservation with FOR UPDATE locks
-- p_plan jsonb array: [{ household_id, request_line_id, product_id, quantity }]
create or replace function public.approve_and_reserve_allocation(
  p_centre_id uuid,
  p_strategy_id text,
  p_expected_inventory_version integer,
  p_idempotency_key text,
  p_input_snapshot jsonb,
  p_calculated_metrics jsonb,
  p_ai_recommendation jsonb,
  p_plan jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_current_version integer;
  v_existing_run_id uuid;
  v_run_id uuid;
  v_line jsonb;
  v_product_id uuid;
  v_household_id uuid;
  v_request_line_id uuid;
  v_qty integer;
  v_available integer;
  v_req_remaining integer;
  v_kit_id uuid;
  v_kit_ids jsonb := '[]'::jsonb;
  v_hh_id uuid;
begin
  -- 1. Coordinator authorization check
  if v_user_id is null or not public.is_centre_coordinator(p_centre_id) then
    raise exception 'FORBIDDEN: Coordinator role required to approve allocations' using errcode = '42501';
  end if;

  if p_idempotency_key is null or length(trim(p_idempotency_key)) = 0 then
    raise exception 'INVALID_INPUT: idempotency_key is required' using errcode = '22023';
  end if;

  -- 2. Idempotency check
  select id into v_existing_run_id
  from public.allocation_runs
  where centre_id = p_centre_id and idempotency_key = p_idempotency_key;

  if v_existing_run_id is not null then
    select inventory_version into v_current_version from public.relief_centres where id = p_centre_id;
    return jsonb_build_object(
      'allocation_run_id', v_existing_run_id,
      'idempotent_replay', true,
      'inventory_version', v_current_version
    );
  end if;

  -- 3. Lock relief centre row & check optimistic inventory_version
  select inventory_version into v_current_version
  from public.relief_centres
  where id = p_centre_id
  for update;

  if v_current_version is null then
    raise exception 'NOT_FOUND: Relief centre does not exist' using errcode = 'P0002';
  end if;

  if v_current_version <> p_expected_inventory_version then
    raise exception 'STALE_INVENTORY: Expected inventory_version %, current is %. Re-simulate before approving.',
      p_expected_inventory_version, v_current_version using errcode = '40001';
  end if;

  if jsonb_array_length(p_plan) = 0 then
    raise exception 'EMPTY_PLAN: Allocation plan contains zero positive allocations' using errcode = '22023';
  end if;

  -- 4. Lock all involved inventory_stocks rows in deterministic product_id order (deadlock-free)
  perform 1
  from public.inventory_stocks s
  where s.centre_id = p_centre_id
    and s.product_id in (
      select distinct (el->>'product_id')::uuid from jsonb_array_elements(p_plan) el
    )
  order by s.product_id
  for update;

  -- 5. Lock all involved household_requests rows in deterministic id order
  perform 1
  from public.household_requests hr
  where hr.centre_id = p_centre_id
    and hr.id in (
      select distinct (el->>'request_line_id')::uuid from jsonb_array_elements(p_plan) el
    )
  order by hr.id
  for update;

  -- 6. Create approved allocation_run record
  insert into public.allocation_runs (
    centre_id, strategy_id, inventory_version, input_snapshot, calculated_metrics,
    validation_status, ai_recommendation, approved, idempotency_key, created_by
  ) values (
    p_centre_id, p_strategy_id, v_current_version, p_input_snapshot, p_calculated_metrics,
    'VALID', p_ai_recommendation, true, p_idempotency_key, v_user_id
  ) returning id into v_run_id;

  -- 7. Create one relief_kit per distinct household in the plan
  for v_hh_id in
    select distinct (el->>'household_id')::uuid
    from jsonb_array_elements(p_plan) el
    where coalesce((el->>'quantity')::integer, 0) > 0
  loop
    if not exists (select 1 from public.households where id = v_hh_id and centre_id = p_centre_id) then
      raise exception 'INVALID_HOUSEHOLD: Household % does not belong to centre', v_hh_id using errcode = '23503';
    end if;

    insert into public.relief_kits (
      centre_id, allocation_run_id, household_id, strategy_id, status, approved_by
    ) values (
      p_centre_id, v_run_id, v_hh_id, p_strategy_id, 'APPROVED', v_user_id
    ) returning id into v_kit_id;

    v_kit_ids := v_kit_ids || to_jsonb(v_kit_id);
  end loop;

  -- 8. Validate and apply each allocation line atomically
  for v_line in select * from jsonb_array_elements(p_plan)
  loop
    v_qty := coalesce((v_line->>'quantity')::integer, 0);
    if v_qty <= 0 then
      continue;
    end if;

    v_household_id := (v_line->>'household_id')::uuid;
    v_request_line_id := (v_line->>'request_line_id')::uuid;
    v_product_id := (v_line->>'product_id')::uuid;

    -- Validate available stock
    select (confirmed_quantity - reserved_quantity - distributed_quantity) into v_available
    from public.inventory_stocks
    where centre_id = p_centre_id and product_id = v_product_id;

    if v_available is null or v_available < v_qty then
      raise exception 'INSUFFICIENT_STOCK: Product % has % available, requested %',
        v_product_id, coalesce(v_available, 0), v_qty using errcode = '23514';
    end if;

    -- Validate remaining unfulfilled household request
    select (requested_quantity - reserved_quantity - fulfilled_quantity) into v_req_remaining
    from public.household_requests
    where id = v_request_line_id
      and centre_id = p_centre_id
      and household_id = v_household_id
      and product_id = v_product_id
      and confirmation_status = 'CONFIRMED';

    if v_req_remaining is null or v_req_remaining < v_qty then
      raise exception 'OVER_ALLOCATION: Household request % has % remaining, attempted %',
        v_request_line_id, coalesce(v_req_remaining, 0), v_qty using errcode = '23514';
    end if;

    -- Find the kit created for this household in this run
    select id into v_kit_id
    from public.relief_kits
    where allocation_run_id = v_run_id and household_id = v_household_id;

    -- Insert kit item
    insert into public.relief_kit_items (
      kit_id, centre_id, product_id, request_line_id, quantity
    ) values (
      v_kit_id, p_centre_id, v_product_id, v_request_line_id, v_qty
    );

    -- Reserve inventory stock
    update public.inventory_stocks
    set reserved_quantity = reserved_quantity + v_qty
    where centre_id = p_centre_id and product_id = v_product_id;

    -- Reserve household request line
    update public.household_requests
    set reserved_quantity = reserved_quantity + v_qty
    where id = v_request_line_id;

    -- Record append-only ledger movement
    insert into public.inventory_movements (
      centre_id, product_id, quantity, movement_type, related_entity_id, idempotency_key, notes, created_by
    ) values (
      p_centre_id, v_product_id, v_qty, 'RESERVED', v_kit_id,
      'alloc:' || p_idempotency_key || ':' || v_kit_id::text || ':' || v_product_id::text,
      'Reserved for relief kit (' || p_strategy_id || ')', v_user_id
    );
  end loop;

  -- 9. Increment inventory_version atomically
  update public.relief_centres
  set inventory_version = inventory_version + 1
  where id = p_centre_id
  returning inventory_version into v_current_version;

  insert into public.audit_events (centre_id, actor_id, actor_label, action, entity_type, entity_id, metadata)
  values (
    p_centre_id, v_user_id, coalesce((select display_name from public.profiles where user_id = v_user_id), 'Coordinator'),
    'ALLOCATION_APPROVED', 'allocation_run', v_run_id,
    jsonb_build_object('strategy_id', p_strategy_id, 'kit_count', jsonb_array_length(v_kit_ids), 'inventory_version', v_current_version)
  );

  return jsonb_build_object(
    'allocation_run_id', v_run_id,
    'kit_ids', v_kit_ids,
    'idempotent_replay', false,
    'inventory_version', v_current_version
  );
end;
$$;

-- 4. mark_kit_packed: APPROVED -> PACKED (does NOT reserve stock again)
create or replace function public.mark_kit_packed(p_kit_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_kit record;
begin
  select * into v_kit from public.relief_kits where id = p_kit_id for update;
  if v_kit is null then
    raise exception 'NOT_FOUND: Kit not found' using errcode = 'P0002';
  end if;

  if v_user_id is null or not public.is_centre_member(v_kit.centre_id) then
    raise exception 'UNAUTHORIZED: Centre membership required' using errcode = '42501';
  end if;

  if v_kit.status = 'PACKED' then
    return jsonb_build_object('kit_id', p_kit_id, 'status', 'PACKED', 'idempotent_replay', true);
  end if;

  if v_kit.status <> 'APPROVED' then
    raise exception 'INVALID_STATE: Only APPROVED kits can be marked PACKED (current: %)', v_kit.status using errcode = '23514';
  end if;

  update public.relief_kits
  set status = 'PACKED', packed_by = v_user_id
  where id = p_kit_id;

  update public.relief_kit_items
  set packed_checked = true
  where kit_id = p_kit_id;

  insert into public.audit_events (centre_id, actor_id, actor_label, action, entity_type, entity_id, metadata)
  values (
    v_kit.centre_id, v_user_id, coalesce((select display_name from public.profiles where user_id = v_user_id), 'Volunteer'),
    'KIT_PACKED', 'relief_kit', p_kit_id, jsonb_build_object('household_id', v_kit.household_id)
  );

  return jsonb_build_object('kit_id', p_kit_id, 'status', 'PACKED', 'idempotent_replay', false);
end;
$$;

-- 5. mark_kit_distributed: PACKED (or APPROVED) -> DISTRIBUTED (consumes reservation exactly once)
create or replace function public.mark_kit_distributed(p_kit_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_kit record;
  v_item record;
  v_new_version integer;
begin
  select * into v_kit from public.relief_kits where id = p_kit_id for update;
  if v_kit is null then
    raise exception 'NOT_FOUND: Kit not found' using errcode = 'P0002';
  end if;

  if v_user_id is null or not public.is_centre_coordinator(v_kit.centre_id) then
    raise exception 'FORBIDDEN: Coordinator role required to confirm distribution' using errcode = '42501';
  end if;

  if v_kit.status = 'DISTRIBUTED' then
    return jsonb_build_object('kit_id', p_kit_id, 'status', 'DISTRIBUTED', 'idempotent_replay', true);
  end if;

  if v_kit.status not in ('APPROVED', 'PACKED') then
    raise exception 'INVALID_STATE: Cannot distribute kit in status %', v_kit.status using errcode = '23514';
  end if;

  for v_item in
    select * from public.relief_kit_items where kit_id = p_kit_id order by product_id
  loop
    perform 1 from public.inventory_stocks
    where centre_id = v_kit.centre_id and product_id = v_item.product_id
    for update;

    update public.inventory_stocks
    set reserved_quantity = reserved_quantity - v_item.quantity,
        distributed_quantity = distributed_quantity + v_item.quantity
    where centre_id = v_kit.centre_id and product_id = v_item.product_id;

    if v_item.request_line_id is not null then
      update public.household_requests
      set reserved_quantity = reserved_quantity - v_item.quantity,
          fulfilled_quantity = fulfilled_quantity + v_item.quantity
      where id = v_item.request_line_id;
    end if;

    insert into public.inventory_movements (
      centre_id, product_id, quantity, movement_type, related_entity_id, idempotency_key, notes, created_by
    ) values (
      v_kit.centre_id, v_item.product_id, v_item.quantity, 'DISTRIBUTED', p_kit_id,
      'dist:' || p_kit_id::text || ':' || v_item.product_id::text,
      'Distributed kit to household', v_user_id
    );
  end loop;

  update public.relief_kits
  set status = 'DISTRIBUTED', distributed_by = v_user_id
  where id = p_kit_id;

  -- Update household status if all confirmed lines are fulfilled
  update public.households h
  set request_status = case
    when not exists (
      select 1 from public.household_requests hr
      where hr.household_id = h.id
        and hr.confirmation_status = 'CONFIRMED'
        and hr.fulfilled_quantity < hr.requested_quantity
    ) then 'FULFILLED'
    else 'PARTIALLY_FULFILLED'
  end
  where h.id = v_kit.household_id;

  update public.relief_centres
  set inventory_version = inventory_version + 1
  where id = v_kit.centre_id
  returning inventory_version into v_new_version;

  insert into public.audit_events (centre_id, actor_id, actor_label, action, entity_type, entity_id, metadata)
  values (
    v_kit.centre_id, v_user_id, coalesce((select display_name from public.profiles where user_id = v_user_id), 'Coordinator'),
    'KIT_DISTRIBUTED', 'relief_kit', p_kit_id, jsonb_build_object('household_id', v_kit.household_id, 'inventory_version', v_new_version)
  );

  return jsonb_build_object('kit_id', p_kit_id, 'status', 'DISTRIBUTED', 'idempotent_replay', false, 'inventory_version', v_new_version);
end;
$$;

-- 6. cancel_undistributed_kit: APPROVED/PACKED -> CANCELLED (releases stock exactly once)
create or replace function public.cancel_undistributed_kit(p_kit_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_kit record;
  v_item record;
  v_new_version integer;
begin
  select * into v_kit from public.relief_kits where id = p_kit_id for update;
  if v_kit is null then
    raise exception 'NOT_FOUND: Kit not found' using errcode = 'P0002';
  end if;

  if v_user_id is null or not public.is_centre_coordinator(v_kit.centre_id) then
    raise exception 'FORBIDDEN: Coordinator role required to cancel kits' using errcode = '42501';
  end if;

  if v_kit.status = 'CANCELLED' then
    return jsonb_build_object('kit_id', p_kit_id, 'status', 'CANCELLED', 'idempotent_replay', true);
  end if;

  if v_kit.status not in ('APPROVED', 'PACKED') then
    raise exception 'INVALID_STATE: Cannot cancel kit in status % (already distributed kits cannot be cancelled)', v_kit.status using errcode = '23514';
  end if;

  for v_item in
    select * from public.relief_kit_items where kit_id = p_kit_id order by product_id
  loop
    perform 1 from public.inventory_stocks
    where centre_id = v_kit.centre_id and product_id = v_item.product_id
    for update;

    update public.inventory_stocks
    set reserved_quantity = reserved_quantity - v_item.quantity
    where centre_id = v_kit.centre_id and product_id = v_item.product_id;

    if v_item.request_line_id is not null then
      update public.household_requests
      set reserved_quantity = reserved_quantity - v_item.quantity
      where id = v_item.request_line_id;
    end if;

    insert into public.inventory_movements (
      centre_id, product_id, quantity, movement_type, related_entity_id, idempotency_key, notes, created_by
    ) values (
      v_kit.centre_id, v_item.product_id, v_item.quantity, 'RELEASED', p_kit_id,
      'rel:' || p_kit_id::text || ':' || v_item.product_id::text,
      'Released reservation from cancelled undistributed kit', v_user_id
    );
  end loop;

  update public.relief_kits
  set status = 'CANCELLED', cancelled_by = v_user_id
  where id = p_kit_id;

  update public.relief_centres
  set inventory_version = inventory_version + 1
  where id = v_kit.centre_id
  returning inventory_version into v_new_version;

  insert into public.audit_events (centre_id, actor_id, actor_label, action, entity_type, entity_id, metadata)
  values (
    v_kit.centre_id, v_user_id, coalesce((select display_name from public.profiles where user_id = v_user_id), 'Coordinator'),
    'KIT_CANCELLED', 'relief_kit', p_kit_id, jsonb_build_object('household_id', v_kit.household_id, 'inventory_version', v_new_version)
  );

  return jsonb_build_object('kit_id', p_kit_id, 'status', 'CANCELLED', 'idempotent_replay', false, 'inventory_version', v_new_version);
end;
$$;

-- 7. reserve_ai_quota: atomic DB-backed per-user and per-project daily AI rate limit
create or replace function public.reserve_ai_quota(
  p_centre_id uuid,
  p_user_limit integer,
  p_project_limit integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_today date := (now() at time zone 'utc')::date;
  v_user_count integer;
  v_project_count integer;
begin
  if v_user_id is null or not public.is_centre_member(p_centre_id) then
    raise exception 'UNAUTHORIZED: Authenticated centre member required for live AI' using errcode = '42501';
  end if;

  -- Upsert & lock user quota row
  insert into public.ai_quota_usage (quota_date, scope_type, scope_id, request_count)
  values (v_today, 'USER', v_user_id::text, 0)
  on conflict (quota_date, scope_type, scope_id) do nothing;

  -- Upsert & lock project quota row
  insert into public.ai_quota_usage (quota_date, scope_type, scope_id, request_count)
  values (v_today, 'PROJECT', 'global', 0)
  on conflict (quota_date, scope_type, scope_id) do nothing;

  select request_count into v_user_count
  from public.ai_quota_usage
  where quota_date = v_today and scope_type = 'USER' and scope_id = v_user_id::text
  for update;

  select request_count into v_project_count
  from public.ai_quota_usage
  where quota_date = v_today and scope_type = 'PROJECT' and scope_id = 'global'
  for update;

  if v_user_count >= p_user_limit then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'USER_DAILY_QUOTA_EXCEEDED',
      'user_count', v_user_count,
      'user_limit', p_user_limit,
      'project_count', v_project_count,
      'project_limit', p_project_limit
    );
  end if;

  if v_project_count >= p_project_limit then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'PROJECT_DAILY_QUOTA_EXCEEDED',
      'user_count', v_user_count,
      'user_limit', p_user_limit,
      'project_count', v_project_count,
      'project_limit', p_project_limit
    );
  end if;

  update public.ai_quota_usage
  set request_count = request_count + 1, updated_at = now()
  where quota_date = v_today and scope_type = 'USER' and scope_id = v_user_id::text;

  update public.ai_quota_usage
  set request_count = request_count + 1, updated_at = now()
  where quota_date = v_today and scope_type = 'PROJECT' and scope_id = 'global';

  return jsonb_build_object(
    'allowed', true,
    'user_count', v_user_count + 1,
    'user_limit', p_user_limit,
    'project_count', v_project_count + 1,
    'project_limit', p_project_limit
  );
end;
$$;

-- Restrict RPC execute grants strictly to authenticated users
revoke all on function public.get_inventory_balances(uuid) from public;
grant execute on function public.get_inventory_balances(uuid) to authenticated;

revoke all on function public.confirm_donation_batch(uuid, text, text, text, jsonb) from public;
grant execute on function public.confirm_donation_batch(uuid, text, text, text, jsonb) to authenticated;

revoke all on function public.approve_and_reserve_allocation(uuid, text, integer, text, jsonb, jsonb, jsonb, jsonb) from public;
grant execute on function public.approve_and_reserve_allocation(uuid, text, integer, text, jsonb, jsonb, jsonb, jsonb) to authenticated;

revoke all on function public.mark_kit_packed(uuid) from public;
grant execute on function public.mark_kit_packed(uuid) to authenticated;

revoke all on function public.mark_kit_distributed(uuid) from public;
grant execute on function public.mark_kit_distributed(uuid) to authenticated;

revoke all on function public.cancel_undistributed_kit(uuid) from public;
grant execute on function public.cancel_undistributed_kit(uuid) to authenticated;

revoke all on function public.reserve_ai_quota(uuid, integer, integer) from public;
grant execute on function public.reserve_ai_quota(uuid, integer, integer) to authenticated;
