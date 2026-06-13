# Manual Test Checklist - All 5 Quick Win Features

## Test Date: ___________
## Tester: ___________
## Browser: ___________
## Device: ___________

---

## 🔗 Test URL: http://localhost:3000/browse

---

## Feature #1: Toast Notifications

### Test 1.1: Success Toast Appears
**URL:** http://localhost:3000/browse

**Steps:**
1. [ ] Go to browse page
2. [ ] Click "Add" button on any product
3. [ ] Green toast appears at bottom: "✓ Added to basket"
4. [ ] Toast has X button on right side

**Expected:** Green success toast slides up from bottom
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 1.2: Toast Auto-Dismiss
**Steps:**
1. [ ] Add a product
2. [ ] Wait 3 seconds without touching anything
3. [ ] Toast disappears automatically

**Expected:** Toast auto-dismisses after 3 seconds
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 1.3: Manual Toast Dismiss
**Steps:**
1. [ ] Add a product
2. [ ] Click X button on toast immediately
3. [ ] Toast disappears

**Expected:** Can manually close toast before auto-dismiss
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 1.4: Multiple Toasts Stack
**Steps:**
1. [ ] Add first product → Toast appears
2. [ ] Quickly add second product → Second toast appears
3. [ ] Both toasts visible, stacked vertically

**Expected:** Multiple toasts stack without overlapping
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 1.5: Toast Animation
**Steps:**
1. [ ] Add a product
2. [ ] Observe toast sliding up from bottom
3. [ ] Animation is smooth, no jank

**Expected:** Smooth slide-up animation at 60fps
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

## Feature #2: Loading Skeletons

### Test 2.1: Initial Page Load
**URL:** http://localhost:3000/browse

**Steps:**
1. [ ] Clear browser cache (optional)
2. [ ] Hard refresh page (Cmd+Shift+R on Mac, Ctrl+Shift+R on Windows)
3. [ ] See skeleton loading state briefly
4. [ ] Skeleton includes: search bar, category pills, 8 product cards

**Expected:** Professional skeleton UI appears during loading
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 2.2: Skeleton Pulse Animation
**Steps:**
1. [ ] During loading, observe skeleton components
2. [ ] Gray blocks pulse/shimmer smoothly
3. [ ] Animation is subtle, not distracting

**Expected:** Smooth pulse animation on skeleton
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 2.3: Skeleton Layout Match
**Steps:**
1. [ ] Compare skeleton layout to real content
2. [ ] Search bar skeleton matches real search bar position
3. [ ] Category pills match real category pills
4. [ ] Product cards match real product card grid (2 columns)

**Expected:** Skeleton layout matches real content, no shift
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 2.4: Skeleton to Content Transition
**Steps:**
1. [ ] Hard refresh page
2. [ ] Watch transition from skeleton to real content
3. [ ] No layout shift or jumping
4. [ ] Smooth fade/replace

**Expected:** Seamless transition, no jarring changes
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 2.5: Skeleton Components
**Steps:**
1. [ ] Verify SearchBarSkeleton appears
2. [ ] Verify CategoryPillsSkeleton appears (4-5 pills)
3. [ ] Verify ProductGridSkeleton appears (8 cards)
4. [ ] All components properly aligned

**Expected:** All skeleton components render correctly
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

## Feature #3: Search Autocomplete

### Test 3.1: Minimum Character Trigger
**URL:** http://localhost:3000/browse

**Steps:**
1. [ ] Click in search box
2. [ ] Type single character "c"
3. [ ] No dropdown appears (needs 2+ chars)
4. [ ] Type second character "h" → "ch"
5. [ ] Still no dropdown (or may appear depending on matches)

**Expected:** Dropdown requires 2+ characters
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 3.2: Autocomplete Dropdown Appears
**Steps:**
1. [ ] Clear search box
2. [ ] Type "choc"
3. [ ] Dropdown appears below search box
4. [ ] Shows up to 5 suggestions
5. [ ] Each suggestion has 🔍 icon

**Expected:** Dropdown with chocolate-related suggestions
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 3.3: Hover Effect
**Steps:**
1. [ ] Type "choc" to show dropdown
2. [ ] Hover over first suggestion
3. [ ] Background changes (highlight)
4. [ ] Hover over second suggestion
5. [ ] Background changes

**Expected:** Visual feedback on hover
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 3.4: Click to Select
**Steps:**
1. [ ] Type "choc"
2. [ ] Click any suggestion in dropdown
3. [ ] Search box updates with selected text
4. [ ] Dropdown disappears
5. [ ] Products filter to show matches

**Expected:** Suggestion populates search, products filter
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 3.5: Different Search Terms
**Test each search term:**

