# ReliefKit AI — Deployment & Verification Report

**Date:** December 9, 2026  
**Team:** HTTP 503  
**Zero-Cost Policy Verification:** USD 0.00 additional expenditure confirmed across all provisioned resources.

---

## 1. Supabase PostgreSQL Deployment — **LIVE & VERIFIED**

- **Organization:** `4rthurrr's Org` (`ikeyisepigjzibhibfjw`) — Verified Plan: **Free ($0/month)**
- **Project Name:** `reliefkit-ai`
- **Project Ref:** `ztzbczstrbxvdlkhincc`
- **Region:** `ap-south-1` (Mumbai — lowest latency to Sri Lanka)
- **Status:** `ACTIVE_HEALTHY`
- **Project URL:** `https://ztzbczstrbxvdlkhincc.supabase.co`
- **Applied Migrations:**
  1. `202612090001_initial_schema.sql` — 17 normalized tables, PK/FK/CHECK/UNIQUE constraints, indexes, updated_at triggers
  2. `202612090002_rls_and_transactions.sql` — RLS enabled on all 17 tables, `is_centre_member` / `is_centre_coordinator`, and 7 atomic transactional RPCs (`get_inventory_balances`, `confirm_donation_batch`, `approve_and_reserve_allocation`, `mark_kit_packed`, `mark_kit_distributed`, `cancel_undistributed_kit`, `reserve_ai_quota`)
- **Synthetic Seed Data:** Applied (`supabase/seed.sql`) — Centre 1 (`Kelaniya Community Hall Relief Station (Synthetic Demo)`) + Centre 2 (`Ratnapura Isolation Test Station (Synthetic)` for RLS isolation verification)
- **Preconfigured Team Test Accounts (Synthetic):**
  - Coordinator (Centre 1): `coordinator@reliefkit.test`
  - Volunteer (Centre 1): `volunteer@reliefkit.test`
  - Isolation Test Coordinator (Centre 2): `other.centre@reliefkit.test`
- **Live Verification Results:**
  - `npm run test:db` executed against live Supabase: **11/11 PASS** (anon RLS block, multi-centre isolation, RBAC guard, donation idempotency, rollback on over-allocation, `Promise.all` concurrent race rejection via `STALE_INVENTORY`, kit pack/cancel/distribute lifecycle, ledger reconciliation, atomic AI quota).
  - End-to-end browser verification logged in via `/auth` as `coordinator@reliefkit.test` and verified live Supabase ledger balances (`v1`) and sign-out.

---

## 2. Vercel Hobby Project — **PROVISIONED & CONFIGURED (AWAITING FINAL GIT PUSH / BUILD TRIGGER)**

- **Account:** `4rthurrr` (Team `team_XR3g8QSSJAq4D6UHxHMqa9Do`) — Verified Plan: **Hobby ($0/month, `excessBillingEnabled: false`)**
- **Project Name:** `reliefkit-ai`
- **Project ID:** `prj_QUsdPl1PUyFNyfWW0p66Y05g4bDY`
- **Framework:** `nextjs` (Node `22.x`)
- **Deployment Protection (`ssoProtection`):** Disabled (`null`) so DevFest judges can access the live URL publicly without a Vercel login.
- **Configured Server Environment Variables (Production, Preview, Development):**
  - `NEXT_PUBLIC_SUPABASE_URL` = `https://ztzbczstrbxvdlkhincc.supabase.co`
  - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = configured (modern `sb_publishable_...` key)
  - `GEMINI_MODEL` = `gemini-3.8-flash`
  - `LIVE_AI_ENABLED` = `true`
  - `AI_MAX_REQUESTS_PER_USER_PER_DAY` = `25`
  - `AI_MAX_REQUESTS_PER_PROJECT_PER_DAY` = `100`
  - `AI_MAX_TOOL_ROUNDS` = `6`
  - `AI_TIMEOUT_MS` = `45000`
- **Remaining Owner Action to Complete Live Production URL:**
  1. Authorize pushing the local Git repository (`main`) to a public GitHub repository (e.g., `4rthurrr/reliefkit-ai`) — per policy, we did not publish source code publicly without owner authorization.
  2. Supply a free-tier Google AI Studio `GEMINI_API_KEY` (no billing linked) to add to Vercel environment variables and `.env.local` for live Gemini API execution.
  3. Trigger the production Vercel deployment from the connected GitHub repository (or `npx vercel --prod`) and record the verified `https://reliefkit-ai.vercel.app` URL here and in `SUBMISSION.md`.

---

## 3. Local Production Server Verification (`next build` + `next start`) — **VERIFIED**

- Production build (`npm run build`): **PASS** (13 pages + 10 API route handlers, 0 TS errors, 0 ESLint warnings/errors).
- Full 10-step E2E browser verification against production build on `http://localhost:3000`: **PASS** across Desktop (`1280x800`) and Mobile (`390x844`), covering all 8 operational screens, Public Demo Mode, Live Supabase Auth Mode, React Flow graph, Recharts charts, Sinhala/Tamil Unicode rendering, and printable kit labels.
