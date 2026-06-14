// Learning job — runs after order confirmation to update behavioral intelligence
// This is the flywheel that makes carts smarter over time

import type { Order } from '@/core/types';

/**
 * Learn from confirmed order
 * Updates all 5 intelligence tables based on what was actually ordered
 * 
 * In production:
 * - Runs async after order confirmation
 * - Updates Supabase tables
 * - Increments constitution_version
 * - Busts Redis cache
 * 
 * For demo:
 * - Logs what would be updated
 * - Real implementation blocked on actual order flow
 */
export async function learnFromOrder(
  householdId: string,
  order: Order,
  occasion: string | null,
  memberId: string,
): Promise<void> {
  const now = new Date();
  
  console.log('[LEARNER] Processing order:', {
    household_id: householdId,
    order_id: order.order_id,
    occasion,
    member_id: memberId,
    item_count: order.lines.length,
  });
  
  // STEP 1: Update affinity scores
  for (const line of order.lines) {
    // TODO: Query existing affinity or create new
    // order_count += 1
    // last_ordered_at = now
    // Compute recency score based on days since last order
    // Compute reorder_rate = order_count / total_household_orders
    // affinity = (order_count/10 * 0.4) + (recency * 0.3) + (reorder_rate * 0.2) + (rating * 0.1)
    // Upsert to household_affinity table
    
    console.log(`[LEARNER] Would update affinity for ${line.product_id}: order_count++`);
  }
  
  // STEP 2: Update occasion memory
  if (occasion) {
    for (const line of order.lines) {
      // TODO: Query occasion_memory for (household, occasion, product)
      // appearance_count += 1
      // last_appeared_at = now
      // Recompute signal:
      //   if appearance_count >= 2 && removal_count == 0 → always_add
      //   if appearance_count >= 1 && removal_count == 0 → suggest
      //   if removal_count >= 2 → never_add
      // Upsert to occasion_memory table
      
      console.log(`[LEARNER] Would update occasion memory for ${occasion}/${line.product_id}: appearance++`);
    }
  }
  
  // STEP 3: Update pantry estimates
  const categoriesInOrder = new Set(order.lines.map(l => {
    // TODO: lookup product.category from catalog
    return 'unknown_category';
  }));
  
  for (const category of categoriesInOrder) {
    // TODO: Query existing pantry_estimate for (household, category)
    // Compute days_since_last = now - last_ordered_at
    // Update avg using EWMA: new_avg = 0.3 * days_since_last + 0.7 * old_avg
    // estimated_stock_remaining = 1.0 (just restocked)
    // Upsert to pantry_estimates table
    
    console.log(`[LEARNER] Would update pantry estimate for ${category}: restocked, update interval`);
  }
  
  // STEP 4: Update member weights
  // TODO: Query all member_weights for household
  // Increment order_initiation_count for memberId
  // Recompute weights: member.count / total_count across all members
  // Update all member_weight rows
  
  console.log(`[LEARNER] Would update member weight for ${memberId}: initiation_count++`);
  
  // STEP 5: Increment constitution version
  // TODO: UPDATE household_profiles SET constitution_version++ WHERE id = householdId
  console.log(`[LEARNER] Would increment constitution_version for household ${householdId}`);
  
  // STEP 6: Bust Redis cache
  // TODO: Delete Redis keys matching pattern: intel:householdId*
  console.log(`[LEARNER] Would bust Redis cache for household ${householdId}`);
  
  console.log('[LEARNER] Learning complete');
}
