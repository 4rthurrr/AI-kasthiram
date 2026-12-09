# ReliefKit AI — Automated Testing, Concurrency & Benchmark Report

**Date:** December 9, 2026  
**Team:** HTTP 503  
**Environment:** Node.js v24.16.0 · npm 11.13.0 · Next.js 15.5.29 · Supabase PostgreSQL (`ap-south-1`)

---

## 1. Build, Static Analysis & Security Checks

| Check | Command | Result | Details |
|---|---|---|---|
| TypeScript Strict Check | `npx tsc --noEmit` | **PASS** | 0 type errors across all app routes, API handlers, AI modules, and schemas |
| ESLint Check | `npm run lint` | **PASS** | 0 warnings, 0 errors |
| Production Build | `npm run build` | **PASS** | Compiled in 14.6s; all 13 pages & 10 API route handlers generated cleanly |
| Repository Secret Scan | Regex scan across tracked files | **PASS** | 0 secrets, API keys, or service-role keys found |
| Submission Character Validator | `npm run validate:submission` | **PASS** | 15/15 official DevFest Sri Lanka 2026 fields within min/max bounds |

---

## 2. Deterministic Allocation & AI Safeguard Unit Tests (`npm test`)

Executed via `tsx scripts/run-tests.ts` (note: Windows Application Control / WDAC blocked Rollup's unsigned native `.node` addon used by Vitest locally, so the exact test suite was executed via `tsx` while maintaining full `vitest.config.ts` and `tests/unit/*.test.ts` compatibility for Linux/CI environments).

**Result: 15 passed, 0 failed.**

| # | Test Case | Status |
|---|---|---|
| 1 | Section 15 canonical flood scenario: FCFS (33.33%) vs Balanced Proportional (75.00%) computed from input data | PASS |
| 2 | Adaptive resupply: +8 × 500 ml water bottles (+4 L) eliminates shortage & yields 3/3 complete kits | PASS |
| 3 | Hard constraint enforcement: `NO_COOKING_FACILITIES` blocks uncooked rice for HH-B | PASS |
| 4 | Product compatibility: Size M vs Size L infant diapers are never treated as interchangeable | PASS |
| 5 | Unit compatibility: rejects mismatched distribution units without splitting sealed packages | PASS |
| 6 | Edge cases: zero stock, zero demand, and expired/rejected stock produce 0 NaNs & valid conservation | PASS |
| 7 | Coordinator priority ordering: Priority 1 household satisfied before Priority 2 without inversion | PASS |
| 8 | Exact discrete integer max-min optimum on asymmetric edge case (`d=[2,2,100], S=10` → `[1,1,8]`, 8% floor) | PASS |
| 9 | Double-fulfilment prevention: already fulfilled/reserved demand excluded from reallocation | PASS |
| 10 | Determinism: identical inputs produce bit-for-bit identical allocations across repeated runs | PASS |
| 11 | Gemini Tool Executor: all 7 allowlisted read-only planning tools execute cleanly | PASS |
| 12 | Prompt injection / privilege defense: blocks unauthorized mutating calls (`approve_and_reserve_allocation`, `execute_sql`) | PASS |
| 13 | Argument validation: rejects invented strategy IDs and hallucinated simulation IDs | PASS |
| 14 | Public Demo Mode planner: executes real tools locally & labels output `RECORDED_DEMO` | PASS |
| 15 | Zod runtime validation: accepts valid AI JSON payloads and rejects malformed extractions | PASS |

---

## 3. Live Supabase PostgreSQL Concurrency, Transaction & RLS Tests (`npm run test:db`)

Executed directly against the live hosted Supabase project `reliefkit-ai` (`ztzbczstrbxvdlkhincc`, Region `ap-south-1`).

**Result: 11 passed, 0 failed.**

| # | Live Database Test | Verified Outcome |
|---|---|---|
| 1 | Unauthenticated / anon table & RPC access | Blocked (0 rows returned; RPC rejected by RLS) |
| 2 | Supabase Auth sign-in for Coordinator, Volunteer & Centre-2 users | Verified live JWT sessions |
| 3 | Cross-centre multi-tenant RLS isolation | Centre 2 user receives 0 rows and RPC denial on Centre 1 |
| 4 | `confirm_donation_batch` idempotency | Duplicate `submission_id` replayed safely; stock incremented once (`24 + 4 = 28`) |
| 5 | Volunteer RBAC guard | Volunteer blocked (`FORBIDDEN 42501`) from calling `approve_and_reserve_allocation` |
| 6 | Atomic transaction rollback on over-allocation | Impossible quantity line triggered full rollback; `reserved_stock` remained `0` |
| 7 | **Concurrent race condition (`Promise.all`)** | Two simultaneous coordinator approvals at identical `inventory_version`: **1 succeeded, 1 atomically rejected (`STALE_INVENTORY`)** |
| 8 | Packing & cancellation idempotency | `mark_kit_packed` + repeated `cancel_undistributed_kit` released reservation back to pool **exactly once** |
| 9 | Distribution idempotency & post-distribution immutability | Repeated `mark_kit_distributed` consumed stock once (`distributed=6, reserved=0`); subsequent cancel rejected |
| 10 | Append-only ledger reconciliation | `SUM(inventory_movements)` reconciled 100% with `inventory_stocks` balances |
| 11 | Atomic DB-backed `reserve_ai_quota` | Incremented daily counters atomically; 3rd call blocked when `user_limit=2` |

*(Centre 1 was cleanly reset back to the canonical Section 15 seed state after test completion.)*

---

## 4. Reproducible 120-Scenario Allocation Benchmark (`npm run benchmark`)

- **PRNG Seed:** `20261209` (Mulberry32)
- **Scenarios:** 120 synthetic scenarios (3–12 households, randomized no-cooking & infant constraints, 0.35×–1.25× stock scarcity ratios)
- **Total Simulations Audited:** 360 (`FCFS`, `BALANCED_PROPORTIONAL`, `COMPLETE_KIT_FOCUS`)
- **Output Artifact:** `public/benchmark-results.json`

| Metric | FCFS Baseline | Balanced Proportional | Complete Kit Focus |
|---|---:|---:|---:|
| Mean Min Household Fulfilment | **1.74%** | **41.06%** | **8.41%** |
| Mean Fully Completed Kits | **3.02** | **0.30** | **4.06** |
| Balanced vs FCFS Min Fulfilment | — | **117 favorable, 3 equal, 0 unfavorable** | — |
| Complete Kit Focus vs FCFS Kits | — | — | **82 higher, 37 equal, 1 lower** |
| Inventory Conservation Pass Rate | **100.00%** | **100.00%** | **100.00%** |
| Invalid Allocation Count | **0** | **0** | **0** |
| Mean Simulation Duration | **0.136 ms** | **0.136 ms** | **0.136 ms** |

---

## 5. Live Gemini API Integration Verification (`npm run test:ai-live`)

Executed live against the Google Gemini Developer API using **`gemini-3.5-flash`** (50 models confirmed available on the key; `gemini-3.8-flash` experienced temporary HTTP 503 high demand during probing, so `gemini-3.5-flash` was selected and pinned via `GEMINI_MODEL`).

**Result: 4/4 LIVE GEMINI MODULES PASSED.**

| Module | Live Model | Measured Latency | Verified Live Output |
|---|---|---:|---|
| **Module A — Vision Perception (`analyzeDonationImage`)** | `gemini-3.5-flash` | 16,320 ms | Read real binary PNG, honestly returned `items=0` (did not hallucinate food items on an architecture diagram), passed strict Zod validation |
| **Module B — Multilingual Household Intel (`analyzeHouseholdRequest`)** | `gemini-3.5-flash` | 20,490 ms | Parsed native Sinhala Unicode (`lang="si"`), extracted household size `5`, `3` items, and detected `NO_COOKING_FACILITIES` (`excludedRequiresCooking=true`) |
| **Module C — Agentic Function Calling (`runLiveAllocationAgent`)** | `gemini-3.5-flash` | 12,487 ms | Executed **8 real Gemini function calls** (`compare_allocation_strategies → get_confirmed_inventory → get_confirmed_household_requirements → get_approved_constraints → validate_allocation → get_unfulfilled_requirements → ...`) and recommended **`BALANCED_PROPORTIONAL` (`sim_balanced_proportional_v1`)** |
| **Module D — Adaptive Shortage Appeals (`generateMultilingualAppeal`)** | `gemini-3.5-flash` | 6,284 ms | Generated verified trilingual appeals: English (325 chars), native Sinhala Unicode (266 chars), native Tamil Unicode (293 chars) grounded in the 8-bottle water shortage |

*(Mocked/deterministic unit tests in Section 2 remain strictly separate from these live API integration results.)*
