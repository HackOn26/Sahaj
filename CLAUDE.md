# Sahaj — Claude Code project instructions

Sahaj is a quick-commerce "push shopping" prototype for Amazon HackOn S6:
a household pantry model + intent compiler that produces explained, budget-true
draft baskets, plus a mock supply-side demand dashboard.

**Before writing any code in a new session: read `SAHAJ_IDEA.md` in full.**
It is the single source of truth for features, schemas, algorithms, milestones,
and acceptance criteria. Work strictly milestone by milestone (M0–M8). Do not
start milestone N+1 until milestone N's acceptance criteria pass.

## Hard invariants (violations are bugs; all must have tests)

1. Never auto-charge: `POST /api/basket/confirm` is the ONLY path that creates
   an order, and only with an explicit request body `{confirm: true}`.
2. The LLM never selects products. LLM output is only a typed `MissionSpec` or
   extraction list, validated with zod. Product selection happens exclusively
   in the deterministic solver.
3. Solver is deterministic: same inputs → same basket. No randomness, no LLM
   calls inside `src/core/`.
4. Allergy safety is dual-gated: allergen-tagged SKUs are filtered at retrieval
   AND asserted absent in solver output. A violation test must exist.
5. Brand locks are absolute in locked categories. Regression test required.
6. The household constitution is mutated only via explicit user API calls —
   never by models or background jobs.
7. Every simulated surface (WhatsApp adapter, ops aggregation, payments) shows
   a visible "Simulated" label in the UI.
8. No fabricated metrics or fake testimonials anywhere in UI copy or docs.

## Tech stack (decided — do not relitigate)

- Next.js 15, App Router, TypeScript `strict: true`, Tailwind CSS.
- zod for all schemas; schemas in `src/core/types.ts` are the source of truth.
- Vitest for unit tests. No e2e framework; manual demo checklist instead.
- Data: repository interfaces in `src/core/repos.ts`; in-memory implementation
  (mock mode) first; DynamoDB (AWS SDK v3) implementation only in M8.
- LLM: `LlmClient` interface; `MockLlmClient` (canned fixtures) first; Amazon
  Bedrock implementation behind `MOCK_MODE=false` only in M4/M8.
- `MOCK_MODE=true` is the default. Everything must build, run, and pass tests
  with zero AWS credentials.

## Commands

- `npm run dev` — start app (mock mode by default)
- `npm run seed` — generate catalog + order history + demo household
- `npm run test` — vitest
- `npm run typecheck` — `tsc --noEmit`
- `npm run lint` — eslint
- `npm run check` — typecheck + lint + test (must pass before any milestone is
  declared done and before every commit)

## Repo layout

```
src/app          Next.js routes + API route handlers (thin; no business logic)
src/core         Pure TS, no I/O: types.ts, solver/, state-engine/, missions/,
                 explain.ts, repos.ts (interfaces only)
src/infra        Implementations: memory repos, dynamo repos, bedrock client,
                 mock llm client
src/components   UI components (draft basket, chips, banners, settings, ops)
prompts/         LLM prompt files (mission-parse.md, reel-extract.md,
                 feedback-parse.md) — prompts live here, never inline in code
data/            seed generators + fixtures (reel image, canned parses)
tests/           vitest specs mirroring src/core
docs/            README.md, ARCHITECTURE.md, sahaj-master-doc.md, build spec
```

## Code style

- No `any`, no non-null assertions; validate all external input with zod at
  the API boundary.
- Errors: typed error objects mapped to HTTP codes in route handlers; core
  functions return values or throw typed errors — never return `undefined` to
  signal failure.
- Functions small and pure in `src/core`; side effects only in `src/infra`
  and route handlers.
- Every solver/state-engine behavior change requires a test in the same PR.
- Comments explain why, not what. No TODOs left in committed code — either do
  it or log it in `docs/BACKLOG.md`.

## LLM call rules (M4+)

- JSON-only responses; parse with zod; on failure retry exactly once with the
  validation error appended; on second failure return a typed `ParseFailed`
  the UI renders as a clarify chip. Never guess.
- Include the Hinglish few-shots from `prompts/` unchanged.
- Cache canned demo phrases in mock mode so tests never hit the network.

## Gotchas

- Bedrock model access must be enabled per region in the AWS console before
  the API works; keep region + model id in env (`BEDROCK_REGION`,
  `BEDROCK_MODEL_ID`, `BEDROCK_VISION_MODEL_ID`).
- DynamoDB tables are on-demand; partition key `household_id` (see brief §8).
- There is NO real WhatsApp integration. The adapter is a local webhook route
  plus a test-harness page that posts to it. Label it "Simulated".
- Digest generation is triggered by a UI button in the demo; EventBridge cron
  is production-design only (slides), not code.
- Voice input is a stretch goal: do not touch it until M8 is fully green.

## Anti-scope (do not build, even if it seems helpful)

Real payments, auth/login, multi-device family cart, group polling,
picker/expiry-scan simulation, recommendation feed, chatbot UI, microservice
split, Kubernetes/containers, real WhatsApp/Meta API, i18n framework.

## Workflow

- For each milestone: restate its acceptance criteria, plan briefly, implement,
  run `npm run check`, walk the milestone's manual demo checkpoint, then commit
  as `M<n>: <summary>`. One commit (or a few) per milestone.
- If a requirement in `SAHAJ_IDEA.md` is ambiguous, choose the simplest
  interpretation that satisfies the acceptance criteria and note the decision
  in `docs/DECISIONS.md`.
- "Production ready" here means: strict types, validated boundaries, tested
  deterministic core, clean error handling, env-based config, no secrets in
  code — NOT premature infrastructure (see anti-scope).
