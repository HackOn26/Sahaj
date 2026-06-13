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
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <SearchBarSkeleton />
          <CategoryPillsSkeleton />
          <div style={{ height: 'var(--space-4)' }} /> {/* Spacer for header */}
          <ProductGridSkeleton count={8} />
        </div>
      </>
    );
  }

  const displayProducts = debouncedSearch.length > 0 || selectedCategory !== 'all' ? filtered : popular;

  return (
    <>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      {/* Header with Basket Link */}
      {basketCount > 0 && (
        <div style={{
          position: 'sticky',
          top: 0,
          zIndex: 20,
          background: 'var(--text-primary)',
          color: 'var(--text-inverse)',
          padding: 'var(--space-2) var(--space-4)',
          borderRadius: 'var(--radius-lg)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
          <span className="t-body" style={{ fontWeight: '500' }}>
            {basketCount} {basketCount === 1 ? 'item' : 'items'} in basket
          </span>
          <a
            href="/"
            className="btn-primary"
            style={{
              background: 'var(--text-inverse)',
              color: 'var(--text-primary)',
              padding: '4px 12px',
              fontSize: '12px',
              textDecoration: 'none',
            }}
          >
            View Basket →
          </a>
        </div>
      )}

      {/* Search Bar */}
      <div style={{
        position: 'sticky',
        top: 0,
        zIndex: 10,
        background: 'var(--bg-secondary)',
        paddingTop: 'var(--space-2)',
        paddingBottom: 'var(--space-3)',
        borderBottom: `1px solid var(--border-default)`,
      }}>
        <div style={{ position: 'relative' }}>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`🔍 Search ${products.length.toLocaleString()}+ products...`}
            style={{
              width: '100%',
              borderRadius: 'var(--radius-lg)',
              border: `1px solid var(--border-default)`,
              background: 'var(--bg-primary)',
              padding: '10px 40px 10px 16px',
              fontSize: '14px',
              outline: 'none',
              transition: 'border-color 0.15s',
            }}
            onFocus={(e) => e.currentTarget.style.borderColor = 'var(--border-strong)'}
            onBlur={(e) => e.currentTarget.style.borderColor = 'var(--border-default)'}
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              style={{
                position: 'absolute',
                right: '12px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-secondary)',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                fontSize: '16px',
                padding: '4px',
              }}
            >
              ✕
            </button>
          )}
          
          {/* Autocomplete Dropdown */}
          {suggestions.length > 0 && (
            <div style={{
              position: 'absolute',
              top: '100%',
              left: 0,
              right: 0,
              marginTop: '4px',
              background: 'var(--bg-primary)',
              border: `1px solid var(--border-default)`,
              borderRadius: 'var(--radius-lg)',
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
              overflow: 'hidden',
              zIndex: 20,
            }}>
              {suggestions.map((suggestion, i) => (
                <button
                  key={i}
                  onClick={() => {
                    setSearch(suggestion);
                    setDebouncedSearch(suggestion);
                  }}
                  className="t-body"
                  style={{
                    width: '100%',
                    padding: 'var(--space-2) var(--space-4)',
                    textAlign: 'left',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 'var(--space-2)',
                    transition: 'background 0.15s',
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-secondary)'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'none'}
                >
                  <span style={{ color: 'var(--text-secondary)' }}>🔍</span>
                  <span>{suggestion}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        {debouncedSearch && (
          <div className="t-small t-subtle" style={{ marginTop: '6px' }}>
            {filtered.length} results
          </div>
        )}
      </div>

      {/* Category Pills */}
      <div style={{
        display: 'flex',
        gap: 'var(--space-2)',
        overflowX: 'auto',
        paddingBottom: 'var(--space-2)',
      }}>
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            style={{
              flexShrink: 0,
              borderRadius: '16px',
              padding: '6px 12px',
              fontSize: '12px',
              fontWeight: '500',
              transition: 'background 0.15s, color 0.15s',
              background: selectedCategory === cat ? 'var(--text-primary)' : 'var(--bg-tertiary)',
              color: selectedCategory === cat ? 'var(--text-inverse)' : 'var(--text-secondary)',
              border: 'none',
              cursor: 'pointer',
            }}
          >
            {cat === 'all' ? '🏠 All' : cat}
          </button>
        ))}
      </div>

      {/* Section Header */}
      {!debouncedSearch && selectedCategory === 'all' && (
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <div className="t-body" style={{ fontWeight: '500' }}>
            Popular Products
          </div>
          <div className="t-small t-subtle">
            {products.length.toLocaleString()} products available
          </div>
        </div>
      )}

      {debouncedSearch && (
        <div className="t-body" style={{ fontWeight: '500' }}>
          {filtered.length.toLocaleString()} results for "{debouncedSearch}"
        </div>
      )}

      {selectedCategory !== 'all' && !debouncedSearch && (
        <div className="t-body" style={{ fontWeight: '500' }}>
          {filtered.length.toLocaleString()} products in {selectedCategory}
        </div>
      )}

      {/* Product Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
        gap: '16px',
        paddingBottom: '80px',
      }}>
        {displayProducts.map((product) => (
          <div
            key={product.product_id}
            style={{
              background: '#FFFFFF',
              border: '1px solid #E7E7E7',
              borderRadius: '8px',
              padding: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              transition: 'box-shadow 0.15s',
            }}
            onMouseEnter={(e) => e.currentTarget.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.1)'}
            onMouseLeave={(e) => e.currentTarget.style.boxShadow = 'none'}
          >
            {/* Placeholder for image */}
            <div style={{
              aspectRatio: '1',
              borderRadius: '6px',
              background: '#F7F8F8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '48px',
            }}>
              {getCategoryEmoji(product.category)}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{
                fontSize: '14px',
                fontWeight: '400',
                lineHeight: '1.3',
                color: '#0F1111',
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
                minHeight: '36px',
              }}>
                {product.name}
              </div>
              <div style={{
                fontSize: '12px',
                color: '#565959',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}>
                {product.brand} • {product.unit_size}
              </div>
              <div style={{
                background: '#FFF8F0',
                color: '#B7791F',
                border: '1px solid #FAC775',
                borderRadius: '3px',
                padding: '2px 6px',
                fontSize: '11px',
                fontWeight: '500',
                display: 'inline-flex',
                alignSelf: 'flex-start',
              }}>
                ⚡ 10 min
              </div>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginTop: '4px',
              }}>
                <span style={{
                  fontSize: '16px',
                  fontWeight: '500',
                  color: '#0F1111',
                  fontFamily: 'monospace',
                }}>
                  ₹{product.price_inr}
                </span>
                <button
                  onClick={() => addToBasket(product.product_id)}
                  disabled={adding === product.product_id}
                  style={{
                    padding: '6px 14px',
                    fontSize: '13px',
                    fontWeight: '600',
                    background: adding === product.product_id ? '#067D62' : '#FF9900',
                    color: adding === product.product_id ? '#FFFFFF' : '#0F1111',
                    border: `1px solid ${adding === product.product_id ? '#067D62' : '#FFA41C'}`,
                    borderRadius: '6px',
                    cursor: adding === product.product_id ? 'default' : 'pointer',
                    transition: 'background 0.15s',
                  }}
                  onMouseEnter={(e) => !adding && (e.currentTarget.style.background = '#FA8900')}
                  onMouseLeave={(e) => !adding && (e.currentTarget.style.background = '#FF9900')}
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
              className="btn-secondary"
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
              className="btn-primary"
              style={{ textDecoration: 'none' }}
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
    // Dairy & Eggs
    milk: '🥛',
    curd: '🥛',
    butter: '🧈',
    cheese: '🧀',
    eggs: '🥚',
    paneer: '🧀',
    
    // Beverages
    juice: '🧃',
    soft_drink: '🥤',
    water: '💧',
    coffee: '☕',
    tea: '🍵',
    
    // Snacks
    chips: '🍟',
    biscuits: '🍪',
    chocolate: '🍫',
    namkeen: '🥨',
    
    // Staples
    rice: '🍚',
    atta: '🌾',
    dal: '🫘',
    oil: '🛢️',
    salt: '🧂',
    sugar: '🍬',
    
    // Fresh
    fruit: '🍎',
    vegetable: '🥬',
    
    // Bakery
    bread: '🍞',
    
    // Frozen
    ice_cream: '🍦',
    
    // Spices & Condiments
    spices: '🌶️',
    masala: '🌶️',
    
    // Personal Care & Household
    soap: '🧼',
    shampoo: '🧴',
    detergent: '🧺',
    
    // Others
    noodles: '🍜',
    sauce: '🥫',
    pickle: '🥒',
  };
  return map[category.toLowerCase()] || '🛒';
}

