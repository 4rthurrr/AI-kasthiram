-- ============================================================================
-- ReliefKit AI — Reproducible Synthetic Flood-Relief Seed Data
-- Contains ONLY fictional relief centre records and anonymous household codes.
-- Matches Section 15 Required Demonstration Scenario.
-- ============================================================================

do $$
declare
  v_centre_id uuid := '11111111-1111-4111-8111-111111111111';
  v_centre_2_id uuid := '22222222-2222-4222-8222-222222222222';
  v_prod_rice uuid := '11111111-0001-4000-8000-000000000001';
  v_prod_water uuid := '11111111-0001-4000-8000-000000000002';
  v_prod_biscuits uuid := '11111111-0001-4000-8000-000000000003';
  v_prod_soap uuid := '11111111-0001-4000-8000-000000000004';
  v_prod_diapers_m uuid := '11111111-0001-4000-8000-000000000005';
  v_prod_diapers_l uuid := '11111111-0001-4000-8000-000000000006';
  v_batch_id uuid := '11111111-0002-4000-8000-000000000001';
  v_hh_a uuid := '11111111-0003-4000-8000-000000000001';
  v_hh_b uuid := '11111111-0003-4000-8000-000000000002';
  v_hh_c uuid := '11111111-0003-4000-8000-000000000003';
