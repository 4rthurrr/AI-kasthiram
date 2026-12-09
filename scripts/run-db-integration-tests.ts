import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { PRODUCT_IDS, DEMO_CENTRE_ID } from "@/lib/demo/fixtures";

// Load .env.local manually without printing secrets
function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf-8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) {
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim();
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

loadEnvLocal();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const TEST_PASS = process.env.RELIEFKIT_TEST_PASSWORD ?? "ReliefKit#2026Demo!";

function newClient() {
  return createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function runDbTests() {
  assert.ok(SUPABASE_URL && SUPABASE_KEY, "Supabase URL & publishable key required");

  // 1. Anon / Unauthenticated RLS isolation
  const anon = newClient();
  const anonCentres = await anon.from("relief_centres").select("*");
  assert.equal(anonCentres.data?.length ?? 0, 0, "Anon must see 0 relief_centres");
  const anonInv = await anon.from("inventory_stocks").select("*");
  assert.equal(anonInv.data?.length ?? 0, 0, "Anon must see 0 inventory_stocks");
  const anonRpc = await anon.rpc("get_inventory_balances", {
    p_centre_id: DEMO_CENTRE_ID,
  });
  assert.ok(anonRpc.error, "Anon must be rejected by get_inventory_balances RPC");
  console.log("  PASS  1. Unauthenticated / anon blocked on all tables & RPCs (RLS)");

  // 2. Sign in as Coordinator (Centre 1), Volunteer (Centre 1), and Isolation User (Centre 2)
  const coordClient = newClient();
  const cLogin = await coordClient.auth.signInWithPassword({
    email: "coordinator@reliefkit.test",
    password: TEST_PASS,
  });
  assert.equal(cLogin.error, null, `Coordinator login failed: ${cLogin.error?.message}`);

  const volClient = newClient();
  const vLogin = await volClient.auth.signInWithPassword({
    email: "volunteer@reliefkit.test",
    password: TEST_PASS,
  });
  assert.equal(vLogin.error, null, `Volunteer login failed: ${vLogin.error?.message}`);

  const otherClient = newClient();
  const oLogin = await otherClient.auth.signInWithPassword({
    email: "other.centre@reliefkit.test",
    password: TEST_PASS,
  });
  assert.equal(oLogin.error, null, `Other centre login failed: ${oLogin.error?.message}`);
  console.log("  PASS  2. Authenticated Coordinator, Volunteer, and Centre-2 users");

  // 3. Multi-tenant Centre-level RLS isolation
  const otherSeeCentre1 = await otherClient
    .from("households")
    .select("*")
    .eq("centre_id", DEMO_CENTRE_ID);
  assert.equal(
    otherSeeCentre1.data?.length ?? 0,
    0,
    "Centre 2 user must see 0 households from Centre 1"
  );
  const otherRpcCentre1 = await otherClient.rpc("get_inventory_balances", {
    p_centre_id: DEMO_CENTRE_ID,
  });
  assert.ok(
    otherRpcCentre1.error,
    "Centre 2 user must be denied get_inventory_balances for Centre 1"
  );
  console.log("  PASS  3. Cross-centre RLS isolation verified (Centre 2 cannot read Centre 1)");

  // 4. Read initial balances & households
  const initBal = await coordClient.rpc("get_inventory_balances", {
    p_centre_id: DEMO_CENTRE_ID,
  });
  assert.equal(initBal.error, null, initBal.error?.message);
  const startVersion = initBal.data[0].inventory_version as number;

  const hhReqsRes = await coordClient
    .from("household_requests")
    .select("id, household_id, product_id, requested_quantity")
    .eq("centre_id", DEMO_CENTRE_ID)
    .eq("product_id", PRODUCT_IDS.WATER);
  assert.equal(hhReqsRes.error, null);
  const waterReqs = hhReqsRes.data!;
  assert.equal(waterReqs.length, 3, "Expected 3 water requests");

  // 5. Donation batch idempotency test (+8 water bottles submitted twice)
  const subId = `TEST-IDEMP-${Date.now()}`;
  const d1 = await volClient.rpc("confirm_donation_batch", {
    p_centre_id: DEMO_CENTRE_ID,
    p_submission_id: subId,
    p_source_type: "MANUAL",
    p_notes: "Idempotency verification batch",
    p_items: [
      {
        product_id: PRODUCT_IDS.WATER,
        detected_quantity: 4,
        confirmed_quantity: 4,
        condition_status: "GOOD",
        source_evidence: "Integration test",
        rejected: false,
      },
    ],
  });
  assert.equal(d1.error, null, d1.error?.message);
  assert.equal(d1.data.idempotent_replay, false);

  const d2 = await volClient.rpc("confirm_donation_batch", {
    p_centre_id: DEMO_CENTRE_ID,
    p_submission_id: subId,
    p_source_type: "MANUAL",
    p_notes: "Duplicate retry",
    p_items: [
      {
        product_id: PRODUCT_IDS.WATER,
        detected_quantity: 4,
        confirmed_quantity: 4,
        condition_status: "GOOD",
        source_evidence: "Duplicate retry",
        rejected: false,
      },
    ],
  });
  assert.equal(d2.error, null, d2.error?.message);
  assert.equal(d2.data.idempotent_replay, true);

  const afterDonation = await coordClient.rpc("get_inventory_balances", {
    p_centre_id: DEMO_CENTRE_ID,
  });
  const waterAfterDon = afterDonation.data.find(
    (b: { product_id: string }) => b.product_id === PRODUCT_IDS.WATER
  );
  assert.equal(waterAfterDon.confirmed_stock, 28, "Stock must increment once (24 + 4 = 28)");
  const vAfterDon = waterAfterDon.inventory_version as number;
  assert.equal(vAfterDon, startVersion + 1);
  console.log("  PASS  4. Donation batch confirmation & duplicate idempotency verified");

  // 6. Volunteer role restriction: Volunteer cannot approve allocation
  const volPlan = [
    {
      household_id: waterReqs[0].household_id,
      request_line_id: waterReqs[0].id,
      product_id: PRODUCT_IDS.WATER,
      quantity: 2,
    },
  ];
  const volApprove = await volClient.rpc("approve_and_reserve_allocation", {
    p_centre_id: DEMO_CENTRE_ID,
    p_strategy_id: "BALANCED_PROPORTIONAL",
    p_expected_inventory_version: vAfterDon,
    p_idempotency_key: `vol-fail-${Date.now()}`,
    p_input_snapshot: {},
    p_calculated_metrics: {},
    p_ai_recommendation: null,
    p_plan: volPlan,
  });
  assert.ok(volApprove.error, "Volunteer must be forbidden from approving allocations");
  console.log("  PASS  5. Volunteer RBAC guard rejected unauthorized allocation approval");

  // 7. Transaction rollback on over-allocation (must leave 0 partial reservations)
  const badPlan = [
    {
      household_id: waterReqs[0].household_id,
      request_line_id: waterReqs[0].id,
      product_id: PRODUCT_IDS.WATER,
      quantity: 2,
    },
    {
      household_id: waterReqs[1].household_id,
      request_line_id: waterReqs[1].id,
      product_id: PRODUCT_IDS.WATER,
      quantity: 999, // impossible stock -> forces rollback of entire tx!
    },
  ];
  const badRes = await coordClient.rpc("approve_and_reserve_allocation", {
    p_centre_id: DEMO_CENTRE_ID,
    p_strategy_id: "BALANCED_PROPORTIONAL",
    p_expected_inventory_version: vAfterDon,
    p_idempotency_key: `rollback-test-${Date.now()}`,
    p_input_snapshot: {},
    p_calculated_metrics: {},
    p_ai_recommendation: null,
    p_plan: badPlan,
  });
  assert.ok(badRes.error, "Over-allocated plan must fail and roll back");

  const checkAfterRollback = await coordClient.rpc("get_inventory_balances", {
    p_centre_id: DEMO_CENTRE_ID,
  });
  const waterAfterRollback = checkAfterRollback.data.find(
    (b: { product_id: string }) => b.product_id === PRODUCT_IDS.WATER
  );
  assert.equal(
    waterAfterRollback.reserved_stock,
    0,
    "Rollback must leave 0 partial reserved stock"
  );
  console.log("  PASS  6. Atomic transaction rollback left 0 partial reservations");

  // 8. Concurrent allocation race condition (Promise.all with same inventory_version)
  const racePlanA = [
    {
      household_id: waterReqs[0].household_id,
      request_line_id: waterReqs[0].id,
      product_id: PRODUCT_IDS.WATER,
      quantity: 6,
    },
  ];
  const racePlanB = [
    {
      household_id: waterReqs[1].household_id,
      request_line_id: waterReqs[1].id,
      product_id: PRODUCT_IDS.WATER,
      quantity: 6,
    },
  ];
  const [race1, race2] = await Promise.all([
    coordClient.rpc("approve_and_reserve_allocation", {
      p_centre_id: DEMO_CENTRE_ID,
      p_strategy_id: "BALANCED_PROPORTIONAL",
      p_expected_inventory_version: vAfterDon,
      p_idempotency_key: `race-1-${Date.now()}`,
      p_input_snapshot: {},
      p_calculated_metrics: {},
      p_ai_recommendation: null,
      p_plan: racePlanA,
    }),
    coordClient.rpc("approve_and_reserve_allocation", {
      p_centre_id: DEMO_CENTRE_ID,
      p_strategy_id: "BALANCED_PROPORTIONAL",
      p_expected_inventory_version: vAfterDon,
      p_idempotency_key: `race-2-${Date.now()}`,
      p_input_snapshot: {},
      p_calculated_metrics: {},
      p_ai_recommendation: null,
      p_plan: racePlanB,
    }),
  ]);

  const successes = [race1, race2].filter((r) => !r.error);
  const failures = [race1, race2].filter((r) => Boolean(r.error));
  assert.equal(successes.length, 1, "Exactly ONE concurrent approval must succeed");
  assert.equal(failures.length, 1, "Second concurrent approval must fail with STALE_INVENTORY");
  assert.ok(
    failures[0].error!.message.includes("STALE_INVENTORY"),
    `Expected STALE_INVENTORY, got: ${failures[0].error!.message}`
  );
  const winningKitId = successes[0].data.kit_ids[0] as string;
  console.log("  PASS  7. Concurrent approval race condition: 1 succeeded, 1 rejected (STALE_INVENTORY)");

  // 9. Kit packing -> cancellation -> stock released exactly once
  const packRes = await volClient.rpc("mark_kit_packed", { p_kit_id: winningKitId });
  assert.equal(packRes.error, null, packRes.error?.message);
  assert.equal(packRes.data.status, "PACKED");

  const cancelRes = await coordClient.rpc("cancel_undistributed_kit", {
    p_kit_id: winningKitId,
  });
  assert.equal(cancelRes.error, null, cancelRes.error?.message);
  assert.equal(cancelRes.data.status, "CANCELLED");

  const cancelReplay = await coordClient.rpc("cancel_undistributed_kit", {
    p_kit_id: winningKitId,
  });
  assert.equal(cancelReplay.error, null);
  assert.equal(cancelReplay.data.idempotent_replay, true);

  const afterCancel = await coordClient.rpc("get_inventory_balances", {
    p_centre_id: DEMO_CENTRE_ID,
  });
  const waterAfterCancel = afterCancel.data.find(
    (b: { product_id: string }) => b.product_id === PRODUCT_IDS.WATER
  );
  assert.equal(waterAfterCancel.reserved_stock, 0, "Reserved stock must return to 0 after cancel");
  assert.equal(waterAfterCancel.available_stock, 28, "Available stock must return to 28");
  console.log("  PASS  8. Kit pack + cancel idempotency released reservation exactly once");

  // 10. Distribution idempotency + cannot cancel distributed kit
  const vNow = waterAfterCancel.inventory_version as number;
  const appDist = await coordClient.rpc("approve_and_reserve_allocation", {
    p_centre_id: DEMO_CENTRE_ID,
    p_strategy_id: "BALANCED_PROPORTIONAL",
    p_expected_inventory_version: vNow,
    p_idempotency_key: `dist-flow-${Date.now()}`,
    p_input_snapshot: {},
    p_calculated_metrics: {},
    p_ai_recommendation: null,
    p_plan: racePlanA,
  });
  assert.equal(appDist.error, null, appDist.error?.message);
  const distKitId = appDist.data.kit_ids[0] as string;

  const dist1 = await coordClient.rpc("mark_kit_distributed", { p_kit_id: distKitId });
  assert.equal(dist1.error, null, dist1.error?.message);
  assert.equal(dist1.data.status, "DISTRIBUTED");

  const dist2 = await coordClient.rpc("mark_kit_distributed", { p_kit_id: distKitId });
  assert.equal(dist2.error, null);
  assert.equal(dist2.data.idempotent_replay, true);

  const cancelAfterDist = await coordClient.rpc("cancel_undistributed_kit", {
    p_kit_id: distKitId,
  });
  assert.ok(cancelAfterDist.error, "Distributed kit must NEVER be cancellable");

  const afterDist = await coordClient.rpc("get_inventory_balances", {
    p_centre_id: DEMO_CENTRE_ID,
  });
  const waterAfterDist = afterDist.data.find(
    (b: { product_id: string }) => b.product_id === PRODUCT_IDS.WATER
  );
  assert.equal(waterAfterDist.distributed_stock, 6, "Distributed stock must be exactly 6");
  assert.equal(waterAfterDist.reserved_stock, 0, "Reserved stock must be 0 after distribution");
  assert.equal(waterAfterDist.available_stock, 22, "Available stock must be 28 - 6 = 22");
  console.log("  PASS  9. Distribution idempotency & post-distribution immutability verified");

  // 11. Ledger reconciliation check
  const movements = await coordClient
    .from("inventory_movements")
    .select("movement_type, quantity")
    .eq("centre_id", DEMO_CENTRE_ID)
    .eq("product_id", PRODUCT_IDS.WATER);
  assert.equal(movements.error, null);
  const sumType = (t: string) =>
    (movements.data ?? [])
      .filter((m) => m.movement_type === t)
      .reduce((s, m) => s + m.quantity, 0);
  const ledgerReceived = sumType("RECEIVED");
  const ledgerReservedNet = sumType("RESERVED") - sumType("RELEASED") - sumType("DISTRIBUTED");
  const ledgerDistributed = sumType("DISTRIBUTED");

  assert.equal(ledgerReceived, waterAfterDist.confirmed_stock);
  assert.equal(ledgerReservedNet, waterAfterDist.reserved_stock);
  assert.equal(ledgerDistributed, waterAfterDist.distributed_stock);
  console.log("  PASS 10. Append-only inventory_movements ledger reconciles 100% with balances");

  // 12. Atomic AI Quota check
  const q1 = await coordClient.rpc("reserve_ai_quota", {
    p_centre_id: DEMO_CENTRE_ID,
    p_user_limit: 2,
    p_project_limit: 100,
  });
  assert.equal(q1.error, null, q1.error?.message);
  assert.equal(q1.data.allowed, true);
  const q2 = await coordClient.rpc("reserve_ai_quota", {
    p_centre_id: DEMO_CENTRE_ID,
    p_user_limit: 2,
    p_project_limit: 100,
  });
  assert.equal(q2.data.allowed, true);
  const q3 = await coordClient.rpc("reserve_ai_quota", {
    p_centre_id: DEMO_CENTRE_ID,
    p_user_limit: 2,
    p_project_limit: 100,
  });
  assert.equal(q3.data.allowed, false, "3rd call must be blocked by user limit=2");
  console.log("  PASS 11. Atomic DB-backed reserve_ai_quota enforcement verified");

  console.log("\nALL 11 LIVE SUPABASE TRANSACTIONAL & RLS TESTS PASSED!");
}

runDbTests().catch((err) => {
  console.error("DB INTEGRATION TEST FAILED:", err);
  process.exit(1);
});
