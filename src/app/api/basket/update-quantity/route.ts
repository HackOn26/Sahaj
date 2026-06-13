import { NextResponse } from 'next/server';
import { recomputeAggregates } from '@/core/basket';
import { getRepositories } from '@/infra/repositories';
import { priceLookup } from '@/infra/basket-service';
import { getSessionHouseholdId } from '@/lib/household-session';

export async function POST(req: Request) {
  try {
    const householdId = await getSessionHouseholdId();
    const { productId, quantity } = await req.json();

    if (!productId || quantity == null || quantity < 1) {
      return NextResponse.json({ ok: false, error: 'Invalid product ID or quantity' }, { status: 400 });
    }

    const repos = await getRepositories();
    const draft = await repos.drafts.get(householdId);
    
    if (!draft) {
      return NextResponse.json({ ok: false, error: 'No draft basket' }, { status: 404 });
    }

    const lineIndex = draft.lines.findIndex((l) => l.product_id === productId);
    if (lineIndex === -1) {
      return NextResponse.json({ ok: false, error: 'Product not in basket' }, { status: 404 });
    }

    // Update quantity
    const lines = [...draft.lines];
    const existingLine = lines[lineIndex];
    if (!existingLine) {
      return NextResponse.json({ ok: false, error: 'Product not in basket' }, { status: 404 });
    }
    lines[lineIndex] = { ...existingLine, qty: quantity };

    // Recompute aggregates
    const priceOf = await priceLookup(repos);
    const aggregates = recomputeAggregates({ ...draft, lines }, priceOf);
    const updated = { ...draft, lines, repair: undefined, ...aggregates };
    
    await repos.drafts.put(updated);

    return NextResponse.json({ ok: true, draft: updated });
  } catch (err) {
    console.error('Update quantity error:', err);
    return NextResponse.json({ ok: false, error: 'Internal error' }, { status: 500 });
  }
}
