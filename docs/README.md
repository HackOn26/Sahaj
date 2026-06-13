# Amazon Now Sahaj

**The basket that builds itself — and every item in it is one your household already trusts.**

Sahaj (Hindi: *effortless*) reimagines quick-commerce shopping for Amazon Now. Today, delivery takes 10 minutes but shopping takes 30. Sahaj inverts the experience: instead of the customer searching, comparing, and assembling a cart item by item, a draft basket assembles itself — from the household's predicted pantry state, from intent captured wherever it is born (a recipe reel, a family WhatsApp message, a typed sentence), and from a declared set of household rules about diet, allergies, brands, and substitutions. The customer's job shrinks to ten seconds: review, swap, confirm.

And because every draft basket is a probabilistic *forward order*, the same data structure that serves the customer becomes a demand forecast that lets Amazon Now dark stores pre-position inventory and batch riders — attacking the two biggest cost levers in quick commerce.

> Built for HackOn with Amazon Season 6 · Problem Statement 3: Reimagining the Shopping Experience.
> Companion document: [`sahaj-build-spec.md`](./sahaj-build-spec.md) (the engineering spec used for spec-driven development in Kiro).

---

## 1. The problem

Quick commerce solved the delivery bottleneck and left the shopping bottleneck untouched. Opening a quick-commerce app to do a weekly shop still means running fifteen search–compare–add loops, second-guessing brands and pack sizes, watching the total creep past the budget, and discovering the real price (fees included) only at checkout. The result is a strange asymmetry: the rider arrives in 10 minutes, but the cart took half an hour to build.

We believe this persists because of three structural problems, not UI problems:

**The app has amnesia about the household.** It knows your orders, but not your home's *state* — what's in the kitchen right now, what's running low, who you cook for, which brands are non-negotiable and which are interchangeable, what someone here is allergic to. Every session starts from zero context, so every session costs full effort.

**Intent is born outside the app and dies at the app boundary.** Real shopping intent appears in a recipe reel on Instagram, in a family WhatsApp group ("doodh khatam ho gaya"), in a calendar entry about Friday's guests. Today a human must notice that intent, remember it, open the app, and manually re-type it as a series of searches. The friction isn't inside the app — it's getting intent *into* the app.

**The interface is item-level while shopping is mission-level.** Nobody's actual goal is "buy popcorn." The goal is "movie night for six under ₹800," "this week's breakfasts," "fever care for tonight." One mission, one decision — but the app forces it to be fifteen decisions.

## 2. The insight

**Search is polling. We built push.**

If the system continuously maintains a belief about the household's state, the default shopping session doesn't need to be a search session at all — it can be an *approval* session. The basket that you would have built is already waiting; you edit it instead of constructing it. Search remains available, but it becomes the fallback rather than the front door.

This reframing produces a second, less obvious consequence. A draft basket that exists *before* the order is placed is information Amazon has never had at this fidelity: a per-household, per-SKU, time-stamped prediction of imminent demand. Aggregated across a pincode, draft baskets form a forward order book. Dark stores can stock against it. Riders can be routed against it, because autopilot orders are time-flexible and therefore batchable. The customer feature and the supply-chain optimization are the *same machine* — that is the flywheel.

## 3. What using Sahaj feels like

**Sunday, 6 pm.** A notification: "Your weekly basket is ready — 14 items, ₹1,240 all fees included." You open it. Milk, atta, and detergent carry a small "running low" tag with a confidence chip. Two snack items have swap chips ("cheaper −₹38" / "your usual"). Three items you'd normally rebuy are greyed out: *you have this*. The mission completeness bar reads 100%. One tap. Done. Total elapsed time: about ten seconds.

**Tuesday.** You see a biryani reel on Instagram and share the screenshot to Sahaj. It extracts eleven ingredients, greys out the six already in your pantry, and proposes a five-item cart under a budget bar — each line carrying a one-sentence *why*.

**Wednesday.** Someone in the family WhatsApp group types "doodh khatam." Milk appears in the next draft basket tagged *from Ghar group*. Nobody opened a shopping app.

**Anytime.** You type post-order feedback in plain language: "this bread was stale — never again." Sahaj converts it into a structured avoid-rule. That brand never appears in a draft again; if someone adds it manually, a warning banner explains why. A peanut snack can never enter the basket at all, because the household constitution lists a peanut allergy as a hard constraint, not a preference.

## 4. System design

Sahaj is four subsystems composed around one happy path.

### 4.1 The household model

Two complementary halves define what "right for this household" means.

**The pantry twin (learned state).** For every household × SKU pair, Sahaj maintains a belief about current stock and consumption rate, learned from purchase cadence. Conceptually: each purchase of a known pack size resets the estimated stock level; the gaps between purchases are observations of consumption rate; the estimated stock decays at that rate; and the probability of a stockout within the next delivery cycle is what decides whether an item enters the draft basket. Crucially the model carries *uncertainty* — confidence decays with time since the last observation, and skipping a suggested item is a negative signal that lowers the rate estimate. This is what keeps the system humble instead of pushy.

