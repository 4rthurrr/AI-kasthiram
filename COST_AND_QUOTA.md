# ReliefKit AI — Zero-Cost Architecture, Quotas & Reliability Plan

**Team:** HTTP 503  
**Competition:** DevFest Sri Lanka 2026 — AI Kasthiram  
**Verification Date:** December 9, 2026  
**Total Additional Expenditure:** USD 0.00 (Strict Zero-Cost Policy)

---

## 1. Verified Service Plans and Official Free-Tier Limits

### 1.1 Google Gemini API (Free Tier via Google AI Studio)
- **Official Docs Checked:** `ai.google.dev/gemini-api/docs`, `ai.google.dev/gemini-api/docs/pricing`, `ai.google.dev/gemini-api/docs/rate-limits`, `ai.google.dev/gemini-api/terms`
- **Plan:** Gemini API Free Tier (no credit card or billing account linked; no auto-upgrade on exhaustion).
- **Verified Model Availability & Free-Tier Quotas (Verified December 10, 2026 via `/v1beta/models` + live quota headers):**
  - Legacy `gemini-2.5-flash` is deprecated and returns `404` for new users.
  - **Flagship Flash (`gemini-3.8-flash`, `gemini-3.7-flash`, `gemini-3.6-flash`, `gemini-3.5-flash`):** Typically **5–10 RPM** and **20–250 RPD** per model (observed exact **20 RPD** free-tier cap on `gemini-3.8-flash`). Reserved primarily for flagship **Agentic Allocation Brain** (Module C) and **Multimodal Vision** (Module A).
  - **High-Volume Flash-Lite (`gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`):** Typically **~15 RPM** and **~500 RPD** per model (250k TPM). Used proactively for high-frequency **Public `/request` Voice/Text Extraction** and **Trilingual Shortage Appeals** plus overflow fallback so lightweight traffic never starves flagship 20 RPD buckets.
  - **Sequential RPM-Balanced Router (`lib/ai/client.ts`):** All outbound Gemini calls are serialized through a sequential promise queue (zero parallel API bursts, 350 ms minimum spacing), tracked in a per-model 60-second sliding window (`safeRpm = 4` for Flash, `12` for Flash-Lite), proactively rotated across separate per-model free-tier quota buckets BEFORE hitting `429`, and cooled down automatically (65 s on RPM `429`, 30 min on per-day RPD `429`, 30 s on `503`).
  - Model ID is configured via `GEMINI_MODEL` (default `gemini-3.8-flash`) with strict `FREE_FLASH_ALLOWLIST` enforcement so it can never auto-switch to paid models.
- **Rate-Limit Dimensions:** Evaluated per Google AI Studio project across RPM (Requests Per Minute), TPM (Tokens Per Minute), and RPD (Requests Per Day, resetting midnight Pacific Time). Exceeding any threshold returns HTTP `429` without incurring charges.
- **Data Usage Terms (Critical Responsible AI Disclosure):** Under Gemini API Free Tier terms, inputs and outputs may be reviewed by human reviewers and used to improve Google products. Therefore, **ReliefKit AI strictly prohibits sending real beneficiary PII** (names, NICs, medical records, exact addresses) to the free-tier API; only synthetic/anonymized codes (`HH-A`, `HH-B`, `HH-C`) are used.
- **Zero-Cost Guarantee:** No paid grounding services, no paid models, no billing account attached.

### 1.2 Supabase (Free Plan)
- **Official Docs Checked:** `supabase.com/pricing`, `supabase.com/docs`
- **Verified Organization:** `4rthurrr's Org` (`ikeyisepigjzibhibfjw`) — verified via Supabase MCP as `plan: "free"`, `tier: "tier_free"`.
- **Dedicated Project:** `reliefkit-ai` (`ztzbczstrbxvdlkhincc`, Region: `ap-south-1`, Status: `ACTIVE_HEALTHY`).
- **Free Plan Limits:**
  - Active projects: 2 per organization (1 used by ReliefKit AI).
  - PostgreSQL Database size: 500 MB (expected ReliefKit AI footprint: < 15 MB).
  - File Storage: 1 GB (ReliefKit AI processes temporary uploads in memory/server routes without storing raw binary files permanently, keeping storage near 0 MB).
  - Database Egress: 5 GB/month (+ 5 GB cached egress).
  - Auth MAUs: 50,000/month.
  - Realtime: 200 concurrent connections (disabled by default in favor of explicit mutation-driven refreshes to conserve connections and egress).
  - Automated backups: Not included on Free plan — mitigated via version-controlled SQL migrations (`supabase/migrations/`) and `supabase/seed.sql`.
- **Inactivity Pausing Policy:** Free-plan Supabase projects pause automatically after **7 days of inactivity** (data is preserved and restorable for up to 1 year from the Supabase Dashboard).
  - **Compliance Policy:** We do **not** run abusive synthetic traffic scripts to circumvent inactivity pausing.
  - **Recovery & Maintenance Plan (through January 3, 2027):** See Section 4 below.

