# Pre-Deployment Setup Checklist
**Things to setup BEFORE starting deployment**

---

## ✅ CHECKLIST

### 1. AWS Account Setup
- [ ] AWS Account created and verified
- [ ] Credit card added (won't be charged in free tier)
- [ ] Email verified
- [ ] Login credentials saved

**Where**: https://aws.amazon.com/free
**Time**: 10 minutes

---

### 2. AWS IAM User with Permissions
- [ ] Created IAM user (not root account)
- [ ] Enabled programmatic access (Access Key ID + Secret)
- [ ] Attached policies:
  - `AWSAmplifyFullAccess`
  - `AmazonRDSFullAccess`
  - `AmazonElastiCacheFullAccess`
  - `AmazonS3FullAccess`
  - `AWSLambdaFullAccess`
  - `CloudFrontFullAccess`
- [ ] Downloaded credentials CSV

**Where**: AWS Console → IAM → Users → Create User
**Time**: 5 minutes

---

### 3. AWS CLI Installed and Configured
- [ ] AWS CLI installed on your machine
- [ ] Configured with: `aws configure`
- [ ] Entered Access Key ID
- [ ] Entered Secret Access Key
- [ ] Set default region: `ap-south-1` (Mumbai)
- [ ] Set output format: `json`

**Install**:
```bash
# macOS
brew install awscli

# Verify
aws --version
```

**Configure**:
```bash
aws configure
# Enter Access Key ID: <from step 2>
# Enter Secret Access Key: <from step 2>
# Default region: ap-south-1
# Output format: json
```

**Test**:
```bash
aws sts get-caller-identity
# Should show your AWS account ID
```

**Time**: 5 minutes

---

### 4. Groq API Keys (Primary + Fallback)
- [ ] Primary Groq API key ready
- [ ] Fallback Groq API key ready (get second one)
- [ ] Both keys tested and working

**Current Primary Key**: 
```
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
```

**Current Fallback Key**:
```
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
```

**Get Additional Key** (if needed):
1. Go to: https://console.groq.com
2. Login with your account
3. Click "API Keys"
4. Click "Create API Key"
5. Copy and save the key

**Test Keys**:
```bash
curl https://api.groq.com/openai/v1/models \
  -H "Authorization: Bearer gsk_YOUR_KEY_HERE"
# Should return list of models
```

**Time**: 5 minutes

---

### 5. GitHub Repository Access
- [ ] GitHub account with access to HackOn26/Sahaj
- [ ] Personal Access Token (PAT) created
- [ ] PAT has `repo` permissions

**Create PAT**:
1. GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic)
2. Click "Generate new token (classic)"
3. Name: "Sahaj AWS Amplify"
4. Select scopes: `repo` (all repo permissions)
5. Click "Generate token"
6. Copy and save token (can't see it again!)

**Time**: 3 minutes

---

### 6. Database Password Ready
- [ ] Strong password generated for RDS PostgreSQL
- [ ] Password saved securely

**Generate Strong Password**:
```bash
# Use this command to generate secure password
openssl rand -base64 24
```

**Requirements**:
- At least 8 characters
- Contains uppercase, lowercase, numbers
- No special chars like `@` or `/` (causes URL issues)

**Example**: `Sahaj2024Database!`

**Save it**: You'll need this for DATABASE_URL

**Time**: 2 minutes

---

### 7. VPC and Security Group Info
- [ ] Default VPC ID noted
- [ ] Default subnet IDs noted
- [ ] Default security group ID noted

**Get VPC Info**:
```bash
# Get default VPC ID
aws ec2 describe-vpcs --filters Name=isDefault,Values=true --query 'Vpcs[0].VpcId' --output text

# Get subnet IDs
aws ec2 describe-subnets --filters Name=vpc-id,Values=<YOUR_VPC_ID> --query 'Subnets[*].SubnetId' --output text

# Get default security group
aws ec2 describe-security-groups --filters Name=vpc-id,Values=<YOUR_VPC_ID> Name=group-name,Values=default --query 'SecurityGroups[0].GroupId' --output text
```

**Save These**:
- VPC ID: `vpc-xxxxxxxxx`
- Subnet IDs: `subnet-aaaa, subnet-bbbb, subnet-cccc`
- Security Group ID: `sg-xxxxxxxxx`

**Time**: 5 minutes

---

### 8. Node.js and Dependencies Check
- [ ] Node.js v18+ installed
- [ ] npm packages installed
- [ ] Local dev server runs successfully

**Check**:
```bash
cd Sahaj
node --version  # Should be v18 or higher
npm install
npm run dev     # Should start on localhost:3000
```

**Time**: 2 minutes

---

### 9. Environment Variables Prepared
- [ ] All environment variables listed
- [ ] Values ready to copy-paste

**Prepare this file** (`deployment.env`):
```env
# Database
DATABASE_URL=postgresql://sahajadmin:YOUR_DB_PASSWORD@<RDS_ENDPOINT>:5432/sahaj

# Redis Cache
REDIS_URL=redis://<ELASTICACHE_ENDPOINT>:6379

# LLM Configuration
MOCK_MODE=false
LLM_PROVIDER=groq
GROQ_API_KEY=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
GROQ_FALLBACK_API_KEY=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
GROQ_MODEL=llama-3.3-70b-versatile

# Application
NODE_ENV=production
NEXT_PUBLIC_API_URL=https://<AMPLIFY_APP_ID>.amplifyapp.com
```

**Note**: RDS_ENDPOINT and ELASTICACHE_ENDPOINT will be filled after AWS setup

**Time**: 3 minutes

---

### 10. Costs Understanding
- [ ] Understand free tier limits
- [ ] Know when charges apply
- [ ] Billing alerts configured

**Free Tier Limits**:
- RDS: 750 hours/month db.t3.micro = FREE for 12 months
- ElastiCache: 750 hours/month t4g.micro = FREE for 12 months
- Amplify: 1000 build minutes + 15GB transfer = FREE always
- Lambda: 1M requests + 400K GB-seconds = FREE always
- S3: 5GB storage + 20K GET = FREE for 12 months

**Set Billing Alert**:
1. AWS Console → Billing Dashboard → Budgets
2. Create Budget
3. Type: Zero spend budget
4. Enter email for alerts

**Time**: 5 minutes

---

## 📝 INFORMATION TO PROVIDE ME

Once you've completed the checklist above, provide me with:

### Required Information:
```
1. AWS Access Key ID: AKIA...
2. AWS Secret Access Key: wJal...
3. AWS Region: ap-south-1
4. VPC ID: vpc-...
5. Subnet IDs: subnet-aaa, subnet-bbb
6. Security Group ID: sg-...
7. Database Password: (your generated password)
8. GitHub Personal Access Token: ghp_...
9. Groq Primary API Key: gsk_... (confirm current one works)
10. Groq Fallback API Key: gsk_... (confirm current one works)
```

### Confirmation Checklist:
- [ ] AWS CLI configured and tested (`aws sts get-caller-identity` works)
- [ ] Both Groq API keys tested and working
- [ ] GitHub PAT created with `repo` permissions
- [ ] Strong database password generated
- [ ] VPC and security group IDs retrieved
- [ ] Billing alert configured
- [ ] Ready to start deployment

---

## ⏱️ TOTAL SETUP TIME: ~45 minutes

Once you provide the above information, I will:
1. Create RDS PostgreSQL instance
2. Create ElastiCache Redis cluster
3. Run database migrations
4. Seed product catalog
5. Setup Amplify with GitHub
6. Configure environment variables
7. Deploy and test

**Deployment time after setup: ~1.5 hours**

---

## 🚨 IMPORTANT NOTES

### AWS Account Verification
- Some services require credit card verification
- Account may need 24h for full activation
- If services fail, check account status

### Free Tier Limits
- Don't create multiple instances (costs add up)
- Stop instances when not in use
- Monitor billing dashboard daily

### Security
- Never commit AWS keys to GitHub
- Never share credentials in chat/email
- Use environment variables only

### Testing Before Deploy
```bash
# Test Groq API
curl https://api.groq.com/openai/v1/models \
  -H "Authorization: Bearer $GROQ_API_KEY"

# Test AWS CLI
aws sts get-caller-identity

# Test local app
cd Sahaj && npm run dev
```

---

## 📞 READY TO START?

When you have completed all items in the checklist above, reply with:

**"Ready for deployment"** 

And provide the 10 required pieces of information listed in section "Information to Provide Me".

I will then execute the deployment step-by-step with you.
