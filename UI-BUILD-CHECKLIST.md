# Sahaj — UI Build Checklist

For Claude Code. Improve the existing Sahaj UI. Read this whole file, then
work P0 → P1 → P2 in order. Do NOT start a P1 item until every P0 is done and
`npm run check` is green.

## Governing rules (do not violate)

- Every UI element must render REAL data from the existing engine output
  (solver CartLine fields, state-engine pantry data, OpsForecast). Invent no
  data, no fake screens, no decorative dashboards. If a field you need isn't
  in the API response, surface it from the existing core output — do not
  fabricate a value.
- Mobile-first. Design and test at iPhone width (~390px) FIRST, then let it
  scale up. The finale is a judge holding a phone. The primary action
  (Confirm) must be thumb-reachable at the bottom.
- Do not add features outside `SAHAJ_IDEA.md` scope or anything in CLAUDE.md
  anti-scope. This is presentation of existing logic, not new logic.
- Honesty: anything simulated (Ghar/WhatsApp, ops aggregation) shows a visible
  "Simulated" badge.
- Quality floor (all items): visible keyboard focus, `prefers-reduced-motion`
  respected, semantic HTML, no layout shift on load.
- Copy: active voice, sentence case, plain words. The button says what
  happens ("Confirm order" → toast "Order confirmed"). Name things by what the
  user controls, never by system internals (no "MissionSpec", no "solver" in
  UI text).

## Design tokens (define once in globals/Tailwind config, reuse everywhere)

- Confidence chip colors: high = green, medium = amber, low = grey. One scale,
  used identically wherever confidence appears.
- Check badges: pass = subtle green tick, fail = red. Consistent iconography.
- Source-tag chips: one neutral pill style; the label text differentiates
  ("Running low", "From Ghar group", "From your reel").
- Define a single spacing/radius/type scale; do not hand-tune per screen.

---

## P0 — must-have (the demo is won or lost here)

**P0.1 Why-string + confidence chip on every cart line.**
Each line shows its `why` text and a colored confidence chip (high/med/low).
Why-text is visible by default (not hidden in a tooltip), truncated to one
line with tap-to-expand for the full reason.
Demo moment: a judge glances at any line and instantly knows why it's there —
this is the visible proof of "the solver decides, with reasons."

**P0.2 Check badges per line.**
Render the four `checks` booleans (in stock, allergy-safe, budget fit, fresh)
as small badges on each line. Failing checks are visually distinct.
Demo moment: the cart is visibly self-verified, not a guess.

