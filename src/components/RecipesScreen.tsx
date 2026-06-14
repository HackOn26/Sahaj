'use client';

// Recipe → basket. Search a dish (typo-tolerant, ingredient-aware), open it, then
// PICK which ingredients to add — the pantry items you already have are shown
// separately and left out by default. Nothing is added until you tap "Add", and
// you stay on the page (a link takes you to the basket when you're ready).
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, ChefHat, Loader2, Search, ShoppingCart } from 'lucide-react';
import type { DraftBasket } from '@/core/types';
import { api, type ProductLite, type RecipeView } from '@/lib/client';
import { searchProducts, type Searchable } from '@/core/search';
import { ProductImage } from '@/components/ProductImage';

interface RecipeRow extends Searchable {
  recipe: RecipeView;
}

export function RecipesScreen() {
  const [recipes, setRecipes] = useState<RecipeView[] | null>(null);
  const [catalog, setCatalog] = useState<Map<string, ProductLite>>(new Map());
  const [error, setError] = useState(false);
  const [query, setQuery] = useState('');

  // Detail view + ingredient selection state.
  const [open, setOpen] = useState<RecipeView | null>(null);
  const [preview, setPreview] = useState<DraftBasket | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [addedCount, setAddedCount] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.getRecipes(), api.getCatalog()])
      .then(([r, products]) => {
        if (cancelled) return;
        setRecipes(r.recipes);
        setCatalog(new Map(products.map((p) => [p.product_id, p])));
        // Deep link from the Browse search ("/recipes?open=<id>") opens it straight away.
        const wanted = new URLSearchParams(window.location.search).get('open');
        const match = wanted ? r.recipes.find((x) => x.id === wanted) : undefined;
        if (match) void openRecipe(match);
      })
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, []);

  const rows: RecipeRow[] = useMemo(
    () =>
      (recipes ?? []).map((r) => ({
        product_id: r.id,
        name: `${r.name} ${r.ingredients.join(' ')}`,
        brand: r.cuisine,
        category: 'recipe',
        popularity: r.serves,
        recipe: r,
      })),
    [recipes],
  );

  const result = useMemo(() => searchProducts(query, rows, { limit: 50 }), [query, rows]);

  async function openRecipe(recipe: RecipeView) {
    setOpen(recipe);
    setPreview(null);
    setAddedCount(null);
    setLoadingPreview(true);
    try {
      const draft = await api.previewRecipe(recipe.id);
      setPreview(draft);
      setSelected(new Set(draft.lines.map((l) => l.product_id))); // default: all to-buy selected
    } catch {
      setError(true);
    } finally {
      setLoadingPreview(false);
    }
  }

  function toggle(productId: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  }

  async function addSelected() {
    if (!open || selected.size === 0) return;
    setAdding(true);
    try {
      await api.addRecipeSelection(open.id, [...selected]);
      setAddedCount(selected.size);
    } catch {
      setError(true);
    } finally {
      setAdding(false);
    }
  }

  const selectedTotal = useMemo(() => {
    let sum = 0;
    for (const id of selected) sum += catalog.get(id)?.price_inr ?? 0;
    return sum;
  }, [selected, catalog]);

  if (error) return <p className="t-body t-muted">Could not load recipes.</p>;
  if (!recipes) return <p className="t-body t-muted">Loading recipes…</p>;

  // ── Detail view: pick ingredients ──────────────────────────────────────────
  if (open) {
    const toBuy = preview?.lines ?? [];
    const alreadyHave = preview?.have_already ?? [];
    return (
      <section className="space-y-5">
        <button
          type="button"
          onClick={() => setOpen(null)}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> All recipes
        </button>

        <div className="flex items-start gap-3">
          <ProductImage productId={open.id} category={open.hero} name={open.name} size={56} className="shrink-0 rounded-md" />
          <div>
            <h1 className="t-h1">{open.name}</h1>
            <p className="mt-0.5 text-[11px] uppercase tracking-wide text-muted-foreground">
              {open.cuisine} · serves {open.serves}
            </p>
          </div>
        </div>

        {loadingPreview && (
          <p className="flex items-center gap-1.5 t-small t-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking your kitchen…
          </p>
        )}

        {!loadingPreview && preview && (
          <>
            {toBuy.length > 0 ? (
              <div>
                <div className="t-label">Pick what to add</div>
                <ul className="mt-2 divide-y divide-border rounded-lg border border-border bg-card">
                  {toBuy.map((line) => {
                    const p = catalog.get(line.product_id);
                    const on = selected.has(line.product_id);
                    return (
                      <li key={line.product_id}>
                        <button
                          type="button"
                          onClick={() => toggle(line.product_id)}
                          className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-muted/40"
                        >
                          <span
                            className={`grid h-5 w-5 shrink-0 place-items-center rounded border ${
                              on ? 'border-foreground bg-foreground text-background' : 'border-border'
                            }`}
                            aria-hidden
                          >
                            {on && <Check className="h-3.5 w-3.5" />}
                          </span>
                          <ProductImage
                            productId={line.product_id}
                            category={p?.category ?? open.hero}
                            name={p?.name ?? line.product_id}
                            size={36}
                            className="shrink-0 rounded"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{p?.name ?? line.product_id}</span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {p ? `${p.brand} · ${p.unit_size}` : ''}
                            </span>
                          </span>
                          <span className="shrink-0 text-sm font-semibold tabular-nums">₹{p?.price_inr ?? '—'}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              <p className="rounded-lg border border-border bg-card px-3.5 py-3 t-small t-muted">
                You already have everything for {open.name}. Nothing to add.
              </p>
            )}

            {alreadyHave.length > 0 && (
              <div>
                <div className="t-label">Already in your kitchen</div>
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {alreadyHave.map((h) => (
                    <span
                      key={h.product_id}
                      className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground"
                    >
                      <Check className="h-3 w-3" />
                      {catalog.get(h.product_id)?.name ?? h.product_id}
                    </span>
                  ))}
                </ul>
              </div>
            )}

            {addedCount !== null ? (
              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[color:var(--status-success-border)] bg-[color:var(--status-success-bg)] px-3.5 py-3">
                <span className="text-sm font-medium text-[color:var(--status-success-text)]">
                  Added {addedCount} {addedCount === 1 ? 'item' : 'items'} to your basket.
                </span>
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 rounded-full bg-foreground px-3.5 py-1.5 text-[13px] font-medium text-background transition-opacity hover:opacity-90"
                >
                  <ShoppingCart className="h-3.5 w-3.5" /> View basket
                </Link>
              </div>
            ) : (
              toBuy.length > 0 && (
                <button
                  type="button"
                  onClick={addSelected}
                  disabled={adding || selected.size === 0}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-foreground px-4 py-2.5 text-sm font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {adding ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Adding…
                    </>
                  ) : (
                    <>
                      Add {selected.size} {selected.size === 1 ? 'item' : 'items'} · ₹{selectedTotal}
                    </>
                  )}
                </button>
              )
            )}
          </>
        )}
      </section>
    );
  }

  // ── List view: search + recipe grid ────────────────────────────────────────
  return (
    <section className="space-y-5">
      <div>
        <h1 className="t-h1">Cook something</h1>
        <p className="mt-1 t-body t-muted">
          Search a dish, then pick the ingredients you need — we leave out what your kitchen already has.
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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {result.hits.map(({ item }) => {
          const r = item.recipe;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => openRecipe(r)}
              className="flex flex-col rounded-lg border border-border bg-card p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="flex items-start gap-3">
                <ProductImage productId={r.id} category={r.hero} name={r.name} size={56} className="shrink-0 rounded-md" />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{r.name}</div>
                  <div className="mt-0.5 text-[11px] uppercase tracking-wide text-muted-foreground">
                    {r.cuisine} · serves {r.serves}
                  </div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {r.ingredients.slice(0, 6).map((ing) => (
                  <span key={ing} className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                    {ing}
                  </span>
                ))}
                {r.ingredients.length > 6 && (
                  <span className="px-1 py-0.5 text-[11px] text-muted-foreground">+{r.ingredients.length - 6}</span>
                )}
              </div>
              <span className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-foreground">
                <ChefHat className="h-3.5 w-3.5" /> Choose ingredients
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
