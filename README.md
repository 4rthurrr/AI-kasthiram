# ReliefKit AI

**Every donation. Where it matters.**

**Team:** HTTP 503  
**Competition:** DevFest Sri Lanka 2026 — AI Kasthiram  
**Track:** Sustainability — Disaster Resilience and Resource Efficiency  
**Live Deployment:** https://reliefkit-ai.vercel.app  
**Repository:** https://github.com/4rthurrr/AI-kasthiram  
**Category:** Agentic Humanitarian Resource Allocation and Adaptive Relief Kit Assembly Platform

---

## Overview

During floods and landslides, community relief stations receive mixed physical donations while affected households communicate needs in Sinhala, Tamil, English, and code-mixed messages. **ReliefKit AI** operates at the last-mile packing station with strict separation of responsibilities:

- **Google Gemini (`@google/genai`) understands and reasons** — extracts items from donation photographs, parses multilingual household needs and operational constraints, invokes real read-only planning tools via function calling, and drafts verified trilingual donor appeals.
- **The Deterministic Allocation Engine calculates and validates** — pure TypeScript discrete-unit strategies (`FCFS`, `BALANCED_PROPORTIONAL`, `COMPLETE_KIT_FOCUS`, `COORDINATOR_PRIORITY`) independently audited against 10 hard operational invariants.
- **Supabase PostgreSQL persists and protects** — 18 normalized tables, Row Level Security (RLS) on all tables, `SELECT ... FOR UPDATE` row locking, optimistic `inventory_version` concurrency checks, idempotency keys, and an append-only `inventory_movements` ledger.
- **Volunteers approve and execute** — mandatory human verification gates before stock entry, constraint enforcement, kit reservation, packing, distribution, and external appeal sharing.

![ReliefKit AI Architecture](./public/architecture-diagram.svg)

---

## Dual Operational Modes & Public Victim Access (Zero-Cost Safe)

1. **AI-First Public Flood-Victim Mobile Portal (`/request` — Zero Login):**
   - Outside-accessible, thumb-friendly **English · සිංහල · தமிழ்** voice-note (`MediaRecorder`) and natural-text AI assistant powered by Gemini (`POST /api/public-ai-extract`, guarded by an atomic 30/day DB quota RPC `reserve_public_ai_quota` with an honest `OFFLINE_PARSER` fallback).
   - Auto-fills discrete supply quantities and flooded-kitchen constraints with instant anonymous relief ticket codes (zero PII), submitting safely to an isolated `PENDING` volunteer review queue (`public_request_submissions`, capped at 200/day) before touching live stock.
2. **Public Demonstration Mode (Default for Judges & Visitors):**
   - Runs in an isolated browser sandbox (`localStorage`) with **0 Gemini API quota consumed** and **0 writes** to the live Supabase database.
   - Real deterministic allocation math, 2-zone AI Allocation Studio with interactive React Flow visualization, 1-click sample donation table photo, Strategy Lab sensitivity sliders, scannable QR packing labels, and shortage calculators all work live.
   - Recorded extraction samples are explicitly labeled `RECORDED_DEMO`.
3. **Live Operational Mode (Authenticated Team Access — Google OAuth 2.0 PKCE & Email/Password):**
   - Authenticated Supabase SSR sessions (`coordinator` & `volunteer` roles, protected by server-side `team_oauth_allowlist`).
   - Real Supabase PostgreSQL persistence, transactional reservations, live Gemini (`gemini-3.8-flash` primary + `gemini-3.5-flash` free-tier fallback) multimodal vision/multilingual extraction, real-time SSE streaming 7-tool function calling, and atomic DB-backed daily AI quota reservation (`reserve_ai_quota`).

---

## Verified Benchmark Summary (120 Seeded Synthetic Scenarios)

Generated via `npm run benchmark` (Mulberry32 PRNG, `seed=20261209`, saved to `public/benchmark-results.json`):

| Metric | FCFS Baseline | Balanced Proportional | Complete Kit Focus |
|---|---:|---:|---:|
| Canonical Flood Demo Min Water Fulfilment (12 L avail / 16 L demand) | **33.33%** | **75.00%** | — |
| 120-Scenario Mean Min Household Fulfilment | **1.74%** | **41.06%** | **8.41%** |
| 120-Scenario Mean Fully Completed Kits | **3.02** | **0.30** | **4.06** |
| Inventory Conservation Pass Rate (360 simulations) | **100%** | **100%** | **100%** |
| Invalid Allocations | **0** | **0** | **0** |
| Mean Calculation Latency | **0.136 ms** | **0.136 ms** | **0.136 ms** |

*(Synthetic software benchmark results — not real-world humanitarian field measurements.)*

---

## Local Setup & Reproduction

### Prerequisites
- Node.js 20+ (verified on Node v24.16.0)
- npm 10+
- Free Supabase project + optional free Google AI Studio `GEMINI_API_KEY` (no billing required)

### Steps
```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env.local
# Fill NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, and optional GEMINI_API_KEY

# 3. Apply database migrations & synthetic seed data to your Supabase project
# Run supabase/migrations/202612090001_initial_schema.sql
# Run supabase/migrations/202612090002_rls_and_transactions.sql
# Run supabase/migrations/202612090003_oauth_team_allowlist.sql
# Run supabase/migrations/202612100001_public_request_intake.sql
# Run supabase/migrations/202612100002_public_ai_quota.sql
# Run supabase/seed.sql

# 4. Run automated verification suites
npm run typecheck
npm run lint
npm test
npm run benchmark

# 5. Start development server
npm run dev
```

---

## Documentation Index
- [COST_AND_QUOTA.md](./COST_AND_QUOTA.md) — Verified USD 0.00 free-tier limits, safeguards & maintenance checklist through Jan 3, 2027
- [PROJECT_STATE.md](./PROJECT_STATE.md) — Engineering milestones & infrastructure status
- [docs/COMPETITIVE_ANALYSIS.md](./docs/COMPETITIVE_ANALYSIS.md) — Humanitarian grounding (Sphere, DMC) & comparison vs OpenSPP DRIMS / ResQ Hub / ReliefLink
- [docs/TEST_REPORT.md](./docs/TEST_REPORT.md) — Verified unit, concurrency, RLS, benchmark & build evidence
- [docs/DEPLOYMENT_REPORT.md](./docs/DEPLOYMENT_REPORT.md) — Live Supabase & Vercel Hobby deployment verification
- [docs/DEMO_SCRIPT.md](./docs/DEMO_SCRIPT.md) — 3-minute DevFest competition video walkthrough
- [SUBMISSION.md](./SUBMISSION.md) — Character-limit-validated official portal submission copy

---

## Responsible AI Notice
ReliefKit AI is a hackathon prototype using synthetic, anonymized data (`HH-A`, `HH-B`, `HH-C`). Do not send real beneficiary personally identifiable information to free-tier AI APIs. Real-world humanitarian deployment requires formal governance, privacy review, and zero-data-retention AI agreements.
