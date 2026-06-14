# Merge plan — your local work ↔ jeeth's PR

> You run all git yourself. This is the plan + per-file resolution. Nothing here
> has been committed or pushed.

## What's diverging

- **jeeth's PR** = the `origin/jeeth` branch (quantity extraction, Hindi/English
  LLM patterns, autopilot-as-approval-notifications, Ghar polish, a new
  `item_source` field on `CartLine`).
- **Your local work** = recipe→cart, earned autopilot, disk persistence,
  recipe-in-search. Mostly brand-new files (those can't conflict).

## The only files you BOTH changed (conflict surface)

| File | Conflict | Resolution |
|---|---|---|
| `data/seed.json` | textual (big) | **Don't hand-merge. Regenerate:** `npm run seed` |
| `data/household.ts` | real | Take jeeth's 42-category `autopilot` map; keep `vegetable: 'suggest'` (graduation demo). Optionally flip `curd` → `'suggest'` for a 2nd graduation. |
| `src/app/browse/page.tsx` | real, small | Keep both: jeeth's add-to-basket buttons + your recipe "Cook this" strip / imports |
| `src/components/DraftBasket.tsx` | real, small | Keep both: jeeth's item_source/filtering + your recipe banner + smart-picks |
| `src/components/PantryScreen.tsx` | real, small | Keep both: jeeth's add-to-basket + your reorder/pack-fit inline |
| `src/lib/client.ts` | none (auto) | jeeth's 1-line `updateQuantity` fix vs your appended methods — different regions, auto-merges |

Everything else you added is **new files** → zero conflict.

## Steps (you execute)

```bash
# 0. Save your work on its own branch first (git won't merge over dirty overlap files)
git checkout -b feat/recipe-autopilot
git add -A
git commit -m "feat: recipe→cart, earned autopilot, disk persistence, recipe-in-search"

# 1. Let jeeth's PR merge into main on GitHub (it's clean today). Then:
git checkout main
git pull origin main

# 2. Merge main into your branch and resolve the 6 files
git checkout feat/recipe-autopilot
git merge main            # <-- conflicts appear in the files above

#    Resolve each (see resolution column). For seed.json, DON'T edit by hand:
git checkout --theirs data/seed.json   # take either side, then regenerate:
npm run seed                           # regenerates from the merged household.ts
git add data/seed.json

#    After resolving + `git add`-ing every file:
git commit                 # completes the merge

# 3. Verify, then push
npm run check && npm run build
git push -u origin feat/recipe-autopilot
# open your PR
```

(Alternative if you'd rather not wait for jeeth's PR to land: in step 1–2 use
`git merge origin/jeeth` instead of `main`. Same 6 files.)

## household.ts — exact target `autopilot` map

Use jeeth's full map. The only line that matters for your earned-autopilot demo
is `vegetable: 'suggest'` (already in jeeth's map → it graduates on 17 orders).
Optional: change `curd: 'prefill'` → `curd: 'suggest'` for a second graduation.

## Coordination notes (these already fit together)

- **`item_source` on CartLine (jeeth):** your recipe lines flow through the same
  `solveMission`/`solve.ts`, so they inherit `item_source` automatically. After
  merging, glance at a cooked recipe's lines and confirm the source reads
  sensibly (set a value for recipe lines if `solve.ts` leaves it blank).
- **Autopilot:** jeeth's bulk manual controls + your data-driven graduation both
  edit `profile.autopilot` via explicit user actions (invariant #6) — they're
  complementary, not competing. Your `/api/autopilot/graduate` and his Settings
  bulk-set can coexist untouched.
- **Search:** your recipe "Cook this" strip sits above the product grid; his
  add-to-basket buttons are inside the grid cells — different regions.

## After merge — sanity checklist
- [ ] `npm run check` green (your 156 tests + his)
- [ ] `npm run build` green
- [ ] `rm -rf data/.runtime` so the demo re-seeds from the merged seed.json
- [ ] Browse "pav bhaji" → cook card; `/recipes` works; `/insights` shows
      earned-autopilot graduations; jeeth's quantity/Ghar flows still work
