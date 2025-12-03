# Edge Functions Setup - Summary

This document summarizes the Edge Functions setup for your meowacc backend.

## What Was Set Up

Your project already has all the Edge Functions code ready! Here's what exists:

### ✅ Existing Edge Functions

Located in `supabase/functions/`:

1. **process-analyze-job** - Processes image analysis jobs
   - File: `supabase/functions/process-analyze-job/index.ts`
   - Handles: Image analysis requests via Gemini API

2. **process-generate-job** - Processes image generation jobs
   - File: `supabase/functions/process-generate-job/index.ts`
   - Handles: Image generation requests via Gemini API

3. **cleanup-expired-jobs** - Cleans up old job data
   - File: `supabase/functions/cleanup-expired-jobs/index.ts`
   - Handles: Periodic cleanup of expired jobs

### ✅ Setup Scripts Created

1. **setup-edge-functions.sh** - Interactive setup script
   - Checks prerequisites
   - Deploys all functions
   - Provides next steps

2. **deploy-functions.sh** - Simple deployment script
   - Quick deployment of all functions
   - Can extract project ID from environment

### ✅ Documentation Created

1. **EDGE_FUNCTIONS_SETUP.md** - Complete setup guide
2. **QUICK_SETUP.md** - Quick reference guide
3. **WEBHOOK_SETUP.md** - Webhook configuration guide (already existed)
4. **EDGE_FUNCTIONS_MIGRATION.md** - Migration guide (already existed)

## What You Need to Do Next

### Step 1: Deploy Edge Functions

Run the interactive setup script:

```bash
cd /Users/bozoegg/Desktop/meowacc/supabase
./setup-edge-functions.sh
```

Or use the quick deploy script:

```bash
cd /Users/bozoegg/Desktop/meowacc/supabase
./deploy-functions.sh
```

**Note**: Make sure you have:
- Supabase CLI installed: `npm install -g supabase`
- Logged in: `supabase login`
- Access to your Supabase project

### Step 2: Set Environment Variables

After deployment, go to your Supabase Dashboard:

1. Navigate to: **Edge Functions** → **Settings** → **Secrets**
2. Add the following:

   **Required:**
   - `GEMINI_API_KEY` - Your Google Gemini API key
     - Get from: https://aistudio.google.com/apikey

   **Optional (usually auto-set):**
   - `SUPABASE_URL` - Your project URL
   - `SUPABASE_SERVICE_ROLE_KEY` - Service role key from Settings → API

### Step 3: Configure Database Webhooks

Webhooks automatically trigger Edge Functions when jobs are queued.

**Go to:** **Database** → **Webhooks** in Supabase dashboard

**Create two webhooks:**

1. **For analyze jobs:**
   - Name: `process-analyze-jobs`
   - Table: `job_queue`
   - Event: `INSERT`
   - URL: `https://your-project-id.supabase.co/functions/v1/process-analyze-job`
   - Method: `POST`
   - Headers: `Authorization: Bearer {service_role_key}`, `Content-Type: application/json`
   - Body: `{"jobId": "{{job_id}}", "payload": {{payload}}}`
   - Filter: `queue_name = 'ai.analyze' AND status = 'pending'`

2. **For generate jobs:**
   - Same as above, but:
   - Name: `process-generate-jobs`
   - URL: `https://your-project-id.supabase.co/functions/v1/process-generate-job`
   - Filter: `queue_name = 'ai.generate' AND status = 'pending'`

**See:** `supabase/WEBHOOK_SETUP.md` for detailed instructions

### Step 4: Test the Setup

1. Submit a test job via your API
2. Check Edge Functions logs in dashboard
3. Verify job is processed and status updated

## Project Structure

```
supabase/
├── functions/
│   ├── _shared/
│   │   └── types.ts                      # Shared types
│   ├── process-analyze-job/
│   │   └── index.ts                      # Analyze function
│   ├── process-generate-job/
│   │   └── index.ts                      # Generate function
│   ├── cleanup-expired-jobs/
│   │   └── index.ts                      # Cleanup function
│   └── deno.json                         # Deno config
├── deploy-functions.sh                   # Quick deploy script
├── setup-edge-functions.sh               # Interactive setup ⭐ NEW
├── EDGE_FUNCTIONS_SETUP.md               # Complete guide ⭐ NEW
├── QUICK_SETUP.md                        # Quick reference ⭐ NEW
├── WEBHOOK_SETUP.md                      # Webhook guide (existing)
└── EDGE_FUNCTIONS_MIGRATION.md           # Migration guide (existing)
```

## Quick Commands

```bash
# Deploy all functions (interactive)
cd supabase && ./setup-edge-functions.sh

# Deploy all functions (quick)
cd supabase && ./deploy-functions.sh

# Deploy single function
supabase functions deploy process-analyze-job --project-ref your-project-id --no-verify-jwt

# Check Supabase CLI
supabase --version

# Login to Supabase
supabase login

# List projects
supabase projects list
```

## Dashboard Links

After setup, you can access:

- **Edge Functions**: `https://app.supabase.com/project/your-project-id/functions`
- **Edge Function Logs**: `https://app.supabase.com/project/your-project-id/functions/logs`
- **Webhooks**: `https://app.supabase.com/project/your-project-id/database/webhooks`
- **Settings**: `https://app.supabase.com/project/your-project-id/settings/api`

Replace `your-project-id` with your actual Supabase project ID.

## Troubleshooting

### Functions Not Deploying?

1. Check Supabase CLI is installed: `supabase --version`
2. Check you're logged in: `supabase login`
3. Verify project ID is correct
4. Check you have access to the project

### Functions Not Triggering?

1. Check webhooks are configured in dashboard
2. Verify webhook URLs are correct
3. Check webhook filters match your jobs
4. Verify Edge Functions are deployed
5. Check Edge Function logs for errors

### Environment Variables Not Working?

1. Go to **Edge Functions** → **Settings** → **Secrets**
2. Make sure secrets are set (not just env vars)
3. Check secret names match exactly (case-sensitive)
4. Redeploy functions after setting secrets

See `supabase/EDGE_FUNCTIONS_SETUP.md` for detailed troubleshooting.

## Next Steps Checklist

- [ ] Install Supabase CLI: `npm install -g supabase`
- [ ] Login to Supabase: `supabase login`
- [ ] Run setup script: `./supabase/setup-edge-functions.sh`
- [ ] Set `GEMINI_API_KEY` in Edge Functions settings
- [ ] Configure webhooks in Supabase dashboard
- [ ] Test with a sample job
- [ ] Monitor Edge Function logs
- [ ] Set up automatic cleanup (optional)

## Documentation

- **Quick Start**: `supabase/QUICK_SETUP.md`
- **Complete Guide**: `supabase/EDGE_FUNCTIONS_SETUP.md`
- **Webhook Setup**: `supabase/WEBHOOK_SETUP.md`
- **Migration Guide**: `supabase/EDGE_FUNCTIONS_MIGRATION.md`

## Support

If you need help:

1. Check the documentation in `supabase/` directory
2. Review Edge Function logs in dashboard
3. Check webhook configuration
4. Verify environment variables

For detailed troubleshooting, see `supabase/EDGE_FUNCTIONS_SETUP.md` → Troubleshooting section.

---

**Ready to deploy?** Run: `cd supabase && ./setup-edge-functions.sh`