begin
  -- Primary synthetic relief centre (Kelaniya Flood Relief Hub — Fictional)
  insert into public.relief_centres (id, slug, name, location_label, status, inventory_version)
  values (
    v_centre_id,
    'kelaniya-station-01',
    'Kelaniya Community Hall Relief Station (Synthetic Demo)',
    'Gampaha District — Synthetic Training Centre',
    'ACTIVE',
    1
  ) on conflict (id) do nothing;

  -- Secondary isolated relief centre (for multi-tenant RLS isolation testing)
  insert into public.relief_centres (id, slug, name, location_label, status, inventory_version)
  values (
    v_centre_2_id,
    'ratnapura-station-02',
    'Ratnapura Isolation Test Station (Synthetic)',
    'Sabaragamuwa — RLS Isolation Test Centre',
    'STANDBY',
    1
  ) on conflict (id) do nothing;

  -- Normalized Products
  insert into public.products (id, centre_id, sku, name, category, distribution_unit, package_quantity, base_unit, requires_cooking, compatibility_tag)
  values
    (v_prod_rice, v_centre_id, 'RICE-1KG', 'White Samba Rice (1 kg sealed packet)', 'STAPLE_FOOD', '1 kg packet', 1, 'kg', true, null),
    (v_prod_water, v_centre_id, 'WATER-500ML', 'Bottled Drinking Water (500 ml sealed)', 'DRINKING_WATER', '500 ml bottle', 0.5, 'L', false, null),
    (v_prod_biscuits, v_centre_id, 'BISC-PKT', 'Cream Cracker Biscuits (Ready-to-eat packet)', 'READY_TO_EAT', 'packet', 1, 'packet', false, null),
    (v_prod_soap, v_centre_id, 'SOAP-BAR', 'Antiseptic Hygiene Soap (Individual bar)', 'HYGIENE', 'bar', 1, 'bar', false, null),
    (v_prod_diapers_m, v_centre_id, 'DIAPER-M', 'Infant Diapers — Size M (Confirmed suitable)', 'INFANT_CARE', 'piece', 1, 'piece', false, 'diaper-size-m'),
    (v_prod_diapers_l, v_centre_id, 'DIAPER-L', 'Infant Diapers — Size L', 'INFANT_CARE', 'piece', 1, 'piece', false, 'diaper-size-l')
  on conflict (id) do nothing;

  -- Seed Donation Batch
  insert into public.donation_batches (id, centre_id, submission_id, source_type, verification_status, notes, confirmed_at)
  values (
    v_batch_id, v_centre_id, 'SEED-SCENARIO-001', 'SEED', 'CONFIRMED',
    'Initial synthetic demonstration stock (Section 15 benchmark scenario)', now()
  ) on conflict (id) do nothing;

  -- Seed Donation Items
  insert into public.donation_items (batch_id, centre_id, product_id, detected_quantity, confirmed_quantity, condition_status, verification_status, source_evidence)
  values
    (v_batch_id, v_centre_id, v_prod_rice, 20, 20, 'GOOD', 'CONFIRMED', 'Seeded physical table manifest: 20 sealed 1 kg rice packets'),
    (v_batch_id, v_centre_id, v_prod_water, 24, 24, 'GOOD', 'CONFIRMED', 'Seeded physical table manifest: 24 sealed 500 ml bottles (12 L)'),
    (v_batch_id, v_centre_id, v_prod_biscuits, 10, 10, 'GOOD', 'CONFIRMED', 'Seeded physical table manifest: 10 ready-to-eat biscuit packets'),
    (v_batch_id, v_centre_id, v_prod_soap, 8, 8, 'GOOD', 'CONFIRMED', 'Seeded physical table manifest: 8 soap bars'),
    (v_batch_id, v_centre_id, v_prod_diapers_m, 20, 20, 'GOOD', 'CONFIRMED', 'Seeded physical table manifest: 20 Size M infant diapers')
  on conflict do nothing;

  -- Seed Inventory Stocks
  insert into public.inventory_stocks (centre_id, product_id, confirmed_quantity, reserved_quantity, distributed_quantity, rejected_quantity)
  values
    (v_centre_id, v_prod_rice, 20, 0, 0, 0),
    (v_centre_id, v_prod_water, 24, 0, 0, 0),
    (v_centre_id, v_prod_biscuits, 10, 0, 0, 0),
    (v_centre_id, v_prod_soap, 8, 0, 0, 0),
    (v_centre_id, v_prod_diapers_m, 20, 0, 0, 0),
    (v_centre_id, v_prod_diapers_l, 0, 0, 0, 0)
  on conflict (centre_id, product_id) do nothing;

  -- Append-only ledger seed entries (reconciles 1:1 with inventory_stocks)
  insert into public.inventory_movements (centre_id, product_id, quantity, movement_type, related_entity_id, idempotency_key, notes)
  values
    (v_centre_id, v_prod_rice, 20, 'RECEIVED', v_batch_id, 'seed:001:rice', 'Initial confirmed donation stock'),
    (v_centre_id, v_prod_water, 24, 'RECEIVED', v_batch_id, 'seed:001:water', 'Initial confirmed donation stock'),
    (v_centre_id, v_prod_biscuits, 10, 'RECEIVED', v_batch_id, 'seed:001:biscuits', 'Initial confirmed donation stock'),
    (v_centre_id, v_prod_soap, 8, 'RECEIVED', v_batch_id, 'seed:001:soap', 'Initial confirmed donation stock'),
    (v_centre_id, v_prod_diapers_m, 20, 'RECEIVED', v_batch_id, 'seed:001:diapers-m', 'Initial confirmed donation stock')
  on conflict (centre_id, idempotency_key) do nothing;

  -- Anonymous Households (Equal approved priority = 2)
  insert into public.households (id, centre_id, household_code, reported_household_size, request_order, approved_priority, request_status, notes)
  values
    (v_hh_a, v_centre_id, 'HH-A', 4, 1, 2, 'CONFIRMED', 'Synthetic household with infant requiring Size M diapers'),
    (v_hh_b, v_centre_id, 'HH-B', 5, 2, 2, 'CONFIRMED', 'Synthetic household explicitly reporting no cooking facilities due to flooding'),
    (v_hh_c, v_centre_id, 'HH-C', 6, 3, 2, 'CONFIRMED', 'Synthetic household with standard dry-ration and water requirements')
  on conflict (id) do nothing;

  -- Household Requests (exact quantities in discrete distribution units)
  insert into public.household_requests (centre_id, household_id, product_id, requested_quantity, distribution_unit, compatibility_tag, source_evidence, confirmation_status)
  values
    -- Household A: 5 kg rice, 4 L water (8x500ml), 2 biscuits, 2 soap, 10 Size M diapers
    (v_centre_id, v_hh_a, v_prod_rice, 5, '1 kg packet', null, 'Verified Sinhala/English intake: 5 kg rice', 'CONFIRMED'),
    (v_centre_id, v_hh_a, v_prod_water, 8, '500 ml bottle', null, 'Verified intake: 4 L drinking water (8 x 500 ml)', 'CONFIRMED'),
    (v_centre_id, v_hh_a, v_prod_biscuits, 2, 'packet', null, 'Verified intake: 2 biscuit packets', 'CONFIRMED'),
    (v_centre_id, v_hh_a, v_prod_soap, 2, 'bar', null, 'Verified intake: 2 soap bars', 'CONFIRMED'),
    (v_centre_id, v_hh_a, v_prod_diapers_m, 10, 'piece', 'diaper-size-m', 'Verified intake: 10 infant diapers (Size M confirmed)', 'CONFIRMED'),
    -- Household B: 6 L water (12x500ml), 6 biscuits, 3 soap (NO rice due to no cooking facilities)
    (v_centre_id, v_hh_b, v_prod_water, 12, '500 ml bottle', null, 'Verified Tamil/English intake: 6 L water (12 x 500 ml)', 'CONFIRMED'),
    (v_centre_id, v_hh_b, v_prod_biscuits, 6, 'packet', null, 'Verified intake: 6 ready-to-eat biscuit packets (no cooking)', 'CONFIRMED'),
    (v_centre_id, v_hh_b, v_prod_soap, 3, 'bar', null, 'Verified intake: 3 soap bars', 'CONFIRMED'),
    -- Household C: 10 kg rice, 6 L water (12x500ml), 2 biscuits, 3 soap
    (v_centre_id, v_hh_c, v_prod_rice, 10, '1 kg packet', null, 'Verified intake: 10 kg rice', 'CONFIRMED'),
    (v_centre_id, v_hh_c, v_prod_water, 12, '500 ml bottle', null, 'Verified intake: 6 L drinking water (12 x 500 ml)', 'CONFIRMED'),
    (v_centre_id, v_hh_c, v_prod_biscuits, 2, 'packet', null, 'Verified intake: 2 biscuit packets', 'CONFIRMED'),
    (v_centre_id, v_hh_c, v_prod_soap, 3, 'bar', null, 'Verified intake: 3 soap bars', 'CONFIRMED')
  on conflict (household_id, product_id) do nothing;

  -- Household Operational Constraints
  insert into public.household_constraints (centre_id, household_id, constraint_type, label, excluded_requires_cooking, required_compatibility_tags, source_evidence, approved)
  values
    (v_centre_id, v_hh_a, 'PRODUCT_COMPATIBILITY', 'Infant diapers must be Size M only', false, array['diaper-size-m'], 'Explicitly specified Size M diapers in verified household request', true),
    (v_centre_id, v_hh_b, 'NO_COOKING_FACILITIES', 'No cooking facilities available — exclude uncooked staples', true, '{}', 'Household explicitly reported flooded kitchen with no gas/stove access', true)
  on conflict do nothing;

  -- Initial Audit Event
  insert into public.audit_events (centre_id, actor_label, action, entity_type, entity_id, metadata)
  values (
    v_centre_id, 'System Seed', 'CENTRE_INITIALIZED', 'relief_centre', v_centre_id,
    jsonb_build_object('scenario', 'DevFest AI Kasthiram Synthetic Flood Demo', 'households', 3, 'products', 6)
  );
end $$;
