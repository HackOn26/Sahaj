# SAHAJ_IDEA.md — Master Idea & Implementation Brief

Single source of truth for building Sahaj. Read fully before coding.
Authoritative order of precedence: this file > CLAUDE.md > anything else.
Background docs (context, not requirements): docs/README.md,
docs/ARCHITECTURE.md, docs/sahaj-master-doc.md.

---

## 1. The idea in 60 seconds

Quick commerce delivers in 10 minutes but shopping still takes 30, because the
app forgets the household between sessions, intent is born outside the app
(reels, family WhatsApp), and the UI is item-level while needs are
mission-level ("movie night for 6 under ₹800"). Sahaj inverts pull to push:

- A **pantry twin** (per-household × SKU stock + consumption belief) and a
  **household constitution** (declared diet, allergies, brand locks,
  substitution consent, avoid/warn rules) model the home.
- An **intent compiler** turns any input — typed text, a recipe-reel
  screenshot, a family-group message — into a typed MissionSpec, then a
  deterministic **solver** builds an explained, budget-true draft basket.
- The default session is a 10-second **draft basket review**: confidence chips,
  why-strings, swap chips, true all-fees total, one-tap confirm. Never
  auto-charged.
- Aggregated draft baskets double as a **forward demand signal** for dark
  stores (shown as a mock ops heatmap).

Signature: the LLM understands, the solver decides, the rules verify.

## 2. Demo household (seeded as `home_001`)

3 members; vegetarian; peanut allergy (hard); brand locks: milk → "Amul Taaza",
toothpaste → "Colgate"; substitution_policy: ask_before_substitute;
monthly_budget_hint: 6000; category_criticality: milk/atta high, staples
medium, snacks low. 8 weeks of seeded order history establishing cadences
(milk ~every 2 days, bread ~4 days, atta ~30 days, detergent ~30 days, coffee
~21 days, eggs excluded — vegetarian household).

## 3. Screens (App Router pages)

1. `/` Draft basket (home). Shows current draft: line items with name, qty,
   price, confidence chip (High/Med/Low), source tag chip when present
   ("running low" / "from Ghar group" / "from your reel"), why-string
   (expandable), check badges (stock, allergy-safe, budget, fresh), swap chips,
   warn banners; greyed "you have this" section; mission completeness bar;
   true total breakdown (items + delivery + handling + platform fee = payable);
   Confirm button; "Generate digest" button (demo trigger for the scheduled
   job).
2. `/intent` Intent input: text box + image upload (reel screenshot) + canned
   example chips ("Movie night for 6 under ₹800", "Breakfast for the week").
3. `/settings` Constitution editor: diet, allergies, brand locks, substitution
   policy, per-category autopilot level (off / suggest / pre-fill), feedback
   box ("tell Sahaj about a past order…") that creates avoid/warn rules.
4. `/ghar` Simulated WhatsApp harness: a chat-style page labeled
   "SIMULATED — Ghar group adapter"; typing a message posts to the webhook and
   shows the resulting draft change.
5. `/ops` Ops dashboard: pincode grid/heatmap of predicted 48h demand for top
   SKUs with p10/p90 bands, labeled "Simulated aggregation".

Visual style: clean, mobile-first, Tailwind; no component library required.

## 4. Domain types (zod in `src/core/types.ts` — source of truth)

