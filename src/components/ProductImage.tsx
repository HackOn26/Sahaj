'use client';

// Real product photo (DummyJSON CDN) with a clean, professional fallback tile —
// a soft-tinted monogram — so a product with no accurate photo still looks
// intentional, never a broken icon or a wrong/random image.
import { useState } from 'react';
import { imageFor, tintFor } from '@/lib/images';
import { cn } from '@/lib/utils';

interface ProductImageProps {
  productId: string;
  category: string;
  name: string;
  /** Rendered square size in px. */
  size?: number;
  className?: string;
}

export function ProductImage({ productId, category, name, size = 64, className }: ProductImageProps) {
  const url = imageFor(category, name);
  const [failed, setFailed] = useState(false);
  const initial = name.trim().charAt(0).toUpperCase() || '·';

  if (!url || failed) {
    return (
      <div
        className={cn('grid place-items-center overflow-hidden', className)}
        style={{ width: size, height: size, background: tintFor(productId) }}
        aria-hidden
      >
        <span
          className="font-semibold text-[var(--text-secondary)]"
          style={{ fontSize: Math.max(12, Math.round(size * 0.32)) }}
        >
          {initial}
        </span>
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={name}
      width={size}
      height={size}
      loading="lazy"
      onError={() => setFailed(true)}
      className={cn('object-contain', className)}
      // Light surface so white-background product shots stay visible; small inset
      // so the product reads as a tidy catalogue tile.
      style={{ width: size, height: size, background: '#F4F4F2', padding: Math.round(size * 0.08) }}
    />
  );
}
