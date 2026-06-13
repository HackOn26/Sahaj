# Sahaj — Architecture & Design Decisions

Deep-dive companion to [`README.md`](./README.md) (the narrative) and
[`sahaj-build-spec.md`](./sahaj-build-spec.md) (the 48-hour engineering spec).
This document exists to show *how* the system was designed, not just *what* it is:
the trace from customer pain to design principle to architectural decision, the
layered system planes, the failure-mode catalog, the scale math, and the
evaluation plan.

Honesty note: personas and baseline behaviors below are synthesized from the
problem statement, public reporting on Indian quick commerce, and team
experience — they are stated assumptions to be validated in user interviews,
not research findings. All capacity and cost figures are labeled estimates.

---

## 1. Design-thinking trace

### 1.1 Empathize — personas and jobs-to-be-done (assumption-based)

**P1 · Hostel student (Aarav, 20, shares a room with two friends).**
JTBD: "Keep us stocked and host occasions without blowing the monthly budget."
Pains: budget anxiety, group coordination over chat, forgetting essentials,
re-deciding the same snacks weekly.

**P2 · Dual-income parent (Meera, 34, family of four).**
JTBD: "Keep the kitchen running without it becoming a third job."
Pains: invisible-labor load of remembering, allergy vigilance for one child,
brand non-negotiables, mistrust of substitutions and surprise fees.

**P3 · Caregiver (Ravi, 41, elderly parent at home).**
JTBD: "When something happens at home, get the right essentials fast and safely."
Pains: urgency, low tolerance for wrong items, fear of unsafe suggestions.

**P4 · Working professional (Sana, 27, lives alone).**
JTBD: "Restock my usuals with zero thought; surprise me only where I want it."
Pains: decision fatigue on staples, enjoys discovery only in snacks/treats.

### 1.2 Define — the reframed problem

Customers cannot convert household needs into trusted, complete carts without
spending attention they don't have. The bottleneck is not search speed; it is
(a) the app's amnesia about household state, (b) intent dying at the app
boundary, and (c) item-level UI for mission-level needs.

### 1.3 Ideate → principles → architecture (traceability)

| # | Observed pain (persona) | Design principle | Architectural decision it forces |
|---|---|---|---|
| 1 | Re-deciding staples weekly (P2, P4) | Automate the chores, protect the joy | Pantry twin pre-fills only high-confidence replenishment; discovery slots render as choices with swap chips |
| 2 | Remembering is invisible labor (P2) | Recall → recognition | Draft basket as default surface; greyed "you have this" lines; digest cadence |
| 3 | Intent born outside the app (P1, P2) | Meet intent where it lives | Capture plane with share-sheet/screenshot, WhatsApp group, voice adapters; normalization into one MissionSpec |
| 4 | Fear of being charged / dark patterns (P2) | Autopilot with hands on the wheel | Never-auto-charge invariant; explicit confirm; true all-fees total; draft ≠ cart |
| 5 | "Why is this here?" confusion (all) | Every line earns its place out loud | Symbolic solver → why-strings + source tags + check badges derived from binding decisions |
| 6 | Allergy and brand non-negotiables (P2) | Declared rules beat learned guesses | Household constitution as hard constraints, separate from learned affinity |
| 7 | One bad swap kills trust (P2, P4) | Earn autonomy per category | Trust ladder: suggest → pre-fill, gated on per-category acceptance rate; substitution consent policy bounds the lattice |
| 8 | Group coordination chaos (P1) | Household, not user, is the customer | Household-scoped state; Ghar-group adapter as family-cart v0 |
| 9 | Urgent + safety-critical needs (P3) | Speed never overrides safety | Emergency missions return common-care items only; no diagnosis/medication; doctor/pharmacist nudge |
| 10 | LLM carts can't be trusted blind (judge concern) | LLM understands, solver decides, rules verify | Hard separation of parse (probabilistic) from selection (symbolic, auditable) |
| 11 | Quick-commerce unit economics (Amazon) | The same data must serve customer and P&L | Draft baskets double as forward demand; supply plane consumes them |
| 12 | Notification fatigue kills autopilot products | Predictable ritual, bounded interruptions | Fixed digest cadence + per-household notification budget |

This table is the design-thinking artifact: every architectural component below
can be traced to a numbered principle, and every principle to a persona pain.

### 1.4 Prototype & test