### 1.3 Vercel (Hobby Plan)
- **Official Docs Checked:** `vercel.com/docs/plans/hobby`, `vercel.com/docs/functions/limitations`
- **Verified Account:** `4rthurrr` (`billing.plan: "hobby"`, `excessBillingEnabled: false`).
- **Hobby Plan Limits:**
  - Cost: $0/month (no automated overage billing).
  - Fast Data Transfer: 100 GB/month; Fast Origin Transfer: 10 GB/month.
  - CDN & Function Invocations: 1,000,000/month.
  - Serverless Function Payload Limit: **4.5 MB** request and response body limit (`413 FUNCTION_PAYLOAD_TOO_LARGE` if exceeded).
  - Serverless Function Duration (Fluid Compute): Up to **300 seconds** max duration on Hobby; ReliefKit AI caps route handlers at `maxDuration = 60` seconds and enforces internal AI timeouts at `45,000 ms`.
  - Deployments: 100/day, 1 concurrent build, 45-minute build cap.

### 1.4 GitHub (Free Plan)
- Public repository hosting at $0/month.

---

## 2. Expected Application Usage & Built-In Safeguards

| Safeguard | Implementation | Purpose |
|---|---|---|
| **Public Demo Mode Isolation** | Client-side sandbox using `localStorage` + bundled deterministic engine + clearly labeled recorded AI fixtures | Judges and public visitors can test every feature with **0 Gemini calls** and **0 Supabase writes** |
| **Authenticated Live Mode Gate** | Live `/api/ai/*` endpoints require a verified Supabase Auth session + `centre_members` role check | Blocks anonymous abuse of Gemini quota |
| **Atomic DB Quota Reservation** | `reserve_ai_quota(p_user_id, p_centre_id, p_user_limit, p_project_limit)` PostgreSQL RPC called **before** invoking Gemini | Prevents race-condition quota overrun across stateless serverless instances |
| **Bounded Sequential Agent Loop** | `AI_MAX_TOOL_ROUNDS=4`, batched read-only tool calls per turn, 600 ms inter-round breather, repeated-call detector, strict tool allowlist, Zod validation | Cuts agent LLM calls from 6 to 3–4 sequential requests so one run never trips a 5 RPM ceiling |
| **Sequential RPM-Balanced Router** | Single sequential outbound queue + per-model 60s sliding-window RPM tracker + task-aware routing (`public_request` & `shortage_appeal` prefer Flash-Lite/3.5-Flash pools; `allocation_agent` & `donation_vision` preserve flagship pools) | Prevents parallel bursts, balances RPM across separate free-tier model buckets, and isolates RPD caps |
| **Client Media Compression** | Client-side canvas JPEG compression (< 1.2 MB) and strict audio upload cap (< 2.5 MB, <= 60s) before POST | Stays safely below Vercel's 4.5 MB payload limit including base64/JSON overhead |
| **Local Strategy Lab** | What-if sliders run the pure TypeScript deterministic engine locally in < 2 ms | Zero AI quota consumed during interactive sensitivity experiments |
| **Graceful Degradation** | Explicit HTTP 429 / 503 handling with one-click switch to Public Demo Mode | Never fabricates live AI output or crashes if paused/rate-limited |

---

## 3. Remaining Uncertainties

1. **Dynamic Project-Level Gemini Rate Limits:** Exact RPM/RPD caps on Google AI Studio Free Tier vary dynamically per project and model; live smoke testing must verify the active `GEMINI_API_KEY` against `GEMINI_MODEL`.
2. **Gemini API Key Availability:** `GEMINI_API_KEY` must be supplied by the project owner (from `https://aistudio.google.com/apikey` on a free-tier project) for live AI execution and Vercel environment configuration.
3. **Supabase Free Project Pause During Judging Window:** Between submission (December 2026) and the required availability date (January 3, 2027), the Supabase Free project may pause if unused for 7 consecutive days. Public Demo Mode remains 100% operational even if Supabase is paused, and the owner checklist below ensures live mode stays healthy.

---

## 4. Manual Verification & Restoration Checklist (Through January 3, 2027)

To ensure continuous live availability without violating Supabase terms:
- **Weekly Manual Check (Every 5 days from Dec 9, 2026 to Jan 3, 2027):**
  1. Open the deployed Vercel URL and verify `/api/health` returns `database: "connected"`.
  2. Log into the Supabase Dashboard (`https://supabase.com/dashboard/project/ztzbczstrbxvdlkhincc`) and confirm status is `ACTIVE_HEALTHY`.
  3. If paused, click **Restore Project** (takes ~2 minutes; all data is preserved).
  4. If full disaster recovery is ever needed, create a new Free project and apply `supabase/migrations/*.sql` followed by `supabase/seed.sql`.
  5. Verify Vercel Hobby usage dashboard shows $0 spend and well under 100 GB transfer.
