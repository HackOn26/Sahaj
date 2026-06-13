# Group Shopping System Design

## Problem Statement
Multiple family members use WhatsApp group "Ghar" to request items. System must:
1. Track who requested what
2. Merge all requests into single basket
3. Respect individual preferences (diet, allergies)
4. Handle conflicts (budget, contradictions)
5. Show attribution in basket

## Architecture

### 1. Group Message Schema
```typescript
interface GroupMessage {
  message_id: string;
  household_id: string;
  user_id: string;        // Which family member
  text: string;           // "doodh khatam"
  timestamp: string;
  source: 'whatsapp';
}
```

### 2. Enhanced Household Profile
```typescript
interface HouseholdMember {
  user_id: string;
  name: string;
  diet: Diet[];
  allergies: string[];
  spending_limit?: number; // Personal budget
}

interface HouseholdProfile {
  // ... existing fields
  members: HouseholdMember[];  // Enhanced from string[]
  shared_diet: Diet[];          // Household-level restrictions
  shared_allergies: string[];   // Household-level allergies
}
```

### 3. Cart Line Attribution
```typescript
interface CartLine {
  // ... existing fields
  requested_by?: string;   // user_id who requested this
  from_group?: string;     // "Ghar group" tag
}
```

## Use Cases & Solutions

### UC1: Single Member Request
```
Mom: "doodh aur bread chahiye"
→ Parse → {milk, bread, requested_by: "user_1"}
→ Basket shows: "Requested by Mom"
```

### UC2: Multiple Members, Same Session
```
Dad: "chips lao party ke liye"  (10:00 AM)
Mom: "doodh khatam ho gaya"     (10:05 AM)
Son: "cold drink bhi"           (10:07 AM)

→ Merge into single basket
→ Lines tagged:
  - Chips [requested_by: Dad]
  - Milk [requested_by: Mom]  
  - Cold Drink [requested_by: Son]
```

### UC3: Diet Conflicts
```
Household: vegetarian=true
Son (user_3): "chicken lao"

Options:
A) STRICT: Reject non-veg if household is veg
B) FLEXIBLE: Allow if member has different diet tag
C) ASK: Flag for confirmation

Recommended: STRICT for shared allergies, FLEXIBLE for diet
```

### UC4: Budget Distribution
```
Household Budget: ₹6,000/month
Dad requests: ₹2,000 party items
Mom requests: ₹500 essentials
Son requests: ₹300 snacks

Solution: Track running total, warn if exceeds
```

### UC5: Contradictory Requests
```
Mom: "no chocolate"
Son: "chocolate lao"

Solution: Priority system
1. Allergies → HARD BLOCK (all members)
2. Explicit exclusions → SOFT BLOCK (show warning)
3. Most recent wins OR ask for confirmation
```

### UC6: Recurring Group Patterns
```
Every Sunday, "Ghar" group orders:
- Milk (Mom)
- Vegetables (Dad)
- Snacks (Son)

Solution: Learn patterns, auto-suggest on Sundays
```

## Implementation Plan

### Phase 1: Basic Attribution (Minimal)
```typescript
// Add to CartLine
requested_by?: string;

// In solve.ts when creating line
if (input.userId) {
  line.requested_by = input.userId;
}

// In UI
{line.requested_by && (
  <span className="text-xs text-gray-500">
    Added by {getMemberName(line.requested_by)}
  </span>
)}
```

### Phase 2: Multi-Request Merging
```typescript
// New table: pending_group_requests
interface PendingGroupRequest {
  household_id: string;
  user_id: string;
  text: string;
  parsed_mission: MissionSpec;
  timestamp: string;
  status: 'pending' | 'merged' | 'rejected';
}

// Endpoint: POST /api/group/collect
// Collects requests for 10 mins, then merges

// Endpoint: POST /api/group/merge
// Merges all pending requests into single basket
```

### Phase 3: Conflict Resolution
```typescript
interface ConflictCheck {
  type: 'allergy' | 'diet' | 'budget' | 'exclusion';
  severity: 'critical' | 'warning';
  requested_by: string;
  conflicts_with: string; // user_id or 'household'
  resolution: 'block' | 'warn' | 'allow';
}

// In solver, before adding line
function checkGroupConflicts(
  product: Product,
  requestedBy: string,
  household: HouseholdProfile
): ConflictCheck[]
```

## Data Model Changes

### 1. Enhance HouseholdProfile
```typescript
// In types.ts
export const HouseholdMember = z.object({
  user_id: z.string(),
  name: z.string(),
  diet: z.array(Diet),
  allergies: z.array(z.string()),
  spending_limit: z.number().optional(),
});

export const HouseholdProfile = z.object({
  // ... existing
  members: z.array(HouseholdMember), // Changed from z.array(z.string())
  shared_allergies: z.array(z.string()), // Separate from member allergies
});
```

### 2. Add GroupRequest Table
```typescript
// In repositories
export interface GroupRequestRepository {
  add(req: PendingGroupRequest): Promise<void>;
  listPending(householdId: string): Promise<PendingGroupRequest[]>;
  markMerged(requestIds: string[]): Promise<void>;
  clearOld(olderThan: Date): Promise<void>;
}
```

## API Endpoints

### POST /api/group/request
```json
{
  "household_id": "home_001",
  "user_id": "user_2",
  "text": "doodh khatam"
}
→ Stores in pending_requests, returns parsed intent
```

