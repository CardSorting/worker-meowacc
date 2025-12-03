# Quick Setup Guide - Edge Functions

Fast setup for Supabase Edge Functions (5 minutes).

## Option 1: Interactive Setup (Recommended)

```bash
cd supabase
./setup-edge-functions.sh
```

This script will:
- ✅ Check prerequisites
- ✅ Deploy all functions
- ✅ Provide next steps

## Option 2: Quick Deploy

```bash
cd supabase

# Set your project ID (optional, will use default if not set)
export SUPABASE_PROJECT_ID=your-project-id

# Deploy
./deploy-functions.sh
```

## After Deployment

### 1. Set Environment Variables

Go to: **Supabase Dashboard** → **Edge Functions** → **Settings** → **Secrets**

Add:
- `GEMINI_API_KEY` - Your Gemini API key (required)

### 2. Configure Webhooks

Go to: **Supabase Dashboard** → **Database** → **Webhooks**

Create webhooks for:
- `process-analyze-job` - Filter: `queue_name = 'ai.analyze' AND status = 'pending'`
- `process-generate-job` - Filter: `queue_name = 'ai.generate' AND status = 'pending'`

See [WEBHOOK_SETUP.md](./WEBHOOK_SETUP.md) for details.

### 3. Test

Submit a test job and check Edge Function logs in the dashboard.

## Functions Deployed

1. **process-analyze-job** - Processes image analysis
2. **process-generate-job** - Processes image generation  
3. **cleanup-expired-jobs** - Cleans up old jobs

## Quick Links

- **Full Guide**: [EDGE_FUNCTIONS_SETUP.md](./EDGE_FUNCTIONS_SETUP.md)
- **Webhook Setup**: [WEBHOOK_SETUP.md](./WEBHOOK_SETUP.md)
- **Migration Guide**: [EDGE_FUNCTIONS_MIGRATION.md](./EDGE_FUNCTIONS_MIGRATION.md)

## Troubleshooting

**Functions not deploying?**
- Make sure you're logged in: `supabase login`
- Check project ID is correct

**Functions not triggering?**
- Check webhooks are configured
- Verify environment variables are set
- Check Edge Function logs

See [EDGE_FUNCTIONS_SETUP.md](./EDGE_FUNCTIONS_SETUP.md) for detailed troubleshooting.