In the prototype we implement the honest simplified version: an exponentially weighted mean of pack-size-normalized inter-purchase intervals, with cohort defaults as fallback when a household has fewer than three observations, and per-category trigger thresholds (milk triggers early at P(stockout) > 0.4; snacks trigger late at > 0.8). The production design — presented on the architecture slide and clearly labeled as such — is a hierarchical Bayesian formulation: a Gamma prior on consumption rate per household × SKU, with priors drawn from (pincode × household size × category) cohorts so a brand-new user inherits sensible behavior on day one, sharpened into a personal posterior with every order, with stockout probability computed from the survival function of remaining stock.

**The household constitution (declared rules).** Some things should never be learned by trial and error — they should be stated once and enforced forever. The constitution holds the household's diet (vegetarian, Jain, vegan…), allergies (hard blocks, never shown), brand locks per category ("milk is Amul Taaza, full stop"), a substitution consent policy (exact only / same brand / cheaper OK / ask first), and the avoid/warn rules generated from natural-language feedback. Learned state answers *what you need*; declared rules answer *what you'll accept*. Together they define trust.

### 4.2 The intent compiler

Most teams will connect an LLM to product search and call it intent-based shopping. Sahaj treats shopping intent as a program to *compile*, in four stages:

**Parse.** A multimodal LLM converts any input — a typed sentence, a shared screenshot, a forwarded group message — into a typed `MissionSpec`: occasion, servings, hard constraints (budget, dietary, deadline), explicit items, and exclusions inherited from household rules. The LLM's job ends here; it understands, it does not decide.

**Retrieve.** Candidates come from a mission graph — occasions decompose into need-slots ("movie_night" → snack_main, beverage, dessert, disposables), need-slots map to categories, categories to SKUs — seeded by curation and weighted by co-purchase association mining, with embedding search to map novel phrasings ("housewarming pooja") onto nearby occasions. A hard filter keeps only items in stock at the user's assigned dark store, already screened for diet, allergy, and avoid-rules.

**Solve.** The basket is the solution to a constrained optimization: maximize total mission-coverage utility subject to the budget, at most one item per need-slot over a substitution lattice, brand locks, freshness rules (near-expiry perishables blocked or penalized), complaint-rate penalties, and stock limits — minus anything the pantry twin says the household already has (those appear greyed as "you have this" rather than purchased again). The prototype uses a greedy marginal-utility-per-rupee heuristic with a budget repair pass that swaps down the lattice; the exact variant is a small integer program, and we say so in the trade-offs.

**Explain.** Because the solver is symbolic, explanations fall out of its binding decisions for free: "swapped Lay's → local brand, saved ₹62 to fit ₹800," "skipped popcorn — you have 2 packs," "blocked: household peanut rule." Every cart line carries a *why* string, a confidence score, boolean checks (in stock, allergy-safe, budget-fit, fresh), and policy-respecting swap chips. This separation — **LLM understands, solver decides, rules verify** — is the architectural signature. It is why Sahaj's carts are auditable and cannot hallucinate a ₹1,400 basket against an ₹800 budget.

### 4.3 The draft basket surface

One screen, designed around trust rather than browsing. Confidence chips on predicted items; *why* strings and check badges on every line; swap chips along explicit trade-off axes (cheaper / premium / your usual / bigger pack); warning banners on warn-rule items; a mission completeness percentage; and the true all-fees-included total shown upfront — no checkout surprises. Two principles are non-negotiable: the system **never auto-charges** (autopilot with hands on the wheel), and a wrong default is treated as the worst failure mode, because one bad substitution in a brand-locked category costs more trust than ten good ones earn.

### 4.4 The supply-side flywheel

The demand aggregator sums stockout probabilities and pending draft baskets per pincode into a 48-hour forecast with uncertainty bands. Two consumers: replenishment planning (pre-position the right SKUs at the right dark store *before* the orders land) and a batching scheduler (autopilot orders declare flexible delivery windows, so they consolidate into shared rider routes). Quick commerce's profitability problem is cost per drop and inventory placement; predictable, consolidatable baskets attack both. In the prototype the ops dashboard runs on mock aggregation — and we label it as such — but the data path it visualizes is exactly the one the production system would feed.

More demand-side adoption → richer state → better forecasts → cheaper, fresher fulfillment → a better customer experience → more adoption. That loop is the business case.

## 5. Architecture

**Prototype.** React/Next.js PWA → API Gateway → Lambda services (intent, state engine, solver, feedback, adapters, ops) → DynamoDB (household profiles, pantry state, rules, carts) with a seeded ~300-SKU catalog → Amazon Bedrock for parsing and multimodal screenshot extraction → EventBridge cron for the scheduled digest build. The WhatsApp adapter is a simulated webhook; payments are mocked.

**At scale.** Everything shards by dark-store / pincode cell — quick commerce is naturally geo-local, so the cell is the partition key and cells scale independently. Pantry state is event-sourced (orders streamed via Kinesis; stream processors update state), with a nightly Step Functions batch re-scoring all household × SKU pairs (embarrassingly parallel by cell) and event-triggered re-scores in between. Mission retrieval uses OpenSearch k-NN. The latency budget for intent → cart is under 2.5 s p95: LLM parse (~800 ms, streamed) runs in parallel with the pantry fetch (~10 ms, DynamoDB), retrieval ~50 ms, solver < 20 ms over ≤ 200 candidates, hydration ~50 ms. Digest generation is fully offline.

