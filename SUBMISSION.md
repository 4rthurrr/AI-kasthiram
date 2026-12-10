# ReliefKit AI — Official Competition Submission Responses

**Portal:** https://hack.devfest.lk/submit/  
**Team:** HTTP 503  
**Note:** All character limits are programmatically validated by `npm run validate:submission`. Do NOT submit until reviewed and approved by the project owner.

---

## Overview

### Project Name
<!-- FIELD:project_name|min:2|max:100 -->
ReliefKit AI

### One-Line Pitch
<!-- FIELD:one_line_pitch|min:10|max:160 -->
Every donation, where it matters: Gemini-powered multimodal intake, agentic tool-calling allocation, and transactional relief-kit packing for disaster stations.

### Track
<!-- FIELD:track|min:5|max:120 -->
Sustainability — Disaster Resilience and Resource Efficiency

---

## Problem and Impact

### The problem and who it affects (50–1,500 chars)
<!-- FIELD:problem|min:50|max:1500 -->
During recurring monsoonal floods and landslides in Sri Lanka, community relief stations—schools, temples, and local halls staffed by volunteers—face a critical last-mile bottleneck. Donors drop off heterogeneous physical items (varying rice pack sizes, sealed 500 ml water bottles, biscuits, hygiene soap, and size-specific infant diapers) without digital manifests. Simultaneously, affected households submit requests in Sinhala, Tamil, English, and code-mixed speech or text with distinct operational constraints: a family with a flooded kitchen cannot cook raw rice, while an infant requires exact diaper sizes. Under severe scarcity, ad-hoc first-come-first-served (FCFS) packing frequently gives early arrivals 100% of their request while leaving later equal-priority households severely underserved, creating wasted incompatible goods, duplicate reservations across volunteers, and inaccurate public donation appeals.

### Impact in the track (30–1,000 chars)
<!-- FIELD:impact|min:30|max:1000 -->
ReliefKit AI advances Disaster Resilience and Resource Efficiency by reducing supply waste and improving equitable coverage of scarce essentials without requiring extra physical donations. In our canonical synthetic flood scenario (12 L water available vs. 16 L demanded across 3 equal-priority households), deterministic Balanced Proportional allocation lifts the lowest household water fulfilment from 33.33% (FCFS) to 75.00% using the exact same 24 bottles. Across 120 seeded synthetic scenarios (360 simulations), it improved minimum household fulfilment in 117/120 cases (mean 1.74% FCFS to 41.06% Balanced) with 100% inventory conservation and 0 invalid allocations, while verified trilingual shortage appeals direct incoming donations to exact remaining deficits. (Synthetic software benchmarks; not field-measured outcomes.)

---

## Solution and Google AI

### What you built (50–2,000 chars)
<!-- FIELD:solution|min:50|max:2000 -->
ReliefKit AI is a full-stack agentic humanitarian logistics platform built around a mobile-first flood-victim intake portal plus an 8-screen relief-station workflow with strict separation of responsibilities: Gemini understands and reasons, a pure TypeScript engine calculates and validates discrete integer allocations, Supabase PostgreSQL persists and protects stock transactionally, and volunteers approve every critical decision.

Core implemented modules:
1. AI-First Family Request Portal (/request): Zero-login, mobile-first Sinhala/Tamil/English voice-note and natural-text assistant where Gemini auto-fills discrete supply needs and no-cooking constraints with zero PII, backed by an honest offline parser fallback.
2. Mission Control Dashboard: Live inventory ledger balances, active households, kits, shortages, and DB/AI health.
3. AI Donation Intake Studio: Smartphone/desktop photo upload (plus 1-click sample table photo) with JPEG compression, Gemini structured vision extraction with bounding boxes & uncertainty flags, and mandatory volunteer verification before idempotent stock commit.
4. Household Needs Intelligence: Multilingual text, audio, and handwritten note extraction plus pending public intake review into anonymous codes with explicit constraint approval.
5. Agentic Allocation Command Center: 2-zone AI Studio with interactive React Flow supply-to-household graph driven by real-time SSE streaming Gemini function calling across 7 read-only planning tools, concrete tool findings, independent invariant audit, and one-click coordinator approval.
6. AI Strategy Lab: Side-by-side comparison of 4 strategies plus zero-quota local what-if sliders.
7. Smart Packing Station: Interactive checklists, scannable QR kit labels, and transactional APPROVED -> PACKED -> DISTRIBUTED / CANCELLED transitions.
8. Shortage Intelligence & Impact Transparency: Verified trilingual donor appeals, 120-scenario benchmark charts, architecture, and Responsible AI disclosures.

