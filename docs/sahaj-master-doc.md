# Sahaj — Master Document

**Amazon Now Sahaj · HackOn with Amazon Season 6 · Problem Statement 3: Reimagining the Shopping Experience**

This is the single consolidated reference: product, features, design thinking,
architecture, AI usage, deployment, execution plan, demo, metrics, and Q&A.
Companion files: `README.md` (narrative), `ARCHITECTURE.md` (design deep dive),
`sahaj-build-spec.md` (Kiro engineering spec).

Honesty banner: all quantitative outcomes in this document are projections or
stated assumptions — not measured results. All simulated components are labeled.

---

## Contents

1. Executive summary
2. The problem
3. Insight and design principles
4. Personas (assumption-based)
5. Complete feature inventory
6. User journeys
7. System architecture
8. Data models
9. API surface
10. AI usage (LLMs, embeddings, and why nothing is trained)
11. Failure modes and trade-offs
12. Scale and latency
13. Deployment plan
14. 48-hour execution plan
15. Demo script
16. Metrics, hypotheses, experiments
17. Business case for Amazon
18. Differentiation and anticipated judge Q&A
19. Six-month roadmap
20. Safety, honesty, and guardrails
21. Submission checklist
22. Glossary

---

## 1. Executive summary

Sahaj (Hindi: effortless) inverts quick-commerce shopping from pull to push.
Today delivery takes 10 minutes and shopping takes 30, because the app forgets
the household between sessions, intent is born outside the app, and the UI is
item-level while needs are mission-level. Sahaj maintains a probabilistic model
of the household's pantry and a declared constitution of its rules (diet,
allergies, brand locks, substitution consent), captures intent wherever it
appears (typed, screenshot of a reel, family WhatsApp message, voice), and
compiles missions into explained, budget-true draft baskets the user confirms
in one tap. Every draft basket doubles as a forward demand signal that lets
Amazon Now dark stores pre-position inventory and batch riders.

Thesis: **Search is polling. We built push.** Trust line: **the basket builds
itself — and every item is one your household already trusts.** Architectural
signature: **the LLM understands, the solver decides, the rules verify.**

---

## 2. The problem

Quick commerce solved the delivery bottleneck and left the shopping bottleneck
untouched. Three structural causes (not UI causes):

1. **Household amnesia.** The app knows orders, not state — what's in the
   kitchen, what's running low, who eats what, which brands are non-negotiable.
2. **Intent dies at the app boundary.** Real intent appears in reels, family
   group chats, and calendars; a human must ferry it into the app as searches.
3. **Item-level interface for mission-level needs.** "Movie night for six under
   ₹800" is one decision; the app makes it fifteen.

---

## 3. Insight and design principles

If the system continuously knows household state, the default session becomes
approval, not construction — and a pre-order draft basket is demand information
Amazon has never had, powering supply-side economics. Customer feature and
supply optimization are the same machine: that is the flywheel.

Pain → principle → architecture traceability:

| # | Pain | Principle | Architectural consequence |
|---|---|---|---|
| 1 | Re-deciding staples weekly | Automate the chores, protect the joy | Pre-fill only high-confidence replenishment; discovery slots render as choices |
| 2 | Remembering is invisible labor | Recall → recognition | Draft basket default surface; greyed "you have this"; fixed digest ritual |
| 3 | Intent born outside the app | Meet intent where it lives | Capture plane: share-sheet, WhatsApp, voice adapters → one MissionSpec |
| 4 | Fear of being charged | Autopilot with hands on the wheel | Never-auto-charge invariant; draft ≠ cart; true all-fees total |
| 5 | "Why is this here?" | Every line earns its place out loud | Solver-derived why-strings, source tags, check badges |
| 6 | Allergies and brand non-negotiables | Declared rules beat learned guesses | Constitution as hard constraints, separate from learned affinity |
| 7 | One bad swap kills trust | Earn autonomy per category | Trust ladder gated on acceptance; substitution-consent-bounded lattice |
| 8 | Group coordination chaos | The household is the customer | Household-scoped state; Ghar-group adapter as family-cart v0 |
| 9 | Urgent, safety-critical needs | Speed never overrides safety | Care missions: common items only, no diagnosis, professional nudge |
| 10 | LLM carts can't be trusted blind | Understand / decide / verify separation | Probabilistic parse firewalled from symbolic selection by typed MissionSpec |
| 11 | Quick-commerce unit economics | Same data serves customer and P&L | Supply plane consumes draft baskets as forward demand |
| 12 | Notification fatigue | Predictable ritual, bounded interruptions | Digest cadence + per-household notification budget |

