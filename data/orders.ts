// Seeded order history. The algorithms run on purchase history; turning that
// history into visible ORDER records lets us prove the engine works ("here are
// 8 weeks of real orders → that's why we predicted this"). We group each
// household's purchase events by shopping-day into one order, priced from the
// catalog. Deterministic.
import type { CartLine, Order, Product, PurchaseEvent } from '../src/core/types';
import { computeTotals } from '../src/core/fees';

const ALL_OK = { in_stock: true, allergy_safe: true, budget_fit: true, fresh: true } as const;

/** Build the past-order history for every household from its purchase events. */
export function buildSeededOrders(orderHistory: PurchaseEvent[], products: Product[]): Order[] {
  const byId = new Map(products.map((p) => [p.product_id, p]));

  // Group by household + calendar day → one order per shopping day.
  const groups = new Map<string, PurchaseEvent[]>();
  for (const e of orderHistory) {
    const key = `${e.household_id}|${e.purchased_at.slice(0, 10)}`;
    const list = groups.get(key) ?? [];
    list.push(e);
    groups.set(key, list);
  }

  const counters = new Map<string, number>();
  const orders: Order[] = [];
  for (const key of [...groups.keys()].sort()) {
    const events = groups.get(key) ?? [];
    const sep = key.indexOf('|');
    const household = key.slice(0, sep);
    const date = key.slice(sep + 1);

    const lines: CartLine[] = [];
    let itemsTotal = 0;
    for (const e of events) {
      const product = byId.get(e.product_id);
      if (!product) continue;
      itemsTotal += product.price_inr;
      lines.push({
        product_id: e.product_id,
        qty: 1,
        why: 'Reordered from your routine',
        confidence: 0.85,
        channel: 'add',
        checks: { ...ALL_OK },
        swaps: [],
        source_tag: 'past order',
      });
    }
    if (lines.length === 0) continue;

    const n = (counters.get(household) ?? 0) + 1;
    counters.set(household, n);
    orders.push({
      order_id: `order_${household}_${n}`,
      household_id: household,
      lines,
      totals: computeTotals(itemsTotal),
      confirmed_at: `${date}T10:00:00.000Z`,
    });
  }
  return orders;
}
