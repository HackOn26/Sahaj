// Shopping-intelligence service — runs the five algorithms for one household
// against the live repos and returns a judge-readable report. Each section maps
// to a pure core module:
//   reorder    → reorder-point / safety-stock        (state-engine/reorder.ts)
//   packFit    → pack-size optimisation              (pack-right.ts)
//   elasticity → brand-loyalty / price-flexibility   (elasticity.ts)
//   cohort     → "households like yours" recommender (recommend.ts)
//   anomalies  → consumption change-point            (state-engine/anomaly.ts)
import {
  consumptionPosterior,
  daysToStockout,
  detectShift,
  gapObservations,
  reorderPolicy,
} from '@/core/state-engine';
import { packFit } from '@/core/pack-right';
import { categoryElasticity, type CategoryElasticity } from '@/core/elasticity';
import { recommendFromCohort, type CohortMember, type CohortRecommendation } from '@/core/recommend';
import type { ConsumptionShift } from '@/core/state-engine';
import type { ReorderPolicy } from '@/core/state-engine';
import type { PackFit } from '@/core/pack-right';
import type { Repositories } from '@/core/repos';
import type { Product, PurchaseEvent } from '@/core/types';
import { cohortRateFor } from './config';

const DAY_MS = 86_400_000;

export interface ReorderView extends ReorderPolicy {
  product_id: string;
  name: string;
  category: string;
}
export interface PackFitView extends PackFit {
  product_id: string;
  name: string;
  category: string;
}
export interface AnomalyView extends ConsumptionShift {
  product_id: string;
  name: string;
}

export interface IntelligenceReport {
  reorder: ReorderView[];
  pack_fit: PackFitView[];
  elasticity: CategoryElasticity[];
  recommendations: CohortRecommendation[];
  anomalies: AnomalyView[];
}

function shelfLifeDays(product: Product, now: Date): number | undefined {
  if (!product.perishable) return undefined;
  if (product.expiry_date) {
    const d = (new Date(product.expiry_date).getTime() - now.getTime()) / DAY_MS;
    if (d > 0) return d;
  }
  return 7;
}

export async function getIntelligence(
  repos: Repositories,
  householdId: string,
  now: Date,
): Promise<IntelligenceReport> {
  const [pantry, purchases, products, profile, allHouseholds] = await Promise.all([
    repos.pantry.listByHousehold(householdId),
    repos.purchases.listByHousehold(householdId),
    repos.catalog.listAll(),
    repos.households.get(householdId),
    repos.households.listAll(),
  ]);

  const byId = new Map(products.map((p) => [p.product_id, p]));
  const purchasesBySku = new Map<string, PurchaseEvent[]>();
  for (const e of purchases) {
    const list = purchasesBySku.get(e.product_id) ?? [];
    list.push(e);
    purchasesBySku.set(e.product_id, list);
  }

  const reorder: ReorderView[] = [];
  const pack_fit: PackFitView[] = [];
  const anomalies: AnomalyView[] = [];

  for (const state of pantry) {
    const product = byId.get(state.sku);
    if (!product) continue;
    const evs = (purchasesBySku.get(state.sku) ?? []).slice().sort((a, b) =>
      a.purchased_at.localeCompare(b.purchased_at),
    );
    const gaps = gapObservations(evs);
    const post = consumptionPosterior(gaps, cohortRateFor(product.category));

    const policy = reorderPolicy(post, state.est_stock_units, { leadTimeDays: 1, serviceLevel: 0.95 });
    reorder.push({ product_id: product.product_id, name: product.name, category: product.category, ...policy });

    const fit = packFit({
      ratePerDay: post.mean,
      currentPackUnits: product.pack_units,
      perishable: product.perishable,
      shelfLifeDays: shelfLifeDays(product, now),
      targetCadenceDays: 7,
    });
    if (fit.verdict !== 'good') {
      pack_fit.push({ product_id: product.product_id, name: product.name, category: product.category, ...fit });
    }

    const shift = detectShift(gaps);
    if (shift?.significant) {
      anomalies.push({ product_id: product.product_id, name: product.name, ...shift });
    }
    // keep daysToStockout referenced so the forecast stays the single source.
    void daysToStockout(state.est_stock_units, post);
  }

  reorder.sort((a, b) => Number(b.reorder_now) - Number(a.reorder_now) || a.days_cover - b.days_cover);

  const elasticity = categoryElasticity(purchases, products);

  // Cohort recommender — build each household's purchased-category set.
  const cohort: CohortMember[] = [];
  for (const h of allHouseholds) {
    const hp = await repos.purchases.listByHousehold(h.household_id);
    const cats = new Set<string>();
    for (const e of hp) {
      const p = byId.get(e.product_id);
      if (p) cats.add(p.category);
    }
    cohort.push({
      household_id: h.household_id,
      diet: h.diet,
      members: h.members.length,
      monthly_budget_hint: h.monthly_budget_hint,
      categories: cats,
    });
  }
  const active = cohort.find((c) => c.household_id === householdId);
  const recommendations = active && profile ? recommendFromCohort(active, cohort, { minShare: 0.5 }) : [];

  return { reorder, pack_fit, elasticity, recommendations, anomalies };
}
