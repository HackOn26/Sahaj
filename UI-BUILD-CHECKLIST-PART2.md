# Sahaj — UI Build Checklist · Part 2 (UX-review additions)

For Claude Code. This **extends** `UI-BUILD-CHECKLIST.md` with the improvements
from the UX review that Part 1 doesn't cover. Read Part 1's governing rules and
design tokens again — they all still apply. Do **Section A first** (cheap, lifts
everything), then `N0` → `N1`, and only touch **Section B** (backend) if you
want those beats. Per item: implement → `npm run check` green → verify at 390px
→ note in `PROGRESS.md` → next.

## Governing rules — Part 1's, plus

- Reuse Part 1's tokens; add none unless an item lists one.
- Items tagged **[needs endpoint]** are quarantined in Section B — they extend
  core logic. Keep them deterministic, respect the 8 invariants, do not touch
  M8/AWS, and skip them if short on time. Everything else is UI-only on existing
  API data.
- Never invent a number. Where an item says "approximate," label it as such in
  the UI; where it needs a real count the engine doesn't expose yet, that item
  lives in Section B, not here.

---

## Section A — Accessibility & quality floor (do these first)

These extend Part 1's quality floor (focus / reduced-motion / semantic HTML /
no layout shift).

**A.1 Fix secondary-text contrast.** `--muted-foreground: #8a857c` on white is
≈3.5:1 — fails WCAG AA, and it's used for nearly all secondary text
(why-strings, fees, confidence). Darken to ~`#6b665d` (≈4.6:1). One token,
lifts legibility everywhere. `globals.css`.

**A.2 Real tap targets + text floor.** The "Remove" link and `text-[11px]`
chips are below mobile minimums. Give interactive controls `min-height: 44px`;
raise chip text to 12px. `DraftBasket.tsx`, `chips.tsx`.

**A.3 ARIA on safety signals.** Confidence is opacity-only; checks are
icon/color-only — invisible to screen readers and colorblind users, and it's
*safety* info. Add `aria-label`s; render a failing allergy check as the **word**
"Not allergy-safe," never icon-only; add an `aria-live` region so "Order
confirmed" and errors are announced. `chips.tsx`, `DraftBasket.tsx`.

**A.4 Semantic nav.** Add `aria-current="page"` on the active tab and a
visually-hidden "Skip to basket" link to `<main>`. `Nav.tsx`, `layout.tsx`.

**A.5 Hinglish language tag.** Wrap user/LLM Hinglish strings (why-text, source
tags) in `lang="hi-Latn"` so screen readers don't mangle them. `DraftBasket.tsx`,
`layout.tsx`.

---

## N0 — Net-new must-haves (trust & magic beats Part 1 misses)

**N0.1 Auto-build the first draft on open.** Empty Basket currently demands a
manual tap — the app's whole promise. On load, when there's no draft and no
order, auto-call digest **once** (ref-guarded), caption "Built for you just
now"; keep the manual button as "Rebuild." Calls digest only, never confirm.
`DraftBasket.tsx`.
> Demo moment: the basket is already there before the judge does anything.

**N0.2 Active-protections ribbon.** The biggest trust gap is that the
household's safety rules are invisible. Fetch the household profile (existing
`GET /api/household`) and show a standing ribbon above the lines: "Protected by
your rules: peanut allergy · Amul Taaza & Colgate locked." Pure UI from the
profile. (The "+3 items removed" count is **B.1**.) `DraftBasket.tsx`.
> Demo moment: the guardrail is visible before anything is even questioned.

**N0.3 One-glance verdict strip.** Confirming safely shouldn't require auditing
every line. Sticky band at the top of the basket: "N items · ₹payable · all
checks pass" (or "needs attention" pill if any line fails). Derived from
`lines[].checks` + `totals`; tapping the pill scrolls to the first failing line.
`DraftBasket.tsx`, `chips.tsx`.

**N0.4 "What we understood" line.** On a compiled draft, show what was parsed in
the user's words — "Movie night · 6 servings · ₹800 budget" — from
`draft.mission`. No system internals in the copy. `DraftBasket.tsx`.

**N0.5 Running price delta on Confirm.** After a swap/remove the total silently
changes. Show it on the button: "Confirm order · ₹612 (+₹40 from your swap)"
using the swap's `delta_inr` and remembered prior payable. Pure UI.
`DraftBasket.tsx`, `format.ts`.

**N0.6 "Saved by not rebuying" line.** The smartest thing the system does (not
buying what you have) reads as a footnote. On the "You have this" section, sum
the real catalog prices of those items and show "Skipped 4 items you already
have · saved ~₹180 (approx)." Derived from `have_already` + the catalog you
already fetch; label approximate. `DraftBasket.tsx`.
> Demo moment: the pantry-diff moat becomes a rupee number.

---

## N1 — Net-new high-value

**N1.1 Assembly narration on build.** Part 1's skeleton (P1.6) only covers
intent; the digest still snaps in. While either compiles, show a skeleton
basket that names the **real** stages as they run — "Reading your pantry →
Applying your rules → Checking allergies & locked brands → Pricing fees" — then
reveal the lines. Honest stage names only; reduced-motion shows the end state
instantly. Pairs with P0.6's timer and P1.1's budget bar. `DraftBasket.tsx`,
`globals.css`.
> Demo moment: the wait becomes the wow — you *watch* it reason.

