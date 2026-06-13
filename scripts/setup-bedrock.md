# AWS Bedrock Setup Guide

## Step 1: Enable Bedrock Model Access

1. Go to AWS Console → Amazon Bedrock
2. Select region: **ap-south-1** (Mumbai) or **us-east-1** (N. Virginia)
3. Navigate to "Model access" in left sidebar
4. Click "Manage model access"
5. Enable these models:
   - ✅ **Anthropic Claude 3.5 Sonnet v2** (for text + vision)
   - ✅ **Amazon Titan Text Embeddings V2** (for search)
6. Click "Request model access" (approval can take 5 mins - 2 hours)

## Step 2: Create IAM Policy

Create a policy named `SahajBedrockPolicy`:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "bedrock:InvokeModel",
        "bedrock:InvokeModelWithResponseStream"
      ],
      "Resource": [
        "arn:aws:bedrock:*::foundation-model/anthropic.claude-3-5-sonnet-20241022-v2:0",
        "arn:aws:bedrock:*::foundation-model/amazon.titan-embed-text-v2:0"
      ]
    }
  ]
}
```

## Step 3: Create IAM User or Use Existing

1. Create user: `sahaj-bedrock-user`
2. Attach policy: `SahajBedrockPolicy`
3. Create access keys
4. Save credentials securely

## Step 4: Configure Environment

Create `.env.local` in Sahaj root:

```bash
# LLM Configuration
MOCK_MODE=false
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=your_access_key_here
AWS_SECRET_ACCESS_KEY=your_secret_key_here

# Model IDs
BEDROCK_MODEL_ID=anthropic.claude-3-5-sonnet-20241022-v2:0
BEDROCK_VISION_MODEL_ID=anthropic.claude-3-5-sonnet-20241022-v2:0
BEDROCK_EMBEDDING_MODEL_ID=amazon.titan-embed-text-v2:0

# Timeouts
BEDROCK_TIMEOUT_MS=10000
```

## Step 5: Install AWS SDK

```bash
cd Sahaj
npm install @aws-sdk/client-bedrock-runtime
```

## Step 6: Test Connection

Run the test script:

```bash
npm run test:bedrock
```

## Troubleshooting

### "Model access denied"
- Wait for model access approval (check Bedrock console)
- Verify IAM permissions are attached
- Check region matches (ap-south-1)

### "Credentials not found"
- Verify .env.local exists and has correct values
- Check AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY
- Try `aws configure` to set up default credentials

### "Rate limit exceeded"
- Bedrock has throttling limits
- Implement exponential backoff in client
- Consider caching common parses

## Cost Estimation (Demo Use)

- Claude 3.5 Sonnet: ~$3 per 1M input tokens, ~$15 per 1M output tokens
- Expected demo usage: ~5000 requests × 500 tokens avg = 2.5M tokens
- **Estimated cost: $10-20 for entire demo**
- Set billing alarm at $50 to be safe

## Quick Start Commands

```bash
# 1. Install dependencies
npm install

# 2. Set up environment
cp .env.example .env.local
# Edit .env.local with your credentials

# 3. Test Bedrock connection
npm run test:bedrock

# 4. Run with real LLM
npm run dev
```
