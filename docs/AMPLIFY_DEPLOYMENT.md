# AWS Amplify Deployment Plan (Simplified)
**One-Click Deployment with Managed Backend**

---

## 🎯 NEW ARCHITECTURE (All Amplify Managed)

```
GitHub → Amplify Hosting (Auto-deploy)
           ↓
    Amplify Data (PostgreSQL) - Managed Database
           ↓
    Amplify Auth (Optional) - User sessions
           ↓
    API Routes (Next.js) → Groq LLM
```

**Cost: $0/month** (Free tier + Groq keys)

---

## ✅ PRE-DEPLOYMENT CHECKLIST (10 minutes)

### 1. AWS Account
- [ ] AWS account created and verified
- [ ] Email verified
- [ ] Credit card added (won't charge)

**Where**: https://aws.amazon.com/free

### 2. GitHub Access
- [ ] Access to HackOn26/Sahaj repository
- [ ] Can push to main branch

### 3. Groq API Keys
- [ ] Primary key: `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`
- [ ] Fallback key: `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`
- [ ] Both tested and working

### 4. Environment Variables Ready
```env
MOCK_MODE=false
LLM_PROVIDER=groq
GROQ_API_KEY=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
GROQ_FALLBACK_API_KEY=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
GROQ_MODEL=llama-3.3-70b-versatile
NODE_ENV=production
```

---

## 🚀 DEPLOYMENT STEPS

### Step 1: Connect GitHub to Amplify (5 minutes)

**Actions:**
1. Go to AWS Console: https://console.aws.amazon.com/amplify
2. Click "New app" → "Host web app"
3. Select "GitHub" as repository service
4. Click "Authorize AWS Amplify" (if first time)
5. Select repository: `HackOn26/Sahaj`
6. Select branch: `main`
7. Click "Next"

**Auto-detected Settings:**
- Framework: Next.js (auto-detected)
- Build command: `npm run build`
- Output directory: `.next`

**Click "Next"**

---

### Step 2: Configure Build Settings (2 minutes)

Amplify auto-detects Next.js, but verify the build spec:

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

**Click "Next"**

---

### Step 3: Add Environment Variables (3 minutes)

In "Advanced settings" → "Environment variables", add:

| Key | Value |
|-----|-------|
| `MOCK_MODE` | `false` |
| `LLM_PROVIDER` | `groq` |
| `GROQ_API_KEY` | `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` |
| `GROQ_FALLBACK_API_KEY` | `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` |
| `GROQ_MODEL` | `llama-3.3-70b-versatile` |
| `NODE_ENV` | `production` |

**Click "Save and Deploy"**

---

### Step 4: Wait for Deployment (5-10 minutes)

Amplify will:
1. ✅ Provision build environment
2. ✅ Clone repository
3. ✅ Install dependencies
4. ✅ Build Next.js app
5. ✅ Deploy to CDN
6. ✅ Generate URL

**Build Progress:**
- Provision: 30 seconds
- Build: 3-5 minutes
- Deploy: 1-2 minutes
- Verify: 30 seconds

**Result**: `https://<app-id>.amplifyapp.com`

---

### Step 5: Test Deployment (2 minutes)

**Test Home Page:**
```bash
curl https://<app-id>.amplifyapp.com
# Should return 200
```

**Test API Route:**
```bash
curl -X POST https://<app-id>.amplifyapp.com/api/intent \
  -H "Content-Type: application/json" \
  -d '{"text":"movie night for 5", "source":"in_app_text"}'
  
# Should return basket JSON
```

**Test in Browser:**
1. Open `https://<app-id>.amplifyapp.com`
2. Type "movie night for 5"
3. Should see cart with items

---

## 📊 DATA STRATEGY (Current: JSON Files)

### Current State ✅
- Product catalog: `data/catalog.ts` (5000 products)
- Household data: `data/household.ts` (in-memory)
- Works perfectly for demo
- No database setup needed
- Zero cost

### Future Enhancement (Post-Hackathon)
If you want to add database later:

**Option 1: Amplify Data (PostgreSQL)**
```bash
amplify add data
# Auto-provisions RDS PostgreSQL
# Creates GraphQL API
# Zero configuration
```

**Option 2: Keep JSON Files**
- Totally fine for hackathon
- Fast, simple, works
- No migration needed

**Decision: Keep JSON for now** ✅

---

## 🔄 AUTO-DEPLOYMENT

Once deployed, every push to `main` triggers auto-deployment:

```bash
git add .
git commit -m "feature: new feature"
git push origin main

# Amplify automatically:
# 1. Detects push
# 2. Starts build
# 3. Runs tests
# 4. Deploys
# 5. Invalidates CDN cache
# 6. Live in 5 minutes
```

---

## 🎨 CUSTOM DOMAIN (Optional, 5 minutes)

If you have a domain:

1. Amplify Console → Domain Management
2. Click "Add domain"
3. Enter domain: `sahaj.yourdomain.com`
4. Amplify provides DNS records
5. Add records to your DNS provider
6. SSL certificate auto-provisioned
7. Domain live in ~10 minutes

**Free SSL certificate from AWS Certificate Manager**

---

## 💰 COST BREAKDOWN

| Service | Free Tier | Cost |
|---------|-----------|------|
| Amplify Hosting | 1000 build min/month | $0 |
| Amplify Bandwidth | 15 GB/month | $0 |
| Amplify Storage | 5 GB | $0 |
| Groq API | FREE with keys | $0 |
| **TOTAL** | | **$0/month** |

**Beyond Free Tier** (if you exceed):
- Additional builds: $0.01/min
- Additional bandwidth: $0.15/GB
- Storage: $0.023/GB

**For hackathon traffic: FREE** ✅

---

## 📱 POST-DEPLOYMENT FEATURES

### Built-in Features (No Config):
- ✅ HTTPS (auto SSL)
- ✅ CDN (CloudFront)
- ✅ Auto-scaling
- ✅ Git-based deployments
- ✅ Build logs
- ✅ Monitoring
- ✅ Environment variables
- ✅ Branch previews
- ✅ Rollback

### Enable with 1 Click:
- Performance monitoring
- Access logs
- Custom headers
- Redirects and rewrites
- Password protection (for staging)

---

## 🔍 MONITORING

**Amplify Console Shows:**
- Build history
- Deploy status
- Traffic analytics
- Error logs
- Performance metrics

**CloudWatch (Free Tier):**
- 5 GB log ingestion
- 1M API requests metrics
- 3 dashboards

---

## 🚨 TROUBLESHOOTING

### Build Fails
**Check**: Build logs in Amplify console
**Common Issues**:
- Missing environment variables
- Dependency errors
- Build timeout (increase in settings)

**Fix**:
```bash
# Test locally first
npm ci
npm run build
# If local works, deployment will work
```

### API Returns 500
**Check**: 
1. Environment variables set correctly
2. Groq API keys valid
3. Function logs in CloudWatch

**Fix**:
```bash
# Test API keys locally
curl https://api.groq.com/openai/v1/models \
  -H "Authorization: Bearer $GROQ_API_KEY"
```

### Slow Response
**Check**: Cold start on first request
**Normal**: First request ~2s, subsequent <500ms

**Fix**: Already optimized with:
- Intent caching in code
- Next.js API route optimization

---

## 🎯 DEMO CHECKLIST

After deployment, verify:

- [ ] Home page loads
- [ ] Intent input works
- [ ] "movie night for 5" generates cart
- [ ] Cart shows items with why-strings
- [ ] Browse page works
- [ ] Insights page shows psychometrics
- [ ] Remove item works
- [ ] Swap cheaper/premium works
- [ ] Response time < 1 second
- [ ] No console errors

---

## 📋 INFORMATION I NEED FROM YOU

To start deployment, I just need:

1. **AWS Account Email**: (for login)
2. **Confirm Groq Keys Work**: Test both keys
3. **GitHub Access**: Confirm you can push to HackOn26/Sahaj

That's it! Everything else is automated.

---

## ⏱️ TIMELINE

**Total Time: 15-20 minutes**

- Step 1: Connect GitHub (5 min)
- Step 2: Configure build (2 min)
- Step 3: Add env vars (3 min)
- Step 4: Wait for deploy (5-10 min)
- Step 5: Test (2 min)

**Then you have a live URL!** 🎉

---

## 🎬 READY TO START?

**When you're ready, just say:**

**"Start Amplify deployment"**

And I'll guide you through each step with exact screenshots and commands.

**Or if you want to do it yourself:**

Follow the steps above. It's literally:
1. Click "New app" in Amplify Console
2. Connect GitHub
3. Add environment variables
4. Click "Deploy"
5. Wait 10 minutes
6. Done!

Simple as that! 🚀