**Search: "amul"**
- [ ] Type "amul"
- [ ] Dropdown shows Amul products/brand
- [ ] Relevant suggestions

**Search: "lays"**
- [ ] Type "lays"
- [ ] Dropdown shows Lays chips
- [ ] Relevant suggestions

**Search: "bread"**
- [ ] Type "bread"
- [ ] Dropdown shows bread products
- [ ] Relevant suggestions

**Search: "xyz123"**
- [ ] Type "xyz123"
- [ ] No dropdown appears (no matches)
- [ ] "0 results" message appears below

**Expected:** Relevant suggestions or no dropdown if no matches
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 3.6: Clear Search with X
**Steps:**
1. [ ] Type "chocolate" in search
2. [ ] Autocomplete appears
3. [ ] Click X button in search box
4. [ ] Search clears
5. [ ] Dropdown disappears
6. [ ] All products show again

**Expected:** X button clears search and dropdown
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 3.7: Autocomplete Performance
**Steps:**
1. [ ] Type "ch" quickly
2. [ ] Add "o" → "cho"
3. [ ] Add "c" → "choc"
4. [ ] Dropdown updates instantly (<100ms)
5. [ ] No lag or delay

**Expected:** Instant response, no visible delay
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

## Feature #4: Delivery Time Badges

### Test 4.1: Browse Page - All Products Have Badges
**URL:** http://localhost:3000/browse

**Steps:**
1. [ ] Scroll through product grid
2. [ ] Check first 10 products
3. [ ] Each shows "🚀 Delivery in 10 minutes"
4. [ ] Badge is below product name/brand
5. [ ] Badge is green text

**Expected:** All products show delivery badge
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 4.2: Browse Page - Badge Styling
**Steps:**
1. [ ] Pick any product card
2. [ ] Badge text is green (not black)
3. [ ] Badge has rocket emoji 🚀
4. [ ] Badge is readable (not too small)
5. [ ] Badge positioned correctly

**Expected:** Green text, rocket emoji, good visibility
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 4.3: Browse Page - Badge on Search Results
**Steps:**
1. [ ] Search for "milk"
2. [ ] Check filtered products
3. [ ] All filtered products show delivery badge
4. [ ] Badge styling consistent

**Expected:** Delivery badges on search results too
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 4.4: Browse Page - Badge on Category Filter
**Steps:**
1. [ ] Click "chocolate" category
2. [ ] Check filtered products
3. [ ] All show delivery badge

**Expected:** Badges appear on category-filtered products
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 4.5: Basket Page - Prepare Items
**URL:** http://localhost:3000

**Steps:**
1. [ ] Go to home page (basket)
2. [ ] If empty, click "Generate today's digest"
3. [ ] Wait for basket to populate with items
4. [ ] OR manually add items from browse page

**Expected:** Basket has 5+ items to test
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 4.6: Basket Page - All Items Have Badges
**Steps:**
1. [ ] Scroll through basket items
2. [ ] Each line item shows "🚀 Delivery in 10 minutes"
3. [ ] Badge appears below product name
4. [ ] Badge is green text

**Expected:** All basket items show delivery badge
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 4.7: Basket Page - Badge Position
**Steps:**
1. [ ] Check any basket item
2. [ ] Badge appears after product name
3. [ ] Badge appears before "Best before" date (if present)
4. [ ] Badge doesn't overlap other content

**Expected:** Badge positioned correctly in item card
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 4.8: Badge Consistency
**Steps:**
1. [ ] Compare browse page badge
2. [ ] Compare basket page badge
3. [ ] Same text "Delivery in 10 minutes"
4. [ ] Same rocket emoji 🚀
5. [ ] Same green color

**Expected:** Consistent styling across pages
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

## Feature #5: Empty States

### Test 5.1: Browse Page - Trigger Empty State
**URL:** http://localhost:3000/browse

**Steps:**
1. [ ] Type "xyz123notfound" in search
2. [ ] Wait for debounce (0.2 seconds)
3. [ ] Empty state appears (not just text)
4. [ ] Shows 🔍 icon
5. [ ] Shows "No products found" title

**Expected:** Professional empty state, not generic error
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 5.2: Browse Page - Empty State Content
**Steps:**
1. [ ] Search "xyz123"
2. [ ] Check empty state has:
   - [ ] Large 🔍 emoji (icon)
   - [ ] Bold title: "No products found"
   - [ ] Subtitle mentioning the search term
   - [ ] Two buttons: "Clear Search" and "Browse All"

**Expected:** Complete empty state with all elements
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 5.3: Browse Page - Clear Search Action
**Steps:**
1. [ ] Search "xyz123" → Empty state appears
2. [ ] Click "Clear Search" button
3. [ ] Search box clears
4. [ ] All products appear again (no filter)