---

## 4. Personas (assumption-based; to validate in interviews)

**Hostel student** — budget-capped occasions, group adds, forgets essentials.
**Dual-income parent** — kitchen-as-third-job, child allergy vigilance, brand
locks, substitution mistrust. **Caregiver** — urgent safe essentials, zero
tolerance for wrong items. **Working professional** — zero-thought restock of
usuals; enjoys discovery only in treats.

---

## 5. Complete feature inventory

Tag legend: **[build]** in the 48-hour prototype · **[sim]** built but
simulated and labeled · **[slide]** designed, presented on slides ·
**[roadmap]** six-month vision.

**A. Capture (intent surfaces)**
1. In-app intent box (typed missions) — [build]
2. Screenshot / share-sheet adapter (reel → ingredients via multimodal LLM) — [build]
3. Ghar-group WhatsApp adapter ("doodh khatam" → draft item, source-tagged) — [sim]
4. Voice input (Web Speech API → same parse path) — [stretch, build only if ahead]

**B. Household model**
5. Pantry twin: per household×SKU stock + consumption belief with confidence — [build, simplified math]
6. Depletion forecasting with per-category trigger thresholds — [build]
7. Household constitution: diet, allergies, brand locks, budget rhythm — [build]
8. Substitution consent policy (exact / same-brand / cheaper-ok / ask-first) — [build]
9. Never-add-again and warn-me rules from natural-language feedback — [build]
10. Cohort priors + pantry quick-scan onboarding for cold start — [build: cohort defaults; scan UI minimal]

**C. Intent compiler**
11. LLM parse → typed MissionSpec (Hinglish-capable, schema-validated) — [build]
12. Mission graph retrieval (occasion → need-slots → SKUs) + embedding fallback — [build, 6 seeded occasions]
13. Real-time stock / diet / allergen / avoid filtering at retrieval — [build]
14. Constrained basket solver (budget knapsack over substitution lattice) — [build]
15. Pantry diff ("you have this" greyed lines) — [build]
16. Per-line explanations, confidence, check badges — [build]
17. Mission completeness score — [build]
18. Swap chips on trade-off axes (cheaper / premium / your usual / bigger pack) — [build]
19. Budget repair pass (auto swap-down to fit cap, policy-bounded) — [build]

**D. Trust and experience**
20. Draft basket surface with one-tap confirm; never auto-charge — [build]
21. True all-fees-included price upfront — [build]
22. Warning banners on warn-rule items; hard blocks invisible — [build]
23. Source tags ("running low", "from Ghar group", "from your reel") — [build]
24. Trust ladder: per-category graduation from suggest → pre-fill — [build: static config; learning loop roadmap]
25. Per-household notification budget + fixed digest ritual — [build: cadence; budget logic minimal]
26. Per-category autopilot settings incl. full off (pull-only mode) — [build: settings screen]

**E. Mission templates (one engine, many missions)**
27. Weekly digest — [build] · 28. Occasion cart — [build] · 29. Recipe
replication — [build] · 30. Ghar-group add — [sim] · 31. Emergency/care —
[slide, template shown] · 32. Festival/seasonal — [slide, one hardcoded chip
allowed] · 33. Month-end budget mode — [slide] · 34. Guest mode — [slide] ·
35. Restock-on-return — [slide]

**F. Supply side**
36. Demand aggregator: draft baskets + stockout probabilities → pincode forecast — [sim aggregation]
37. Ops dashboard: 48-hour demand heatmap with uncertainty — [build UI, mock data]
38. Rider batching of time-flexible autopilot orders — [slide narrative]
39. Dark-store pre-positioning feed — [slide narrative]

**G. Roadmap features** — family cart with multi-device adds/approvals/polls,
native Alexa, picker-side freshness verification + trust ledger,
seasonal/context engine, Personalize-backed affinity, contextual bandits for
swaps, real inventory/payments, on-device parsing — all [roadmap], see §19.

---

## 6. User journeys

**Sunday 6 pm digest.** Notification → 14-item draft, running-low tags,
confidence chips, swap chips, three greyed "you have this" lines, completeness
100%, true total ₹1,240 → one tap → done in ~10 seconds.

