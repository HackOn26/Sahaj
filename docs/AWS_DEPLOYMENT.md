# Sahaj AWS Deployment Plan
**Free Tier Optimized Deployment for Hackathon**

---

## Architecture Overview

```
Internet → CloudFront (CDN) → Amplify (Next.js) → Lambda (API Routes)
                                     ↓
                    RDS PostgreSQL (Free Tier) ← Intelligence Tables
                                     ↓
                    ElastiCache Redis (t4g.micro) ← Intent Cache
                                     ↓
                    Bedrock (Claude) ← Intent Parsing
```

---

## AWS Services (Free Tier Eligible)

### 1. **AWS Amplify Hosting** (Frontend + API)
- **What it does**: Hosts Next.js app with SSR
- **Free Tier**: 
  - 1000 build minutes/month
  - 15 GB data transfer/month
  - 5 GB storage
- **Why**: Zero-config Next.js deployment, auto-scaling, CI/CD from GitHub
- **Cost**: FREE for hackathon traffic

### 2. **Amazon RDS PostgreSQL** (Database)
- **What it does**: Behavioral intelligence tables + household data
- **Free Tier**:
  - db.t3.micro (750 hours/month = always free)
  - 20 GB storage
  - 20 GB backup
- **Tables to create**:
  - household_affinity
  - occasion_memory
  - substitution_signals
  - pantry_estimates
  - member_weights
  - household_profiles
  - products (catalog)
- **Why**: Persistent relational data, proper foreign keys, indexes
- **Cost**: FREE for 12 months

### 3. **Amazon ElastiCache Redis** (Cache Layer)
- **What it does**: Intent cache, intelligence cache
- **Free Tier**: 
  - t4g.micro (750 hours/month = always free for 12 months)
  - 1 node, 0.5 GB memory
- **Cache Keys**:
  - `intent:<hash>` → MissionSpec (1h TTL)
  - `intel:<household_id>` → HouseholdIntelligence (5min TTL)
- **Why**: 50ms → 5ms response time, reduces RDS load
- **Cost**: FREE for 12 months

### 4. **AWS Bedrock** (LLM - Claude)
- **What it does**: Intent parsing (text → MissionSpec)
- **Free Tier**: None, but pay-per-use is cheap
- **Pricing**: ~$0.003 per request (Claude 3 Haiku)
- **With 80% cache hit**: 1000 requests = $6/month
- **Why**: Amazon's own LLM service, no API keys needed, low latency
- **Cost**: ~$5-10/month for demo traffic

### 5. **AWS Lambda** (Serverless Functions)
- **What it does**: API routes, solver, learner job
- **Free Tier**:
  - 1M requests/month
  - 400,000 GB-seconds compute
