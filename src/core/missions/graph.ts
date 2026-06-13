// Mission graph (§5.2): occasions → need-slots. Slot ids are
// "<occasion>.<slot>" and must match Product.need_slots for the fixed
// occasions. recipe_dynamic generates one required slot per extracted
// ingredient, matched by name/category search.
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
  /** Whether a product is a candidate for this slot. */
  matches: (product: Product) => boolean;
}

interface SlotDef {
  slot: string;
  required: boolean;
}

// The fixed occasions, in slot order. `*` in §5.2 = required.
const OCCASIONS: Record<string, SlotDef[]> = {
  movie_night: [
    { slot: 'snack_main', required: true },
    { slot: 'beverage', required: true },
    { slot: 'snack_secondary', required: false },
    { slot: 'dessert', required: false },
    { slot: 'disposables', required: false },
  ],
  house_party: [
    { slot: 'snack_main', required: true },
    { slot: 'snack_secondary', required: true },
    { slot: 'beverage', required: true },
    { slot: 'disposables', required: true },
    { slot: 'dessert', required: false },
    { slot: 'ice', required: false },
  ],
  breakfast_essentials: [
    { slot: 'bread_or_base', required: true },
    { slot: 'dairy', required: true },
    { slot: 'spread', required: false },
    { slot: 'fruit', required: false },
    { slot: 'beverage_hot', required: false },
  ],
  fever_care: [
    { slot: 'hydration', required: true },
    { slot: 'thermometer', required: true },
    { slot: 'tissues', required: true },
    { slot: 'light_food', required: false },
    { slot: 'sanitizer', required: false },
  ],
  exam_week: [
    { slot: 'beverage_hot', required: true },
    { slot: 'snack_main', required: true },
    { slot: 'instant_food', required: false },
    { slot: 'stationery', required: false },
  ],
  guest_dinner: [
    { slot: 'staple_main', required: true },
    { slot: 'vegetable', required: true },
    { slot: 'dairy', required: true },
    { slot: 'dessert', required: false },
    { slot: 'beverage', required: false },
  ],
  birthday_celebration: [
    { slot: 'cake', required: true },
    { slot: 'snacks', required: true },
    { slot: 'beverages', required: true },
    { slot: 'disposables', required: true },
    { slot: 'candles', required: false },
  ],
  // Note: 'restock' removed - falls through to explicit_items matching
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

/** Build the ordered slot list for a mission. */
export function buildSlots(mission: MissionSpec): Slot[] {
  if (mission.occasion === 'recipe_dynamic') {
    return mission.explicit_items.map((ingredient) => ({
      id: `recipe_dynamic.${norm(ingredient).replace(/[^a-z0-9]+/g, '_')}`,
      label: ingredient,
      required: true,
      weight: REQUIRED_WEIGHT,
      explicit: true,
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
      matches: (p: Product) => p.need_slots.includes(id),
    };
  });
}

export function requiredSlotCount(slots: Slot[]): number {
  return slots.filter((s) => s.required).length;
}
