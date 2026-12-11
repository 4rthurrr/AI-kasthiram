# ReliefKit AI

**Every donation. Where it matters.**

**Team HTTP 503:** Shanuka Amantha (Team Lead) · Malintha Hewage · Mano Jiy  
**Competition:** DevFest Sri Lanka 2026 — AI Kasthiram  
**Track:** Sustainability — Disaster Resilience and Resource Efficiency  
**Live Application:** https://reliefkit-ai.vercel.app  
**Repository:** https://github.com/4rthurrr/AI-kasthiram  
**Category:** Agentic Humanitarian Resource Allocation & Adaptive Relief Kit Assembly Platform

---

## 1. Problem & How ReliefKit AI Solves It

During Sri Lankan monsoonal floods and landslides, community relief stations (temples, schools, and local halls staffed by volunteers) face a last-mile packing-table bottleneck:

- **Heterogeneous physical donations** arrive without digital manifests (varying water bottle sizes, rice packs, damaged biscuit packets, size-specific infant diapers).
- **Multilingual household requests** arrive via voice and informal text in **Sinhala, Tamil, Singlish, and English** with critical constraints (e.g., flooded kitchens cannot cook raw rice; infants need exact diaper sizes; extra items like mosquito nets or torches).
- **Ad-hoc First-Come-First-Served (FCFS) packing** gives early arrivals 100% of scarce water while leaving equal-priority families below 35%, while concurrent volunteers risk double-booking stock or posting outdated donation appeals.

**ReliefKit AI** solves this at the physical packing station with strict separation of responsibilities:

| Layer | Responsibility |
|---|---|
| **Google Gemini (`@google/genai`)** | Understands and reasons: extracts donations from voice notes, freehand text, or optional photos; parses multilingual family voice/text requests and constraints; invokes 7 real read-only planning tools via function calling; drafts verified trilingual donor appeals. |
| **Deterministic Allocation Engine** | Calculates and validates in pure TypeScript (`0.136 ms` mean): 4 discrete-unit strategies (`FCFS`, `BALANCED_PROPORTIONAL`, `COMPLETE_KIT_FOCUS`, `COORDINATOR_PRIORITY`) independently audited against 10 hard invariants (stock conservation, zero unit mixing, no-cooking & diaper-size compatibility). |
| **Supabase PostgreSQL** | Persists and protects: 18 normalized tables, Row Level Security (RLS) on every operational table, `SELECT ... FOR UPDATE` row locking, optimistic `inventory_version` concurrency checks, idempotency keys, and an append-only `inventory_movements` ledger. |
| **Human Volunteers & Coordinators** | Approve and execute every operational gate: donation verification, constraint approval, plan reservation, QR bag handover (`APPROVED → PACKED → DISTRIBUTED`), and external appeal sharing. |

![ReliefKit AI System Architecture](./public/architecture-diagram.svg)

---

## 2. Complete End-to-End Application Flow

1. **AI-First Family Aid Portal (`/request` — Zero Login, Mobile-First):** Affected families tap once to speak a voice note (`MediaRecorder`) or type in **English, සිංහල, தமிழ், or Singlish**. Gemini extracts discrete item counts, auto-enables *Cannot Cook* (skipping raw rice), captures open-ended extra needs (mosquito nets, torches, blankets), scrubs Sri Lankan NICs/phone numbers deterministically, and issues an anonymous relief ticket (`HH-XXXX`) to a review queue.
2. **Donation Intake (`/donations` — Voice & Text First + Optional Photo Vision):** Volunteers speak or type incoming drop-offs (or upload an optional table photo). Gemini normalizes discrete units, parses expiry dates (`YYYY-MM`), flags damaged/torn items for rejection, and commits verified batches idempotently to PostgreSQL.
3. **Family Requests (`/households`):** Volunteers review incoming public requests, multilingual audio/text/handwritten notes, and explicit constraints before promoting anonymized records into active allocation demand.
4. **Agentic Allocation Studio (`/allocation`):** Live SSE-streaming Gemini function calling invokes 7 read-only planning tools (`get_confirmed_inventory`, `get_confirmed_household_requirements`, `get_approved_constraints`, `simulate_allocation`, `compare_allocation_strategies`, `validate_allocation`, `get_unfulfilled_requirements`) in ≤ 4 sequential rounds, driving an interactive **React Flow** supply-to-household graph before coordinator approval.
5. **Strategy Lab (`/strategy-lab`):** Side-by-side comparison of all 4 strategies plus instant local `< 1 ms` what-if sliders consuming zero Gemini quota.
6. **Smart Packing & Scannable QR Labels (`/packing`):** Transactional PostgreSQL reservations generate item checklists and printable scannable QR bag labels tracking `APPROVED → PACKED → DISTRIBUTED / CANCELLED`.
7. **Shortage Intelligence (`/shortages`):** Unit-accurate unmet deficits update dynamically on new donations and generate reviewable **English, Sinhala, and Tamil** donor appeal drafts.
8. **About, Architecture & Benchmarks (`/about` & `/impact`):** Transparent system documentation, 120-scenario benchmark visualizations, stack reference, and Responsible AI disclosures.

