// Programmatic verification of milestone manual checkpoints.
// Boots `next dev` on a scratch port, exercises the real API routes with
// fetch, and exits non-zero on the first failure. Extended per milestone.
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PORT = process.env.SMOKE_PORT ?? '3123';
const BASE = `http://localhost:${PORT}`;
const BOOT_TIMEOUT_MS = 120_000;

let passed = 0;
let failed = 0;
const failures = [];

function ok(name, cond, detail = '') {
  if (cond) {
    passed += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failed += 1;
    failures.push({ name, detail });
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

async function waitForServer() {
  const deadline = Date.now() + BOOT_TIMEOUT_MS;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(BASE, { redirect: 'manual' });
      if (res.status < 500) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`server did not come up on ${BASE} within ${BOOT_TIMEOUT_MS}ms`);
}

async function m0_shellServes() {
  console.log('M0: shell page serves');
  const res = await fetch(`${BASE}/`);
  ok('GET / returns 200', res.status === 200, `got ${res.status}`);
  const html = await res.text();
  ok('home page mentions Sahaj', html.includes('Sahaj'));
}

async function m2_householdAndPantry() {
  console.log('M2: GET /api/household returns constitution + pantry snapshot');
  const res = await fetch(`${BASE}/api/household`);
  ok('GET /api/household 200', res.status === 200, `got ${res.status}`);
  const body = await res.json();
  ok('profile is home_001', body.profile?.household_id === 'home_001');
  ok('peanut allergy present', Array.isArray(body.profile?.allergies) && body.profile.allergies.includes('peanut'));
  ok('pantry snapshot present', Array.isArray(body.pantry) && body.pantry.length > 0);
  const milk = (body.pantry ?? []).find((p) => p.sku === 'p-milk-amul-taaza-1l');
  ok('milk pantry p_stockout > 0.8', milk && milk.p_stockout_next_cycle > 0.8,
    milk ? `p=${milk.p_stockout_next_cycle}` : 'milk pantry missing');

  // PUT round-trip: read, write back unchanged, confirm 200 (explicit user edit path).
  const putRes = await fetch(`${BASE}/api/household`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body.profile),
  });
  ok('PUT /api/household 200', putRes.status === 200, `got ${putRes.status}`);

  // Invalid PUT body is rejected (422).
  const badRes = await fetch(`${BASE}/api/household`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ household_id: 'x' }),
  });
  ok('invalid PUT rejected 422', badRes.status === 422, `got ${badRes.status}`);
}

async function m4_intent() {
  console.log('M4: POST /api/intent parses text → DraftBasket, vague → 422');
  const res = await fetch(`${BASE}/api/intent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: 'Movie night for 6 under ₹800', source: 'in_app_text' }),
  });
  ok('intent movie-night 200', res.status === 200, `got ${res.status}`);
  const draft = await res.json();
  ok('draft is for home_001', draft.household_id === 'home_001');
  ok('mission is movie_night', draft.mission?.occasion === 'movie_night');
  ok('payable within ₹800', draft.totals?.payable <= 800, `payable=${draft.totals?.payable}`);
  ok('100% completeness', draft.completeness_pct === 100);
  const peanut = (draft.lines ?? []).some((l) => l.product_id.includes('peanut'));
  ok('no peanut lines', !peanut);

  const vague = await fetch(`${BASE}/api/intent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: 'bas thoda', source: 'in_app_text' }),
  });
  ok('vague intent → 422', vague.status === 422, `got ${vague.status}`);
  const pf = await vague.json();
  ok('422 body is parse_failed with clarify', pf.kind === 'parse_failed' && typeof pf.clarify === 'string');
}

async function postJson(path, body) {
  return fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
}

async function orderCount() {
  const res = await fetch(`${BASE}/api/orders`);
  const orders = await res.json();
  return Array.isArray(orders) ? orders.length : 0;
}

const MILK = 'p-milk-amul-taaza-1l';
const BREAD = 'p-bread-harvest-gold-400g';