**Reel to cart.** Share a biryani reel screenshot → 11 ingredients extracted →
6 greyed (pantry diff) → 5-item cart under a budget bar, each line with a why.

**Ghar group.** "Doodh khatam" in the family WhatsApp → milk in the next draft
tagged "from Ghar group". (Webhook simulated; labeled.)

**Trust round-trip.** Type "this bread was stale — never again" → structured
avoid-rule → rebuild excludes the brand with a cited why; manual re-add of a
warn-rule item shows a banner; allergy-conflicting items never appear at all.

---

## 7. System architecture

### 7.1 Planes

```mermaid
flowchart TB
  subgraph CP[Capture plane]
    A1[In-app text] --- A2[Share-sheet] --- A3[WhatsApp adapter] --- A4[Voice]
  end
  subgraph SP[State plane]
    B1[Pantry twin] --- B2[Constitution] --- B3[Feedback rules]
  end
  subgraph DP[Decision plane]
    C1[Parse] --> C2[Retrieve] --> C3[Solve] --> C4[Explain]
  end
  subgraph XP[Experience plane]
    D1[Draft basket] --> D2[One-tap confirm]
  end
  subgraph SUP[Supply plane]
    E1[Aggregator] --> E2[Pincode forecast] --> E3[Pre-position + batching]
  end
  subgraph LP[Learning plane]
    F1[Accept/edit/skip telemetry] --> F2[Model + ladder updates]
  end
  CP --> DP
  SP --> DP
  DP --> XP
  XP -->|orders| SP
  DP -->|drafts| SUP
  XP --> LP
  LP --> SP
```

A control plane (config, feature flags, mission-template and model registries,
guardrail switches) spans all planes.

### 7.2 Component deep dives

**Pantry twin (state engine).** 48-hour version: consumption rate = EWMA of
pack-size-normalized inter-purchase intervals; cohort default under 3
observations; linear stock decay; P(stockout next cycle) from remaining stock ÷
rate; per-category trigger θ (high 0.4 / med 0.6 / low 0.8); skip ⇒ rate ×0.85
and confidence down. Production formulation (slides, labeled): Gamma prior on
rate per household×SKU, hierarchical over pincode × household-size × category
cohorts; posterior per purchase; stockout = survival function; uncertainty
grows with observation age; event-sourced via streams, nightly batch re-score
per cell.

**Constitution + rules.** Declared, human-mutable only; models may never edit.
Avoid = hard exclusion; warn = banner; allergies dual-gated (retrieval filter +
solver assertion). Substitution policy bounds the swap lattice.

**Compiler.** Parse: Bedrock LLM → typed MissionSpec; confidence-gated (low →
clarify chip, never a guess); schema-validated with one retry. Retrieve:
mission graph adjacency + embeddings (k-NN) with hard filters so the solver
never sees an illegal item. Solve: maximize Σ utility·x (utility =
slot-coverage × affinity × freshness − complaint penalty) s.t. budget, one item
per slot over the lattice, brand locks, freshness blocks/penalties, stock,
minus pantry-covered items; greedy marginal-utility-per-rupee + budget-repair
swap-down; deterministic given inputs (replayable, debuggable); ILP as offline
oracle bounding the optimality gap. Explain: templates filled from solver
bindings — a why can never contradict the decision.

Solver pseudocode:
```
candidates = retrieve(mission, store)          # stock+diet+allergy+avoid filtered
candidates -= pantry_covered(mission, state)   # grey out, don't buy
for slot in required_then_optional(mission):
    pick argmax utility(i)/price(i) among slot-eligible
while total > budget:
    best policy-allowed lattice swap (max savings, min utility loss)
    else drop lowest-utility optional slot
emit lines{why, confidence, checks, swaps} + completeness + true_total
```

**Experience plane.** Owns trust UX and the never-auto-charge invariant
(enforced server-side), notification budget, ritual cadence, per-category
autopilot settings with a full-off pull mode (graceful degradation of the
thesis itself).

**Supply plane.** Per-cell streaming fold of stockout probabilities + pending
drafts → SKU-level 48-hour forecast with p10/p90 bands → replenishment feed and
batching scheduler for time-flexible orders. Read-only on customer state.

**Learning plane.** Telemetry → rate updates, ladder graduations, swap ranking
(bandits on roadmap) under §16's experiment framework.