### Google AI products used
<!-- FIELD:google_ai_products|min:5|max:400 -->
Google Gemini API (@google/genai SDK, free-tier Flash models configurable via GEMINI_MODEL), Google AI Studio, and Google Antigravity IDE.

### How you use Google AI (50–1,500 chars)
<!-- FIELD:how_google_ai|min:50|max:1500 -->
Google Gemini (@google/genai, free-tier gemini-3.8-flash primary with gemini-3.5-flash fallback) powers four server-side intelligence modules beyond basic chat:
1. Multimodal Donation Perception: Analyzes physical donation photos via strict JSON responseSchema + Zod validation to detect items, conservative visible counts, bounding boxes, and missing expiry/uncertainty warnings.
2. Multilingual Voice & Text Household Understanding: Powers both the public mobile /request voice-note/text assistant (protected by an atomic 30/day DB quota guard) and coordinator /households intake across Sinhala, Tamil, English, audio, and handwritten notes—auto-filling discrete quantities and explicit constraints (e.g., flooded kitchen = no raw rice) with zero PII.
3. Streaming Agentic Allocation Brain (Genuine Function Calling): Streams real-time SSE progress across a bounded, allowlisted tool loop invoking 7 real read-only planning tools over an immutable Supabase snapshot, displaying concrete per-tool findings before recommending a validated simulation ID.
4. Adaptive Shortage Intelligence: Drafts verified English, Sinhala, and Tamil donor appeals strictly grounded in live ledger deficits.

### Architecture (30–1,500 chars)
<!-- FIELD:architecture|min:30|max:1500 -->
Next.js 15 App Router + TypeScript + Tailwind CSS + React Flow + Recharts deployed on Vercel Hobby ($0). Server Route Handlers enforce Supabase SSR auth (Google OAuth 2.0 PKCE with team allowlist + email/password), role-based centre_members checks, atomic DB-backed daily AI quota guards (reserve_ai_quota and reserve_public_ai_quota), and Zod validation before calling @google/genai, with real-time Server-Sent Events (SSE) streaming for the allocation agent. Allocation math runs in a pure, zero-dependency TypeScript engine (0.136 ms mean latency) audited by an independent invariant validator. Supabase PostgreSQL (Free plan, ap-south-1) stores 18 normalized tables protected by Row Level Security, an append-only inventory_movements ledger, optimistic inventory_version locking, and atomic PL/pgSQL RPCs (confirm_donation_batch, approve_and_reserve_allocation with SELECT ... FOR UPDATE, mark_kit_packed, mark_kit_distributed, cancel_undistributed_kit, submit_public_household_request). An isolated Public Demo Mode runs locally with 0 Gemini quota and 0 database writes.

### Other tools
<!-- FIELD:other_tools|min:5|max:500 -->
Supabase (PostgreSQL, Auth, RLS, PL/pgSQL RPCs), Vercel Hobby, Next.js 15, React 19, TypeScript, Tailwind CSS, Zod, React Flow (@xyflow/react), Motion, Recharts, Lucide Icons, Vitest/tsx, Git & GitHub.

---

## Innovation

### What makes it different (30–1,000 chars)
<!-- FIELD:innovation|min:30|max:1000 -->
We do not claim humanitarian inventory tracking or donation matching is globally new—systems like OpenSPP DRIMS excel at institutional warehouse logistics and ResQ Hub aids flood mapping. ReliefKit AI differentiates at the last-mile physical packing table by tightly coupling multimodal Gemini perception and genuine function-calling planning with deterministic discrete-unit optimization and transactional database locking. Unlike generic chatbots that hallucinate allocation tables, Gemini in ReliefKit AI cannot invent quantities or mutate stock; it can only invoke verified read-only simulation tools, explain real trade-offs, and hand a validated plan to a human coordinator whose approval atomically locks inventory rows in PostgreSQL so concurrent volunteers never double-book scarce supplies.