Prototype = the 48-hour build (spec §9). Test = the evaluation plan (§8 below):
named hypotheses, north-star and guardrail metrics, and the experiment that
would validate or kill the push thesis.

---

## 2. One engine, many missions (breadth without fragmentation)

Sahaj is a single compile pipeline; diversity lives in mission templates —
declarative configs, not code paths. Each template sets the occasion-graph
entry point, required vs optional need-slots, default constraints, trigger
type, and explanation tone.

| Mission | Trigger | Slot profile | Constraint defaults | Demo scope |
|---|---|---|---|---|
| Weekly digest | Scheduled (state engine) | Replenishment slots from pantry twin | Household budget rhythm | ✅ built |
| Occasion cart (movie night, party) | User intent | Occasion graph slots, headcount-scaled | Stated budget, diet | ✅ built |
| Recipe replication | Screenshot/share-sheet | Extracted ingredients − pantry diff | Servings from recipe | ✅ built |
| Ghar-group add | WhatsApp adapter (simulated) | Single-item or phrase parse | Inherits household rules | ✅ built (labeled sim) |
| Emergency / care | User intent, urgency flag | Care-essential slots only | Safety guardrails, speed-biased | Template shown, slide |
| Festival / seasonal | Calendar context | Festival graph subtree | Lead-time aware | Slide (one hardcoded chip allowed) |
| Month-end budget mode | Budget signal | Value-tier substitutions widened | Hard cap, savings-first tone | Slide |
| Guest mode | Calendar/intent | Headcount multiplier on staples | Time-boxed | Slide |
| Restock-on-return (travel) | Inactivity gap detected | Perishables-first | Freshness-biased | Slide |

Pitch line: "We didn't build nine features. We built one engine and nine
mission templates — adding the tenth is a JSON file, not a sprint."

---

## 3. System planes (layered architecture)

```mermaid
flowchart TB
  subgraph CP[Capture plane]
    A1[In-app text] --- A2[Share-sheet / screenshot] --- A3[WhatsApp adapter] --- A4[Voice - stretch]
  end
  subgraph SP[State plane]
    B1[Pantry twin\nlearned state] --- B2[Household constitution\ndeclared rules] --- B3[Feedback rules]
  end
  subgraph DP[Decision plane]
    C1[Parse → MissionSpec] --> C2[Mission-graph retrieval] --> C3[Basket solver] --> C4[Explanation generator]
  end
  subgraph XP[Experience plane]
    D1[Draft basket UI] --> D2[One-tap confirm]
  end
  subgraph SUP[Supply plane]
    E1[Demand aggregator] --> E2[Pincode forecast] --> E3[Pre-position + rider batching]
  end
  subgraph LP[Learning plane]
    F1[Telemetry: accept / edit / skip] --> F2[Model updates + experiments]
  end
  CP --> DP
  SP --> DP
  DP --> XP
  XP -->|orders| SP
  DP -->|draft baskets| SUP
  XP --> LP
  LP --> SP
```

A control plane (config, feature flags, mission-template registry, model
registry, guardrail switches) spans all of the above; omitted from the figure
for legibility.