### 7.3 Sequence flows

```mermaid
sequenceDiagram
  participant EB as Scheduler
  participant SE as State engine
  participant SOL as Solver
  participant DB as Draft store
  participant N as Notifier
  EB->>SE: batch re-score cell
  SE->>SOL: slots with p_stockout > θ(category)
  SOL->>DB: draft + whys + checks + true total
  DB->>N: notify at ritual time within budget
```

```mermaid
sequenceDiagram
  participant U as User/adapter
  participant API as API
  participant LLM as Parser
  participant ST as State
  participant RET as Retrieval
  participant SOL as Solver
  U->>API: text / screenshot / message
  par parallel
    API->>LLM: parse → MissionSpec (~800 ms)
    API->>ST: pantry + constitution (~10 ms)
  end
  API->>RET: filtered candidates (~50 ms)
  RET->>SOL: ≤200 items
  SOL-->>U: explained draft (<20 ms solve, streamed)
```

---

## 8. Data models

```json
// HouseholdProfile (constitution)
{ "household_id":"home_001","members":["u1","u2","u3"],"diet":["vegetarian"],
  "allergies":["peanut"],"brand_locks":{"milk":"Amul Taaza"},
  "substitution_policy":"ask_before_substitute","monthly_budget_hint":6000,
  "category_criticality":{"milk":"high","snacks":"low"} }
```
```json
// PantryState entry
{ "household_id":"home_001","sku":"sku_milk_1l","est_stock_units":0.4,
  "consumption_rate_per_day":0.55,"rate_confidence":0.78,
  "last_observed":"2026-06-10","p_stockout_next_cycle":0.83 }
```
```json
// FeedbackRule
{ "household_id":"home_001","product_id":"sku_305","rule":"avoid",
  "reason":"allergy_risk","severity":"high","scope":"household",
  "created_at":"2026-06-12" }
```
```json
// MissionSpec
{ "occasion":"movie_night","servings":6,
  "constraints":{"budget_inr":800,"dietary":["vegetarian"],"deadline_min":30},
  "explicit_items":["ice cream"],"exclusions_from_rules":["sku_305"],
  "source":"in_app_text" }
```
```json
// Product (seeded catalog ~300 SKUs)
{ "product_id":"sku_101","name":"Classic salted popcorn","category":"snacks",
  "need_slots":["movie_night.snack_main"],"brand":"PopJoy","price_inr":120,
  "unit_size":"150g","stock_at_store":42,"expiry_date":"2026-07-10",
  "diet_tags":["vegetarian"],"allergen_tags":[],"rating":4.4,
  "complaint_rate":0.01 }
```
```json
// CartLine
{ "product_id":"sku_101","qty":2,
  "why":"Covers the main snack slot for 6; fits budget; bought PopJoy 4 times.",
  "confidence":0.91,
  "checks":{"in_stock":true,"allergy_safe":true,"budget_fit":true,"fresh":true},
  "swaps":[{"product_id":"sku_102","axis":"cheaper","delta_inr":-30}],
  "source_tag":null }
```
```json
// OpsForecast (mock aggregation)
{ "pincode":"560034","horizon_hours":48,
  "sku_demand":[{"sku":"sku_milk_1l","expected_units":412,"p10":360,"p90":470}] }
```

---

## 9. API surface

POST /intent {text|image_b64|source} → DraftBasket · GET /digest → DraftBasket
· POST /basket/swap {line_id,swap_id} → DraftBasket · POST /basket/confirm →
OrderConfirmation (mock pay, never auto-charge) · POST /feedback {text} →
FeedbackRule · POST /adapters/whatsapp {group_msg} → DraftBasket [simulated] ·
GET /ops/forecast?pincode= → OpsForecast [mock] · GET /household → profile +
pantry snapshot.

---

## 10. AI usage — and why nothing is trained

LLMs live in exactly one plane: **understanding**, via Amazon Bedrock
inference APIs on pre-trained foundation models. Uses: (a) intent parse →
MissionSpec, (b) multimodal screenshot → ingredient list, (c) feedback text →
FeedbackRule, (d) WhatsApp/Hinglish phrase parse. Work required is prompt
engineering: schema-in-prompt, 2–3 few-shot examples (include Hinglish),
JSON-only instruction, code-side schema validation with one retry, cached
canonical parses for common intents. **Zero training, zero fine-tuning, zero
GPUs, zero datasets.**

