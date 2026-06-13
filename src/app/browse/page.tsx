'use client';

import { useState, useMemo, useEffect } from 'react';
import { api } from '@/lib/client';
import type { ProductLite } from '@/lib/client';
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

  // Fast in-memory search and filter
  const filtered = useMemo(() => {
    let result = products;

    // Category filter
    if (selectedCategory !== 'all') {
      result = result.filter((p) => p.category === selectedCategory);
    }

    // Search filter (debounced)
    if (debouncedSearch.length > 1) {
      const needle = debouncedSearch.toLowerCase();
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(needle) ||
          p.brand.toLowerCase().includes(needle) ||
          p.category.toLowerCase().includes(needle)
      );
    }

    return result; // Show ALL products for huge catalog feel
  }, [products, debouncedSearch, selectedCategory]);

  // Generate search suggestions (autocomplete)
  const suggestions = useMemo(() => {
    if (search.length < 2) return [];
    
    const needle = search.toLowerCase();
    const matches = new Set<string>();
    
    // Collect unique product names and brands that match
    products.forEach(p => {
      if (matches.size >= 5) return;
      if (p.name.toLowerCase().includes(needle)) {
        matches.add(p.name);
      }
    });
    
    // Add matching brands if we have room
    if (matches.size < 5) {
      products.forEach(p => {
        if (matches.size >= 5) return;
        if (p.brand.toLowerCase().includes(needle)) {
          matches.add(p.brand);
        }
      });
    }
    
    return Array.from(matches).slice(0, 5);
  }, [products, search]);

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
        success('Added to basket!');
        // Show success briefly
        setTimeout(() => setAdding(null), 1000);
      } else {
        error(result.error || 'Failed to add item');
        setAdding(null);
      }
    } catch (err) {
      error('Failed to add item');
      setAdding(null);
    }
  };

  if (loading) {
    return (
      <>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        <div className="space-y-4">
          <SearchBarSkeleton />
          <CategoryPillsSkeleton />
          <div className="h-4" /> {/* Spacer for header */}
          <ProductGridSkeleton count={8} />
        </div>
      </>
    );
  }

  const displayProducts = debouncedSearch.length > 0 || selectedCategory !== 'all' ? filtered : popular;

  return (
    <>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <div className="space-y-4">
      {/* Header with Basket Link */}
      {basketCount > 0 && (
        <div className="sticky top-0 z-20 bg-primary text-primary-foreground py-2 px-4 rounded-lg flex items-center justify-between">
          <span className="text-sm font-medium">
            {basketCount} {basketCount === 1 ? 'item' : 'items'} in basket
          </span>
          <a
            href="/"
            className="rounded-md bg-primary-foreground text-primary px-3 py-1 text-xs font-medium hover:opacity-90"
          >
            View Basket →
          </a>
        </div>
      )}

      {/* Search Bar */}
      <div className="sticky top-0 z-10 bg-background pt-2 pb-3 border-b">
        <div className="relative">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`🔍 Search ${products.length.toLocaleString()}+ products...`}
            className="w-full rounded-lg border border-border bg-background px-4 py-2.5 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              ✕
            </button>
          )}
          
          {/* Autocomplete Dropdown */}
          {suggestions.length > 0 && (
            <div className="absolute top-full left-0 right-0 mt-1 bg-background border border-border rounded-lg shadow-lg overflow-hidden z-20">
              {suggestions.map((suggestion, i) => (
                <button
                  key={i}
                  onClick={() => {
                    setSearch(suggestion);
                    setDebouncedSearch(suggestion);
                  }}
                  className="w-full px-4 py-2 text-left text-sm hover:bg-muted transition-colors flex items-center gap-2"
                >
                  <span className="text-muted-foreground">🔍</span>
                  <span>{suggestion}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        {debouncedSearch && (
          <div className="mt-1.5 text-xs text-muted-foreground">
            {filtered.length} results
          </div>
        )}
      </div>

      {/* Category Pills */}
      <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              selectedCategory === cat
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-muted-foreground hover:bg-muted/80'
            }`}
          >
            {cat === 'all' ? '🏠 All' : cat}
          </button>
        ))}
      </div>

      {/* Section Header */}
      {!debouncedSearch && selectedCategory === 'all' && (
        <div className="flex items-baseline justify-between">
          <div className="text-sm font-semibold text-foreground">
            Popular Products
          </div>
          <div className="text-xs text-muted-foreground">
            {products.length.toLocaleString()} products available
          </div>
        </div>
      )}

      {debouncedSearch && (
        <div className="text-sm font-semibold text-foreground">
          {filtered.length.toLocaleString()} results for "{debouncedSearch}"
        </div>
      )}

      {selectedCategory !== 'all' && !debouncedSearch && (
        <div className="text-sm font-semibold text-foreground">
          {filtered.length.toLocaleString()} products in {selectedCategory}
        </div>
      )}

      {/* Product Grid */}
      <div className="grid grid-cols-2 gap-3 pb-20">
        {displayProducts.map((product) => (
          <div
            key={product.product_id}
            className="rounded-lg border border-border bg-card p-3 space-y-2 hover:shadow-sm transition-shadow"
          >
            {/* Placeholder for image */}
            <div className="aspect-square rounded bg-muted flex items-center justify-center text-3xl">
              {getCategoryEmoji(product.category)}
            </div>

            <div className="space-y-1">
              <div className="text-sm font-medium line-clamp-2 leading-tight">
                {product.name}
              </div>
              <div className="text-xs text-muted-foreground truncate">
                {product.brand} • {product.unit_size}
              </div>
              <div className="text-xs text-green-600 font-medium">
                🚀 Delivery in 10 minutes
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-sm font-semibold">
                  ₹{product.price_inr}
                </span>
                <button
                  onClick={() => addToBasket(product.product_id)}
                  disabled={adding === product.product_id}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    adding === product.product_id
                      ? 'bg-green-500 text-white'
                      : 'bg-primary text-primary-foreground hover:bg-primary/90'
                  }`}
                >
                  {adding === product.product_id ? '✓ Added' : 'Add'}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {displayProducts.length === 0 && (
        <EmptyState
          icon="🔍"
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
              className="rounded-md bg-muted px-4 py-2 text-sm font-medium hover:bg-muted/80"
            >
              Clear Search
            </button>,
            <a
              key="browse"
              href="/browse"
              onClick={(e) => {
                e.preventDefault();
                setSearch('');
                setDebouncedSearch('');
                setSelectedCategory('all');
              }}
              className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Browse All
            </a>
          ]}
        />
      )}
    </div>
    </>
  );
}

function getCategoryEmoji(category: string): string {
  const map: Record<string, string> = {
    milk: '🥛',
    bread: '🍞',
    chocolate: '🍫',
    chips: '🍟',
    biscuits: '🍪',
    juice: '🧃',
    soft_drink: '🥤',
    water: '💧',
    coffee: '☕',
    tea: '🍵',
    rice: '🍚',
    oil: '🛢️',
    butter: '🧈',
    cheese: '🧀',
    curd: '🥛',
    eggs: '🥚',
    ice_cream: '🍦',
    fruit: '🍎',
    vegetable: '🥬',
  };
  return map[category] || '🛒';
}