**Designed failure modes.** A degradation ladder keeps the surface alive when components fail: personalized model → cohort prior → plain "buy again" heuristic. A per-household notification budget prevents push fatigue (the death of every autopilot product). Stale stock feeds lower the solver's availability confidence rather than lying. Order placement is idempotent.

**Privacy.** Household data is scoped to the household; every capture adapter is opt-in; the roadmap includes on-device intent parsing so raw screenshots and messages never need to leave the phone.

## 6. What's real and what's simulated in this prototype

Built with real logic: the state engine (simplified formulation), the full parse → retrieve → solve → explain pipeline, the household constitution and feedback-rule enforcement, the pantry diff, the draft basket UI, screenshot extraction via a multimodal model.

Simulated, and labeled as simulated everywhere they appear: the WhatsApp webhook (we fire it from a test harness), the ops dashboard's aggregation (mock multi-household data), payments, and the product catalog (seeded, ~300 SKUs across six occasions). We think a labeled simulation is worth more than a faked integration, and we say "simulated" out loud in the demo.

## 7. How this is different

**From Subscribe & Save:** S&S is a fixed-cadence, item-level subscription; it breaks the moment consumption varies — guests, travel, exams, festivals. Sahaj is adaptive and basket-level: state-based prediction, not a calendar.

**From Buy Again / shopping lists:** those are reactive surfaces a human must remember to operate. Sahaj is proactive; the human edits rather than initiates.

**From AI-chatbot cart builders (what most teams will demo):** a chatbot is a thin conversational wrapper over search, with no memory of the home, no hard guarantees, and nothing for Amazon's supply side. Sahaj's center of gravity is the household state model and the symbolic solver — the chatbot-style input is just one of four capture adapters.

**From a pure trust/verification layer:** fulfillment-side trust (expiry scanning at pick, hub quality ledgers) is a real idea — we keep a data-level version of it (near-expiry blocking, complaint-rate penalties, substitution consent) and defer the operations-heavy parts to the roadmap, because they cannot be honestly demonstrated in a prototype.

## 8. Business case for Amazon

Demand side: collapsing time-to-cart from tens of minutes to seconds should lift order frequency, basket size, completion rate, and retention — Sahaj makes Amazon Now the default way a household stays stocked, which is the strongest habit loop in commerce. Supply side: forward demand visibility improves dark-store inventory placement and enables rider batching of time-flexible orders, reducing cost per drop. Strategic: competitors can copy a chatbot in a sprint; a household state model compounds with every order and is protected by Amazon's unique combination of order history, catalog, local fulfillment, and (eventually) Alexa presence in the home.

We deliberately present ROI as a sensitivity model with stated assumptions rather than invented point estimates; baseline figures used in the pitch (e.g., current time-to-cart) are framed as assumptions or cited from public sources. *All quantitative outcomes in this README are projections — not measured results.*

## 9. Roadmap (the six-month vision)

Native Alexa integration ("Alexa, build the match-night cart"); a full family cart with multi-device adds, approvals, and group polling (the WhatsApp adapter is its v0); picker-side freshness and expiry verification at fulfillment, feeding a trust ledger that scores products, sellers, and hubs back into ranking; a seasonal/context engine (weather, festivals, exam season) enriching the mission graph; Amazon Personalize-backed affinity; contextual bandits for swap ranking; real Amazon Now inventory and payments; on-device parsing for privacy.

## 10. Tech stack

React / Next.js (PWA) · AWS Lambda + API Gateway · Amazon Bedrock (parsing, multimodal extraction) · DynamoDB · OpenSearch (k-NN retrieval) · EventBridge + Step Functions (digests, batch scoring) · Kinesis (production event sourcing) · built spec-first with Kiro (the spec in `sahaj-build-spec.md` is itself a submission artifact).

## 11. Repository layout (planned)

```
/app          Next.js PWA — draft basket, profile/constitution, adapters UI
/services     Lambda handlers: intent, state-engine, solver, feedback, adapters, ops
/core         MissionSpec types, solver, state-engine math, rule engine
/data         Seeded catalog, mock order history, mission graph (6 occasions)
/ops          Demand aggregator (mock) + pincode heatmap dashboard
/docs         sahaj-build-spec.md, architecture diagrams, PRD, demo script
```

Quickstart (fill in after scaffolding): `npm install && npm run seed && npm run dev`, with Lambda services runnable locally via the provided harness; set `BEDROCK_*` environment variables for model access.

## 12. Safety and honesty guardrails

Health-adjacent missions (e.g., "fever essentials") return common care items only — no diagnosis, no medication recommendations, with an in-UI suggestion to consult a doctor or pharmacist. Allergy handling is presented as preference-and-safety assistance, not a medical guarantee. The system never auto-charges. Every simulated component is labeled. No metric in our materials is presented as measured unless it was actually measured.

---

*Sahaj — because the best shopping session is the one you barely notice happened.*