No LLM anywhere else, by design: the solver is deterministic code; the pantry
twin is online statistics (EWMA now, Bayesian updating in production — learning
without a training pipeline); retrieval uses a pre-trained embeddings API +
OpenSearch k-NN; why-strings are solver-bound templates.

Two different AIs, don't conflate: **Kiro** writes our code at build time;
**Bedrock** runs inside the product at runtime (separate credits).

Judge-ready framing: "Foundation models where probabilistic understanding is
needed, deterministic code where decisions are made, online statistics where
personalization happens — no training-data requirement, no cold-start dataset
problem, swappable understanding layer. Trained components (learning-to-rank,
bandits, demand models) arrive on the roadmap once real telemetry exists."

---

## 11. Failure modes and trade-offs

| Failure | Detection | Mitigation |
|---|---|---|
| Over-filled drafts (prediction wrong) | Edit/skip rate | Confidence thresholds; under-fill bias; skip = negative signal; ladder demotion |
| Parse hallucination | Parse confidence, anomaly | Confidence gate → clarify chip; typed-spec validation; occasion whitelist |
| Stale stock feed | Feed-age monitor | Availability confidence discount; consent-bounded substitution |
| Allergy tag false-negative | Catalog audit, reports | Dual gate (filter + solver block); warn banners; explicit non-guarantee disclosure |
| Notification fatigue | Ignore/opt-out rates | Ritual cadence; per-household budget; per-category mute |
| Cold start | Observation count | Cohort priors; pantry quick-scan; observe-first fortnight; pull mode is the floor |
| LLM latency/outage | p95 alarms | Cached parses; ladder personalized → cohort → buy-again; digest path is offline |
| Festival surge per region | Forecast anomaly | Cell isolation; consent-widened lattice; supply plane as early warning |
| Brand-lock violation | Assertion = bug class | Enforced at retrieval, asserted at solve, regression-tested (must be zero) |
| Adapter privacy concern | Opt-in analytics | Per-adapter consent; process-and-discard raw media; on-device roadmap |

Accepted trade-offs: greedy over exact (latency over last-rupee optimality,
bounded by nightly ILP replay); push earned per category rather than default-on
(slower flywheel, durable trust); curated graph seeds over fully mined
(cold-start quality over coverage); modular-monolith demo deploy vs
microservice production design (speed now, scale story intact).

---

## 12. Scale and latency (estimates)

Unit of scale = dark-store cell (~one pincode cluster, assume ~50k active
households, ~150 tracked SKUs each). Nightly scoring ≈ 7.5M household×SKU
updates per cell — embarrassingly parallel map, minutes per cell; city scale =
more cells, not bigger jobs. Pantry state ≈ 1.5 GB per cell in DynamoDB;
partition key household_id (single-partition access, no hot keys). Online
intent path p95 < 2.5 s (parse ~800 ms ∥ state ~10 ms → retrieval ~50 ms →
solve <20 ms → hydrate ~50 ms); digest path has zero user-facing latency —
expensive thinking moved off the critical path. Inference is the cost driver:
small model for text parse, large multimodal only for screenshots, canonical-
parse cache. Degradation ladder: personalized → cohort prior → buy-again.

---

## 13. Deployment plan

**What judging requires:** working prototype + demo video + PRD. A live URL is
optional but a credibility multiplier on an AWS-themed event — plan for it,
but never at the expense of the build.

**Demo-grade deployment (what we actually ship in 48 h):**
- One Next.js app (UI + API routes) = single deploy unit, hosted on **AWS
  Amplify Hosting** (connect repo, auto-build, HTTPS out of the box).
- **DynamoDB** on-demand tables (profiles, pantry, rules, carts, catalog).
- **Amazon Bedrock** invoked from API routes via an IAM role; enable model
  access in a Bedrock-supported region first (do this early — access can lag).
- Seed script loads the 300-SKU catalog + mock history (`npm run seed`).
- Digest trigger: a visible "generate digest" button in the demo; EventBridge
  cron stated as the production trigger (labeled honestly).
- Env/secrets in Amplify environment variables; set a billing alarm; everything
  sits inside free tier + event credits at demo traffic.
- Timeline: deploy by hour ~36, freeze, record the video against the live URL,
  keep a local run as fallback. Nothing merges after freeze.

