// Recipe catalogue. Search a dish → its ingredients resolve to real products
// (via the solver's recipe_dynamic matcher) minus what your pantry already has.
// Ingredient names are chosen so the mission matcher (src/core/missions/graph.ts
// INGREDIENT_CATEGORY) resolves each to a catalog category.
import { searchProducts } from '@/core/search';

export interface Recipe {
  id: string;
  name: string;
  cuisine: string;
  serves: number;
  /** Ingredient names the recipe_dynamic matcher resolves to products. */
  ingredients: string[];
  /** Category used for the card thumbnail (a representative ingredient). */
  hero: string;
}

export const RECIPES: Recipe[] = [
  { id: 'r-paneer-butter-masala', name: 'Paneer Butter Masala', cuisine: 'North Indian', serves: 4, hero: 'paneer',
    ingredients: ['Paneer', 'Tomato', 'Onion', 'Butter', 'Ginger Garlic Paste', 'Garam Masala'] },
  { id: 'r-veg-biryani', name: 'Vegetable Biryani', cuisine: 'Hyderabadi', serves: 4, hero: 'rice',
    ingredients: ['Basmati Rice', 'Onion', 'Tomato', 'Potato', 'Curd', 'Ginger Garlic Paste', 'Biryani Masala', 'Ghee', 'Mint', 'Coriander'] },
  { id: 'r-paneer-tikka', name: 'Paneer Tikka', cuisine: 'North Indian', serves: 3, hero: 'paneer',
    ingredients: ['Paneer', 'Curd', 'Onion', 'Ginger Garlic Paste', 'Garam Masala'] },
  { id: 'r-pav-bhaji', name: 'Pav Bhaji', cuisine: 'Mumbai Street', serves: 4, hero: 'bread',
    ingredients: ['Bread', 'Potato', 'Tomato', 'Onion', 'Butter', 'Ginger Garlic Paste'] },
  { id: 'r-aloo-paratha', name: 'Aloo Paratha', cuisine: 'Punjabi', serves: 4, hero: 'atta',
    ingredients: ['Atta', 'Potato', 'Butter', 'Coriander'] },
  { id: 'r-veg-pulao', name: 'Vegetable Pulao', cuisine: 'North Indian', serves: 4, hero: 'rice',
    ingredients: ['Basmati Rice', 'Onion', 'Tomato', 'Oil', 'Mint', 'Coriander', 'Ginger Garlic Paste'] },
  { id: 'r-curd-rice', name: 'Curd Rice', cuisine: 'South Indian', serves: 3, hero: 'curd',
    ingredients: ['Rice', 'Curd', 'Ginger', 'Coriander'] },
  { id: 'r-masala-chai', name: 'Masala Chai', cuisine: 'Beverage', serves: 4, hero: 'tea',
    ingredients: ['Tea', 'Milk', 'Ginger'] },
  { id: 'r-cheese-sandwich', name: 'Grilled Cheese Sandwich', cuisine: 'Continental', serves: 2, hero: 'cheese',
    ingredients: ['Bread', 'Cheese', 'Butter', 'Tomato', 'Onion'] },
  { id: 'r-french-toast', name: 'French Toast', cuisine: 'Breakfast', serves: 2, hero: 'bread',
    ingredients: ['Bread', 'Eggs', 'Milk', 'Butter'] },
  { id: 'r-tomato-soup', name: 'Tomato Soup', cuisine: 'Continental', serves: 3, hero: 'vegetable',
    ingredients: ['Tomato', 'Onion', 'Butter', 'Ginger Garlic Paste'] },
  { id: 'r-banana-smoothie', name: 'Banana Smoothie', cuisine: 'Beverage', serves: 2, hero: 'fruit',
    ingredients: ['Banana', 'Milk', 'Honey'] },
  { id: 'r-maggi-masala', name: 'Masala Maggi', cuisine: 'Snack', serves: 2, hero: 'noodles',
    ingredients: ['Maggi', 'Onion', 'Tomato'] },
  { id: 'r-jeera-rice', name: 'Jeera Rice', cuisine: 'North Indian', serves: 3, hero: 'rice',
    ingredients: ['Basmati Rice', 'Ghee', 'Coriander'] },
];

export function getRecipe(id: string): Recipe | undefined {
  return RECIPES.find((r) => r.id === id);
}

/**
 * Recipes whose NAME matches a query — used by the global product search so
 * typing a dish ("pav bhaji", "biryani") surfaces a cook-this card. Matches on
 * the dish name + cuisine only (not ingredients), so a plain grocery query like
 * "milk" doesn't get spammed with recipes. Returns [] when nothing genuinely
 * matches (the fuzzy engine's popular-fallback is treated as "no dish match").
 */
export function searchRecipes(query: string, limit = 2): Recipe[] {
  if (query.trim().length < 2) return [];
  const rows = RECIPES.map((r) => ({
    product_id: r.id,
    name: r.name,
    brand: r.cuisine,
    category: 'recipe',
    popularity: r.serves,
    recipe: r,
  }));
  const resp = searchProducts(query, rows, { limit });
  if (resp.fallback) return [];
  return resp.hits.map((h) => h.item.recipe);
}