async function m5_digestFlow() {
  console.log('M5: digest → autopilot → remove → confirm → re-digest');

  // Generate digest.
  let draft = await (await postJson('/api/digest/generate', {})).json();
  const skus = (d) => (d.lines ?? []).map((l) => l.product_id);
  ok('digest has milk', skus(draft).includes(MILK));
  ok('digest has bread', skus(draft).includes(BREAD));
  ok('digest lines tagged "running low"', (draft.lines ?? []).every((l) => l.source_tag === 'running low'));

  // Autopilot off empties that category from the next digest.
  const { profile: original } = await (await fetch(`${BASE}/api/household`)).json();
  const offProfile = { ...original, autopilot: { ...original.autopilot, milk: 'off' } };
  await fetch(`${BASE}/api/household`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(offProfile),
  });
  draft = await (await postJson('/api/digest/generate', {})).json();
  ok('autopilot off drops milk from digest', !skus(draft).includes(MILK));
  // Restore.
  await fetch(`${BASE}/api/household`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(original),
  });
  draft = await (await postJson('/api/digest/generate', {})).json();
  ok('restoring autopilot brings milk back', skus(draft).includes(MILK));

  // Remove the bread line (a digest line → emits a skip).
  draft = await (await postJson('/api/basket/remove', { product_id: BREAD })).json();
  ok('remove drops bread', !skus(draft).includes(BREAD));

  // Never auto-charge: confirm requires {confirm:true}.
  const before = await orderCount();
  ok('confirm {} rejected 422', (await postJson('/api/basket/confirm', {})).status === 422);
  ok('confirm {confirm:false} rejected 422', (await postJson('/api/basket/confirm', { confirm: false })).status === 422);
  ok('no order created by rejected confirms', (await orderCount()) === before);

  // Valid confirm → order stored.
  const confirmRes = await postJson('/api/basket/confirm', { confirm: true });
  ok('confirm {confirm:true} → 201', confirmRes.status === 201, `got ${confirmRes.status}`);
  const order = await confirmRes.json();
  ok('order has milk line', (order.lines ?? []).some((l) => l.product_id === MILK));
  ok('order count incremented', (await orderCount()) === before + 1);

  // Draft cleared; pantry updated; next digest excludes the just-bought milk.
  const cleared = await (await fetch(`${BASE}/api/digest`)).json();
  ok('draft cleared after confirm', cleared === null);
  const hh = await (await fetch(`${BASE}/api/household`)).json();
  const milkPantry = (hh.pantry ?? []).find((p) => p.sku === MILK);
  ok('milk pantry restocked (p_stockout < 0.4)', milkPantry && milkPantry.p_stockout_next_cycle < 0.4,
    milkPantry ? `p=${milkPantry.p_stockout_next_cycle}` : 'missing');
  const next = await (await postJson('/api/digest/generate', {})).json();
  ok('next digest excludes just-bought milk', !skus(next).includes(MILK));
}

async function m6_reelAndGoldenIntent() {
  console.log('M6: reel screenshot → diffed cart; typed movie-night → golden');

  const reel = await (await postJson('/api/intent', { image_b64: 'sample-reel', source: 'screenshot' })).json();
  ok('reel mission is recipe_dynamic', reel.mission?.occasion === 'recipe_dynamic');
  ok('reel extracted 11 ingredients', (reel.mission?.explicit_items ?? []).length === 11);
  ok('reel greyed 6 already-have items', (reel.have_already ?? []).length === 6,
    `have_already=${(reel.have_already ?? []).length}`);
  ok('reel cart has 5 lines', (reel.lines ?? []).length === 5, `lines=${(reel.lines ?? []).length}`);
  ok('reel cart lines tagged "from your reel"', (reel.lines ?? []).every((l) => l.source_tag === 'from your reel'));

  const golden = await (await postJson('/api/intent', { text: 'Movie night for 6 under ₹800', source: 'in_app_text' })).json();
  ok('golden payable ≤ 800', golden.totals?.payable <= 800, `payable=${golden.totals?.payable}`);
  ok('golden completeness 100', golden.completeness_pct === 100);
  const hasWhysAndChips = (golden.lines ?? []).every(
    (l) => typeof l.why === 'string' && l.why.length > 0 && typeof l.confidence === 'number' && l.checks,
  );
  ok('golden lines carry whys + confidence + checks', hasWhysAndChips);
  ok('golden lines offer swaps', (golden.lines ?? []).some((l) => (l.swaps ?? []).length > 0));

  // P1.1 — budget-repair summary surfaced for the UI.
  ok('golden has budget-repair summary', !!golden.repair, 'no repair field');
  ok('repair pre-payable exceeded the ₹800 cap', golden.repair && golden.repair.pre_payable > 800);
  ok('repair dropped at least one line', golden.repair && (golden.repair.dropped ?? []).length > 0);

  // P1.3 — add-item enforces the allergy guardrail (visible block).
  const blocked = await postJson('/api/basket/add', { product_id: 'p-namkeen-haldiram-peanut-sev-200g' });
  ok('add peanut item blocked (409)', blocked.status === 409, `got ${blocked.status}`);
  const blockedBody = await blocked.json();
  ok('block message cites the peanut rule', typeof blockedBody.error === 'string' && /peanut/i.test(blockedBody.error));
  const added = await postJson('/api/basket/add', { product_id: 'p-stationery-classmate-notebook' });
  ok('add allergy-safe item succeeds (200)', added.status === 200, `got ${added.status}`);
  const addedBody = await added.json();
  ok('added line is tagged "added by you"', (addedBody.lines ?? []).some((l) => l.source_tag === 'added by you'));
}