---

## Working Prototype

- **Public GitHub Repository:** https://github.com/4rthurrr/AI-kasthiram
- **Verified Live Application URL:** https://reliefkit-ai.vercel.app
- **Demo Video URL:** *(Add YouTube/Drive link once recorded using `docs/DEMO_SCRIPT.md`)*

### What works today (20–1,000 chars)
<!-- FIELD:what_works|min:20|max:1000 -->
Live and verified at https://reliefkit-ai.vercel.app: AI-first mobile /request portal with Sinhala/Tamil/English voice-note & text Gemini extraction (auto-filling supplies & flooded-kitchen constraints + offline fallback); 8-screen Command Center on Vercel Hobby (0 console errors) with Google OAuth 2.0 (PKCE + allowlist); 18-table Supabase PostgreSQL DB with RLS & atomic FOR UPDATE RPCs (11/11 live concurrency, rollback, idempotency, and RLS tests passing); pure TypeScript 4-strategy engine (15/15 unit tests + 120-scenario benchmark, 100% conservation); live Gemini (gemini-3.8-flash + gemini-3.5-flash fallback) verified across Vision (with 1-click sample table photo), multilingual voice/text, real-time SSE 7-tool function calling, and trilingual appeals; scannable QR packing labels; and zero-quota Public Demo Mode.

---

## Responsible AI

### Risks and safeguards (30–1,000 chars)
<!-- FIELD:responsible_ai|min:30|max:1000 -->
Key risks include beneficiary privacy under Gemini Free Tier data-use terms, AI hallucination of stock or biased urgency scoring, prompt injection in uploaded photos/messages, and double-booking scarce aid. Safeguards implemented: (1) Strictly anonymous household codes (HH-A/B/C)—zero real names, NICs, addresses, or medical histories stored or sent to AI; (2) Gemini never assigns humanitarian priority, eligibility, or medical/infant-feeding substitutions; (3) All uploaded media/text treated as untrusted data with strict Zod schemas, read-only tool allowlists, and mandatory human verification gates at intake, constraints, allocation approval, and appeal sharing; (4) Deterministic validator + PostgreSQL row locks guarantee inventory conservation; (5) Atomic DB quota guards prevent free-tier abuse without auto-billing.

### What's next (max 1,000 chars)
<!-- FIELD:whats_next|min:20|max:1000 -->
Next steps toward field readiness: (1) Conduct co-design and governance review with Sri Lanka Disaster Management Centre (DMC), Red Cross, and community relief coordinators; (2) Upgrade to a zero-data-retention enterprise Gemini tier before handling any real beneficiary data; (3) Add offline-first PWA sync (IndexedDB + conflict reconciliation) for flood zones with intermittent connectivity; (4) Build OpenSPP DRIMS export adapters so local packing stations sync seamlessly with district warehouse manifests; (5) Expand multilingual voice testing across regional Sinhala and Tamil dialects and add barcode/QR batch label scanning for high-volume relief stations.

---

## AI Development Disclosure

### AI development disclosure (max 1,000 chars)
<!-- FIELD:ai_disclosure|min:20|max:1000 -->
ReliefKit AI was architected, implemented, tested, and deployed with Google Antigravity (agentic IDE powered by Gemini) orchestrating full-stack Next.js TypeScript development, Supabase PostgreSQL schema/RLS/PL/pgSQL transactional RPC authoring via Supabase MCP, Vercel Hobby deployment via Vercel MCP, deterministic allocation algorithm engineering, 120-scenario benchmark generation, and automated unit and live database concurrency testing. All architecture decisions, free-tier zero-cost verifications, humanitarian safeguards, live database test executions, and submission reviews were verified directly against actual command outputs and official platform documentation.