**Production mapping (slides):** the same planes decompose into Lambda
services behind API Gateway, Kinesis event sourcing, Step Functions nightly
re-score per cell, OpenSearch k-NN retrieval, EventBridge schedules — i.e.,
the modular monolith's module boundaries are the future service boundaries.
Say this out loud: "we deployed a modular monolith for the demo; the seams are
already the production service cuts."

---

## 14. 48-hour execution plan

H0–4: lock scope to this doc; write the Kiro spec from §§5–9 (the spec is a
submission artifact); seed catalog + history + one household; request Bedrock
model access. H4–14: A) state engine + digest + pantry diff; B) parse →
MissionSpec → retrieval → solver core; C) draft basket UI + constitution
screen. H14–26: A) feedback-rule pipeline + WhatsApp sim webhook; B) swaps
lattice + consent policy + expiry/complaint penalties + completeness + true
price; C) screenshot adapter + greyed states + settings (autopilot levels).
H26–34: end-to-end integration; ops heatmap (mock); chips/banners/tags;
polish. H34–38: Amplify deploy + freeze; architecture slides; PRD/press
release; metrics slide (assumptions stated). H38–44: demo video record + edit;
pitch rehearsal; stretch voice only if everything is green. H44–48: buffer +
submission.

Team split (3): one owns state plane + digest, one owns decision plane +
adapters, one owns experience plane + ops dashboard + docs/pitch.

---

## 15. Demo script (~2.5 min)

1. Hook (15 s): "Delivery takes 10 minutes. Shopping takes 30. The app forgets
   your home every time you open it."
2. Digest (30 s): draft of 14 items, running-low tags, true total → one tap →
   ordered in ~10 seconds.
3. Trust beats (25 s): constitution screen; live feedback "this bread was
   stale — never again" → rebuild excludes it with a cited why; peanut item
   blocked by allergy rule on a manual add.
4. Reel → cart (35 s): share screenshot → 11 extracted, 6 greyed "you have
   this" → 5-item cart under budget bar.
5. Ghar group (20 s): simulated webhook "doodh khatam" → milk tagged "from
   Ghar group". Say "simulated" on camera.
6. Flywheel (25 s): ops heatmap → "every draft basket is a forward order;
   dark stores pre-position, riders batch."
7. Close (10 s): "Search is polling. We built push — and every item that
   arrives is one the household already trusts."

---

## 16. Metrics, hypotheses, experiments

North-star: weekly confirmed baskets per household. Supporting: time-to-cart,
taps per order, draft acceptance rate, edits per basket. Guardrails (no
regression tolerated): refund/complaint rate, notification opt-outs,
brand-lock violations (zero), allergy-block bypasses (zero). Supply: forecast
MAPE vs trailing-average baseline, batch rate, cost per drop.

Hypotheses (targets, not measurements): H1 ≥60% of digests confirmed with ≤2
edits within 24 h for ladder-graduated households; H2 reel-carts convert above
search-carts of similar size; H3 draft-basket forecast beats baseline MAPE on
top-100 SKUs per cell. Method: ladder gating is the experiment surface;
household-level A/B on cadence and thresholds; nightly greedy-vs-ILP replay
bounds selection quality.

---

## 17. Business case for Amazon

Demand side: collapsing time-to-cart from tens of minutes to seconds should
lift frequency, basket size, completion, retention — Sahaj makes Amazon Now the
default way a household stays stocked (the strongest habit loop in commerce).
Supply side: forward demand improves dark-store placement; time-flexible
autopilot orders batch into shared rider routes, cutting cost per drop — the
two real profitability levers of quick commerce. Strategic moat: a chatbot is
copyable in a sprint; a household state model compounds with every order and
leverages Amazon's unique stack (order history, catalog, local fulfillment,
Alexa's presence in the home). ROI is presented as a sensitivity model with
stated assumptions; baseline figures framed as assumptions or cited from
public sources. Projection — not measured.

---

## 18. Differentiation and anticipated judge Q&A

**"Isn't this Subscribe & Save?"** S&S is fixed-cadence and item-level; it
breaks under variable consumption (guests, exams, festivals). Sahaj is
adaptive, basket-level, state-based. Buy Again is reactive; Alexa lists are
manual capture. None produce a supply-side signal.

