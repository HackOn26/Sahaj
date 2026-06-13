# Browse ↔ Basket Integration

## Overview
Seamless flow between browsing products and managing basket with visual feedback.

## Features Implemented

### 1. Browse → Basket Flow

#### Add to Basket
```tsx
// Click "Add" on any product
onClick={() => addToBasket(product.product_id)}

// Button states:
- Default: "Add"
- Loading: "Add" (disabled)
- Success: "✓ Added" (green, 1 second)
```

#### Basket Counter Badge
```tsx
// Appears when items are added
{basketCount > 0 && (
  <div className="sticky top-0 bg-primary">
    {basketCount} items in basket
    <a href="/">View Basket →</a>
  </div>
)}
```

#### Success Feedback
- Button turns green with "✓ Added"
- Counter updates immediately
- "View Basket" link appears

### 2. Basket → Browse Flow

#### Browse Link
Located below "Add Item" search on basket page:

```tsx
<div className="border-dashed p-4">
  <div>Can't find what you need?</div>
  <a href="/browse">
    🔍 Browse 2000+ Products
  </a>
</div>
```

## User Flows

### Flow 1: Browse → Add → Continue Shopping
```
1. User on /browse
2. Searches "chocolate"
3. Clicks "Add" on Bar One
4. Button shows "✓ Added"
5. Badge appears: "1 item in basket"
6. User continues browsing
7. Adds more items
8. Badge updates: "3 items in basket"
```

### Flow 2: Browse → Add → View Basket
```
1. User on /browse
2. Adds multiple items
3. Sees "5 items in basket" badge
4. Clicks "View Basket →"
5. Redirects to /
6. Reviews and confirms order
```

### Flow 3: Basket → Browse → Add
```
1. User on / (basket)
2. Basket is empty or incomplete
3. Sees "Can't find what you need?"
4. Clicks "🔍 Browse 2000+ Products"
5. Redirects to /browse
6. Searches and adds items
7. Returns via "View Basket" badge
```

## UI Components

### Basket Counter Badge (Browse Page)
```tsx
<div className="sticky top-0 bg-primary text-white">
  <span>{basketCount} items in basket</span>
  <a href="/">View Basket →</a>
</div>
```

**When Visible:**
- Only when basketCount > 0
- Sticky at top (always accessible)
- Primary color (high visibility)

### Add Button States
```tsx
<button className={adding ? 'bg-green-500' : 'bg-primary'}>
  {adding ? '✓ Added' : 'Add'}
</button>
```

**States:**
1. **Default**: Blue "Add" button
2. **Adding**: Disabled while API call
3. **Success**: Green "✓ Added" (1 second)
4. **Reset**: Back to default

### Browse Link (Basket Page)
```tsx
<div className="border-dashed border-border bg-muted/30">
  <div className="text-muted-foreground">
    Can't find what you need?
  </div>
  <a href="/browse" className="bg-primary">
    🔍 Browse 2000+ Products
  </a>
</div>
```

**Location:**
- Below "Add Item" search
- Above "Already have" section
- Prominent but not intrusive

## API Integration

### Add to Basket
```typescript
POST /api/basket/add
Body: { product_id: string }

Response: {
  ok: boolean;
  draft?: DraftBasket;
  error?: string;
}
```

### Success Handling
```typescript
const result = await api.addItem(productId);
if (result.ok && result.draft) {
  setBasketCount(result.draft.lines.length);
  // Show success state
}
```

### Error Handling
```typescript
if (!result.ok) {
  alert(result.error || 'Failed to add item');
}
```

## Visual Feedback

### 1. Button Animation
```
Click "Add" 
  → Disabled state
  → API call (200-500ms)
  → Green "✓ Added" (1000ms)
  → Reset to "Add"
```

### 2. Counter Update
```
Add first item → Badge appears: "1 item in basket"
Add second item → Badge updates: "2 items in basket"
```

### 3. Navigation Prompt
```
Badge shows → "View Basket →" link available
```

## Mobile Optimization

### Sticky Badge
- Stays at top while scrolling
- Doesn't block content
- Easy thumb reach

### Button Size
- Large enough for touch (py-1.5)
- Clear hit target
- Good contrast

### Link Visibility
- Dashed border draws attention
- Muted background (not aggressive)
- Clear call-to-action

## Comparison with Competitors

| Feature | Zepto | Amazon | Sahaj |
|---------|-------|--------|-------|
| Add feedback | Toast | Toast | **Button state** |
| Basket counter | Top bar | Top bar | **Sticky badge** |
| View basket | Always visible | Always visible | **Contextual** |
| Browse link | Menu | Menu | **In-context** |

## Performance

### Add to Basket
- API call: ~200ms
- State update: Instant
- Visual feedback: Immediate

### Counter Update
- No full page reload
- Instant state change
- Smooth transition

## Future Enhancements

### 1. Toast Notifications
```tsx
<Toast>Product added to basket</Toast>
```

### 2. Basket Preview
```tsx
<BasketPreview>
  {lastAddedItems.map(item => 
    <div>{item.name}</div>
  )}
</BasketPreview>
```

### 3. Quick Add
```tsx
// Add without page transition
<button onClick={quickAdd}>
  Quick Add
</button>
```

### 4. Undo
```tsx
<Toast>
  Added to basket
  <button>Undo</button>
</Toast>
```

## Testing

### Test 1: Add Single Item
```
1. Go to /browse
2. Click "Add" on any product
3. Verify: Button turns green "✓ Added"
4. Verify: Badge shows "1 item in basket"
5. Verify: "View Basket" link appears
```

### Test 2: Add Multiple Items
```
1. Add 3 different products
2. Verify: Badge updates to "3 items"
3. Click "View Basket"
4. Verify: All 3 items in basket
```

### Test 3: Empty Basket Flow
```
1. Go to / (empty basket)
2. See "Can't find what you need?"
3. Click "🔍 Browse 2000+ Products"
4. Verify: Redirects to /browse
5. Add items
6. Click "View Basket"
7. Verify: Back to basket with items
```

---

## Quick Reference

**Browse to Basket:**
- Add button → Green success → Counter badge → View Basket link

**Basket to Browse:**
- Empty basket → Browse link → Search & Add → Return via badge

**Both directions fully connected!** ✅
