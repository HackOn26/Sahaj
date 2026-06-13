// Product imagery from two real, reliable, free image datasets:
//   • DummyJSON CDN  — clean packaged-grocery product shots
//   • TheMealDB      — clean ingredient photos (broad food coverage)
// We only map a product to a photo when it is genuinely accurate; anything with
// no accurate match shows a clean tinted tile (ProductImage) — never a wrong or
// random photo. A 404 on any URL also degrades to the tile (img onError).

const dj = (slug: string): string => `https://cdn.dummyjson.com/product-images/groceries/${slug}/1.webp`;
const mdb = (name: string): string => `https://www.themealdb.com/images/ingredients/${encodeURIComponent(name)}.png`;

// Category → accurate generic photo. Absent categories (toiletries, snacks with
// no clean source, etc.) fall back to a tile.
const CATEGORY_IMAGE: Record<string, string> = {
  // packaged grocery shots (DummyJSON)
  milk: dj('milk'),
  oil: dj('cooking-oil'),
  rice: dj('rice'),
  eggs: dj('eggs'),
  juice: dj('juice'),
  water: dj('water'),
  soft_drink: dj('soft-drinks'),
  coffee: dj('nescafe-coffee'),
  ice_cream: dj('ice-cream'),
  tissues: dj('tissue-paper-box'),
  spread: dj('honey-jar'),
  // ingredient photos (TheMealDB)
  bread: mdb('Bread'),
  atta: mdb('Flour'),
  butter: mdb('Butter'),
  cheese: mdb('Cheese'),
  curd: mdb('Yogurt'),
  paneer: mdb('Paneer'),
  tea: mdb('Tea'),
  noodles: mdb('Noodles'),
  chocolate: mdb('Chocolate'),
  dessert: mdb('Sugar'),
};

// Name-aware overrides — pick the right produce / specific photo by product name.
const NAME_IMAGE: Array<{ re: RegExp; url: string }> = [
  { re: /onion/i, url: mdb('Onion') },
  { re: /potato/i, url: mdb('Potato') },
  { re: /tomato/i, url: mdb('Tomato') },
  { re: /garlic/i, url: mdb('Garlic') },
  { re: /ginger/i, url: mdb('Ginger') },
  { re: /coriander/i, url: mdb('Coriander') },
  { re: /\bmint\b/i, url: mdb('Mint') },
  { re: /banana/i, url: mdb('Banana') },
  { re: /apple/i, url: dj('apple') },
  { re: /strawberr/i, url: dj('strawberry') },
  { re: /kiwi/i, url: dj('kiwi') },
  { re: /lemon|lime/i, url: mdb('Lime') },
  { re: /honey/i, url: dj('honey-jar') },
  { re: /ghee/i, url: mdb('Butter') },
  { re: /coffee|nescaf/i, url: dj('nescafe-coffee') },
];

/** An accurate professional photo URL for a product, or null (→ clean tile). */
export function imageFor(category: string, name = ''): string | null {
  for (const { re, url } of NAME_IMAGE) if (re.test(name)) return url;
  return CATEGORY_IMAGE[category] ?? null;
}

/** Deterministic soft tint for the fallback tile (hashed from the id). */
export function tintFor(productId: string): string {
  const tints = ['#EEF7F1', '#EFF4FB', '#FCF6E9', '#F5F0FA', '#FCF1F1', '#F2F2F0'];
  let h = 0;
  for (let i = 0; i < productId.length; i += 1) h = (h + productId.charCodeAt(i)) >>> 0;
  return tints[h % tints.length] ?? '#F2F2F0';
}
