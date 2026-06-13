# Amazon Now Sahaj — merged build spec

Sahaj core (household state autopilot + intent compiler + supply flywheel) with the
strongest trust elements absorbed from the "Assured HomeCart" concept.
Intended use: paste into Kiro as the source spec for spec-driven development.

Theme: Reimagining the Shopping Experience (HackOn S6, Problem Statement 3).
Status: hackathon prototype spec — 48-hour scope. All data is mock/seeded;
all simulated integrations are explicitly labeled as simulated in the demo.

---

## 1. One-line pitch and thesis

Sahaj turns quick-commerce shopping from a 30-minute pull (search, compare, build)
into a 10-second push (review, swap, confirm) — a basket that builds itself from
household state and ambient intent, where every item is one the household already
trusts, and where every draft basket doubles as a forward demand signal for
Amazon Now dark stores.

Thesis lines for the pitch:
- "Search is polling. We built push."
- "The basket builds itself — and every item is one your household already trusts."

---

## 2. Merge decisions (HomeCart → Sahaj)

| HomeCart element | Decision | Where it lands in Sahaj |
|---|---|---|
| Intent-to-cart engine | Already in Sahaj | Intent compiler (LLM parse → mission spec → solver) |
| Household memory graph | Absorb (as "household constitution") | Declared-rules layer beside the learned pantry twin |
| Never-add-again / warn-me rules | Absorb | Hard exclusions + warning constraints in the solver |
| Allergy & dietary guardrails | Absorb | Hard filters at retrieval + solver constraints |
| Substitution consent policy | Absorb | Bounds the solver's swap lattice per household |
| Near-expiry blocking / freshness | Absorb (data-level only) | `expiry_date` penalty/block term in solver; no picker ops |
| True final price upfront | Absorb | Draft basket UI shows all-fees-in total |
| Per-item explanations + checks | Absorb (pattern) | `why` string + `checks` booleans on every cart line |
| Mission completeness score | Absorb | Solver reports % of mission need-slots covered |
| Running-low prediction | Superseded | Pantry twin (state engine) is the stronger version |
| Product fit score (additive) | Superseded | Solver utility function (transparent, constraint-aware) |
| Voice cart editing | Stretch goal only | Web Speech API input adapter, hour 36+ if ahead |
| Family cart (multi-device adds) | Defer to vision | WhatsApp family-group adapter covers the 48h story |
| Group polling | Defer to vision | Roadmap slide |
| Picker verification / expiry shield ops | Defer to vision | Roadmap slide (ops process, can't be honestly demoed) |
| Trust ledger (hub/seller quality) | Defer to vision (tiny absorb) | `complaint_rate` field feeds a solver penalty now; full ledger on roadmap |
| Seasonal/contextual must-haves | Defer to vision (tiny absorb) | One hardcoded context chip allowed in demo; engine on roadmap |
| Native Alexa integration | Defer to vision | Roadmap slide |

Scope rule (from the judging brief): one flow solved end-to-end beats four solved
partially. Anything marked "defer" must not consume build hours.

---

## 3. System overview

Four subsystems, one happy path.

A. Household model
   - Pantry twin (learned): per household × SKU inventory belief + depletion forecast.
   - Household constitution (declared): diet, allergies, brand locks, substitution
     policy, avoid/warn rules, budget rhythm. Learned state + declared rules
     together define what "trusted" means for this household.

B. Intent compiler
   - Parse any intent (typed, screenshot, WhatsApp message, voice-stretch) into a
     typed MissionSpec → retrieve candidates from the mission graph filtered by
     dark-store stock → solve into a basket under budget/diet/trust constraints →
     emit explained cart lines.

C. Draft basket surface
   - One screen: line items with confidence chips, why-strings, check badges,
     swap chips (cheaper / premium / your usual), mission completeness %, true
     all-fees-in price, one-tap confirm. Never auto-charge.

D. Supply-side flywheel
   - Demand aggregator sums draft baskets + stockout probabilities per pincode →
     ops dashboard heatmap (next 48h predicted demand) → narrative: pre-positioning
     and rider batching improve cost per drop. (Dashboard uses mock aggregation.)

Input adapters (intent surfaces):
   1. In-app text box (primary).
   2. Screenshot / share-sheet → multimodal LLM extracts items (e.g., recipe reel).
   3. WhatsApp family group → simulated webhook parses "doodh khatam" → adds milk
      to draft with a "from Ghar group" tag. Label as simulated in demo.
   4. Voice (stretch only): Web Speech API → same parse path.

---

## 4. Data models

HouseholdProfile (constitution — declared rules)
```json
{
  "household_id": "home_001",
  "members": ["user_1", "user_2", "user_3"],
  "diet": ["vegetarian"],
  "allergies": ["peanut"],
  "brand_locks": { "milk": "Amul Taaza", "toothpaste": "Colgate" },
  "substitution_policy": "ask_before_substitute",
  "monthly_budget_hint": 6000,
  "category_criticality": { "milk": "high", "snacks": "low" }
}
```
`substitution_policy` ∈ exact_only | same_brand | cheaper_ok | ask_before_substitute.

PantryState entry (learned)
```json
{
  "household_id": "home_001",
  "sku": "sku_milk_1l",
  "est_stock_units": 0.4,
  "consumption_rate_per_day": 0.55,
  "rate_confidence": 0.78,
  "last_observed": "2026-06-10",
  "p_stockout_next_cycle": 0.83
}
```

FeedbackRule (absorbed from HomeCart)
```json
{
  "household_id": "home_001",
  "product_id": "sku_305",
  "rule": "avoid",
  "reason": "allergy_risk",
  "severity": "high",
  "scope": "household",
  "created_at": "2026-06-12"
}
```
rule ∈ avoid (hard block) | warn (allowed with banner). Created from
natural-language post-order feedback ("this bread was stale", "never add this
shampoo again") parsed by the LLM into this schema.

MissionSpec (compiler output of parse stage)
```json
{
  "occasion": "movie_night",
  "servings": 6,
  "constraints": { "budget_inr": 800, "dietary": ["vegetarian"], "deadline_min": 30 },
  "explicit_items": ["ice cream"],
  "exclusions_from_rules": ["sku_305"],
  "source": "in_app_text"
}
```

Product (catalog; seeded ~300 SKUs)
```json
{
  "product_id": "sku_101",
  "name": "Classic salted popcorn",
  "category": "snacks",
  "need_slots": ["movie_night.snack_main"],
  "brand": "PopJoy",
  "price_inr": 120,
  "unit_size": "150g",
  "stock_at_store": 42,
  "expiry_date": "2026-07-10",
  "diet_tags": ["vegetarian"],
  "allergen_tags": [],
  "rating": 4.4,
  "complaint_rate": 0.01
}
```

CartLine (compiler final output)
```json
{
  "product_id": "sku_101",
  "qty": 2,
  "why": "Covers the main snack slot for 6 people; fits budget; your household bought PopJoy 4 times.",
  "confidence": 0.91,
  "checks": { "in_stock": true, "allergy_safe": true, "budget_fit": true, "fresh": true },
  "swaps": [ { "product_id": "sku_102", "axis": "cheaper", "delta_inr": -30 } ],
  "source_tag": null
}
```
`source_tag` examples: "from Ghar group", "from your reel", "running low".

OpsForecast (aggregator output, mock)
```json
{
  "pincode": "560034",
  "horizon_hours": 48,
  "sku_demand": [ { "sku": "sku_milk_1l", "expected_units": 412, "p10": 360, "p90": 470 } ]
}
```

---

## 5. Basket solver spec

Objective: maximize Σ utility(i)·x_i over candidate items i, where
utility(i) = mission_coverage_weight(i) × affinity(i) × freshness_factor(i)
             − complaint_penalty(i).

Constraints:
- Budget: Σ price(i)·qty(i) ≤ MissionSpec.budget_inr (hard).
- Dietary: items must carry all required diet_tags (hard filter at retrieval).
- Allergy: any allergen_tags ∩ household.allergies → excluded (hard, never shown).
- Avoid rules: FeedbackRule.rule == "avoid" → excluded (hard).
- Warn rules: rule == "warn" → allowed only with a warning banner on the line.
- Need-slots: at most one item per mission need slot (substitution lattice).
- Substitution bounds: swap candidates restricted by household substitution_policy
  (e.g., same_brand limits the lattice to one brand; ask_before_substitute means
  swaps are offered as chips, never auto-applied).
- Brand locks: in locked categories, only the locked brand is eligible.
- Freshness: expiry within 3 days of delivery → blocked for perishables;
  within 7 days → freshness_factor penalty.
- Stock: x_i ≤ stock_at_store(i).
- Pantry diff: items with p_stockout_next_cycle < 0.2 and est_stock > need →
  shown greyed as "you have this" instead of added.

Algorithm (48h version): greedy by marginal utility per rupee within each need
slot, then a repair pass to satisfy budget (swap down along the lattice, largest
savings first). Note in slides: exact variant is a small ILP; greedy is the
latency-friendly approximation.

Outputs per line: why-string composed from the binding decisions (slot covered,
constraint that forced a swap, affinity evidence), confidence, checks, swap chips.
Basket-level outputs: mission completeness % (covered slots / required slots),
true total (items + delivery + handling + platform fees − discounts).

Pseudocode:
```
candidates = retrieve(mission, store_stock)            # diet + allergy + avoid filtered
candidates -= pantry_covered(mission, pantry_state)    # grey these out, don't buy
for slot in mission.need_slots (required first):
    pick argmax utility(i)/price(i) among slot-eligible candidates
while total > budget:
    apply best lattice swap (max savings, min utility loss, policy-allowed)
    if none possible: drop lowest-utility optional slot
emit lines with why/confidence/checks/swaps + completeness + true_total
```

---

## 6. Household state engine spec

48-hour implementation (honest simplified version):
- consumption_rate = exponentially weighted mean of (pack_size / inter-purchase
  interval) over order history; fall back to cohort default when < 3 observations.
- est_stock decays linearly by rate since last purchase; purchase resets it.
- p_stockout_next_cycle from remaining stock ÷ rate vs. delivery cycle length.
- Trigger into draft basket when p_stockout > θ(category_criticality):
  high → 0.4, medium → 0.6, low → 0.8.
- Skipping a digest item: multiply rate estimate by 0.85 and lower confidence.

Production formulation (slide only, label clearly as production design):
- Gamma prior on rate per household×SKU, hierarchical over
  (pincode × household_size × category) cohorts; posterior updated per purchase;
  stockout = survival function of remaining stock under posterior; uncertainty
  grows with time since last observation. Event-sourced via stream processing,
  nightly batch re-score partitioned by dark-store cell.

---

## 7. API surface (for Kiro scaffolding)

- POST /intent            body: { text | image_b64 | source } → DraftBasket
- GET  /digest            → DraftBasket (scheduled state-engine basket)
- POST /basket/swap       body: { line_id, swap_id } → DraftBasket
- POST /basket/confirm    → OrderConfirmation (mock payment, never auto-charge)
- POST /feedback          body: { text } → FeedbackRule (parsed + stored)
- POST /adapters/whatsapp body: { group_msg } → updated DraftBasket  [simulated]
- GET  /ops/forecast?pincode=560034 → OpsForecast  [mock aggregation]
- GET  /household         → profile + pantry snapshot (for the profile screen)

---

## 8. Architecture

Prototype: React/Next PWA → API Gateway → Lambda services (intent, state, solver,
feedback, adapters, ops) → DynamoDB (profiles, pantry, rules, carts) + seeded
catalog in DynamoDB/OpenSearch → Bedrock (Claude) for parse + multimodal
screenshot extraction. EventBridge cron triggers the digest build.

Scale story (slides; matches the two architecture diagrams already drawn):
shard by dark-store/pincode cell; event-sourced pantry state via Kinesis;
nightly Step Functions batch re-score; OpenSearch k-NN for mission retrieval;
degradation ladder personalized model → cohort prior → buy-again heuristic;
p95 intent→cart < 2.5s (parse ~800ms in parallel with pantry fetch, retrieval
~50ms, solver <20ms on ≤200 candidates); per-household notification budget;
idempotent order placement; stale-stock flags lower availability confidence.

Principle to state out loud (shared with HomeCart, worth keeping):
the LLM understands, the solver decides, the rules verify — no hallucinated carts.

---

## 9. 48-hour build plan

Hours 0–4   Lock scope to this spec. Write Kiro spec from sections 3–7 and keep
            the spec as a submission artifact. Seed catalog (~300 SKUs across 6
            occasions), mock order history, one household profile.
Hours 4–14  Person A: state engine (simplified) + digest endpoint + pantry diff.
            Person B: intent parse → MissionSpec → retrieval → solver core.
            Person C: draft basket UI skeleton + profile screen.
Hours 14–26 A: feedback rules pipeline (text → rule → solver constraint) +
            WhatsApp simulated webhook. B: swaps lattice + substitution policy +
            expiry/complaint penalties + completeness + true price. C: screenshot
            adapter UI + multimodal extraction + greyed "you have this" states.
Hours 26–34 Integrate happy path end-to-end; ops heatmap dashboard (mock);
            confidence chips, warning banners, source tags; polish.
Hours 34–40 Architecture diagram slides, PRD/press release, metrics slide
            (assumptions stated, no invented data).
Hours 40–46 Demo video record + edit; rehearse pitch; stretch: voice input
            only if everything above is done.
Hours 46–48 Buffer + submission.

---

## 10. Demo script (~2.5 min)

1. Hook (15s): "Delivery takes 10 minutes. Shopping takes 30. The app forgets
   your home every time you open it."
2. Sunday digest (30s): open app → 14-item draft basket, confidence chips,
   "running low" tags, true all-fees total → one tap → ordered in ~10 seconds.
3. Trust beats (25s): show the constitution screen; type feedback "this bread
   was stale — never again"; rebuild basket → bread brand excluded with a why;
   a peanut snack is blocked by the allergy rule (banner shown on a manual add).
4. Reel → cart (35s): screenshot a recipe reel → share to Sahaj → 11 items
   extracted, 6 greyed "you have this" → 5-item cart under the budget bar.
5. Ghar group (20s): simulated WhatsApp webhook fires "doodh khatam" → milk
   appears tagged "from Ghar group". Say the word "simulated" on camera.
6. Flywheel (25s): ops heatmap of predicted demand next 48h per pincode →
   "every draft basket is a forward order; dark stores pre-position, riders
   batch — the same data structure serves the customer and the P&L."
7. Close (10s): "Search is polling. We built push — and every item that arrives
   is one the household already trusts."

---

## 11. Judging criteria mapping

- Presentation: customer story (the household, not a user), the push-vs-pull
  reframe, trust constitution; ROI = conversion + frequency + basket size on the
  demand side, forecast accuracy + batching + cost-per-drop on the supply side.
- Implementation: one happy path end-to-end with real logic (state engine,
  solver, rules) — not a chatbot wrapper; explanations and checks on every line.
- Scalability: section 8 numbers and trade-offs; LLM/solver separation;
  degradation ladder; geo-cell sharding.
- Futuristic vision: section 12.

Differentiation answer to have ready: Subscribe & Save is fixed-cadence and
item-level; Buy Again is reactive; Alexa lists are manual. Sahaj is adaptive,
basket-level, state-based, captures intent across app boundaries, and produces
a supply-side signal none of those generate.

---

## 12. Six-month vision (deferred items live here)

Family cart with multi-device adds, approvals, and group polling; native Alexa
("Alexa, build the match-night cart"); picker-side expiry shield and freshness
verification at fulfillment; full trust ledger scoring products, sellers, and
hubs with a feedback loop into ranking; seasonal/context engine (weather,
festivals, exams) feeding the mission graph; Amazon Personalize-backed affinity;
real Amazon Now inventory and payments integration; on-device intent parsing
for privacy.

---

## 13. Honesty and safety guardrails

- Label every simulation on camera and in the PRD (WhatsApp webhook, ops
  aggregation, payments, catalog).
- No invented metrics: present today's-baseline numbers as stated assumptions
  and ROI as a sensitivity model; cite public sources for any market figures.
- Health flows (e.g., "fever essentials") offer common care items only — no
  diagnosis, no medication recommendations; suggest consulting a doctor or
  pharmacist for medicines.
- Never auto-charge; the human confirms every order.
- Allergy handling is preference/safety assistance, not a medical guarantee —
  say so in the UI footnote.