- **Functions**:
  - POST /api/intent → parse + solve
  - POST /api/basket/* → basket operations
  - POST /api/signal/* → learning signals
- **Why**: Auto-scaling, no server management, free for low traffic
- **Cost**: FREE for hackathon

### 6. **Amazon S3** (Static Assets)
- **What it does**: Product images, logos, static files
- **Free Tier**:
  - 5 GB storage
  - 20,000 GET requests
  - 2,000 PUT requests
- **Why**: CDN-backed, fast, reliable
- **Cost**: FREE

### 7. **Amazon CloudFront** (CDN)
- **What it does**: Global edge caching for static assets
- **Free Tier**:
  - 1 TB data transfer/month
  - 10M HTTP requests
- **Why**: Fast load times globally, caches at edge
- **Cost**: FREE

---

## Database Schema Migration Plan

### Current State
- JSON files in `data/` directory
- In-memory repos for prototype

### Target State
- PostgreSQL with proper schema
- All 5 intelligence tables
- Indexed foreign keys

### Migration Steps

**Step 1: Create RDS Instance**
```bash
aws rds create-db-instance \
  --db-instance-identifier sahaj-db \
  --db-instance-class db.t3.micro \
  --engine postgres \
  --master-username sahajadmin \
  --master-user-password <generate-secure-password> \
  --allocated-storage 20 \
  --vpc-security-group-ids <vpc-sg-id> \
  --backup-retention-period 7 \
  --publicly-accessible
```

**Step 2: Run Schema Migration**
```sql
-- From: supabase/migrations/20260614_behavioral_memory.sql
-- Create all 5 intelligence tables
-- Create household_profiles, products, cart_sessions tables
-- Add indexes on foreign keys
```

**Step 3: Seed Product Catalog**
```bash
# Upload products from data/catalog.ts to products table
node scripts/seed-catalog.js
```

**Step 4: Create Demo Household**
```bash
# Create test household with constitution
node scripts/seed-household.js
```

---

## Redis Cache Setup

**Step 1: Create ElastiCache Cluster**
```bash
aws elasticache create-cache-cluster \
  --cache-cluster-id sahaj-cache \
  --cache-node-type cache.t4g.micro \
  --engine redis \
  --num-cache-nodes 1 \
  --cache-subnet-group-name <subnet-group>
```

**Step 2: Update Environment Variables**
```env
REDIS_URL=redis://<elasticache-endpoint>:6379
DATABASE_URL=postgresql://sahajadmin:<password>@<rds-endpoint>:5432/sahaj
```

**Step 3: Test Cache**
```typescript
// In intelligence-loader.ts
// Load from Redis first, fallback to DB
const cached = await redis.get(`intel:${householdId}`);
if (cached) return JSON.parse(cached);
```

---

## Deployment Steps

### Phase 1: Setup AWS Services (30 minutes)

1. **Create RDS PostgreSQL**
   - Instance: db.t3.micro
   - Storage: 20GB
   - Backup: 7 days
   - Multi-AZ: No (save costs)

2. **Create ElastiCache Redis**
   - Node: cache.t4g.micro
   - Nodes: 1
   - Replication: No (save costs)

3. **Setup VPC Security Groups**
   - Allow Amplify → RDS (5432)
   - Allow Amplify → Redis (6379)
   - Deny public internet access

4. **Enable Bedrock Access**
   - Request Claude 3 Haiku model access
   - Add IAM role for Amplify

### Phase 2: Database Migration (20 minutes)

1. **Connect to RDS**
   ```bash
   psql -h <rds-endpoint> -U sahajadmin -d sahaj
   ```

2. **Run Schema Migration**
   ```bash
   cat supabase/migrations/20260614_behavioral_memory.sql | psql -h <rds-endpoint> -U sahajadmin -d sahaj
   ```

3. **Seed Product Catalog**
   ```bash
   npm run seed:products
   ```

4. **Create Demo Household**
   ```bash
   npm run seed:household
   ```

### Phase 3: Code Changes (45 minutes)

1. **Replace JSON Repos with PostgreSQL Repos**
   ```typescript
   // Create src/infra/postgres/repos.ts
   // Implement HouseholdRepo, CatalogRepo, etc. using pg client
   ```

2. **Add Redis Cache Layer**
   ```typescript
   // Create src/infra/redis-cache.ts
   // Wrap intelligence loader with Redis
   ```

3. **Update Environment Config**
   ```typescript
   // src/infra/config.ts
   export const DATABASE_URL = process.env.DATABASE_URL!;
   export const REDIS_URL = process.env.REDIS_URL!;
   ```

4. **Update Bootstrap**
   ```typescript
   // src/infra/bootstrap.ts
   // Initialize Postgres connection pool
   // Initialize Redis client
   ```

### Phase 4: Deploy to Amplify (15 minutes)

1. **Connect GitHub Repo**
   - Go to AWS Amplify Console
   - Connect HackOn26/Sahaj repository
   - Branch: main

2. **Configure Build Settings**
   ```yaml
   version: 1
   frontend:
     phases:
       preBuild:
         commands:
           - npm ci
       build:
         commands:
           - npm run build
     artifacts:
       baseDirectory: .next
       files:
         - '**/*'
     cache:
       paths:
         - node_modules/**/*
   ```

3. **Add Environment Variables**
   ```
   DATABASE_URL=postgresql://...
   REDIS_URL=redis://...
   GROQ_API_KEY=gsk_...
   LLM_PROVIDER=groq
   MOCK_MODE=false
   ```

4. **Deploy**
   - Push to main branch
   - Amplify auto-deploys
   - Takes ~5 minutes

### Phase 5: Test & Verify (10 minutes)

1. **Test Intent Flow**
   ```bash
   curl -X POST https://<app-id>.amplifyapp.com/api/intent \
     -H "Content-Type: application/json" \
     -d '{"text":"movie night for 5", "source":"in_app_text"}'
   ```

2. **Check Cache Hit Rate**
   ```bash
   redis-cli -h <elasticache-endpoint> INFO stats
   ```

3. **Verify Database**
   ```sql
   SELECT COUNT(*) FROM household_affinity;
   SELECT COUNT(*) FROM products;
   ```

---

## Cost Breakdown (Monthly)

| Service | Free Tier | Expected Usage | Cost |
|---------|-----------|----------------|------|
| Amplify Hosting | 1000 build min | 5 builds | $0 |
| RDS PostgreSQL | 750 hours | 730 hours | $0 |
| ElastiCache Redis | 750 hours | 730 hours | $0 |
| Lambda | 1M requests | 10K requests | $0 |
| S3 | 5GB + 20K GET | 1GB + 5K GET | $0 |
| CloudFront | 1TB + 10M req | 10GB + 100K | $0 |
| Bedrock (Claude) | None | 200 requests | $0.60 |
| **TOTAL** | | | **~$1/month** |

---

## Fallback Plan (If Budget Runs Out)

**Option 1: Switch to Groq (Current Setup)**
- Keep Groq API (FREE with API key)
- Cost: $0/month
- Trade-off: External API dependency

**Option 2: Use Vercel + Supabase**
- Vercel: FREE hobby tier
- Supabase: FREE tier (500MB DB)
- Cost: $0/month
- Trade-off: Not AWS

**Option 3: Use AWS Free Tier Only**
- Remove Redis (use in-memory cache)
- Use RDS PostgreSQL only
- Use Lambda@Edge for CDN
- Cost: $0/month
- Trade-off: Slower, no cache

---

## Timeline

**Total Time: ~2 hours**

- Setup AWS services: 30 min
- Database migration: 20 min
- Code changes: 45 min
- Deploy to Amplify: 15 min
- Test & verify: 10 min

---

## Post-Deployment Checklist

- [ ] RDS instance running and accessible
- [ ] Redis cache connected
- [ ] Schema migrated (all tables exist)
- [ ] Product catalog seeded (5000 products)
- [ ] Demo household created
- [ ] Amplify app deployed
- [ ] Environment variables set
- [ ] Intent API returns 200
- [ ] Cache hit rate > 70%
- [ ] Response time < 500ms
- [ ] No 500 errors in logs

---

## Demo URLs (After Deployment)

- **Production**: `https://<app-id>.amplifyapp.com`
- **API Health**: `https://<app-id>.amplifyapp.com/api/household`
- **Intent Test**: `POST https://<app-id>.amplifyapp.com/api/intent`

---

## Judge Demo Script

1. Open app URL
2. Type: "movie night for 5 people under 800"
3. Show cart with behavioral why-strings
4. Click "See your profile" → MindShowcase
5. Show 8-axis radar chart
6. Show live signal counter
7. Remove item → signal recorded
8. Regenerate cart → different products
9. Show ops forecast → forward demand signals

**Key Points:**
- ✅ Hosted on AWS (free tier)
- ✅ PostgreSQL for intelligence tables
- ✅ Redis for caching (80% hit rate)
- ✅ Bedrock for LLM (Amazon's own)
- ✅ Real behavioral learning
- ✅ Sub-500ms response time
- ✅ Production-ready architecture