**"Won't pushing items confuse users?"** We never touch the cart — we propose
a draft on a predictable ritual, with a why and a source tag on every line,
never auto-charging. Drafts convert recall (remember 14 things) into
recognition (scan 14, veto 2). We automate chores (staples) and protect joy
(discovery stays choice-based). Autonomy is earned per category via the trust
ladder, and push can be turned fully off — pull mode is still the best
intent-cart builder in the room. Validation metric: acceptance rate (H1).

**"Did you train a model?"** No — by design. See §10 framing.

**"What if the LLM hallucinates a cart?"** It can't reach the cart. The LLM
only produces a typed MissionSpec; a deterministic solver selects items from a
filtered catalog under hard constraints. Illegal items are excluded before the
solver ever sees them.

**"Doesn't autopilot kill discovery revenue?"** Discovery slots are
deliberately choice-rendered, and freed attention is re-investable in
curiosity. We automate the part of the basket nobody browses with pleasure.

**"Privacy of reading family chats?"** Opt-in per adapter, process-and-discard
raw media, household-scoped storage, on-device parsing on the roadmap.

**"Why not a chatbot interface?"** A chatbot is one more capture adapter at
best; as a product it's a thin wrapper over search with no state, no
guarantees, and nothing for the supply side.

**"Why should Amazon build this vs competitors?"** The flywheel needs order
history + catalog + local fulfillment + (eventually) an in-home voice surface.
Only Amazon has all four.

**"Where's cart pooling / group ordering?"** Two senses, two answers. Within a
household: the Ghar-group adapter is the v0; the full multi-device family cart
with approvals and polls is on the roadmap (a second product surface — not
worth fragmenting the 48-hour build). Across households: explicit
neighbor-pooling asks customers to coordinate timing, payments, and item
sorting — coordination labor that violates "automate the chores" and the
quick-commerce promise of now. Sahaj captures pooling's economics without its
social cost: the supply plane batches time-flexible autopilot orders into
shared rider routes automatically (feature #38) — pooling as infrastructure,
not as a social feature. The one user-facing version that preserves the
incentive without coordination, "society mode" (opt into a building's shared
drop slot for a fee waiver; the system aggregates, neighbors never talk), is
on the roadmap.

---

## 19. Six-month roadmap

Native Alexa ("Alexa, build the match-night cart"); full family cart
(multi-device adds, approvals, polls — Ghar adapter is v0); society mode —
pooled delivery windows where households opt into a building's shared drop
slot for fee waivers (the system aggregates demand; neighbors never
coordinate); picker-side
freshness/expiry verification feeding a trust ledger of products, sellers,
hubs; seasonal/context engine on the mission graph; Personalize-backed
affinity; contextual bandits for swap ranking; real Amazon Now inventory and
payments; on-device intent parsing; differential-privacy aggregation for the
supply plane.

---

## 20. Safety, honesty, and guardrails

Care missions return common-care items only — no diagnosis, no medication
recommendations, with a consult-a-professional nudge. Allergy handling is
disclosed as safety assistance, not a medical guarantee. Never auto-charge,
enforced server-side. Every simulated component labeled in UI, video, and
docs. No metric presented as measured unless measured. Constitution mutable by
humans only. Raw adapter media processed and discarded.

---

## 21. Submission checklist

☐ Repo with README.md, ARCHITECTURE.md, sahaj-build-spec.md, this master doc
☐ Kiro spec artifact (spec-driven development evidence)
☐ Working prototype (deployed Amplify URL + local fallback)
☐ Demo video (~2.5 min, recorded against the live URL, simulations labeled)
☐ PRD (this document fulfills it: problem, customer, solution per brief)
☐ Architecture diagrams exported for slides
☐ Pitch deck: story → demo → architecture → flywheel → metrics → roadmap
☐ Billing alarm set; deploy frozen by hour ~38

---

## 22. Glossary

Pantry twin — learned per-household×SKU stock/consumption belief. Household
constitution — declared rules (diet, allergies, brand locks, substitution
policy). MissionSpec — typed contract between parser and solver. Need-slot — a
role in a mission a product can fill. Substitution lattice — policy-bounded
swap graph within a slot. Trust ladder — per-category graduation from suggest
to pre-fill. Draft basket — proposal surface; never the cart, never charged.
Cell — dark-store/pincode shard unit. Digest — the scheduled draft ritual.
Ghar group — the family WhatsApp adapter. Flywheel — drafts as forward demand
improving fulfillment, improving the experience, growing adoption.