async function m7_feedbackGharOps() {
  console.log('M7: feedback exclusion · Ghar sim · ops forecast');

  // Feedback creates a cited avoid rule for the household's bread brand,
  // persisted and honored by the solver. (The strict before/after digest
  // contrast runs in feedback.test.ts with fresh deterministic state — the
  // shared smoke server's digest is already depleted of bread by the M5 skip.)
  const fbRes = await postJson('/api/feedback', { text: 'this bread was stale — never again' });
  ok('feedback → 201', fbRes.status === 201, `got ${fbRes.status}`);
  const rules = await fbRes.json();
  ok('feedback created an avoid rule for bread', Array.isArray(rules) && rules.some((r) => r.product_id === BREAD && r.rule === 'avoid'));
  ok('avoid rule cites a reason', rules.some((r) => typeof r.reason === 'string' && r.reason.includes('stale')));
  const hh = await (await fetch(`${BASE}/api/household`)).json();
  ok('avoid rule persisted on the household', (hh.rules ?? []).some((r) => r.product_id === BREAD && r.rule === 'avoid'));
  const digest = await (await postJson('/api/digest/generate', {})).json();
  ok('digest never contains the avoided bread brand', !(digest.lines ?? []).some((l) => l.product_id === BREAD));

  // Ghar WhatsApp sim → milk line tagged "from Ghar group".
  const ghar = await (await postJson('/api/adapters/whatsapp', { group_msg: 'doodh khatam' })).json();
  const milkLine = (ghar.lines ?? []).find((l) => l.product_id === MILK);
  ok('ghar "doodh khatam" adds milk line', milkLine !== undefined);
  ok('milk line tagged "from Ghar group"', milkLine && milkLine.source_tag === 'from Ghar group');

  // Ops forecast → p10/p90 bands present and ordered.
  const forecast = await (await fetch(`${BASE}/api/ops/forecast?pincode=560034`)).json();
  ok('ops forecast horizon 48h', forecast.horizon_hours === 48);
  ok('ops forecast has sku demand', (forecast.sku_demand ?? []).length > 0);
  ok('ops bands p10 ≤ expected ≤ p90', (forecast.sku_demand ?? []).every((d) => d.p10 <= d.expected_units && d.expected_units <= d.p90));
}

async function s_strategyFeatures() {
  console.log('S: expiry · reorder · live budget re-solve');

  // S3 — catalog projection surfaces expiry_date on perishables.
  const catalog = await (await fetch(`${BASE}/api/catalog`)).json();
  const perishable = (catalog ?? []).find((p) => p.perishable && p.expiry_date);
  ok('catalog perishable carries expiry_date', !!perishable, 'no perishable with expiry');

  // S4 — reorder a past order rebuilds a draft (an order exists from M5 confirm).
  const ords = await (await fetch(`${BASE}/api/orders`)).json();
  ok('an order exists to reorder', Array.isArray(ords) && ords.length > 0);
  if (Array.isArray(ords) && ords.length > 0) {
    const last = ords[ords.length - 1];
    const re = await postJson('/api/basket/reorder', { order_id: last.order_id });
    ok('reorder → 200', re.status === 200, `got ${re.status}`);
    const reDraft = await re.json();
    ok('reorder draft occasion is "reorder"', reDraft.mission?.occasion === 'reorder');
    ok('reorder lines tagged "reordered"', (reDraft.lines ?? []).every((l) => l.source_tag === 'reordered'));
  }

  // S6 — live budget re-solve via the existing solver.
  const golden = await (await postJson('/api/intent', { text: 'Movie night for 6 under ₹800', source: 'in_app_text' })).json();
  const tighter = await (await postJson('/api/basket/resolve-budget', { budget_inr: 500 })).json();
  ok('resolve-budget 500 ≤ original payable', tighter.totals?.payable <= golden.totals?.payable);
  ok('resolve-budget echoes the new cap', tighter.mission?.constraints?.budget_inr === 500);
  const looser = await (await postJson('/api/basket/resolve-budget', { budget_inr: 1000 })).json();
  ok('resolve-budget 1000 ≥ tighter payable', looser.totals?.payable >= tighter.totals?.payable);
}

async function main() {
  // Start from a clean durable store so persisted state from a prior run
  // doesn't change the assertions.
  try {
    rmSync(fileURLToPath(new URL('../data/.runtime', import.meta.url)), { recursive: true, force: true });
  } catch {
    /* nothing to clean */
  }
  console.log(`Starting dev server on :${PORT} …`);
  const server = spawn('npx', ['next', 'dev', '--port', PORT], {
    cwd: new URL('..', import.meta.url).pathname,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, MOCK_MODE: 'true' },
  });
  let serverLog = '';
  server.stdout.on('data', (d) => (serverLog += d));
  server.stderr.on('data', (d) => (serverLog += d));

  try {
    await waitForServer();
    await m0_shellServes();
    await m2_householdAndPantry();
    await m4_intent();
    await m5_digestFlow();
    await m6_reelAndGoldenIntent();
    await m7_feedbackGharOps();
    await s_strategyFeatures();
  } catch (err) {
    failed += 1;
    failures.push({ name: 'harness', detail: String(err) });
    console.error(`harness error: ${err}`);
    console.error('--- server log tail ---');
    console.error(serverLog.slice(-2000));
  } finally {
    server.kill('SIGTERM');
  }

  console.log(`\nsmoke: ${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main();
