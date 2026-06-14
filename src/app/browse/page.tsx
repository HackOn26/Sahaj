'use client';

import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { Check, ChefHat, Loader2, Plus, Search, ShoppingCart, X } from 'lucide-react';
import { api } from '@/lib/client';
import type { ProductLite } from '@/lib/client';
import { searchProducts } from '@/core/search';
import { searchRecipes } from '../../../data/recipes';
import { ProductImage } from '@/components/ProductImage';
import { useToast, ToastContainer } from '@/components/ui/toast';
import { ProductGridSkeleton, CategoryPillsSkeleton, SearchBarSkeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';

export default function BrowsePage() {
  const [products, setProducts] = useState<ProductLite[]>([]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [adding, setAdding] = useState<string | null>(null);
  const [cookingRecipe, setCookingRecipe] = useState<string | null>(null);
  const [basketCount, setBasketCount] = useState(0);
  const { toasts, success, error, dismissToast } = useToast();

  // Load products on mount
  useEffect(() => {
    api.getCatalog().then((data) => {
      setProducts(data);
      setLoading(false);
    });
  }, []);

  // Debounce search for performance
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 200);
    return () => clearTimeout(timer);
  }, [search]);

  // Typo-tolerant fuzzy search with a "never say no results" fallback.
  const searchResult = useMemo(() => {
    let pool = products;
    if (selectedCategory !== 'all') {
      pool = pool.filter((p) => p.category === selectedCategory);
    }
    if (debouncedSearch.trim().length === 0) {
      return { items: pool, fallback: false, didYouMean: undefined as string | undefined };
    }
    const resp = searchProducts(
      debouncedSearch,
      pool.map((p) => ({ ...p, popularity: p.rating ?? 0 })),
      { limit: 120 },
    );
    return {
      items: resp.hits.map((h) => h.item as ProductLite),
      fallback: resp.fallback,
      didYouMean: resp.didYouMean,
    };
  }, [products, debouncedSearch, selectedCategory]);

  const filtered = searchResult.items;

  // Generate search suggestions (autocomplete)
  const suggestions = useMemo(() => {
    if (search.length < 2) return [];

    const needle = search.toLowerCase();
    const matches = new Set<string>();

    // Collect unique product names that match
    products.forEach((p) => {
      if (matches.size >= 5) return;
      if (p.name.toLowerCase().includes(needle)) {
        matches.add(p.name);
      }
    });

    // Add matching brands if we have room
    if (matches.size < 5) {
      products.forEach((p) => {
        if (matches.size >= 5) return;
        if (p.brand.toLowerCase().includes(needle)) {
          matches.add(p.brand);
        }
      });
    }

    return Array.from(matches).slice(0, 5);
  }, [products, search]);

  // Dish matches — typing a recipe name surfaces a "cook this" card whose
  // ingredients resolve to real products via the deterministic solver.
  const recipeMatches = useMemo(() => searchRecipes(debouncedSearch), [debouncedSearch]);

  const cookRecipe = async (recipeId: string) => {
    setCookingRecipe(recipeId);
    try {
      const draft = await api.cookRecipe(recipeId);
      setBasketCount(draft.lines.length);
      success('Ingredients added to your basket');
    } catch {
      error('Could not build the recipe basket');
    } finally {
      setCookingRecipe(null);
    }
  };

  // Extract unique categories
  const categories = useMemo(() => {
    const cats = new Set(products.map((p) => p.category));
    return ['all', ...Array.from(cats)].slice(0, 15); // Top 15 categories
  }, [products]);

  // Popular/suggested products (top rated)
  const popular = useMemo(() => {
    if (debouncedSearch.length > 0) return [];
    return products.slice(0, 100); // Show 100 popular products
  }, [products, debouncedSearch]);

  const addToBasket = async (productId: string) => {
    setAdding(productId);
    try {
      const result = await api.addItem(productId);
      if (result.ok && result.draft) {
        setBasketCount(result.draft.lines.length);
        success('Added to basket');
        // Show success briefly
        setTimeout(() => setAdding(null), 1000);
      } else {
        error(result.error || 'Failed to add item');
        setAdding(null);
      }
    } catch {
      error('Failed to add item');
      setAdding(null);
    }
  };

  if (loading) {
    return (
      <>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        <div className="flex flex-col gap-4">
          <SearchBarSkeleton />
          <CategoryPillsSkeleton />
          <div className="h-4" />
          <ProductGridSkeleton count={8} />
        </div>
      </>
    );
  }

  const displayProducts = debouncedSearch.length > 0 || selectedCategory !== 'all' ? filtered : popular;

  return (
    <>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <div className="flex flex-col gap-4">
        {/* Page header + basket link */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="t-h1">Browse</h1>
            <p className="mt-1 t-body t-muted">
              {products.length.toLocaleString()} products — search or pick a category to add to your basket.
            </p>
          </div>
          {basketCount > 0 && (
            <Link
              href="/"
              className="inline-flex shrink-0 items-center gap-2 rounded-md bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-95"
            >
              <ShoppingCart size={14} aria-hidden />
              {basketCount} in basket · View
            </Link>
          )}
        </div>

        {/* Sticky sub-header: search + category chips */}
        <div className="sticky top-14 z-20 -mx-4 border-b border-border bg-background/95 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6">
          <div className="relative">
            <Search
              size={16}
              aria-hidden
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${products.length.toLocaleString()}+ products...`}
              className="w-full rounded-lg border border-border bg-card py-2.5 pl-10 pr-10 text-sm outline-none transition-colors focus:border-foreground/40"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground transition-colors hover:text-foreground"
              >
                <X size={16} aria-hidden />
              </button>
            )}

            {/* Autocomplete Dropdown */}
            {suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full z-20 mt-1 overflow-hidden rounded-lg border border-border bg-card shadow-md">
                {suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    onClick={() => {
                      setSearch(suggestion);
                      setDebouncedSearch(suggestion);
                    }}
                    className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm transition-colors hover:bg-muted"
                  >
                    <Search size={14} aria-hidden className="shrink-0 text-muted-foreground" />
                    <span className="truncate">{suggestion}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Category chips */}
          <div className="mt-3 flex gap-2 overflow-x-auto pb-0.5">
            {categories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'border border-border bg-card text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {cat === 'all' ? 'All' : cat.replace(/_/g, ' ')}
                </button>
              );
            })}
          </div>
        </div>

        {/* Dish match — "cook this" card(s) when the query looks like a recipe */}
        {recipeMatches.length > 0 && (
          <div className="rounded-lg border border-border bg-card p-3.5 shadow-sm">
            <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <ChefHat size={14} aria-hidden />
              Cooking this? Add the ingredients in one tap.
            </div>
            <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
              {recipeMatches.map((r) => {
                const busy = cookingRecipe === r.id;
                return (
                  <div key={r.id} className="flex items-start gap-3 rounded-md border border-border/70 p-2.5">
                    <ProductImage
                      productId={r.id}
                      category={r.hero}
                      name={r.name}
                      size={48}
                      className="shrink-0 rounded-md"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold">{r.name}</div>
                      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                        {r.cuisine} · serves {r.serves}
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {r.ingredients.slice(0, 5).map((ing) => (
                          <span key={ing} className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                            {ing}
                          </span>
                        ))}
                        {r.ingredients.length > 5 && (
                          <span className="px-1 py-0.5 text-[10px] text-muted-foreground">
                            +{r.ingredients.length - 5}
                          </span>
                        )}
                      </div>
                      <button
                        onClick={() => cookRecipe(r.id)}
                        disabled={busy}
                        className="mt-2 inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95 disabled:opacity-60"
                      >
                        {busy ? (
                          <>
                            <Loader2 size={12} className="animate-spin" aria-hidden /> Building…
                          </>
                        ) : (
                          <>
                            <Plus size={12} aria-hidden /> Add ingredients
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Section Header */}
        {!debouncedSearch && selectedCategory === 'all' && (
          <div className="flex items-baseline justify-between">
            <div className="text-sm font-medium">Popular products</div>
            <div className="text-xs text-muted-foreground">
              {products.length.toLocaleString()} products available
            </div>
          </div>
        )}

        {debouncedSearch && searchResult.fallback && (
          <div className="rounded-lg border border-border bg-muted/40 px-3.5 py-2.5 text-sm">
            <span className="font-medium">No exact match for &ldquo;{debouncedSearch}&rdquo;.</span>{' '}
            <span className="text-muted-foreground">Showing popular picks instead.</span>
            {searchResult.didYouMean ? (
              <button
                onClick={() => {
                  setSearch(searchResult.didYouMean as string);
                  setDebouncedSearch(searchResult.didYouMean as string);
                }}
                className="ml-1 font-medium text-[color:var(--brand)] hover:underline"
              >
                Did you mean &ldquo;{searchResult.didYouMean}&rdquo;?
              </button>
            ) : null}
          </div>
        )}

        {debouncedSearch && !searchResult.fallback && (
          <div className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium">
            <span>
              {filtered.length.toLocaleString()} results for &ldquo;{debouncedSearch}&rdquo;
            </span>
            {searchResult.didYouMean && searchResult.didYouMean !== debouncedSearch.trim().toLowerCase() ? (
              <button
                onClick={() => {
                  setSearch(searchResult.didYouMean as string);
                  setDebouncedSearch(searchResult.didYouMean as string);
                }}
                className="text-xs font-normal text-muted-foreground hover:text-foreground"
              >
                Did you mean &ldquo;{searchResult.didYouMean}&rdquo;?
              </button>
            ) : null}
          </div>
        )}

        {selectedCategory !== 'all' && !debouncedSearch && (
          <div className="text-sm font-medium capitalize">
            {filtered.length.toLocaleString()} products in {selectedCategory.replace(/_/g, ' ')}
          </div>
        )}

        {/* Product Grid */}
        <div className="grid grid-cols-2 gap-3 pb-24 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
          {displayProducts.map((product) => {
            const added = adding === product.product_id;
            return (
              <div
                key={product.product_id}
                className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
              >
                <ProductImage
                  productId={product.product_id}
                  category={product.category}
                  name={product.name}
                  size={160}
                  className="aspect-square w-full rounded-md"
                />

                <div className="flex flex-1 flex-col gap-1">
                  <div className="line-clamp-2 min-h-[2.25rem] text-sm font-medium leading-tight text-foreground">
                    {product.name}
                  </div>
                  <div className="truncate text-xs text-muted-foreground">
                    {product.brand} · {product.unit_size}
                  </div>
                  <div className="mt-auto pt-1.5">
                    <span className="text-base font-semibold tabular-nums text-foreground">
                      ₹{product.price_inr}
                    </span>
                  </div>
                  <button
                    onClick={() => addToBasket(product.product_id)}
                    disabled={added}
                    className={`mt-2 inline-flex w-full items-center justify-center gap-1 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                      added
                        ? 'bg-success-soft text-success'
                        : 'bg-primary text-primary-foreground hover:bg-primary/90'
                    }`}
                  >
                    {added ? (
                      <>
                        <Check size={14} aria-hidden />
                        Added
                      </>
                    ) : (
                      'Add'
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {displayProducts.length === 0 && (
          <EmptyState
            icon={<Search size={20} aria-hidden />}
            title="No products found"
            subtitle={`No results for "${debouncedSearch}". Try a different search term.`}
            actions={[
              <button
                key="clear"
                onClick={() => {
                  setSearch('');
                  setDebouncedSearch('');
                  setSelectedCategory('all');
                }}
                className="btn-secondary"
              >
                Clear search
              </button>,
              <button
                key="browse"
                onClick={() => {
                  setSearch('');
                  setDebouncedSearch('');
                  setSelectedCategory('all');
                }}
                className="btn-primary"
              >
                Browse all
              </button>,
            ]}
          />
        )}
      </div>
    </>
  );
}