**P0.3 "You have this" greyed section.**
Render `have_already` as a clearly separated, de-emphasized (struck-through or
greyed) section below the active lines, each with its note ("You have 2
packs"). Must be visible, never collapsed by default.
Demo moment: shows what the system CHOSE NOT to buy — the pantry-diff moat no
chatbot-cart team can match.

**P0.4 True-fees breakdown, expanded by default.**
On the total, show the itemized `totals`: items + delivery + handling +
platform = payable, as a always-visible breakdown (not a collapsed "view
details").
Demo moment: the direct visual answer to the #1 real complaint (stacked hidden
fees). The transparency IS the pitch.

**P0.5 One-tap Confirm with confirmation feedback.**
Bottom-anchored primary "Confirm order" button; on confirm, a clear success
state (micro-animation + "Order confirmed" toast), then the basket clears.
Server already enforces never-auto-charge — the UI must make the single
deliberate tap feel like the whole transaction.
Demo moment: "ordered in one tap."

**P0.6 Visible time-to-cart indicator.**
On the digest/draft, show a small badge like "Ready in ~8s" or a lightweight
timer that ran while the basket assembled.
Demo moment: makes the 30-min → 10-sec claim literally watchable.

**P0.7 "Simulated" badges on Ghar and Ops screens.**
A small, honest, persistent label on the WhatsApp/Ghar harness and the ops
dashboard.
Demo moment: reads as integrity to senior-engineer judges.

---

## P1 — high-value (make the reasoning and control visible)

**P1.1 Animated budget-repair on the budget bar.**
A budget bar showing payable vs the mission cap (e.g. ₹800). When budget
repair fires, animate: bar exceeds the cap → a swap line appears ("Swapped
Lay's → local brand, saved ₹62") → bar drops under the cap. Respect
reduced-motion (show the end state without animation).
Demo moment: the single best "it's actually reasoning" beat — watching the
solver work beats any static cart.

**P1.2 Inline swap chips with price delta.**
Per line, up to 3 `swaps` as tappable chips labeled by axis (Cheaper / Premium
/ Your usual / Bigger pack) with the ₹ delta. Tapping calls the existing
`/api/basket/swap` and re-renders.
Demo moment: proves the substitution lattice is real AND answers "isn't this
pushy?" — the user is in control.

**P1.3 Allergy block as a visible interaction + warn banners.**
When a user tries to add an allergen-conflicting item, the UI refuses with a
clear message ("Blocked — household peanut rule"). Warn-rule items that are
present show a distinct warning banner (different from a normal line).
Demo moment: a safety guardrail you can SEE enforced, live, on camera.

**P1.4 Source-tag chips on lines.**
Render `source_tag` as a chip ("Running low", "From Ghar group", "From your
reel") on the lines that have one.
Demo moment: makes cross-app intent capture tangible at a glance.

**P1.5 Mission completeness indicator.**
Show `completeness_pct` as a small ring or bar ("Mission 100% covered").
Demo moment: visibly answers the "missing essentials" complaint.

**P1.6 Reel/intent loading state.**
While `/api/intent` compiles, show a skeleton basket (not a spinner) so the
"basket assembling itself" idea is felt, not waited through.

**P1.7 Ops heatmap with uncertainty bands.**
Render `OpsForecast` as a pincode grid shaded by `expected_units`, each cell
showing p10/p90 on tap. Keep it clean and intentional.
Demo moment: the only screen showing Amazon's side — no other team has this.

---

## P2 — nice-to-have (only if P0+P1 are fully green)

**P2.1 Before/after framing.** A small, honest contrast on the digest or an
intro card: "The old way: ~30 min scrolling and comparing → Sahaj: one tap."
Hands the judge your narrative. Keep it factual, label any number as
illustrative.

**P2.2 Per-category autopilot control surfacing.** On settings, show each
category's autopilot level (off / suggest / pre-fill) as a clear control, and
make a "suggest" item render with an explicit "Add?" affordance rather than
pre-checked. Reinforces "hands on the wheel."

**P2.3 Pantry confidence detail.** On tap of a "running low" line, a small
panel: "~2 days left · based on your last 5 orders." Makes the pantry twin
legible without exposing internals.

**P2.4 Skip feedback acknowledgement.** When a user removes a digest line, a
quiet confirmation ("Noted — we'll suggest this less often") that reflects the
real skip-event behavior.

**P2.5 Empty states with direction.** Intent box and a fresh account show an
inviting empty state ("Try: 'Movie night for 6 under ₹800'") — an invitation
to act, in the interface's voice.

---

## Explicitly DO NOT build

A discovery/recommendation feed; any chart or dashboard not backed by
OpsForecast; a chatbot conversation UI; multi-device family cart; login/auth
screens; dark-mode toggle or theme switcher (pick one good theme); animated
splash/marketing pages. None of these score; several are anti-scope.

## Top 5 for the demo video (if time is short, do exactly these)

P0.1 why + confidence · P1.1 animated budget-repair · P0.3 "you have this"
greyed section · P0.4 expanded fee breakdown · P0.6 visible time-to-cart.
Nail these five and the 2.5-minute video sells itself.

## Workflow

Per item: implement → `npm run check` green → check it at 390px width →
move on. Keep a short note in PROGRESS.md of which UI items are done. Do not
run git. Do not touch M8/AWS.
