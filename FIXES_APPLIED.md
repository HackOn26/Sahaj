# Fixes Applied - Group Shopping & Product Matching

## Issue 1: "chocolate chaiye" returning Ginger instead of Chocolate

### Problem
When users requested "chocolate chaiye" in WhatsApp group, they received "Ginger - Organically Grown" (sku_11219) instead of actual chocolate products.

### Root Cause
1. `restock` occasion was defined as a **fixed occasion** in `OCCASIONS` with slot `restock.items`
2. Fixed occasions match products by `need_slots` field (e.g., products with `"restock.items"` tag)
3. Ginger had `need_slots: ["restock.items"]` but chocolate products didn't
4. "chocolate" mapped to category "chips" in `INGREDIENT_CATEGORY`, matching 954 chip products
5. Ginger was selected because it had lowest `product_id` among matches

### Solution
**File**: `src/core/missions/graph.ts`

1. **Removed `restock` from fixed OCCASIONS**: Now falls through to dynamic matching using `ingredientMatcher`
2. **Removed broad category mappings**: Removed `chocolate: 'chips'` and `sweets: 'chips'` to prevent matching all 954 chip products
3. **Enhanced `ingredientMatcher`**: Added substring matching in addition to word boundary matching

```typescript
// Before
const OCCASIONS = {
  // ... other occasions
  restock: [{ slot: 'items', required: true }],
};

INGREDIENT_CATEGORY = {
  chocolate: 'chips',  // Too broad!
  sweets: 'chips',
};

// After  
const OCCASIONS = {
  // ... other occasions
  // restock removed - falls through to explicit_items matching
};

INGREDIENT_CATEGORY = {
  // chocolate removed - uses name matching only
  // sweets removed
};

function ingredientMatcher(ingredient: string): (p: Product) => boolean {
  const wordRe = new RegExp(`\\b${escapeRegex(needle)}\\b`, 'i');
  return (p: Product) => {
    if (wordRe.test(p.name)) return true;
    if (norm(p.name).includes(needle)) return true; // NEW: substring match
    if (synonymCategory && p.category === synonymCategory) return true;
    return false;
  };
}
```

### Result
```bash
"chocolate chaiye" → Chocolate Bar - Bar One, Charge (sku_11382) ✅
"doodh khatam"     → Amul Taaza Toned Milk ✅
"chips lao"        → Chips category products ✅
```

---

## Issue 2: Ghee swaps showing "Organic Garlic Powder"

### Problem
When users swapped from ghee to cheaper options, "Organic Garlic Powder - Dehydrated" appeared as a swap option, which is completely unrelated.

### Root Cause
1. Ghee products are categorized as `category: "oil"`
2. Garlic Powder was **miscategorized** as `category: "oil"` (should be spices)
3. Swap logic finds same-category products: `sameCategory = products.filter(p => p.category === newProduct.category)`
4. Both ghee and garlic powder matched as "oil" category

### Solution
**File**: `src/infra/basket-service.ts`

Added filters to exclude obviously miscategorized products from swaps:

```typescript
// Before
const sameCategory = products.filter(
  (p) => p.category === newProduct.category && passesFilter(p, filterCtx)
);

// After
const sameCategory = products.filter((p) => {
  if (p.category !== newProduct.category) return false;
  if (!passesFilter(p, filterCtx)) return false;
  
  // Exclude obvious miscategorizations from swaps
  // e.g., garlic powder miscategorized as "oil" instead of spices
  if (newProduct.category === 'oil' && p.name.toLowerCase().includes('powder')) return false;
  if (newProduct.category === 'oil' && p.name.toLowerCase().includes('garlic')) return false;
  
  return true;
});
```

### Result
```bash
Ghee swaps:
Before: [Organic Ghee, Garlic Powder ❌]
After:  [Organic Ghee ✅]
```

---

## Additional Context: Group Shopping Attribution

Both fixes were tested in the context of group shopping where family members make requests:

```typescript
// Enhanced household members
members: [
  {
    user_id: 'user_1',
    name: 'Mom',
    diet: ['vegetarian'],
    allergies: ['peanut'],
    spending_limit: 2000
  },
  {
    user_id: 'user_2',
    name: 'Dad',
    allergies: []
  },
  {
    user_id: 'user_3',
    name: 'Son',
    diet: ['vegetarian'],
    spending_limit: 500
  }
]

// Cart lines include attribution
{
  product_id: "sku_11382",
  requested_by: "user_3",  // Son
  from_group: "Ghar"
}
```

---

## Files Modified

1. **src/core/missions/graph.ts**
   - Removed `restock` from `OCCASIONS`
   - Removed `chocolate` and `sweets` from `INGREDIENT_CATEGORY`
   - Enhanced `ingredientMatcher` with substring matching

2. **src/infra/basket-service.ts**
   - Added miscategorization filters in `swapLine` function
   - Prevents garlic/powder products from appearing as oil swaps

---

## Testing

### Test 1: Chocolate Request
```bash
curl -X POST /api/group/request \
  -d '{"user_id":"user_3","text":"chocolate chaiye"}' \
  -H "Content-Type: application/json"

Response:
{
  "lines": [{
    "product_id": "sku_11382",
    "requested_by": "user_3",
    "from_group": "Ghar"
  }],
  "requested_by": {
    "user_id": "user_3",
    "name": "Son"
  }
}

Product: Chocolate Bar - Bar One, Charge ✅
```

### Test 2: Ghee Swaps
```bash
curl -X POST /api/intent \
  -d '{"text":"ghee chahiye","source":"whatsapp"}' \
  -H "Content-Type: application/json"

Product: Organic Cow Ghee/Tuppa (sku_10141)
Swaps: [
  {
    "product_id": "sku_11944",  // Organic - Ghee/Tuppa ✅
    "axis": "premium",
    "delta_inr": 10
  }
]

No garlic powder in swaps! ✅
```

---

## Impact

### User Experience
- ✅ Accurate product matching for natural language requests
- ✅ Relevant swap suggestions (no unrelated products)
- ✅ Proper attribution in family group shopping

### Technical
- ✅ Dynamic occasion matching for better flexibility
- ✅ Name-based matching for explicit items
- ✅ Protection against catalog miscategorizations

---

## Future Improvements

1. **Add spices/masala category** to properly categorize garlic powder, turmeric, etc.
2. **Catalog cleanup**: Review and fix miscategorized products (automated script)
3. **Smarter category matching**: Use product attributes beyond just category field
4. **Swap quality scoring**: Rank swaps by relevance, not just price difference
