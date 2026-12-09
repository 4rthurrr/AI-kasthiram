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
ReliefKit AI is a full-stack agentic humanitarian logistics platform built around an 8-screen packing-station workflow with strict separation of responsibilities: Gemini understands and reasons, a pure TypeScript engine calculates and validates discrete integer allocations, Supabase PostgreSQL persists and protects stock transactionally, and volunteers approve every critical decision.

Core implemented modules:
1. Mission Control Dashboard: Live inventory ledger balances, active households, kits, shortages, and DB/AI health.
2. AI Donation Intake Studio: Smartphone/desktop photo upload with client-side JPEG compression, Gemini structured vision extraction with uncertainty flags, and mandatory volunteer verification before idempotent stock commit.
3. Household Needs Intelligence: Sinhala, Tamil, English, code-mixed text, audio, and handwritten note extraction into anonymous household codes (zero PII) with explicit operational constraint approval toggles.
4. Agentic Allocation Command Center: Interactive React Flow supply-to-household graph driven by real Gemini function calling across 7 read-only planning tools, real tool execution timeline, independent invariant audit, and one-click coordinator approval.
5. AI Strategy Lab: Side-by-side comparison of 4 strategies (FCFS, Balanced Proportional, Complete Kit Focus, Coordinator Priority) plus zero-quota local what-if sensitivity sliders.
6. Smart Packing Station: Personalized checklists, printable labels, and transactional APPROVED -> PACKED -> DISTRIBUTED / CANCELLED state transitions.
7. Shortage Intelligence: Unit-separated unmet deficit tracking and verified English/Sinhala/Tamil donor appeal drafts.
8. Impact & Transparency: Measured 120-scenario benchmark visualizations, architecture, and Responsible AI disclosures.

### Google AI products used
<!-- FIELD:google_ai_products|min:5|max:400 -->
Google Gemini API (@google/genai SDK, free-tier Flash models configurable via GEMINI_MODEL), Google AI Studio, and Google Antigravity IDE.

### How you use Google AI (50–1,500 chars)
<!-- FIELD:how_google_ai|min:50|max:1500 -->
Google Gemini (@google/genai) powers four distinct server-side intelligence modules beyond basic text generation:
1. Multimodal Donation Perception: Analyzes physical donation photographs using strict JSON responseSchema + Zod validation to detect items, conservative visible counts, optional bounding boxes, and missing expiry/uncertainty warnings.
2. Multilingual Household Understanding: Processes Sinhala, Tamil, English, code-mixed text, audio uploads/recordings, and handwritten notes into structured discrete-unit demand lines, explicit constraints (e.g., no cooking facilities, Size M diapers), and volunteer clarification questions.
3. Agentic Allocation Brain (Genuine Function Calling): Runs a bounded, allowlisted tool-calling loop (max 6 rounds, loop guard, Zod argument validation) invoking 7 real read-only planning tools (get_confirmed_inventory, get_confirmed_household_requirements, get_approved_constraints, simulate_allocation, compare_allocation_strategies, validate_allocation, get_unfulfilled_requirements) over an immutable Supabase snapshot to recommend a verified simulation ID with real tool-call timelines.
4. Adaptive Shortage Intelligence: Drafts verified English, Sinhala, and Tamil donor appeals strictly grounded in live ledger deficits.

### Architecture (30–1,500 chars)
<!-- FIELD:architecture|min:30|max:1500 -->
Next.js 15 App Router + TypeScript + Tailwind CSS + React Flow + Recharts deployed on Vercel Hobby ($0). Server Route Handlers enforce Supabase SSR authentication, role-based centre_members checks, atomic DB-backed daily AI quota reservation (reserve_ai_quota), and Zod payload validation before calling @google/genai. Allocation math runs in a pure, zero-dependency TypeScript engine (0.136 ms mean latency) audited by an independent invariant validator. Supabase PostgreSQL (Free plan, ap-south-1) stores 17 normalized tables protected by Row Level Security on every table, an append-only inventory_movements ledger, optimistic inventory_version locking, and atomic PL/pgSQL RPCs (confirm_donation_batch, approve_and_reserve_allocation with SELECT ... FOR UPDATE, mark_kit_packed, mark_kit_distributed, cancel_undistributed_kit). An isolated Public Demo Mode runs locally in browser storage with 0 Gemini quota and 0 database writes.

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
Live and verified today at https://reliefkit-ai.vercel.app: All 8 integrated screens on Vercel Hobby (0 console errors); 17-table Supabase PostgreSQL database with RLS and atomic FOR UPDATE reservation RPCs (11/11 live DB concurrency, rollback, idempotency, and cross-centre RLS tests passing); pure TypeScript 4-strategy allocation engine and independent validator (15/15 unit tests + 120-scenario seeded benchmark passing with 100% conservation); live Google Gemini (gemini-3.5-flash via @google/genai) verified end-to-end both locally (4/4 modules: Vision, Sinhala no-cooking extraction, function calling, trilingual appeals) and in live Vercel production (10 real tool calls across 3 rounds recommending sim_balanced_proportional_v1) guarded by atomic DB quota counters; and isolated Public Demo Mode with real local optimization, animated React Flow graph, Strategy Lab sliders, and clearly labeled recorded fixtures.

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
