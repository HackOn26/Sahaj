# Behavioural signals — "the empathetic basket"

Where the rest of Sahaj maps the **pantry** (when you run out, how much per pack),
the signals engine maps the **person behind the basket** — life-stage, health
trajectory, money-emotion, decision-style and impulse — and reacts as the user
acts in the app. The position: map emotion + life-context to **serve and protect**
the user, not exploit them (we detect a stress-buy and *don't* push more).

## The signals (`src/core/signals.ts`, pure + tested)

| Signal | What it reads | Derived from |
|---|---|---|
| **life_stage** (+ confidence) | family-with-kids / elderly / student / couple / single | members + category signature |
| **transition** | "did your household grow/shrink?" | recent vs baseline total volume |
| **event_spike** | hosting/festival = a **one-off**, not a new baseline | order size vs median |
| **diet_quality** (+ trend) | fresh-vs-processed ratio over time | category buckets, 15d vs 15d |
| **illness** | ORS + soup + tissues spike → recovery, soften upsell | health categories off baseline |
| **pay_cycle** | flush (stock up) / tight (lean) money posture | day-of-month + spend clustering |
| **trade_down** | shift to cheaper/smaller = financial pressure → value not upsell | unit-price recent vs baseline |
| **decision** | autopilot-seeking vs exploring; **doubt_set**; **explorer_score** | interaction stream |
| **stress_buy** | off-hours treat impulse → noted as one-off | late-night treat `add` |
| **attributions** | who-it's-for ("for the kids", "an elder") | category → member archetype |

## Why this scales (the computation strategy)

You never compute psychology metrics on the read path across users × products.
Three tiers:

1. **Event-time — O(1) per reaction.** Every in-app action (`add`/`remove`/`skip`/
   `swap`/`confirm`) is appended to the `InteractionEvent` stream and **invalidates
   that one household's cached signals** (`signals-service.recordInteraction`).
   Touches one household's tiny state — never the catalogue, never other users.
   Linear in events, independent of user count.

2. **Lazy rollup — O(one household's recent events).** The windowed signals are
   recomputed **only on the next read after an invalidation** (`getSignals`), then
   cached. Reads are O(1). The catalogue is touched only to map the small set being
   shown — never scanned per-signal per-request. In mock mode the cache is an
   in-process `Map`; at real scale it's Redis/DynamoDB keyed by `household_id`.

3. **Offline global — precomputed.** The cross-user signals (cohort similarity,
   co-purchase association model) are O(users²) / O(baskets·items²) — they are
   **batch-precomputed nightly** and read as a lookup. They are NOT in this hot path.

So the read path is: read a tiny precomputed per-household state → map only the
items being rendered. Writes are cheap appends + a cache bust. Nothing fans out
across the whole user×product matrix on a request.

## The relevance ledger (want − aversion)

The feed ranks and filters on two halves, gated by the constitution:

- **Want** — the positive signals (pantry-due, regulars, co-purchase, cohort,
  occasion). What we already had.
- **Aversion** (`src/core/preference.ts`) — the NEGATIVE half. Mainstream apps
  log adds and discard the rest; we score the discarded stream (added-then-
  removed, skipped, repeatedly removed) into a per-product + per-category
  aversion (0..1), a household **regret rate**, and a **suppressed** list the
  feed honours. So the feed shows what's wanted and *not what isn't*. Recency-
  decayed (45-day window, 30-day half-life); suppression at score ≥ 0.5.

## Second-order psychometrics (derived from the signals)

`src/core/psychometrics.ts` computes metrics-of-metrics — what the user is
THINKING vs what they DO — and each ACTS on the feed:

- **price_sensitivity** (0..1) — buys below the category shelf-average? Surfaced
  as "value-driven"; pairs with the value shelf.
- **intention_behaviour_gap** (-1..1) — fresh intent in-app (adds) vs fresh
  purchases. A positive gap *also* fires the fresh nudge, even when the diet
  trend is flat ("keeps adding salads that never get bought").
- **decision_fatigue** (0..1) — recent removes + swaps. When high, the feed
  **tightens** (≤4 per suggestion shelf, one per category).
- **impulsivity** (0..1) — off-routine (browse/late-night) adds vs planned digest
  adds. Surfaced as "impulse-led" vs "planned".
- **effort_preference** (0..1) — the quick-cook-vs-from-scratch ratio (ready
  staples are neutral). High → a **"Quick tonight"** shelf of low-effort picks.
  Scratch-cooking families score low; instant-food students score high.
- **waste_sensitivity** (0..1) — perishables the household pulls back. High →
  the non-fresh suggestion shelves lean to **less perishable** (the fresh nudge
  is exempt — fresh IS the point).
- **routine_ratio** (0..1) — digest-add share = a maintenance shopper.
- **mission_ratio** (0..1) — share of adds from goal-directed flows (intent /
  recipe / ghar). The intent and recipe routes now record an interaction, so the
  metric is reactive: cooking recipes raises it. High → a "you shop with a goal"
  flag; recipes & intent are the tools they lean on.
- **novelty_by_category** — first-time-buy rate per category. **Gates the
  "discover" shelf**: only push "try something new" where they actually explore;
  freeze it where they're rigid.
- **beneficiary_mix** — who the basket is for, **gated by household structure**:
  kids/elders are only credited when the household plausibly has them (family /
  elderly life-stage). A solo household reads simply as "you", so a student's
  snacks aren't mislabelled "for the kids". The who-it's-for attributions are
  gated the same way.

## Redundancy de-dupe

`dedupeFeed()` guarantees no product appears twice across the whole feed, caps how
many of one category the suggestion shelves may repeat, and **collapses SKUs that
share a need-slot** — "show the thing, not twelve interchangeable ones." Tightened
further under decision fatigue.

## Product attributes the catalogue doesn't store

`src/core/product-attributes.ts` derives, per SKU, the specifics mainstream
e-commerce rarely maps to the person: **health_score** (nutrient density),
**prep_effort** (ready/quick/cook), **indulgence** (need ↔ treat), **shelf_life**,
and **coverage-days** (pack ÷ household rate = "how long this lasts you"). The
fresh nudge ranks by health_score so it leads with the genuinely nourishing
picks, not just top-rated ones.

## Acting on the signals

The feed is **reshaped by the live signals** — each contextual shelf appears
only when its signal fires, and is framed to serve, never exploit:

- **aversion / suppressed** → excluded from every suggestion shelf. The system
  stops re-exposing what you rejected; the panel reports it honestly
  ("we get it right 86% of the time", "1 thing you didn't want — pulled").
- **deliberate dismiss** → every suggestion card has a "not for me" (✕). One tap
  records a `skip` interaction (weight 1.0 — strong + intentional), the aversion
  ledger suppresses it immediately, and the feed refetches and backfills the slot
  with the next-best pick. This is the scale-safe negative signal: one event per
  deliberate dismiss, never per render.
- **product-attribute badges** → feed cards show a green "Fresh" cue when the
  derived `health_score ≥ 0.7`, or "Ready to eat" when `prep_effort = 'ready'` —
  the derived product specifics made visible, and honest (the badge trusts the
  score, not the catalogue's looser category label).
- **diet_quality.trend === 'declining'** → a gentle `fresh_nudge` shelf ("A
  little fresher?") of fresh picks. Never shown when you're already eating fresh,
  never a scold. (Live: Arjun, the PG student.)
- **event_spike** → a `hosting` shelf ("Hosting again?") that re-offers the
  one-off's categories and says plainly *"we won't make a one-off your new
  normal."* (Live: the Vermas.)
- **trade_down OR pay_cycle === 'tight'** → a `value` shelf surfacing the
  cheapest-per-unit safe option in your own categories. Value for a stretched
  budget, not upsell. (Gated to end-of-month / a measured trade-down trend.)

The **Understanding panel** (`/insights`) surfaces the live profile + reactive
flags, framed to serve (e.g. a stress-buy reads "noted as a one-off, we won't
push more").

Every shelf is constitution-safe (allergy + diet + avoid filtered) and covered
by `tests/feed.test.ts` (fires-when / stays-quiet-when).
