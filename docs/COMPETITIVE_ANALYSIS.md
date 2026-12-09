# Competitive Analysis & Humanitarian Domain Grounding

**Project:** ReliefKit AI — Team HTTP 503  
**Date:** December 9, 2026

---

## 1. Humanitarian Problem Validation

During severe monsoonal floods and landslides in Sri Lanka, national agencies such as the **Disaster Management Centre (DMC)** and **National Disaster Relief Services Centre (NDRSC)** coordinate alongside Sri Lanka Red Cross Society (SLRCS), UN agencies, NGOs, and grassroots community relief centres.

At the last-mile packing station—community halls, schools, and temples acting as temporary distribution centres—volunteers face a specific operational bottleneck:
1. **Heterogeneous Physical Donations:** Donors drop off mixed bags and boxes (varying rice pack sizes, sealed water bottles, biscuit packets, soap bars, specific diaper sizes) without barcode manifests.
2. **Unstructured Multilingual Requests:** Affected households communicate needs in Sinhala, Tamil, English, and code-mixed speech/text (e.g., requesting infant diapers of a specific size or ready-to-eat items when floodwaters make cooking impossible).
3. **Scarce-Resource Trade-offs:** Under-supply of critical items like clean drinking water forces ad-hoc first-come-first-served (FCFS) packing, where early arrivals receive 100% of their request while later households receive drastically less or nothing.
4. **Accountability & Standards:** The **Sphere Handbook (Minimum Standards in Humanitarian Response)** emphasizes impartial, needs-based assistance, transparency, accountability to affected populations, and avoiding inappropriate distributions (such as distributing uncooked rations to households without cooking facilities).

*(Note: All scenario quantities in ReliefKit AI are synthetic software demonstration figures and are NOT presented as official Sphere ration prescriptions or measured field outcomes.)*

---

## 2. Existing Solutions Reviewed

We do **not** claim that humanitarian inventory tracking, disaster relief coordination, or AI-assisted donation matching is globally novel. Below is an honest comparison with credible existing systems:

| System | Primary Focus & Strengths | Operational Gap at the Last-Mile Packing Table |
|---|---|---|
| **OpenSPP DRIMS (`spp_drims_sl`)** | Open-source Digital Public Good tailored for Sri Lanka; integrates social protection registries, DMC administrative boundaries (HDX COD), warehouse-level stock tracking, SLA monitoring, and FIFO dispatch workflows. | Built for institutional warehouse-to-division supply chain management rather than rapid multimodal intake of mixed physical walk-in donations or household-level adaptive kit optimization under discrete-unit constraints. |
| **ResQ Hub / Vigilo / Sri Lanka Community Flood Portals** | Real-time crowdsourced flood mapping, shelter/camp directories, rescue SOS coordination, and public aid transparency during Sri Lankan flood emergencies. | Focuses on situational awareness and rescue/camp matching; does not provide transactional packing-table stock locking, multilingual constraint extraction, or mathematically validated per-household kit assembly. |
| **ReliefLink / Generic Aid Inventory Tools** | Digital logging of donated goods, warehouse catalogs, and high-level donor-to-NGO matching. | Relies on manual form entry for both donations and requests; lacks multimodal photo/voice intake, constraint-aware mathematical allocation comparison, and atomic multi-volunteer reservation locking. |

---

## 3. ReliefKit AI Differentiation

ReliefKit AI complements warehouse-level systems like OpenSPP DRIMS by targeting the **last-mile physical packing station** with an integrated 9-step human-in-the-loop architecture:

1. **Physical Donation Photographs → Verified Inventory:** Gemini multimodal vision extracts structured items, quantities, units, and uncertainties into an editable verification queue before stock enters the ledger.
2. **Multilingual Household Requests → Verifiable Requirements:** Sinhala, Tamil, English, and code-mixed text, audio, or handwritten notes become structured household demand lines plus explicit operational constraints (e.g., no cooking facilities, specific diaper sizes) with mandatory human confirmation.
3. **Contextual Understanding + Real Function Calling:** Gemini acts as a bounded planning agent that invokes real executable allocation simulation tools (`simulate_allocation`, `compare_allocation_strategies`, `validate_allocation`, `get_unfulfilled_requirements`) over an immutable Supabase snapshot.
4. **Deterministic Mathematical Allocation & Validation:** Pure TypeScript algorithms (FCFS baseline, Balanced Proportional Fulfilment, Complete Kit Focus, Coordinator Priority) calculate integer discrete-unit allocations and pass independent invariant validation without letting the LLM invent quantities.
5. **Transactional Multi-Volunteer Stock Integrity:** Supabase PostgreSQL row-level locking (`FOR UPDATE`), optimistic `inventory_version` checks, idempotency keys, and an append-only `inventory_movements` ledger guarantee two volunteers can never double-reserve the same physical supplies.
6. **Personalized Packing Checklists & Dynamic Shortage Intelligence:** Approved plans generate printable household packing checklists, track `APPROVED → PACKED → DISTRIBUTED` transitions, and immediately recompute verified multilingual donor appeals as new donations arrive.

---

## 4. References
- OpenSPP DRIMS Documentation & Sri Lanka Module (`spp_drims_sl`): https://openspp.org / https://github.com/OpenSPP
- The Sphere Handbook — Humanitarian Charter and Minimum Standards in Humanitarian Response: https://spherestandards.org/handbook/
- Sri Lanka Disaster Management Centre (DMC) & ReliefWeb Sri Lanka Flood Situation Reports: https://reliefweb.int