```ts
HouseholdProfile { household_id, members: string[], diet: Diet[],
  allergies: string[], brand_locks: Record<category, brand>,
  substitution_policy: 'exact_only'|'same_brand'|'cheaper_ok'|'ask_before_substitute',
  monthly_budget_hint: number,
  category_criticality: Record<category,'high'|'medium'|'low'>,
  autopilot: Record<category,'off'|'suggest'|'prefill'> }

PantryState { household_id, sku, est_stock_units: number,
  consumption_rate_per_day: number, rate_confidence: number,
  last_observed: ISODate, p_stockout_next_cycle: number }

FeedbackRule { household_id, product_id, rule: 'avoid'|'warn',
  reason: string, severity: 'high'|'medium'|'low', scope: 'household',
  created_at: ISODate }

MissionSpec { occasion: string, servings?: number,
  constraints: { budget_inr?: number, dietary: Diet[], deadline_min?: number },
  explicit_items: string[], exclusions_from_rules: string[],
  source: 'in_app_text'|'screenshot'|'whatsapp'|'digest'|'voice' }

Product { product_id, name, category, need_slots: string[], brand,
  price_inr, unit_size, stock_at_store: number, expiry_date?: ISODate,
  perishable: boolean, diet_tags: Diet[], allergen_tags: string[],
  rating: number, complaint_rate: number }

CartLine { product_id, qty, why: string, confidence: number,
  checks: { in_stock, allergy_safe, budget_fit, fresh }: booleans,
  swaps: { product_id, axis: 'cheaper'|'premium'|'usual'|'bigger_pack',
           delta_inr: number }[],
  source_tag?: string, warn?: { reason: string } }

DraftBasket { household_id, mission: MissionSpec, lines: CartLine[],
  have_already: { product_id, note: string }[],
  completeness_pct: number,
  totals: { items, delivery_fee, handling_fee, platform_fee, payable },
  created_at }

Order { order_id, household_id, lines, totals, confirmed_at }   // mock pay

OpsForecast { pincode, horizon_hours: 48,
  sku_demand: { sku, expected_units, p10, p90 }[] }
```

## 5. Core algorithms

### 5.1 State engine (`src/core/state-engine/`)

For each household × SKU with ≥1 purchase:
- Normalize pack sizes to units (e.g., 1L milk = 1.0 unit).
- consumption_rate_per_day = EWMA (α = 0.5) over `pack_units / gap_days` for
  consecutive purchase gaps; if < 3 observations, use cohort default from
  `data/cohort-defaults.json` (provide sensible values per category).
- est_stock_units = last purchase units − rate × days_since; floor at 0.
- rate_confidence = min(1, observations/5) decayed by
  0.98^days_since_last_observation.
- delivery cycle = 3 days. p_stockout_next_cycle =
  clamp01((rate × 3 − est_stock) / (rate × 3)) when rate > 0 else 0.
- Digest trigger: include SKU when p_stockout > θ(criticality):
  high 0.4, medium 0.6, low 0.8 — AND autopilot[category] ≠ 'off'.
  If autopilot = 'suggest', mark line confidence channel as suggestion (UI
  shows an "Add?" affordance instead of pre-checked).
- Skip handling: a digest line removed before confirm emits a `skip` event →
  rate ×= 0.85, confidence ×= 0.9.

### 5.2 Mission graph (`src/core/missions/graph.ts`) — seed exactly these

Occasions → need-slots (required\*, optional). Slot ids are
`"<occasion>.<slot>"` and must match Product.need_slots in seed data.

1. movie_night: snack_main\*, beverage\*, snack_secondary, dessert, disposables
2. house_party: snack_main\*, snack_secondary\*, beverage\*, dessert,
   disposables\*, ice
3. breakfast_essentials: bread_or_base\*, dairy\*, spread, fruit, beverage_hot
4. fever_care: hydration\*, thermometer\*, tissues\*, light_food, sanitizer
   (common-care items ONLY; UI shows the consult-a-professional note)
5. exam_week: beverage_hot\*, snack_main\*, instant_food, stationery
6. guest_dinner: staple_main\*, vegetable\*, dairy\*, dessert, beverage
7. recipe_dynamic: slots generated 1:1 from extracted ingredient list
   (each ingredient = a required slot matched by category/name search).

Quantity scaling: qty = ceil(servings / serving_size_per_unit) with
serving_size defaults per category in `data/serving-sizes.json`.

### 5.3 Solver (`src/core/solver/`)

Inputs: MissionSpec, HouseholdProfile, FeedbackRule[], PantryState[],
Product[] (store catalog snapshot).

Pipeline:
1. Filter candidates: in stock; diet_tags ⊇ mission dietary; allergen_tags ∩
   household.allergies = ∅; not in avoid rules; brand-locked categories keep
   only the locked brand; perishables expiring < 3 days from now excluded.
2. Pantry diff: for slots satisfiable by a SKU with p_stockout < 0.2 and
   est_stock ≥ needed qty → move to have_already with note "you have this".
3. Score: utility(i) = slot_weight (required 1.0 / optional 0.6)
   × affinity (1 + 0.1 × times_bought, cap 1.5)
   × freshness_factor (1.0; 0.7 if expiry < 7 days for perishables)
   − complaint_rate × 2.
