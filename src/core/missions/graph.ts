// Mission graph (§5.2): occasions → need-slots with quantity rules.
// Each slot defines category, quantity per person, and minimum quantity.
import type { MissionSpec, Product } from '../types';

export const REQUIRED_WEIGHT = 1.0;
export const OPTIONAL_WEIGHT = 0.6;

export interface Slot {
  /** Unique slot id, e.g. "movie_night.snack_main". */
  id: string;
  /** Human label for explanations, e.g. "snack_main" or "Tomato". */
  label: string;
  required: boolean;
  weight: number;
  /** True for recipe/explicit-item slots the user named directly (warn-rule
   *  products are allowed here; fixed-occasion slots gate them out). */
  explicit: boolean;
  /** Target product category */
  category?: string;
  /** Quantity per person (used to scale with servings) */
  qty_per_person: number;
  /** Minimum quantity regardless of servings */
  min_qty: number;
  /** Whether a product is a candidate for this slot. */
  matches: (product: Product) => boolean;
}

interface SlotDef {
  slot: string;
  required: boolean;
  category: string;
  qty_per_person: number;
  min_qty: number;
}

// Enhanced occasion definitions with quantity rules for proper scaling
const OCCASIONS: Record<string, SlotDef[]> = {
  movie_night: [
    { slot: 'snack_main', required: true, category: 'chips', qty_per_person: 0.5, min_qty: 2 },
    { slot: 'beverage', required: true, category: 'soft_drink', qty_per_person: 1, min_qty: 2 },
    { slot: 'snack_secondary', required: false, category: 'namkeen', qty_per_person: 0.3, min_qty: 1 },
    { slot: 'dessert', required: false, category: 'ice_cream', qty_per_person: 0.3, min_qty: 1 },
    { slot: 'disposables', required: false, category: 'disposables', qty_per_person: 1, min_qty: 1 },
  ],
  house_party: [
    { slot: 'snack_main', required: true, category: 'chips', qty_per_person: 0.3, min_qty: 3 },
    { slot: 'snack_secondary', required: true, category: 'namkeen', qty_per_person: 0.3, min_qty: 3 },
    { slot: 'beverage_main', required: true, category: 'soft_drink', qty_per_person: 1, min_qty: 4 },
    { slot: 'beverage_second', required: true, category: 'juice', qty_per_person: 0.5, min_qty: 2 },
    { slot: 'disposables', required: true, category: 'disposables', qty_per_person: 1, min_qty: 1 },
    { slot: 'dessert', required: false, category: 'ice_cream', qty_per_person: 0.5, min_qty: 2 },
    { slot: 'ice', required: false, category: 'ice', qty_per_person: 0.5, min_qty: 1 },
  ],
  breakfast_essentials: [
    { slot: 'bread_or_base', required: true, category: 'bread', qty_per_person: 1, min_qty: 1 },
    { slot: 'dairy', required: true, category: 'milk', qty_per_person: 1, min_qty: 1 },
    { slot: 'spread', required: false, category: 'butter', qty_per_person: 0.5, min_qty: 1 },
    { slot: 'fruit', required: false, category: 'fruit', qty_per_person: 0.5, min_qty: 1 },
    { slot: 'beverage_hot', required: false, category: 'tea', qty_per_person: 1, min_qty: 1 },
  ],
  fever_care: [
    { slot: 'hydration', required: true, category: 'water', qty_per_person: 2, min_qty: 2 },
    { slot: 'thermometer', required: true, category: 'thermometer', qty_per_person: 1, min_qty: 1 },
    { slot: 'tissues', required: true, category: 'tissues', qty_per_person: 1, min_qty: 1 },
    { slot: 'light_food', required: false, category: 'noodles', qty_per_person: 1, min_qty: 1 },
    { slot: 'sanitizer', required: false, category: 'sanitizer', qty_per_person: 1, min_qty: 1 },
  ],
  exam_week: [
    { slot: 'beverage_hot', required: true, category: 'coffee', qty_per_person: 1, min_qty: 1 },
    { slot: 'snack_main', required: true, category: 'biscuits', qty_per_person: 1, min_qty: 2 },
    { slot: 'instant_food', required: false, category: 'noodles', qty_per_person: 1, min_qty: 1 },
    { slot: 'snack_secondary', required: false, category: 'chocolate', qty_per_person: 0.5, min_qty: 1 },
  ],
  guest_dinner: [
    { slot: 'staple_main', required: true, category: 'rice', qty_per_person: 1, min_qty: 1 },
    { slot: 'vegetable', required: true, category: 'vegetable', qty_per_person: 1, min_qty: 2 },
    { slot: 'dairy', required: true, category: 'paneer', qty_per_person: 0.5, min_qty: 1 },
    { slot: 'dessert', required: false, category: 'ice_cream', qty_per_person: 0.5, min_qty: 1 },
    { slot: 'beverage', required: false, category: 'soft_drink', qty_per_person: 1, min_qty: 2 },
  ],
  birthday_celebration: [
    { slot: 'cake', required: true, category: 'cake', qty_per_person: 0.3, min_qty: 1 },
    { slot: 'snacks', required: true, category: 'chips', qty_per_person: 0.5, min_qty: 3 },
    { slot: 'beverages', required: true, category: 'soft_drink', qty_per_person: 1, min_qty: 4 },
    { slot: 'disposables', required: true, category: 'disposables', qty_per_person: 1, min_qty: 1 },
    { slot: 'candles', required: false, category: 'candles', qty_per_person: 0, min_qty: 1 },
  ],
};

