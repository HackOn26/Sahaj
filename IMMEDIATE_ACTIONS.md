# 🚀 IMMEDIATE ACTIONS - Sahaj Brain Implementation

## ⏰ DO THIS RIGHT NOW (Next 30 minutes)

### 1. AWS Bedrock Setup (CRITICAL - Can take 1-2 hours for approval)
```bash
# Open AWS Console
# Go to: Amazon Bedrock → Model Access
# Region: ap-south-1 (Mumbai) or us-east-1
# Request access to:
#   ✅ Anthropic Claude 3.5 Sonnet v2
#   ✅ Amazon Titan Text Embeddings V2
```

**Why critical:** Model access approval can take time. Start this immediately!

### 2. Install Dependencies
```bash
cd Sahaj
npm install @aws-sdk/client-bedrock-runtime
pip3 install requests beautifulsoup4 lxml
```

### 3. Create Environment File
```bash
# Create .env.local in Sahaj root
cat > .env.local << 'EOF'
MOCK_MODE=false
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=your_key_here
AWS_SECRET_ACCESS_KEY=your_secret_here
BEDROCK_MODEL_ID=anthropic.claude-3-5-sonnet-20241022-v2:0
EOF
```

---

## 📋 TASK DIVISION (3 Team Members, 8 Hours)

### Team Member 1: Data & Catalog
**Hours 0-4:**
- [ ] Run product scraper: `python scripts/scrape-products.py`
- [ ] Add 2000+ more products manually (focus on Indian brands)
- [ ] Build category mappings
- [ ] Create co-purchase associations

**Hours 4-8:**
- [ ] Generate embeddings for products
- [ ] Test product search
- [ ] Validate diet/allergen tags
- [ ] Prepare demo product set

### Team Member 2: LLM Integration
**Hours 0-4:**
- [ ] Set up AWS credentials
- [ ] Test Bedrock connection
- [ ] Tune mission parse prompts
- [ ] Add 50+ Hinglish test cases

**Hours 4-8:**
- [ ] Implement screenshot extraction
- [ ] Test feedback parsing
- [ ] Optimize latency (caching, streaming)
- [ ] Add confidence scoring

### Team Member 3: Testing & Integration
**Hours 0-4:**
- [ ] Create comprehensive test suite
- [ ] Test allergy filtering (ZERO tolerance)
- [ ] Validate budget constraints
- [ ] Test Hinglish coverage

**Hours 4-8:**
- [ ] End-to-end integration testing
- [ ] Prepare 10+ demo scenarios
- [ ] Record demo video clips
- [ ] Stress test with edge cases

---

## ✅ TESTING CHECKLIST (Must Pass Before Demo)

### Functional Tests
- [ ] "movie night for 6 under 800 rupees" → Valid cart under budget
- [ ] "doodh khatam ho gaya" → Milk in cart
- [ ] "kal shaam 8 logo ke liye party budget 1500" → Party cart
- [ ] Screenshot of biryani reel → Correct ingredients
- [ ] "bread stale never again" → Avoid rule created
- [ ] Peanut allergy set → ZERO peanut products shown
- [ ] Jain diet → No onion/garlic products
- [ ] Budget 500 constraint → Never exceeds

### Hinglish Coverage (Critical for Indian Judges)
- [ ] "chai ke liye samaan chahiye"
- [ ] "weekend ke liye breakfast ka saman"
- [ ] "bachhe ke liye diaper khatam"
- [ ] "diwali ki taiyari karni hai"
- [ ] "gym ke liye protein chahiye"

### Performance Tests
- [ ] Parse latency < 2s (p95)
- [ ] End-to-end < 3s (p95)
- [ ] Handles 50+ concurrent requests
- [ ] Graceful degradation on LLM timeout

### Safety Tests (ZERO TOLERANCE)
- [ ] Allergy violations: 0/100 tests
- [ ] Budget overruns: 0/100 tests
- [ ] Out-of-stock items: 0/100 tests
- [ ] Diet violations: 0/100 tests

---

## 🎯 SUCCESS CRITERIA FOR WINNING

### Must-Haves (Dealbreakers)
1. ✅ Real LLM working with Hinglish
2. ✅ 2000+ realistic Indian products
3. ✅ Screenshot to cart actually works
4. ✅ Zero allergy violations
5. ✅ Sub-3s latency
6. ✅ 15+ missions supported
7. ✅ Budget accuracy 100%

### Strong Differentiators
8. ✅ Hinglish excellence (judges will test this)
9. ✅ Comprehensive mission coverage
10. ✅ Real consumption patterns
11. ✅ Trust explanations on every line
12. ✅ Pantry diff working correctly

### Nice-to-Haves (If time permits)
13. ⏳ Embeddings-based search
14. ⏳ Co-purchase recommendations
15. ⏳ Regional variations
16. ⏳ Voice input

---

## 🔥 CRITICAL RISKS & MITIGATIONS

### Risk 1: Bedrock Access Delayed
**Mitigation:**
- Plan B: OpenAI API (gpt-4o with vision)
- Plan C: Enhanced mock with 100+ patterns
- Action: Request access NOW

### Risk 2: Scraping Takes Too Long
**Mitigation:**
- Use synthetic but realistic data
- Focus on top 50 brands in India
- Manual curation for critical categories
- 500 products minimum, 2000+ target