4. Fill: required slots then optional, pick argmax utility/price per slot.
5. Budget repair: while payable > budget — apply the policy-allowed swap with
   max savings & min utility loss (cheaper_ok → any cheaper same-slot item;
   same_brand → cheaper pack of same brand; ask_before_substitute/exact_only →
   no auto-swap, instead drop lowest-utility optional slot). Stop when within
   budget or only required slots remain; if still over, mark
   completeness/budget_fit accordingly.
6. Swaps: for each line compute up to 3 policy-allowed alternatives along axes
   cheaper / premium / usual (usual = most-bought brand in category) /
   bigger_pack.
7. Warn rules: a warn-rule product chosen only if user explicitly added it;
   attach warn{reason}. Avoid-rule products never appear (test this).
8. Explanations (`src/core/explain.ts`): deterministic templates filled from
   decisions, e.g. "Covers {slot} for {servings}; fits ₹{budget}; you bought
   {brand} {n}×." Swap-repair lines append "Swapped {a}→{b}, saved ₹{d} to fit
   budget." Digest lines: "Running low — est. {days} days left."
9. Totals: delivery_fee 25, handling_fee 10, platform_fee 5 (constants in
   `src/core/fees.ts`), payable = items + fees. completeness_pct =
   covered required slots / total required slots × 100.

Determinism: stable sort with product_id tiebreaker. Snapshot tests pin the
movie-night golden basket.

### 5.4 Parsing (`src/infra/llm/`)

`LlmClient` interface: `parseMission(text)`, `extractIngredients(imageBytes)`,
`parseFeedback(text)`. MockLlmClient returns fixtures for: "Movie night for 6
under ₹800" (and the ₹-less variant), "doodh khatam"/"doodh khatam ho gaya" →
explicit_items ["milk"], "this bread was stale — never again" → avoid rule for
the seeded bread SKU brand, plus the fixture reel → exactly the 11-ingredient
list in `data/fixtures/biryani-ingredients.json` (6 of which the seed pantry
already covers). Bedrock client (M8): Converse API, JSON-only prompts from
`prompts/`, zod-validate, retry once with the validation error, else return
`ParseFailed` → UI clarify chip. Prompts include 3 Hinglish few-shots.

## 6. API contracts (App Router route handlers; zod-validated)

- `POST /api/intent` {text?, image_b64?, source} → DraftBasket | ParseFailed
- `POST /api/digest/generate` {} → DraftBasket          (demo trigger)
- `GET  /api/digest` → DraftBasket | null
- `POST /api/basket/swap` {line_product_id, swap_product_id} → DraftBasket
- `POST /api/basket/remove` {product_id} → DraftBasket   (emits skip event)
- `POST /api/basket/confirm` {confirm: true} → Order     (only order path)
- `POST /api/feedback` {text} → FeedbackRule
- `POST /api/adapters/whatsapp` {group_msg} → DraftBasket   [simulated]
- `GET  /api/ops/forecast?pincode=560034` → OpsForecast      [mock]
- `GET/PUT /api/household` → HouseholdProfile (+ pantry snapshot on GET)

Confirm updates pantry state (purchase events) and clears the draft.

## 7. Seed data (`npm run seed`, generators in `data/`)

~300 products across: dairy, bakery, staples (atta/rice/oil), snacks (include
≥3 peanut-allergen SKUs and one "Brand X chips" used for the stale-feedback
demo), beverages (cold + hot), instant food, desserts/ice cream, fruits/veg,
personal care, household cleaning, party disposables + ice, fever-care
(thermometer, ORS, tissues, sanitizer, soup), stationery. Include: the two
brand-locked brands; one near-expiry perishable (for the freshness exclusion
test); realistic ₹ prices; need_slots populated to cover §5.2. 8-week order
history per §2. Cohort defaults + serving sizes JSONs.

## 8. Storage modes

Mock mode (default): in-memory repos seeded at boot from `data/seed.json`
(generated by `npm run seed`); state persists for the process lifetime.
AWS mode (M8): DynamoDB on-demand tables `sahaj_households`, `sahaj_pantry`
(PK household_id, SK sku), `sahaj_rules`, `sahaj_orders`, `sahaj_drafts`,
`sahaj_catalog` (PK store_id, SK product_id); same repo interfaces.

## 9. Milestones and acceptance criteria

**M0 Scaffold.** Next.js 15 + TS strict + Tailwind + vitest + eslint + zod;
scripts dev/seed/test/typecheck/lint/check; repo layout per CLAUDE.md; shell
page renders. AC: `npm run check` green; `/` serves.