export function isKnownOccasion(occasion: string): boolean {
  return occasion in OCCASIONS || occasion === 'recipe_dynamic';
}

// Ingredient-name → category synonyms for recipe matching (handles e.g.
// "Curd" ↔ the "Amul Masti Dahi" product whose name lacks the word "curd").
// Synonym fallbacks only for ingredients whose seeded product name does NOT
// contain the ingredient word (e.g. "Curd" ↔ "Amul Masti Dahi"). Ingredients
// like Onion/Tomato/Potato/Mint/Coriander/Paneer/Ghee/Basmati Rice/Ginger
// Garlic Paste/Biryani Masala name-match their specific product directly, so a
// broad category synonym would wrongly let one well-stocked item grey another.
const INGREDIENT_CATEGORY: Record<string, string> = {
  curd: 'curd',
  yogurt: 'curd',
  dahi: 'curd',
  milk: 'milk',
  doodh: 'milk',
  snacks: 'chips',
  namkeen: 'namkeen',
  biscuits: 'biscuits',
  biscuit: 'biscuits',
  chips: 'chips',
  // Don't map chocolate to chips - too broad, will match all 954 chip products
  // chocolate: 'chips',
  cold_drinks: 'soft_drink',
  'cold drinks': 'soft_drink',
  drinks: 'soft_drink',
  juice: 'juice',
  water: 'water',
  // sweets: 'chips',  // Also don't map sweets to chips
  'dry fruits': 'dryfruit',
  'dry_fruits': 'dryfruit',
  // Recipe ingredients — with a real 2000+ product catalog, name-only matching
  // false-matches (e.g. "tomato" → "Tomato Flavour Noodles"), so we anchor each
  // ingredient to its expected category and disambiguate within it by name.
  tomato: 'vegetable',
  onion: 'vegetable',
  potato: 'vegetable',
  mint: 'vegetable',
  coriander: 'vegetable',
  ginger: 'vegetable',
  garlic: 'vegetable',
  'ginger garlic paste': 'spread',
  'biryani masala': 'spread',
  masala: 'spread',
  paneer: 'paneer',
  ghee: 'oil',
  oil: 'oil',
  'basmati rice': 'rice',
  rice: 'rice',
  atta: 'atta',
  flour: 'atta',
  bread: 'bread',
  butter: 'butter',
  cheese: 'cheese',
  eggs: 'eggs',
  egg: 'eggs',
  banana: 'fruit',
  coffee: 'coffee',
  tea: 'tea',
  noodles: 'noodles',
  maggi: 'noodles',
  pasta: 'pasta',
  popcorn: 'popcorn',
};