---

## 3. Technology Stack & Libraries

| Domain | Technologies & Libraries |
|---|---|
| **Framework & UI** | Next.js 15 (App Router & Route Handlers), React 19, TypeScript 5, Tailwind CSS 4, Lucide Icons (`lucide-react`), Motion (`motion`), QR Code generator (`qrcode`) |
| **Interactive Visuals** | React Flow (`@xyflow/react`) for supply-to-household allocation graphs; Recharts (`recharts`) for 120-scenario fairness & shortage charts |
| **Google AI Layer** | Official `@google/genai` SDK (free-tier Flash & Flash-Lite models with sequential queue + 60s sliding-window RPM balancer, structured JSON `responseSchema`, multimodal audio/vision, SSE streaming 7-tool function calling) |
| **Validation & Safety** | Zod (`zod`) runtime schemas, deterministic Sri Lankan NIC/phone PII scrubbing, read-only tool allowlist, prompt-injection clamping |
| **Database & Auth** | Supabase PostgreSQL (Free plan, `ap-south-1`), `@supabase/supabase-js`, `@supabase/ssr`, Google OAuth 2.0 (PKCE + `team_oauth_allowlist`), RLS policies, atomic PL/pgSQL RPCs, DB-backed daily AI quota guards |
| **Hosting & QA** | Vercel Hobby (`$0.00`), Vitest / `tsx` unit & live DB concurrency suites, Playwright headless verification, ESLint 9 |

---

## 4. Verified Benchmark Summary (120 Seeded Synthetic Scenarios)

Generated via `npm run benchmark` (Mulberry32 PRNG, `seed=20261209`, saved to `public/benchmark-results.json`):

| Metric | FCFS Baseline | Balanced Proportional | Complete Kit Focus |
|---|---:|---:|---:|
| Canonical Flood Demo Min Water Fulfilment (12 L avail / 16 L demand) | **33.33%** | **75.00%** | — |
| 120-Scenario Mean Min Household Fulfilment (117/120 improved) | **1.74%** | **41.06%** | **8.41%** |
| 120-Scenario Mean Fully Completed Kits | **3.02** | **0.30** | **4.06** |
| Inventory Conservation Pass Rate (360 simulations) | **100%** | **100%** | **100%** |
| Invalid Allocations | **0** | **0** | **0** |
| Mean Calculation Latency | **0.136 ms** | **0.136 ms** | **0.136 ms** |

*(Synthetic software benchmark results — not real-world humanitarian field measurements.)*

---

## 5. Repository Structure

