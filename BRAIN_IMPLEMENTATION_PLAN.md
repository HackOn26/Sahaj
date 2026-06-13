# Sahaj Brain Implementation Plan

## Current State Analysis

### What's Missing (The "Brain")
1. **Real LLM Integration** - Currently using mock client with hardcoded responses
2. **Real Product Catalog** - Only 362 seeded products, need comprehensive Indian quick-commerce catalog
3. **Mission Graph Data** - Only 6 occasions, need extensive mission-to-product mappings
4. **Embeddings & Search** - No semantic search for products/missions
5. **Real-world Consumption Patterns** - Mock cohort defaults
6. **Co-purchase & Affinity Data** - Missing association mining
7. **Bedrock Configuration** - No AWS Bedrock setup for LLM inference

---

## Phase 1: Data Collection & Catalog Building (Priority 1)

### 1.1 Product Catalog Scraping
**Target Sources:**
- BigBasket (grocery, FMCG)
- Blinkit/Zepto category pages (quick-commerce specific)
- Amazon Pantry India
- DMart Ready

**Data to Collect per Product:**
```json
{
  "product_id": "sku_xxx",
  "name": "Amul Taaza Toned Milk",
  "brand": "Amul",
  "category": "dairy/milk",
  "subcategory": "toned_milk",
  "price_inr": 28,
  "unit_size": "500ml",
  "mrp": 30,
  "diet_tags": ["vegetarian"],
  "allergen_tags": [],
  "description": "...",
  "keywords": ["milk", "doodh", "dairy"],
  "typical_shelf_life_days": 5,
  "need_slots": ["breakfast_essentials.dairy", "tea_coffee.milk"],
  "rating": 4.5,
  "review_count": 1234
}
```

**Target: 5,000+ products across:**
- Dairy & beverages (500)
- Fruits & vegetables (300)
- Staples (atta, rice, dal, oil) (400)
- Snacks & packaged foods (800)
- Personal care (600)
- Household essentials (400)
- Baby care (200)
- Health & wellness (200)
- Breakfast & cereals (300)
- Frozen & instant (300)
- Condiments & spices (500)
- Bakery & bread (200)
- Meat & seafood (300)

### 1.2 Mission Graph Expansion
**Occasions to Add (25+ total):**

**Daily/Weekly:**
- breakfast_essentials, lunch_prep, dinner_staples, tea_time, midnight_snacks
- weekly_restock, weekend_cooking, meal_prep_sunday

**Social/Entertainment:**
- movie_night, house_party, birthday_celebration, dinner_party, game_night
- friends_visiting, potluck_contribution

**Festival/Cultural:**
- diwali_prep, holi_colors, raksha_bandhan, eid_special, christmas_baking
- navratri_fasting, janmashtami, ganesh_chaturthi

**Functional:**
- exam_prep, office_wfh, gym_nutrition, diet_plan, baby_care
- guest_arrival, travel_prep, monsoon_essentials, summer_cooling
- sick_care, fever_essentials, cold_flu

**Structure per Mission:**
```json
{
  "occasion": "movie_night",
  "aliases": ["movie", "film dekhne", "netflix night"],
  "need_slots": [
    {"slot": "snack_main", "required": true, "categories": ["snacks/chips", "snacks/popcorn"]},
    {"slot": "snack_sweet", "required": false, "categories": ["snacks/chocolate", "desserts"]},
    {"slot": "beverage", "required": true, "categories": ["beverages/cold_drinks"]},
    {"slot": "disposables", "required": false, "categories": ["household/tissues"]}
  ],
  "typical_servings": [2, 4, 6, 8],
  "typical_budget_range": [400, 1200],
  "keywords": ["movie", "film", "watch", "netflix", "entertainment"]
}
```

### 1.3 Consumption Pattern Data
**Scrape/Research:**
- FMCG consumption reports for India
- Category-wise purchase frequencies
- Household size-based consumption rates
- Regional variations (North/South/East/West India)

**Cohort Defaults to Build:**
```json
{
  "milk_1l": {"rate_per_day": 0.5, "trigger_threshold": 0.4},
  "atta_5kg": {"rate_per_day": 0.15, "trigger_threshold": 0.6},
  "rice_10kg": {"rate_per_day": 0.08, "trigger_threshold": 0.7},
  // ... 100+ categories
}
```

---

## Phase 2: Real LLM Integration (Priority 1)

### 2.1 AWS Bedrock Setup
**Steps:**
1. Enable Bedrock access in AWS account (us-east-1 or ap-south-1)
2. Request model access for:
   - **Claude 3.5 Sonnet** (text parsing - mission/feedback)
   - **Claude 3.5 Sonnet with vision** (screenshot ingredient extraction)
