# ReliefKit AI — Deployment & Verification Report

**Date:** December 9, 2026  
**Team:** HTTP 503  
**Public GitHub Repository:** https://github.com/4rthurrr/AI-kasthiram  
**Verified Live Vercel Production URL:** https://reliefkit-ai.vercel.app  
**Zero-Cost Policy Verification:** USD 0.00 additional expenditure confirmed across all provisioned resources.

---

## 1. Supabase PostgreSQL Deployment — **LIVE & VERIFIED**

- **Organization:** `4rthurrr's Org` (`ikeyisepigjzibhibfjw`) — Verified Plan: **Free ($0/month)**
- **Project Name:** `reliefkit-ai`
- **Project Ref:** `ztzbczstrbxvdlkhincc`
- **Region:** `ap-south-1` (Mumbai)
- **Status:** `ACTIVE_HEALTHY`
- **Project URL:** `https://ztzbczstrbxvdlkhincc.supabase.co`
- **Applied Migrations:**
  1. `202612090001_initial_schema.sql` — 17 normalized tables, PK/FK/CHECK/UNIQUE constraints, indexes, triggers
  2. `202612090002_rls_and_transactions.sql` — RLS enabled on all 17 tables + 7 atomic transactional PL/pgSQL RPCs
- **Synthetic Seed Data:** Applied (`supabase/seed.sql`) — Centre 1 (`Kelaniya Community Hall Relief Station (Synthetic Demo)`) + Centre 2 (`Ratnapura Isolation Test Station (Synthetic)`).
- **Live Database Verification (`npm run test:db`):** **11/11 PASS** (anon RLS block, cross-centre isolation, Volunteer RBAC guard, donation idempotency, atomic rollback on over-allocation, `Promise.all` concurrent race rejection via `STALE_INVENTORY`, kit pack/cancel/distribute lifecycle, append-only ledger reconciliation, atomic `reserve_ai_quota`).

---

## 2. Vercel Hobby Production Deployment — **LIVE & VERIFIED**

- **Account:** `4rthurrr` (Team `team_XR3g8QSSJAq4D6UHxHMqa9Do`) — Verified Plan: **Hobby ($0/month, `excessBillingEnabled: false`)**
- **Project Name:** `reliefkit-ai` (`prj_QUsdPl1PUyFNyfWW0p66Y05g4bDY`)
- **Deployment ID:** `dpl_75kBrDTs897DDB1QVJbstWZVCHnA` (Commit `9a150cc` on `4rthurrr/AI-kasthiram` `main`)
- **Verified Production URL:** **https://reliefkit-ai.vercel.app** (`state: "READY"`, `ssoProtection: false` — publicly accessible with zero Vercel login wall)
- **Configured Server Environment Variables:**
  - `NEXT_PUBLIC_SUPABASE_URL` = `https://ztzbczstrbxvdlkhincc.supabase.co`
  - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = configured (`sb_publishable_...`)
  - `GEMINI_API_KEY` = configured as `sensitive` server-side secret (never exposed to browser)
  - `GEMINI_MODEL` = `gemini-3.5-flash`
  - `LIVE_AI_ENABLED` = `true`
  - `AI_MAX_REQUESTS_PER_USER_PER_DAY` = `25`
  - `AI_MAX_REQUESTS_PER_PROJECT_PER_DAY` = `100`
  - `AI_MAX_TOOL_ROUNDS` = `6`
  - `AI_TIMEOUT_MS` = `45000`

---

## 3. Post-Deployment Live Production Verification Results (`https://reliefkit-ai.vercel.app`)

| Verification Check | Observed Live Production Result | Status |
|---|---|---|
| Public HTTPS Accessibility (`/`, `/dashboard`, `/allocation`, `/impact`) | HTTP `200`, no Vercel auth wall, **0 console errors**, **0 React hydration errors** | **PASS** |
| Health Endpoint (`GET /api/health`) | `status: "ok"`, `database.status: "connected"` (`supabase-postgresql`), `liveAiConfigured: true`, `modelId: "gemini-3.5-flash"` | **PASS** |
| Unauthorized Endpoint Protection | `POST /api/allocations` and `POST /api/ai/allocation` without session returned **HTTP 401 Unauthorized** | **PASS** |
| Public Demo Mode (`/allocation` + `/impact`) | React Flow graph (8 nodes, 12 edges), `75.00%` Balanced vs `33.33%` FCFS, 6 deterministic demo tool calls (0 Gemini quota), 120-scenario benchmark chart rendered | **PASS** |
| Authenticated Live Mode (`/auth` → `/dashboard`) | Signed in as `coordinator@reliefkit.test`, auto-entered `LIVE OPERATIONAL MODE (coordinator)`, loaded live Supabase ledger (`v1`) | **PASS** |
| **Live Production Gemini Function Calling** (`/allocation`) | Executed `POST /api/ai/allocation` on Vercel Hobby: **`LIVE GEMINI`** badge, **`gemini-3.5-flash`**, **10 real Gemini function-calling tool events across 3 rounds** in `12,205 ms`, recommended `sim_balanced_proportional_v1` (`BALANCED_PROPORTIONAL`). Initial cold-start attempt also verified graceful bounded `504` timeout handling without fabricating output. | **PASS** |
| Sign Out & Session Cleanup | Signed out cleanly back to `PUBLIC DEMO MODE`; live Supabase seed preserved at `v1` | **PASS** |
| Mobile Responsive Layout (`390×844`) | `0` console errors; sidebar collapses to mobile drawer; controls stack cleanly (minor horizontal scroll inside React Flow canvas container noted) | **PASS** |