**M1 Schemas + repos + seed.** All §4 types as zod; repo interfaces +
in-memory impls; seed generates §7 data. AC: seed asserts ≥300 products,
8-week history, demo household; schema round-trip tests pass.

**M2 State engine.** §5.1 implemented. AC: with seed data, milk p_stockout >
0.8 and detergent in [0.3,0.9] window per its cadence; a once-bought item uses
cohort default; skip event lowers rate; pure-function unit tests; digest list
respects θ and autopilot settings.

**M3 Solver.** §5.2–5.3. AC: golden movie_night (servings 6, ₹800, vegetarian)
basket: payable ≤ 800, zero allergen SKUs, locked brands honored, completeness
100, deterministic snapshot stable across runs; avoid-rule SKU never appears;
budget-repair test (₹400 budget triggers swaps/drops); fever_care returns only
common-care slots.

**M4 Parse layer.** LlmClient + MockLlmClient fixtures per §5.4; `/api/intent`
wired (mock). AC: both Hinglish fixtures parse; invalid text → ParseFailed →
HTTP 422 with clarify payload; no network in tests.

**M5 Digest + draft basket UI + settings.** Screens 1 & 3; confirm flow;
never-auto-charge server check; skip-on-remove. AC: manual checkpoint — press
"Generate digest" → review → remove one line → confirm → order stored, pantry
updated, new digest excludes just-bought items; settings edits persist and
change next solve (e.g., autopilot off empties digest for that category).

**M6 Intent + reel.** Screen 2; image upload path using fixture extraction in
mock mode; pantry-diff greying; source tags. AC: fixture reel → 11 extracted,
6 greyed, 5-line cart under budget bar; typed movie-night intent → golden cart
rendered with chips/whys/swaps.

**M7 Feedback + Ghar + ops.** Screens 4 & 5; `/api/feedback` round-trip;
whatsapp sim; mock aggregator (deterministic pseudo-households per pincode).
AC: live feedback "this bread was stale — never again" → rebuilt digest
excludes that brand with cited why; "doodh khatam" in `/ghar` → milk line with
"from Ghar group" tag; `/ops` renders bands; "Simulated" labels visible on
both.

**M8 AWS mode + deploy.** Dynamo repos, Bedrock LlmClient, env config,
Amplify deploy, cloud seed script. AC: deployed URL passes the M5–M7 manual
checkpoints with `MOCK_MODE=false` (or, if Bedrock access is blocked, deployed
in mock mode with the limitation noted in docs/DECISIONS.md); `npm run check`
still green. Then FREEZE for video.

Stretch (only after M8): voice input via Web Speech API feeding `/api/intent`.

## 10. Demo requirements (what the video must show working)

(1) digest → one-tap confirm in ~10s; (2) settings/constitution + live
feedback exclusion; (3) reel screenshot → diffed cart; (4) Ghar sim → tagged
milk line, with "simulated" said aloud; (5) ops heatmap; (6) a removed line
visibly lowering next digest confidence. Latency target in demo: intent →
rendered cart < 3 s in mock mode.

## 11. Deployment notes (M8)

AWS Amplify Hosting connected to the repo (Next.js SSR preset); env vars:
MOCK_MODE, AWS region, table names, BEDROCK_REGION/MODEL_ID/VISION_MODEL_ID.
Enable Bedrock model access in-console first (can lag — request early).
DynamoDB on-demand. Set a billing alarm. Freeze after deploy; record video
against the live URL; keep `npm run dev` mock mode as fallback.

## 12. Guardrails (mirror of CLAUDE.md invariants — both apply)

Never auto-charge; LLM never selects products; deterministic solver; allergy
dual-gate; absolute brand locks; constitution human-mutated only; simulated
surfaces labeled; no fabricated metrics; fever_care = common-care items only
with a "consult a doctor or pharmacist for medicines" note in the UI.

## 13. Glossary

Pantry twin — learned stock/consumption belief. Constitution — declared rules.
MissionSpec — typed parse output, the LLM/solver firewall. Need-slot — a role
a product fills in a mission. Lattice/swaps — policy-bounded alternatives.
Digest — the scheduled draft basket (button-triggered in demo). Ghar group —
simulated family WhatsApp adapter. Draft basket — proposal surface; never the
cart, never charged.