**Expected:** Clear Search button works correctly
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 5.4: Browse Page - Browse All Action
**Steps:**
1. [ ] Search "xyz123" → Empty state appears
2. [ ] Click "Browse All" button
3. [ ] Search clears
4. [ ] All products show
5. [ ] Category reset to "All"

**Expected:** Browse All button resets filters
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 5.5: Basket Page - Create Empty Basket
**URL:** http://localhost:3000

**Steps:**
1. [ ] Go to home page (basket)
2. [ ] If basket has items, remove all items one by one
3. [ ] OR start with fresh session (no basket)
4. [ ] Basket shows empty state

**Expected:** Empty basket prepared for testing
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 5.6: Basket Page - Empty State Content
**Steps:**
1. [ ] With empty basket, check:
   - [ ] Large 🛒 emoji (icon)
   - [ ] Bold title: "Your basket is empty"
   - [ ] Helpful subtitle
   - [ ] Two buttons: "Generate Digest" and "Browse Products"

**Expected:** Complete empty state with guidance
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 5.7: Basket Page - Generate Digest Action
**Steps:**
1. [ ] With empty basket
2. [ ] Click "Generate Digest" button
3. [ ] System generates basket with items
4. [ ] Empty state disappears
5. [ ] Basket items appear

**Expected:** Generate Digest button populates basket
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 5.8: Basket Page - Browse Products Action
**Steps:**
1. [ ] Empty basket again (remove all items)
2. [ ] Click "Browse Products" button
3. [ ] Navigates to /browse page
4. [ ] All products visible

**Expected:** Browse Products button goes to browse page
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 5.9: Empty State Styling
**Steps:**
1. [ ] Check browse page empty state
2. [ ] Check basket page empty state
3. [ ] Both use same component style
4. [ ] Centered, good spacing
5. [ ] Readable text
6. [ ] Large emoji visible

**Expected:** Consistent, professional styling
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Test 5.10: Empty State Friendly Tone
**Steps:**
1. [ ] Read browse page empty state message
2. [ ] Tone is friendly, not technical
3. [ ] Read basket page empty state message
4. [ ] Tone is helpful, not error-like

**Expected:** User-friendly, encouraging messages
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

## 📱 Mobile Testing (Optional but Recommended)

### Mobile Test 1: Responsive Layout
**Steps:**
1. [ ] Open http://localhost:3000/browse on phone
2. [ ] OR use Chrome DevTools mobile emulation
3. [ ] All features work on mobile
4. [ ] Toasts visible
5. [ ] Autocomplete dropdown readable
6. [ ] Delivery badges visible
7. [ ] Empty states centered

**Expected:** All features mobile-responsive
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

### Mobile Test 2: Touch Interactions
**Steps:**
1. [ ] Tap to add product → Toast appears
2. [ ] Type in search → Autocomplete appears
3. [ ] Tap suggestion → Selects correctly
4. [ ] Tap empty state buttons → Navigate correctly

**Expected:** Touch interactions work smoothly
**Result:** ☐ PASS  ☐ FAIL
**Notes:** ___________________________________________

---

## 🌐 Cross-Browser Testing (If Time Permits)

### Browser: Chrome
- [ ] All 5 features tested
- [ ] Result: ☐ PASS  ☐ FAIL

### Browser: Safari
- [ ] All 5 features tested
- [ ] Result: ☐ PASS  ☐ FAIL

### Browser: Firefox
- [ ] All 5 features tested
- [ ] Result: ☐ PASS  ☐ FAIL

---

## 📊 Test Summary

### Overall Results
- **Feature #1 (Toast):** _____ / 5 tests passed
- **Feature #2 (Skeleton):** _____ / 5 tests passed
- **Feature #3 (Autocomplete):** _____ / 7 tests passed
- **Feature #4 (Delivery Badges):** _____ / 8 tests passed
- **Feature #5 (Empty States):** _____ / 10 tests passed

**Total:** _____ / 35 tests passed

### Critical Issues Found
1. _____________________________________________
2. _____________________________________________
3. _____________________________________________

### Minor Issues Found
1. _____________________________________________
2. _____________________________________________
3. _____________________________________________

### Overall Status
☐ All tests passed - Ready for demo
☐ Minor issues - Can proceed with demo
☐ Critical issues - Need fixes before demo

---

## 📝 Sign-off

**Tester Name:** _____________________
**Date:** _____________________
**Time:** _____________________

**Ready for Demo?** ☐ YES  ☐ NO

**Notes:**
_____________________________________________
_____________________________________________
_____________________________________________

---

**END OF CHECKLIST**

Save this file with results for documentation!
