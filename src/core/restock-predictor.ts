// Smart Restock Predictor - predicts when household items will run out
// based on purchase history and consumption patterns.
import type { Product, PurchaseEvent, PantryState } from './types';

export interface RestockSuggestion {
  product_id: string;
  product_name: string;
  reason: string;
  urgency: 'critical' | 'soon' | 'suggested';
  estimated_runout_hours: number;
  last_bought_days_ago: number;
  avg_restock_interval_days: number;
}

interface ConsumptionPattern {
  product_id: string;
  purchase_count: number;
  avg_interval_days: number;
  last_purchase_date: Date;
}

/**
 * Analyzes purchase history to predict consumption patterns
 */
function analyzeConsumption(
  purchases: PurchaseEvent[],
  now: Date,
): Map<string, ConsumptionPattern> {
  const patterns = new Map<string, ConsumptionPattern>();
  
  // Group purchases by product
  const byProduct = new Map<string, Date[]>();
  for (const event of purchases) {
    const pid = event.product_id;
    if (!byProduct.has(pid)) {
      byProduct.set(pid, []);
    }
    const dates = byProduct.get(pid);
    if (dates) {
      dates.push(new Date(event.purchased_at));
    }
  }
  
  // Calculate patterns
  for (const [productId, dates] of byProduct.entries()) {
    if (dates.length < 2) continue; // Need at least 2 purchases
    
    dates.sort((a, b) => a.getTime() - b.getTime());
    
    // Calculate average interval between purchases
    let totalInterval = 0;
    for (let i = 1; i < dates.length; i++) {
      const cur = dates[i];
      const prev = dates[i - 1];
      if (!cur || !prev) continue;
      const interval = (cur.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24);
      totalInterval += interval;
    }
    const avgInterval = totalInterval / (dates.length - 1);

    const lastDate = dates[dates.length - 1];
    if (!lastDate) continue;
    patterns.set(productId, {
      product_id: productId,
      purchase_count: dates.length,
      avg_interval_days: avgInterval,
      last_purchase_date: lastDate,
    });
  }
  
  return patterns;
}

/**
 * Predicts which items will run out soon and should be added to current order
 */
export function generateRestockSuggestions(
  purchases: PurchaseEvent[],
  pantry: PantryState[],
  products: Product[],
  now: Date,
): RestockSuggestion[] {
  const patterns = analyzeConsumption(purchases, now);
  const productById = new Map(products.map(p => [p.product_id, p]));
  const pantryBySku = new Map(pantry.map(p => [p.sku, p]));
  const suggestions: RestockSuggestion[] = [];
  
  for (const [productId, pattern] of patterns.entries()) {
    const product = productById.get(productId);
    if (!product) continue;
    
    // Calculate days since last purchase
    const daysSinceLastPurchase = (now.getTime() - pattern.last_purchase_date.getTime()) / (1000 * 60 * 60 * 24);
    
    // Check pantry status
    const pantryEntry = pantryBySku.get(product.product_id);
    const pantryQty = pantryEntry ? pantryEntry.est_stock_units : 0;
    
    // Predict when it will run out
    const expectedRestockDay = pattern.avg_interval_days;
    const daysUntilRunout = expectedRestockDay - daysSinceLastPurchase;
    const hoursUntilRunout = daysUntilRunout * 24;
    
    // Generate suggestions based on urgency
    let urgency: 'critical' | 'soon' | 'suggested' | null = null;
    let reason = '';
    
    if (hoursUntilRunout <= 0 || pantryQty === 0) {
      urgency = 'critical';
      reason = 'Out of stock - usually bought every ${Math.round(pattern.avg_interval_days)} days';
    } else if (hoursUntilRunout <= 24) {
      urgency = 'critical';
      reason = `Running out in ${Math.round(hoursUntilRunout)} hours`;
    } else if (hoursUntilRunout <= 48) {
      urgency = 'soon';
      reason = `Will run out in ${Math.round(hoursUntilRunout)} hours`;
    } else if (hoursUntilRunout <= 96) {
      urgency = 'suggested';
      reason = `Usually restocked every ${Math.round(pattern.avg_interval_days)} days, last bought ${Math.round(daysSinceLastPurchase)} days ago`;
    }
    
    if (urgency) {
      suggestions.push({
        product_id: productId,
        product_name: product.name,
        reason,
        urgency,
        estimated_runout_hours: Math.max(0, hoursUntilRunout),
        last_bought_days_ago: daysSinceLastPurchase,
        avg_restock_interval_days: pattern.avg_interval_days,
      });
    }
  }
  
  // Sort by urgency and time
  suggestions.sort((a, b) => {
    const urgencyOrder = { critical: 0, soon: 1, suggested: 2 };
    if (urgencyOrder[a.urgency] !== urgencyOrder[b.urgency]) {
      return urgencyOrder[a.urgency] - urgencyOrder[b.urgency];
    }
    return a.estimated_runout_hours - b.estimated_runout_hours;
  });
  
  return suggestions;
}