### POST /api/group/merge
```json
{
  "household_id": "home_001",
  "request_ids": ["req_1", "req_2", "req_3"]
}
→ Merges all requests, resolves conflicts, returns DraftBasket
```

### GET /api/group/pending/:household_id
```json
[
  {
    "request_id": "req_1",
    "user_id": "user_2",
    "user_name": "Mom",
    "text": "doodh khatam",
    "items": ["Milk"],
    "estimated_cost": 60,
    "timestamp": "..."
  }
]
```

## UI Components

### 1. Group Basket View
```tsx
<div className="basket">
  <h2>Family Basket</h2>
  
  {/* Group by requester */}
  <div className="requested-by-mom">
    <h3>👩 Mom's Items</h3>
    <CartLine product="Milk" qty={2} />
    <CartLine product="Bread" qty={1} />
  </div>
  
  <div className="requested-by-dad">
    <h3>👨 Dad's Items</h3>
    <CartLine product="Chips" qty={3} />
  </div>
  
  {/* Conflicts section */}
  {conflicts.length > 0 && (
    <Alert severity="warning">
      ⚠️ Son requested Chocolate but household is avoiding sweets
      <Button>Allow Anyway</Button>
      <Button>Remove</Button>
    </Alert>
  )}
  
  <div className="totals">
    Total: ₹840
    <div className="breakdown">
      Mom: ₹120 • Dad: ₹720
    </div>
  </div>
</div>
```

### 2. Pending Requests Badge
```tsx
<Badge count={pendingRequests.length}>
  🛒 Review Family Requests
</Badge>
```

## Conflict Resolution Logic

```typescript
function resolveConflict(
  product: Product,
  requestedBy: string,
  household: HouseholdProfile
): 'allow' | 'warn' | 'block' {
  
  // RULE 1: Allergies - HARD BLOCK
  for (const allergen of product.allergen_tags) {
    if (household.shared_allergies.includes(allergen)) {
      return 'block'; // Anyone's allergy blocks for all
    }
  }
  
  // RULE 2: Diet - Check requester's diet
  const member = household.members.find(m => m.user_id === requestedBy);
  if (member && !isCompatibleDiet(product, member.diet)) {
    return 'warn'; // Show warning but allow
  }
  
  // RULE 3: Budget - Check member spending limit
  if (member?.spending_limit) {
    const memberTotal = getSpendingForMember(requestedBy);
    if (memberTotal + product.price_inr > member.spending_limit) {
      return 'warn';
    }
  }
  
  return 'allow';
}
```

## Smart Features

### 1. Auto-Group Detection
```typescript
// Detect when multiple requests come within 10 mins
if (lastRequestTime && now - lastRequestTime < 10 * 60 * 1000) {
  // Suggest merging
  showNotification("3 family members added items. Merge into one order?");
}
```

### 2. Fair Split Suggestion
```typescript
// Suggest splitting cost fairly
const breakdown = {
  user_1: ₹300,  // Mom's essentials
  user_2: ₹1200, // Dad's party items
  user_3: ₹200,  // Son's snacks
};

// Option 1: Pay proportionally
// Option 2: Split equally (₹566 each)
// Option 3: One person pays all
```

### 3. Role-Based Permissions
```typescript
interface MemberRole {
  can_order: boolean;
  can_modify_others: boolean;
  needs_approval: boolean;
}

// Example: Kids need parent approval for orders >₹500
```

## Demo Script for Judges

```bash
# Scene: Family WhatsApp group

# 1. Mom adds essentials
curl -X POST /api/group/request -d '{
  "user_id": "user_1",
  "text": "doodh aur bread chahiye"
}'

# 2. Dad adds party items (5 mins later)
curl -X POST /api/group/request -d '{
  "user_id": "user_2", 
  "text": "office party ke liye chips aur cold drink"
}'

# 3. Son adds snacks
curl -X POST /api/group/request -d '{
  "user_id": "user_3",
  "text": "chocolate bhi lao"
}'

# 4. Show pending requests
GET /api/group/pending/home_001
→ Shows 3 requests from 3 members

# 5. Merge into single basket
POST /api/group/merge
→ Single order with attribution:
  - Milk, Bread [Mom]
  - Chips, Cold Drink [Dad]
  - Chocolate [Son]
  Total: ₹1,240 (saves ₹75 vs 3 separate orders!)

# 6. Show cost breakdown
Mom: ₹120 (10%) • Dad: ₹920 (74%) • Son: ₹200 (16%)
```

## Key Selling Points

1. **Saves Delivery Fees**: Merge 3 orders → 1 order = ₹50 saved
2. **No Conflicts**: Auto-detects diet/allergy violations
3. **Transparency**: Everyone knows who requested what
4. **Fair Splitting**: Optional cost breakdown by member
5. **WhatsApp Native**: No new app needed for family

## Next Steps

**Priority P0** (Core functionality):
- [ ] Add `requested_by` field to CartLine
- [ ] Show attribution in basket UI
- [ ] Basic conflict detection (allergies)

**Priority P1** (Multi-request):
- [ ] Create pending_group_requests table
- [ ] Merge endpoint
- [ ] Conflict resolution UI

**Priority P2** (Advanced):
- [ ] Cost breakdown by member
- [ ] Role-based permissions
- [ ] Auto-merge suggestions