### Risk 3: Latency Too High
**Mitigation:**
- Cache common parses
- Stream LLM responses
- Parallel fetch (parse ∥ pantry fetch)
- Precompute embeddings

### Risk 4: Hinglish Parsing Fails
**Mitigation:**
- Extensive prompt engineering
- 50+ few-shot examples
- Fallback to keyword matching
- Manual testing by Hindi speakers

---

## 📊 DEMO PREPARATION

### 10 Demo Scenarios to Perfect
1. **Weekly digest** - Show pre-filled cart with confidence chips
2. **Movie night** - "movie night for 6 under 800" → Complete cart
3. **Biryani reel** - Screenshot → Ingredients → Cart with pantry diff
4. **Hinglish** - "kal party hai 8 logo ke liye" → Works perfectly
5. **Allergy safety** - Set peanut allergy → Filter demonstration
6. **Feedback loop** - "bread stale never again" → Avoid rule → Rebuild
7. **Budget constraint** - Hard cap respected, swap suggestions
8. **Trust explanations** - Every line has why + confidence
9. **WhatsApp sim** - "doodh khatam" → Milk appears
10. **Mission variety** - Show 5+ different occasions working

### What Judges Will Test
- Random Hinglish phrases (BE READY)
- Complex dietary constraints
- Tight budget scenarios
- Screenshot of their own recipe
- Edge cases (empty cart, impossible budget)

---

## 📝 NEXT 2 HOURS ACTION PLAN

### Hour 1 (NOW)
```bash
# Terminal 1: Start Bedrock setup
# Open AWS Console → Bedrock → Request Model Access

# Terminal 2: Install deps
cd Sahaj
npm install @aws-sdk/client-bedrock-runtime
pip3 install requests beautifulsoup4

# Terminal 3: Generate products
python scripts/scrape-products.py

# Terminal 4: Test current system
npm run dev
# Open http://localhost:3000 and test
```

### Hour 2
```bash
# Configure environment
nano .env.local
# Add AWS credentials (once Bedrock approved)

# Test Bedrock connection
node -e "console.log(process.env.MOCK_MODE)"

# Run with real LLM
npm run dev

# Test basic intent
curl -X POST http://localhost:3000/api/intent \
  -H "Content-Type: application/json" \
  -d '{"text":"movie night for 6 under 800"}'
```

---

## 🎬 WHAT SUCCESS LOOKS LIKE

**Before Demo:**
- [ ] Judge types "kal shaam party hai 8 logo ke liye budget 1500"
- [ ] System returns complete party cart in < 3s
- [ ] All items relevant, total = ₹1,480
- [ ] Every line has explanation
- [ ] Judge sets peanut allergy
- [ ] Zero peanut products in any subsequent cart
- [ ] Judge shares random recipe screenshot
- [ ] System extracts ingredients correctly
- [ ] Pantry diff shows "you have this" correctly

**Judge's Reaction:**
> "This actually understands Hindi, respects my constraints, and the explanations make sense. This is production-ready."

---

## 🚨 RED FLAGS TO AVOID

1. ❌ "Our AI is learning..." → Judges test immediately, it fails
2. ❌ Mock data that's obviously fake
3. ❌ Latency > 5 seconds
4. ❌ Budget overruns "by mistake"
5. ❌ Allergy item slips through
6. ❌ Can't handle Hinglish
7. ❌ Screenshot feature "almost works"
8. ❌ Explanations that contradict the selection

---

## ✨ GREEN FLAGS TO MAXIMIZE

1. ✅ Works flawlessly with judge's own phrases
2. ✅ Handles edge cases gracefully
3. ✅ Fast enough to feel magical
4. ✅ Explanations are trustworthy
5. ✅ Safety constraints never violated
6. ✅ Comprehensive product catalog
7. ✅ Mission variety demonstrates extensibility
8. ✅ Supply-side flywheel clearly explained

---

## 📞 CHECKPOINTS

**After 2 hours:**
- [ ] Bedrock access approved (or Plan B activated)
- [ ] 500+ products in catalog
- [ ] Basic LLM integration working
- [ ] 10 test intents passing

**After 4 hours:**
- [ ] 1000+ products
- [ ] Hinglish working well
- [ ] Screenshot extraction functional
- [ ] 25 test intents passing

**After 6 hours:**
- [ ] 2000+ products
- [ ] All safety tests passing
- [ ] Latency under 3s
- [ ] 50+ test intents passing

**After 8 hours:**
- [ ] End-to-end demo ready
- [ ] 10 scenarios perfected
- [ ] Video recording started
- [ ] Judge Q&A prep done

---

## 🏆 REMEMBER: We're competing to WIN

This isn't about participation. Every line of code should contribute to:
1. **Scalability** - Amazon cares about this
2. **User satisfaction** - Quick-commerce is about speed + trust
3. **Differentiation** - What we have that others don't

**Our secret weapons:**
- Real LLM with Hinglish (others will fake it)
- Comprehensive mission templates (extensibility)
- Zero-tolerance safety (allergy/budget)
- Supply-side flywheel (business case)
- Household state model (moat)

Let's go! 🚀
