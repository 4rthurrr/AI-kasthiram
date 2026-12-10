# ReliefKit AI — 3-Minute Video Demonstration Script

**Competition:** DevFest Sri Lanka 2026 — AI Kasthiram  
**Team:** HTTP 503  
**Target Duration:** 3:00 (180 seconds)  
**Recording Rules:** Free screen-recording tool (OBS Studio / Windows Clipchamp). Never fabricate AI latency; if trimming wait time, display a transparent `[Trimmed 2s API wait]` caption. Record operational flow in Live Mode once `GEMINI_API_KEY` is configured (or transparently label Demo Mode if recording offline).

---

## 0:00–0:20 — The Last-Mile Packing Table Problem (20s)
- **Visual:** Real tabletop photo/clip of mixed flood donations (rice bags, 500 ml water bottles, biscuits, soap, Size M diapers) transitioning into ReliefKit AI Landing Page (`/`).
- **Narration:**
  > "During Sri Lankan floods, relief stations don't receive neat barcoded pallets — volunteers face mixed physical donations alongside Sinhala and Tamil household requests. One family has an infant needing Size M diapers; another has a flooded kitchen and can't cook raw rice; and clean drinking water is almost always scarce. Meet **ReliefKit AI**: every donation, where it matters."

## 0:20–0:45 — Physical AI Perception (25s)
- **Visual:** Open **AI Donation Intake Studio** (`/donations`). Click **1-Click: Load Sample Flood Table Photo** (or drop a real mixed-supply photograph) and click **Extract Items with Live Gemini Vision**.
- **Narration:**
  > "Volunteers photograph the donation table. Gemini multimodal vision extracts normalized products, visible counts, bounding boxes, and explicit uncertainty warnings — never inventing hidden stock or unreadable expiry dates. A volunteer verifies or rejects damaged items before committing an idempotent batch to Supabase PostgreSQL."

## 0:45–1:05 — AI-First Mobile Voice & Multilingual Family Intake (20s)
- **Visual:** Open the zero-login mobile family portal (`/request`). Tap **Tap to Speak Voice Note** (or tap the **Sinhala flooded-kitchen example chip**). Show the **AI Understood & Auto-Filled Your Kit** card appear live from Gemini, automatically setting family size to `5`, switching **Cannot cook right now** ON (locking raw rice to `0`), and filling water, biscuits, and soap with zero PII. Show the anonymous ticket appear in `/households` for volunteer approval.
- **Narration:**
  > "Next, affected families don't struggle with complex forms. On any mobile phone, they simply speak a Sinhala, Tamil, or English voice note or type naturally. Gemini auto-fills their relief kit, detects a flooded kitchen to automatically skip uncooked rice, and keeps every request strictly anonymous with zero PII until a volunteer approves it."

## 1:05–1:40 — Real-Time Streaming Agentic Allocation (35s)
- **Visual:** Open **Agentic Allocation Command Center** (`/allocation`). Click **Run Live Gemini Agent**. Highlight the live streaming **Agent Activity Feed** on the right displaying concrete per-tool findings (`get_confirmed_inventory`, `compare_allocation_strategies`, `validate_allocation`, `get_unfulfilled_requirements`) and the animated **React Flow** supply-to-household graph on the left.
- **Narration:**
  > "Here is our core innovation: the Agentic Allocation Command Center. Instead of letting an LLM hallucinate allocation tables, Gemini invokes 7 real, read-only planning tools over an immutable Supabase snapshot. You can watch every actual tool call execute in real time. The animated network connects verified supplies on the left to personalized household kits on the right — automatically blocking uncooked rice for Household B and Size-mismatched diapers for Household A."

## 1:40–2:05 — Mathematical Validation & Strategy Lab (25s)
- **Visual:** Toggle between **FCFS Baseline** and **Balanced Proportional** in `/allocation`, then open **AI Strategy Lab** (`/strategy-lab`) and adjust a water slider instantaneously (< 2 ms).
- **Narration:**
  > "Look at scarce drinking water: 12 litres available against 16 litres requested. Under First-Come-First-Served, Household C drops to 33.33% fulfilment. With our exact discrete Balanced Proportional allocator, the same 12 litres lifts the minimum household floor to 75% — zero extra water needed. Coordinators can also test what-if sliders locally in under a millisecond with zero Gemini quota spent."

## 2:05–2:30 — Adaptive Allocation on New Donation (25s)
- **Visual:** Click **+8 Water Bottles (+4 L)** (or confirm a new water batch) and open **Shortage Intelligence** (`/shortages`). Show the 4 L water shortage drop to 0 L and generate trilingual English, Sinhala, and Tamil donor appeals.
- **Narration:**
  > "When 8 more 500 ml water bottles arrive, Supabase increments the inventory version, the 4-litre shortage vanishes, and every household reaches 100% water fulfilment. Any remaining gaps automatically power verified trilingual donor appeals in English, Sinhala, and Tamil — ready to review and copy, never auto-published."

## 2:30–2:45 — Transactional Packing & Scannable QR Labels (15s)
- **Visual:** Click **Approve & Reserve Kits**, navigate to **Smart Packing Station** (`/packing`), check off items, open the **QR / Printable Kit Label** modal showing the scannable QR code for the anonymous household bag, and click **Mark Packed → Confirm Distributed**.
- **Narration:**
  > "When the coordinator approves a plan, a PostgreSQL transaction with `FOR UPDATE` row locking reserves stock atomically so two volunteers can never double-book the same bottles, generating printable checklists and tracking packed-to-distributed handovers."

## 2:45–3:00 — Benchmarks, Architecture & Safeguards (15s)
- **Visual:** Open **Impact & Transparency** (`/impact`), highlighting 120-scenario benchmark charts (117/120 favorable min-fulfilment lifts, 100% inventory conservation, 0 invalid allocations, 0.14 ms mean latency) and Responsible AI safeguards.
- **Narration:**
  > "Across 120 seeded synthetic scenarios and 11 live database concurrency tests, ReliefKit AI achieved 100% inventory conservation and zero invalid allocations — built and deployed on free tiers at USD 0.00 cost. ReliefKit AI by Team HTTP 503: every donation, where it matters."