```text
reliefkit-ai/
├── app/                     # Next.js App Router pages & server API Route Handlers
│   ├── api/                 # Authenticated & quota-guarded Gemini/Supabase endpoints
│   ├── request/             # Zero-login AI-first mobile family aid portal
│   ├── dashboard/           # Relief station overview
│   ├── donations/           # Voice/text & optional photo donation intake
│   ├── households/          # Multilingual family request review & constraint approval
│   ├── allocation/          # Streaming 7-tool Agentic Allocation Studio (React Flow)
│   ├── strategy-lab/        # 4-strategy comparison & local what-if sliders
│   ├── packing/             # Transactional packing checklists & scannable QR labels
│   ├── shortages/           # Unit-accurate deficits & trilingual donor appeals
│   └── about/               # System overview, Gemini AI, benchmarks & Team HTTP 503
├── components/              # Modular UI primitives, navigation, studio & analytics components
├── lib/
│   ├── ai/                  # Sequential RPM-balanced Gemini client, 4 AI modules & tool registry
│   ├── allocation/          # Pure TypeScript 4-strategy solver, invariant validator & metrics
│   ├── schemas/             # Shared domain & Zod runtime validation schemas
│   ├── supabase/            # SSR auth, centre authorization & transactional RPC repositories
│   └── demo/                # Isolated localStorage sandbox fixtures & recorded AI demos
├── supabase/
│   ├── migrations/          # 5 version-controlled SQL migrations (schema, RLS, RPCs, quotas)
│   └── seed.sql             # Reproducible synthetic flood-relief seed dataset
├── scripts/                 # Unit tests, live DB concurrency tests, 120-scenario benchmark & validator
├── public/                  # Brand SVG, architecture diagrams (SVG & PNG) & benchmark JSON
└── docs/                    # Competitive analysis, test report, deployment report & demo script
```

---

## 6. Local Setup & Reproduction

```bash
# 1. Install dependencies (Node.js 20+ / npm 10+)
npm install

# 2. Configure environment variables
cp .env.example .env.local
# Fill NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, and optional GEMINI_API_KEY

# 3. Apply SQL migrations (in order) & synthetic seed data in Supabase SQL Editor
# supabase/migrations/202612090001_initial_schema.sql
# supabase/migrations/202612090002_rls_and_transactions.sql
# supabase/migrations/202612090003_oauth_team_allowlist.sql
# supabase/migrations/202612100001_public_request_intake.sql
# supabase/migrations/202612100002_public_ai_quota.sql
# supabase/seed.sql

# 4. Run full automated verification suite
npm run typecheck
npm run lint
npm test
npm run benchmark
npm run validate:submission

# 5. Start local development server
npm run dev
```

---

## 7. Team HTTP 503 & AI-Assisted Development Disclosure

- **Team Members:** **Shanuka Amantha** (Team Lead), **Malintha Hewage**, **Mano Jiy**
- **Engineering Workflow:** Built primarily in **Google Antigravity** (agentic IDE powered by Gemini high-reasoning models) orchestrating architecture design, Next.js/TypeScript full-stack engineering, Supabase PostgreSQL schema/RLS/PL/pgSQL RPC deployment via Supabase MCP, Vercel Hobby deployment via Vercel MCP, automated unit/concurrency testing, and live browser QA — combined with official platform/humanitarian documentation research (Google AI Studio, Sphere standards, Sri Lanka DMC context) during initial setup and planning.

---

## 8. Documentation Index

- [COST_AND_QUOTA.md](./COST_AND_QUOTA.md) — Verified USD 0.00 free-tier limits, safeguards & maintenance checklist through Jan 3, 2027
- [PROJECT_STATE.md](./PROJECT_STATE.md) — Engineering milestones & infrastructure status
- [docs/COMPETITIVE_ANALYSIS.md](./docs/COMPETITIVE_ANALYSIS.md) — Humanitarian grounding (Sphere, DMC) & comparison vs OpenSPP DRIMS / ResQ Hub / ReliefLink
- [docs/TEST_REPORT.md](./docs/TEST_REPORT.md) — Verified unit, concurrency, RLS, benchmark & build evidence
- [docs/DEPLOYMENT_REPORT.md](./docs/DEPLOYMENT_REPORT.md) — Live Supabase & Vercel Hobby deployment verification
- [docs/DEMO_SCRIPT.md](./docs/DEMO_SCRIPT.md) — 3-minute demonstration walkthrough
- [SUBMISSION.md](./SUBMISSION.md) — Character-limit-validated official DevFest submission responses 

---

## Responsible AI Notice
ReliefKit AI is a hackathon prototype using synthetic, anonymized data (`HH-A`, `HH-B`, `HH-C`). Do not send real beneficiary personally identifiable information to free-tier AI APIs. Real-world humanitarian deployment requires formal governance, privacy review, and zero-data-retention AI agreements.  