// Ingredients whose seeded/real product name carries the ingredient word, so a
// name hit is needed to disambiguate within the category (tomato vs onion, both
// 'vegetable'). Category-only ingredients (curd↔dahi, milk↔doodh) are NOT here.
const NAME_BEARING = new Set<string>([
  'tomato', 'onion', 'potato', 'mint', 'coriander', 'ginger', 'garlic',
  'ginger garlic paste', 'biryani masala', 'paneer', 'ghee', 'oil',
  'basmati rice', 'rice', 'atta', 'flour', 'bread', 'butter', 'cheese',
  'eggs', 'egg', 'banana', 'coffee', 'tea', 'noodles', 'maggi', 'pasta',
  'popcorn', 'biscuit', 'biscuits', 'chips', 'namkeen',
]);

function norm(s: string): string {
  return s.toLowerCase().trim();
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function ingredientMatcher(ingredient: string): (p: Product) => boolean {
  const needle = norm(ingredient);
  const synonymCategory = INGREDIENT_CATEGORY[needle];
  // Whole-word match so "milk" matches "…Toned Milk" but not "Milky Mist".
  const wordRe = new RegExp(`\\b${escapeRegex(needle)}\\b`, 'i');
  return (p: Product) => {
    const nameHit = wordRe.test(p.name) || norm(p.name).includes(needle);
    if (synonymCategory) {
      // Category is authoritative: never match across categories (so "tomato"
      // can't grab a tomato-flavoured noodle). Within the right category,
      // name-bearing ingredients still need a name hit to disambiguate.
      if (p.category !== synonymCategory) return false;
      return NAME_BEARING.has(needle) ? nameHit : true;
    }
    // No known category — fall back to name matching.
    return nameHit;
  };
}

/** Build the ordered slot list for a mission with proper quantity scaling. */
export function buildSlots(mission: MissionSpec): Slot[] {
  if (mission.occasion === 'recipe_dynamic') {
    return mission.explicit_items.map((ingredient) => ({
      id: `recipe_dynamic.${norm(ingredient).replace(/[^a-z0-9]+/g, '_')}`,
      label: ingredient,
      required: true,
      weight: REQUIRED_WEIGHT,
      explicit: true,
      category: INGREDIENT_CATEGORY[norm(ingredient)],
      qty_per_person: 1,
      min_qty: 1,
      matches: ingredientMatcher(ingredient),
    }));
  }

  const defs = OCCASIONS[mission.occasion];
  if (!defs) {
    // Unknown occasion (e.g. digest/free-text): each explicit item is a slot,
    // matched by name search. Empty when there are no explicit items.
    return mission.explicit_items.map((item) => ({
      id: `${mission.occasion}.${norm(item).replace(/[^a-z0-9]+/g, '_')}`,
      label: item,
      required: true,
      weight: REQUIRED_WEIGHT,
      explicit: true,
      category: undefined,
      qty_per_person: 1,
      min_qty: 1,
      matches: ingredientMatcher(item),
    }));
  }

  return defs.map((def) => {
    const id = `${mission.occasion}.${def.slot}`;
    return {
      id,
      label: def.slot,
      required: def.required,
      weight: def.required ? REQUIRED_WEIGHT : OPTIONAL_WEIGHT,
      explicit: false,
      category: def.category,
      qty_per_person: def.qty_per_person,
      min_qty: def.min_qty,
      // Match by category instead of need_slots for better coverage
      matches: (p: Product) => p.category === def.category || p.need_slots?.includes(id),
    };
  });
}

export function requiredSlotCount(slots: Slot[]): number {
  return slots.filter((s) => s.required).length;
}
