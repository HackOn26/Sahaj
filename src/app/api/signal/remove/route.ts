// Signal API: Record when user removes item from basket
// This teaches occasion_memory to never suggest rejected items

import { NextResponse } from 'next/server';
import { z } from 'zod';

const RemoveSignalSchema = z.object({
  household_id: z.string(),
  product_id: z.string(),
  occasion: z.string().nullable(),
  reason: z.enum(['manual_remove', 'budget', 'preference']).default('manual_remove'),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const signal = RemoveSignalSchema.parse(body);
    
    // TODO: Update occasion_memory table
    // Load row for (household_id, occasion, product_id)
    // removal_count += 1
    // Recompute signal field:
    //   if removal_count >= 2 → never_add
    //   if removal_count > appearance_count → never_add
    // If signal becomes never_add, also add to household avoid_products
    
    console.log('[SIGNAL/REMOVE]', signal);
    
    // For demo, just acknowledge
    return NextResponse.json({ 
      ok: true,
      message: 'Removal signal recorded',
      signal,
    });
    
  } catch (error) {
    console.error('[SIGNAL/REMOVE] Error:', error);
    return NextResponse.json(
      { ok: false, error: 'Invalid signal data' },
      { status: 400 }
    );
  }
}