**Capture plane.** Adapters normalize heterogeneous inputs into one
`MissionSpec` contract. Consent is per-adapter and revocable; raw media
(screenshots, messages) is processed and discarded — only structured specs are
stored. Roadmap: on-device parsing so raw inputs never leave the phone
(principle 4's strongest form).

**State plane.** Event-sourced: orders, skips, and feedback are immutable
events; pantry state is a projection that can be rebuilt. Learned state
(pantry twin) and declared rules (constitution) are deliberately separate
stores with different mutation rights — models may never edit the
constitution (principle 6).

**Decision plane.** The compiler. Probabilistic understanding (LLM) is
firewalled from symbolic selection (solver) by the typed MissionSpec contract
(principle 10). The solver is deterministic given inputs — same spec, same
state, same catalog snapshot → same basket — which makes carts replayable and
debuggable.

**Experience plane.** Owns the trust UX (principles 4, 5, 7, 12) and the
notification budget. Enforces the never-auto-charge invariant at the API
level, not just the UI level.

**Supply plane.** Consumes draft baskets and stockout probabilities;
publishes pincode-level forecasts with uncertainty bands (principle 11).
Read-only with respect to customer state.

**Learning plane.** Closes the loop: acceptance/edit/skip telemetry updates
rate estimates, per-category trust-ladder positions, and swap-ranking
(roadmap: contextual bandits), under the experimentation framework in §8.

---

## 4. Key flows (sequence level)

### 4.1 Offline: digest generation (scheduled, per cell)

```mermaid
sequenceDiagram
  participant EB as Scheduler (EventBridge)
  participant SE as State engine
  participant SOL as Solver
  participant DB as Draft store
  participant N as Notifier
  EB->>SE: re-score households in cell (batch)
  SE->>SE: update p_stockout per household×SKU
  SE->>SOL: candidate replenishment slots (p>θ per category)
  SOL->>SOL: apply constitution + rules + budget rhythm
  SOL->>DB: persist draft basket + whys + checks
  DB->>N: notify within household budget, at ritual time
```

### 4.2 Online: intent → cart (p95 < 2.5 s)

```mermaid
sequenceDiagram
  participant U as User / adapter
  participant API as API gateway
  participant LLM as Parser (Bedrock)
  participant ST as State plane
  participant RET as Retrieval (k-NN + filters)
  participant SOL as Solver
  U->>API: text / screenshot / message
  par parse and state fetch in parallel
    API->>LLM: parse → MissionSpec (~800 ms)
    API->>ST: pantry + constitution (~10 ms)
  end
  API->>RET: slot candidates, stock+diet+allergy+avoid filtered (~50 ms)
  RET->>SOL: ≤200 candidates
  SOL->>SOL: greedy fill + budget repair (<20 ms)
  SOL-->>U: explained draft (streamed)
```

### 4.3 Feedback → enforcement

User text ("this bread was stale — never again") → LLM parse into
`FeedbackRule{avoid, reason, severity}` → stored as event → next solve
excludes the SKU and the why-string cites the rule. Round-trip is demoable
live in under fifteen seconds.

---

## 5. Decision-plane deep dive

**MissionSpec as a firewall contract.** Typed JSON; unknown fields rejected;
parse confidence below threshold → clarifying chip instead of a guess. The
LLM can be swapped (model upgrades, on-device) without touching selection.

**Retrieval.** Mission graph (occasion → need-slot → category → SKU) stored as
adjacency + embeddings; k-NN handles unseen phrasings by mapping to nearest
occasion node. Filters applied at retrieval (stock, diet, allergen, avoid)
so the solver never sees an illegal item — defense in depth for principle 6.

**Solver.** Objective and constraints as in spec §5. Complexity: greedy fill
is O(S·C log C) for S slots and C candidates per slot (C ≤ 200 → sub-ms per
slot); budget repair is bounded by lattice depth. Exact ILP variant noted as
the offline/regression-test oracle: nightly replays compare greedy vs ILP on
sampled missions to bound the optimality gap.

**Explanations.** Generated from solver bindings (slot covered, constraint
that bound, affinity evidence), then surface-polished by a template — not
free-form LLM text — so a why-string can never contradict the actual decision.

---

## 6. Failure-mode and trade-off catalog

| Failure mode | Detection | Blast radius | Mitigation (designed-in) |
|---|---|---|---|
| Depletion prediction wrong (over-fill) | Edit/skip rate per category | Trust erosion | Confidence thresholds; under-fill bias; skip = negative observation; trust ladder demotion |
| Parse hallucination ("movie night" → wrong occasion) | Parse confidence; completeness anomaly | One bad draft | Confidence gating → clarify chip; typed spec validation; occasion whitelist |
| Stale store stock feed | Feed age monitor | Failed substitutions at pick | Availability confidence discount in solver; substitution-consent policy governs fallback |
| Allergy false-negative on catalog tags | Catalog audit; user reports | Safety incident | Dual gate (retrieval filter + solver hard block); warn-rule banner on manual adds; explicit non-guarantee disclosure |
| Notification fatigue | Open/ignore rates | Product death | Fixed ritual cadence; per-household budget; digest consolidation; easy per-category mute |
| Cold start (new household) | Observation count | Weak first drafts | Cohort priors; 60-sec pantry quick-scan onboarding; observe-before-suggest fortnight; pull mode fully functional from day one |
| LLM latency spike / outage | p95 alarms | Online intent path | Cached parses for common phrasings; degradation ladder personalized → cohort → buy-again; digest path unaffected (offline) |
| Festival/regional surge | Forecast anomaly per cell | Stockouts | Cell isolation; surge flag widens substitution lattice with consent; supply plane is the early-warning system |
| Wrong default in brand-locked category | Lock violation = bug class | Severe trust loss | Brand locks enforced at retrieval, asserted at solve, regression-tested |
| Privacy concern on adapters | Opt-in analytics | Adoption | Per-adapter consent; process-and-discard raw media; on-device roadmap; household-scoped storage |

Trade-offs we accepted knowingly: greedy over exact (latency over last-rupee
optimality, bounded by nightly ILP replay); push as opt-in-by-earned-trust
rather than default-on (slower flywheel spin-up, durable trust); curated
mission graph seeds over fully mined (cold-start quality over coverage).

---

## 7. Scale and cost envelope (estimates — verify before the deck)

Unit of scale: the dark-store cell (~one pincode cluster). Assume ~50k active
households per cell, ~150 tracked SKUs per household.

- Nightly scoring: ~7.5M household×SKU updates per cell; embarrassingly
  parallel map (Step Functions) at ~10k updates/s per worker → minutes per
  cell; cells run independently, so city-scale = more cells, not bigger jobs.
- State storage: pantry row ≈ 200 B → ~1.5 GB per cell in DynamoDB; access
  pattern is single-partition per household (partition key household_id) —
  no hot partitions across cells.
- Online path: digest is pre-computed, so morning-peak reads are key-value
  fetches; intent path QPS is bounded by active users; LLM calls are the
  cost driver → cached canonical parses for the top intents, small model for
  parse, large model reserved for screenshot extraction.
- Supply plane: aggregation is a per-cell streaming fold; forecast rows per
  cell ≈ SKUs × horizon buckets — trivially small.
- Cost shape (prototype): near-zero on free tier; (production): inference
  dominates → mitigations above; everything else is serverless-elastic.

p95 latency budget for the online path is itemized in §4.2; the digest path
has no user-facing latency at all — a deliberate architectural choice: move
the expensive thinking off the critical path.

---

## 8. Evaluation and experimentation plan

Named hypotheses:
- H1 (push): ≥60% of digest baskets confirmed with ≤2 edits within 24 h
  for households past the trust-ladder gate. (Threshold is a target, not a
  measurement.)
- H2 (capture): reel/screenshot carts convert at a higher rate than
  search-initiated carts of similar size.
- H3 (supply): cell-level forecast from draft baskets beats a
  trailing-average baseline on MAPE for the top 100 SKUs.

North-star: weekly confirmed baskets per household. Supporting: time-to-cart,
taps per order, draft acceptance rate, edits per basket. Guardrails (must not
regress): refund/complaint rate, notification opt-out rate, brand-lock
violation count (must be zero), allergy-block bypasses (zero).

Method: per-category trust-ladder gating is itself the experiment surface —
categories graduate from suggest to pre-fill only on observed acceptance;
A/B at household level for digest cadence and confidence thresholds; offline
solver replays against the ILP oracle for selection quality.

For the hackathon, these are presented as the launch experiment design —
explicitly not as results.

---

## 9. Privacy, trust, and safety architecture

Household-scoped data with member-level sensitive fields (allergies) writable
only by household admins; adapters opt-in, individually revocable, raw media
processed-and-discarded; constitution mutable by humans only, never by models;
never-auto-charge enforced server-side; health-adjacent missions constrained
to common-care items with professional-consult nudges and no diagnosis;
allergy assistance explicitly disclosed as not a medical guarantee; all
simulated components labeled in UI and demo. Roadmap: on-device parse,
differential-privacy aggregation for the supply plane.

---

## 10. What we deliberately did not build (anti-scope)

A conversational chatbot surface (thin wrapper risk; capture adapters subsume
it); multi-device family carts and polling (WhatsApp adapter is the honest
v0; full version on roadmap); picker-side expiry scanning (operations process,
cannot be truthfully demoed; data-level freshness rules kept); a recommender
"discovery feed" (protect the joy ≠ automate it); voice as a pillar (stretch
adapter only); payments and real inventory integration (mocked, labeled).
Each cut traces to the rubric: one flow end-to-end beats four partials.

---

## 11. Glossary

Pantry twin — learned per-household×SKU stock/consumption belief. Household
constitution — declared rules (diet, allergies, brand locks, substitution
policy). MissionSpec — typed contract between parser and solver. Need-slot —
a role in a mission a product can fill. Substitution lattice — policy-bounded
swap graph within a slot. Trust ladder — per-category graduation from suggest
to pre-fill. Draft basket — proposal surface; never the cart, never charged.
Cell — dark-store/pincode shard unit. Digest — the scheduled draft basket
ritual.