3. Create IAM role with Bedrock permissions
4. Set environment variables

### 2.2 Implement BedrockLlmClient
**File: `src/infra/llm/bedrock.ts`**

Key capabilities:
- Parse Hinglish + English intents → MissionSpec
- Extract ingredients from recipe screenshots/reels
- Parse natural language feedback → structured rules
- Handle confidence scoring
- Retry logic for failures

**Prompt Engineering Needed:**
```
Mission Parse Prompt:
- Few-shot examples (Hinglish + English)
- Strict JSON schema output
- Budget extraction (₹, rupees, under, etc.)
- Occasion mapping with fuzzy matching
- Dietary constraint detection
- Servings/headcount extraction

Ingredient Extract Prompt:
- Multimodal vision prompt
- Recipe card/reel/screenshot handling
- Ingredient normalization
- Quantity parsing
- Hinglish ingredient names

Feedback Parse Prompt:
- Complaint → avoid/warn classification
- Severity detection
- Product/category identification
- Reason extraction
```

### 2.3 Environment Configuration
```bash
# .env.local
MOCK_MODE=false
AWS_REGION=ap-south-1
BEDROCK_MODEL_ID=anthropic.claude-3-5-sonnet-20241022-v2:0
BEDROCK_VISION_MODEL_ID=anthropic.claude-3-5-sonnet-20241022-v2:0
AWS_ACCESS_KEY_ID=xxx
AWS_SECRET_ACCESS_KEY=xxx
```

---

## Phase 3: Semantic Search & Embeddings (Priority 2)

### 3.1 Product Embeddings
**Approach:**
- Use Amazon Titan Embeddings (Bedrock) or OpenAI embeddings
- Embed: product name + description + keywords + category
- Store in vector DB or DynamoDB with vector search

### 3.2 Mission → Product Retrieval
**Current:** Hardcoded mission graph edges
**Target:** Hybrid search
1. **Exact match:** Mission graph adjacency (curated)
2. **Semantic:** Embed user intent, k-NN search products (k=50-100)
3. **Filters:** Hard constraints (diet, allergen, stock, household rules)
4. **Rerank:** Affinity score × freshness × complaint rate

### 3.3 Occasion Discovery
- Embed mission descriptions
- When user intent doesn't match known occasions → k-NN to find closest
- Handle novel phrasings ("bachelor party supplies" → party)

---

## Phase 4: Co-purchase & Affinity Mining (Priority 3)

### 4.1 Data Sources
- Scrape "Frequently bought together" from e-commerce sites
- Build co-occurrence matrix from sample order histories
- Category-level associations (milk → bread → eggs)

### 4.2 Affinity Scoring
```python
# Per household
affinity(sku) = purchase_count × recency_weight × completion_rate
# Fallback: category-level co-purchase
```

---

## Phase 5: Enhanced State Engine (Priority 2)

### 5.1 Better Consumption Models
- Use actual Indian consumption data by category
- Regional adjustments (chapati heavy North vs rice heavy South)
- Household size scaling factors
- Seasonal adjustments (milk in summer vs winter)

### 5.2 Confidence Modeling
- Uncertainty grows with time since last purchase
- New SKUs start with low confidence
- Skip signal lowers confidence more aggressively
- Accept signal boosts confidence

---

## Implementation Roadmap (48-72 hours)

### Hour 0-8: Data Collection Sprint
**Team Member 1:** Product scraping scripts
- [ ] BigBasket scraper (Python/Playwright)
- [ ] Blinkit API reverse engineering
- [ ] Data normalization pipeline
- [ ] Target: 2000+ products

**Team Member 2:** Mission graph expansion
- [ ] Research Indian shopping occasions
- [ ] Build 25 mission templates
- [ ] Map 100+ need-slots
- [ ] Keyword/alias lists for Hinglish

**Team Member 3:** Consumption data research
- [ ] FMCG reports scraping
- [ ] Build cohort defaults (50+ categories)
- [ ] Regional variation data

### Hour 8-16: Bedrock Integration
**Team Member 1:**
- [ ] AWS Bedrock setup & model access
- [ ] Implement BedrockLlmClient
- [ ] Mission parse with 20+ test cases
- [ ] Hinglish support validation

**Team Member 2:**
- [ ] Screenshot/vision extraction
- [ ] Feedback parsing
- [ ] Confidence scoring
- [ ] Error handling & retries

**Team Member 3:**
- [ ] Prompt engineering & tuning
- [ ] Few-shot example curation
- [ ] JSON schema validation
- [ ] Latency optimization

