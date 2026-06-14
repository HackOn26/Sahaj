'use client';

// Recipe → basket. Search a dish (typo-tolerant, ingredient-aware), then add its
// ingredients to your cart in one tap. The server runs the same deterministic
// solver the reel path uses, so the basket holds exactly what you still need to
// buy — pantry items you already have are diffed out.
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChefHat, Loader2, Plus, Search } from 'lucide-react';
import { api, type RecipeView } from '@/lib/client';
import { searchProducts, type Searchable } from '@/core/search';
import { ProductImage } from '@/components/ProductImage';

interface RecipeRow extends Searchable {
  recipe: RecipeView;
}

export function RecipesScreen() {
  const router = useRouter();
  const [recipes, setRecipes] = useState<RecipeView[] | null>(null);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState('');
  const [cookingId, setCookingId] = useState<string | null>(null);
  const [cookError, setCookError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getRecipes()
      .then((r) => !cancelled && setRecipes(r.recipes))
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, []);

  const rows: RecipeRow[] = useMemo(
    () =>
      (recipes ?? []).map((r) => ({
        product_id: r.id,
        // Fold ingredient names into the searchable text so "paneer" finds dishes.
        name: `${r.name} ${r.ingredients.join(' ')}`,
        brand: r.cuisine,
        category: 'recipe',
        popularity: r.serves,
        recipe: r,
      })),
    [recipes],
  );

  const result = useMemo(() => searchProducts(query, rows, { limit: 50 }), [query, rows]);

  async function cook(recipe: RecipeView) {
    setCookingId(recipe.id);
    setCookError(null);
    try {
      await api.cookRecipe(recipe.id);
      router.push('/');
    } catch {
      setCookError(`Could not build the basket for ${recipe.name}. Try again.`);
      setCookingId(null);
    }
  }

  if (error) return <p className="t-body t-muted">Could not load recipes.</p>;
  if (!recipes) return <p className="t-body t-muted">Loading recipes…</p>;

  return (
    <section className="space-y-5">
      <div>
        <h1 className="t-h1">Cook something</h1>
        <p className="mt-1 t-body t-muted">
          Search a dish — we&apos;ll drop its ingredients into your basket, minus what your pantry already has.
        </p>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="e.g. paneer butter masala, biryani, chai…"
          aria-label="Search recipes"
          className="w-full rounded-full border border-border bg-card py-2 pl-9 pr-4 text-sm outline-none transition-colors focus:border-foreground/40"
        />
      </div>

      {result.fallback && (
        <p className="t-small t-muted">
          No recipe matches “{query}”
          {result.didYouMean ? (
            <>
              {' '}— did you mean{' '}
              <button
                type="button"
                onClick={() => setQuery(result.didYouMean ?? '')}
                className="font-medium text-foreground underline underline-offset-2"
              >
                {result.didYouMean}
              </button>
              ?
            </>
          ) : (
            ' — showing popular dishes.'
          )}
        </p>
      )}

      {cookError && <p className="t-small text-destructive">{cookError}</p>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {result.hits.map(({ item }) => {
          const r = item.recipe;
          const busy = cookingId === r.id;
          return (
            <div key={r.id} className="flex flex-col rounded-lg border border-border bg-card p-4 shadow-sm">
              <div className="flex items-start gap-3">
                <ProductImage
                  productId={r.id}
                  category={r.hero}
                  name={r.name}
                  size={56}
                  className="shrink-0 rounded-md"
                />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{r.name}</div>
                  <div className="mt-0.5 text-[11px] uppercase tracking-wide text-muted-foreground">
                    {r.cuisine} · serves {r.serves}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {r.ingredients.map((ing) => (
                  <span
                    key={ing}
                    className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground"
                  >
                    {ing}
                  </span>
                ))}
              </div>

              <button
                type="button"
                onClick={() => cook(r)}
                disabled={busy}
                className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-foreground px-3.5 py-2 text-[13px] font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {busy ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Building basket…
                  </>
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5" /> Add ingredients to basket
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

      <p className="flex items-center gap-1.5 t-small t-muted">
        <ChefHat className="h-3.5 w-3.5" />
        Ingredients resolve to real catalogue products in the deterministic solver — the LLM never picks items.
      </p>
    </section>
  );
}
