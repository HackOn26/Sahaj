// Signal API: Record when user swaps products (cheaper/premium)
// This teaches substitution_signals for revealed preference

import { NextResponse } from 'next/server';
import { z } from 'zod';

const SubstituteSignalSchema = z.object({
  household_id: z.string(),
  rejected_product_id: z.string(),
  chosen_product_id: z.string(),
  occasion: z.string().nullable(),
  reason: z.enum(['cheaper', 'premium', 'brand_preference']).default('brand_preference'),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const signal = SubstituteSignalSchema.parse(body);
    
    // TODO: Update substitution_signals table
    // Upsert row for (household_id, rejected_product_id)
    // If exists: count += 1, update chosen_product_id if different
    // If new: insert with count = 1
    // Update last_signal_at = now
    
    console.log('[SIGNAL/SUBSTITUTE]', signal);
    
    // For demo, just acknowledge
    return NextResponse.json({ 
      ok: true,
      message: 'Substitution signal recorded',
      signal,
    });
    
  } catch (error) {
    console.error('[SIGNAL/SUBSTITUTE] Error:', error);
    return NextResponse.json(
      { ok: false, error: 'Invalid signal data' },
      { status: 400 }
    );
  }
}