### Hour 16-24: Catalog Integration
**All Team:**
- [ ] Import 2000+ products to seed
- [ ] Update mission graph with new SKUs
- [ ] Test end-to-end flows
- [ ] Build category hierarchies

### Hour 24-32: Embeddings & Search
**Team Member 1:**
- [ ] Product embedding generation
- [ ] Vector storage setup
- [ ] k-NN retrieval implementation

**Team Member 2:**
- [ ] Hybrid search orchestration
- [ ] Reranking logic
- [ ] Affinity integration

**Team Member 3:**
- [ ] Co-purchase data scraping
- [ ] Association mining
- [ ] Affinity scoring

### Hour 32-40: Testing & Refinement
- [ ] 50+ real-world intent tests
- [ ] Hinglish coverage validation
- [ ] Budget constraint accuracy
- [ ] Allergy/diet filtering verification
- [ ] Latency benchmarking (p95 < 2.5s)

### Hour 40-48: Demo Preparation
- [ ] Deploy with real LLM
- [ ] Prepare 10+ diverse demo scenarios
- [ ] Record video with actual AI responses
- [ ] Stress test with judge Q&A scenarios

---

## Data Scraping Scripts Needed

### 1. BigBasket Scraper
```python
# scripts/scrape_bigbasket.py
# Target: 5000+ products across all categories
# Rate limiting: respect robots.txt
# Output: products.json
```

### 2. Mission Templates Generator
```typescript
// scripts/generate_missions.ts
// Input: Manual curation + research
// Output: data/missions.json with 25+ occasions
```

### 3. Cohort Defaults Builder
```typescript
// scripts/build_cohorts.ts
// Input: FMCG consumption data
// Output: data/cohort-defaults-v2.json
```

### 4. Embeddings Generator
```typescript
// scripts/generate_embeddings.ts
// Use Bedrock Titan or OpenAI
// Output: data/embeddings.json
```

---

## Success Metrics for "Brain"

### Functional Tests
- [ ] Parses 95%+ of Hinglish intents correctly
- [ ] Extracts ingredients from recipe screenshots
- [ ] Respects all hard constraints (allergen, diet, budget)
- [ ] Never suggests out-of-stock items
- [ ] 90%+ mission completeness on standard occasions

### Performance
- [ ] p95 latency < 2.5s for intent → cart
- [ ] p50 latency < 1.5s
- [ ] Parse success rate > 90%

### Quality
- [ ] Zero allergy constraint violations
- [ ] Zero budget overruns (post budget-repair)
- [ ] 80%+ draft acceptance in demo scenarios
- [ ] Explanations are accurate and traceable

---

## Critical Path (Must-Haves for Winning)

1. **Real LLM with Hinglish** - Absolutely critical, judges will test with their own phrases
2. **5000+ Real Products** - Credibility requires comprehensive catalog
3. **25+ Missions** - Demonstrates breadth and extensibility
4. **Screenshot to Cart** - Hero feature, must work flawlessly
5. **Budget Accuracy** - Zero tolerance for overruns
6. **Allergy Safety** - Zero violations, test extensively
7. **Latency < 2.5s** - User satisfaction requirement
8. **Hinglish Excellence** - Indian judges will test in Hinglish/Hindi

---

## Risk Mitigation

### Bedrock Access Delay
- **Plan B:** Use OpenAI API (gpt-4o with vision)
- **Plan C:** Keep enhanced mock with 50+ patterns

### Scraping Legal Issues
- Use public APIs where available
- Respect robots.txt
- Fall back to manual curation if needed
- Cite data sources properly

### Time Constraints
- Prioritize: LLM > 2K products > 15 missions minimum
- Parallel work: 3 team members on different components
- Pre-build scraping scripts before hackathon starts
- Use synthetic data if real data collection blocks

---

## Immediate Next Steps (Next 2 Hours)

1. **AWS Bedrock Setup** - Request model access NOW (can take hours)
2. **Scraping Scripts** - Start BigBasket scraper
3. **Mission Research** - List 25 occasions with need-slots
4. **Bedrock Client Stub** - Create basic implementation
5. **Test Infrastructure** - Prepare 50+ test intents

---

## Demo Script Enhancement (With Real Brain)

**Judge Tests We Must Pass:**
1. "Kal shaam ko 8 logo ke liye party hai, budget 1500 rupees" → Complete party cart
2. Share actual biryani reel → Correct ingredients, pantry diff
3. "Mere bache ko peanut allergy hai" → Set constraint, verify filtering
4. "Is bread ko dobara mat dikhana" → Creates avoid rule, rebuilds
5. Complex: "Weekend breakfast ke liye saman chahiye, 4 logo ke liye, jain khana" → Jain diet compliance

This is what separates winning from participating.