**N1.2 Optimistic remove/swap.** A one-line edit currently freezes the whole
basket behind a global busy flag. Apply the change locally, keep the prior draft
in a ref, reconcile against the server's returned draft on success / roll back
on failure, and scope the spinner to the touched line. `DraftBasket.tsx`,
`client.ts`.

**N1.3 Actionable clarify.** When intent can't be parsed it shows a question and
discards the user's text — a dead end. Keep their text, and render 2–3
tap-to-fix chips from the clarify reason that rewrite and resubmit.
`IntentScreen.tsx`.

**N1.4 Occasion launcher chips.** Part 1's empty state offers one example
sentence. Give the intent screen a chip grid of the real occasions (Movie night
· Breakfast · Fever care · House party · …); each pre-fills and submits. Extends
P2.5. `IntentScreen.tsx`.

**N1.5 Attention-first line order.** Every line looks identical, so a skippable
staple competes with one that needs a decision. Sort the *rendered* copy (warn →
failing check → "Add?" suggestion → confident); add a subtle left-accent for the
first two. Display-only — never changes what was chosen. `DraftBasket.tsx`.

**N1.6 Kind errors + safe retry.** Raw "POST /api/… → 500" leaks to users. Map
failures to plain copy with a "Try again"; one auto-retry for **reads only,
never Confirm**; on a failed confirm show "Not placed — you were not charged.
Tap Confirm to retry." `client.ts`, `DraftBasket.tsx`, `IntentScreen.tsx`.

**N1.7 Recoverable states.** A load failure is a permanent red box; the reel
upload has no guard. Add a retry card on load failure, and on image upload reject
>4 MB and handle read errors with a clear message. `DraftBasket.tsx`,
`IntentScreen.tsx`.

**N1.8 Pantry snapshot in Settings.** The learned twin is invisible, so "twin"
reads as marketing. Top-of-Settings card from the `pantry: PantryState[]`
already returned by `GET /api/household`: "Tracking N items · M likely to run
out soon," top 3 by stockout with a confidence dot. Read-only; carry a
"Simulated" note since the history is seeded. `SettingsEditor.tsx`.

---

## Section B — Net-new, but [needs endpoint] (only if you want the beat)

Keep each deterministic, respect the 8 invariants, no M8/AWS.

**B.1 Safety-ribbon counts.** Have the basket build emit an honest summary of
what it removed (count of SKUs dropped for an allergy, which brand locks
applied) on its output, so **N0.2** can read "3 items removed for your peanut
rule." Solver output + types + API. *Without this, N0.2 still ships using the
profile alone — just no counts.*

**B.2 Confirm → 8-second Undo.** A separate, explicit `POST /api/basket/cancel`
that reverses the order + purchase events + re-derives the pantry, with the
window enforced **server-side**. Confirm stays the only order-*creating* call;
undo is its own deliberate action. Pairs with P0.5. `basket-service.ts`, new
route, `client.ts`, `DraftBasket.tsx`.
> Demo moment: the safest possible "one tap to order" — because it's reversible.

**B.3 Live intent echo.** A `{ preview: true }` branch on `/api/intent` that
runs the parse and **stops before product selection and persistence**, so the
intent screen can echo "Understood: Movie night · 6 · ₹800" as the user types.
Intent route + service, `IntentScreen.tsx`. *(In-scope fallback with no endpoint:
show N0.4's "what we understood" line after the draft returns.)*

**B.4 Snooze vs remove.** Removing a digest line permanently dampens the learned
cadence even when the truth is "I have enough, ask next week." Add a "Not this
week" action (a typed snooze event the digest honors) so only a real remove
teaches "want less." Pairs with P2.4. Types + digest + basket-service.

**B.5 Reversible avoid rules.** A mistaken "avoid" is currently permanent, so
people stop giving feedback. Add rule removal (`RuleRepo.remove` + a `DELETE`
route) with an Undo toast in Settings. Repos + feedback-service + route.

---

## Refinement to a Part 1 item (optional)

**P0.2 check badges:** once all four checks pass (the common case), collapse
them to a single "All checks passed" and expand to the four only when one fails
(failure shown first, in red). Keeps the cart calm so a real failure pops. *If
you prefer Part 1's always-show-four, skip this.*

## Do not build (in addition to Part 1's list)

Any "N removed / N saved" number not backed by real output (use Section B or
omit the number); a live-typing echo that fakes the preview without B.3; a
settings "diff" that persists before the user saves; offline request
queuing/replay; multi-household creation; voice (M8).

## Top 5 net-new for the demo (after Part 1's five are green)

**N0.1** auto-build on open · **N1.1** assembly narration · **N0.2 (+B.1)**
protections ribbon with counts · **B.2** confirm→undo · **A.1–A.3** the
accessibility floor.

## Workflow

Per item: implement → `npm run check` green → check it at 390px width → note in
PROGRESS.md → next. Do not run git. Do not touch M8/AWS.
