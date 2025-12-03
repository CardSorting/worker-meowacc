# Database Webhook Setup Guide

This guide explains how to set up database webhooks in Supabase to automatically trigger Edge Functions when jobs are queued.

## Overview

Database webhooks automatically invoke Edge Functions when specific database events occur. In this case, we set up webhooks to trigger Edge Functions when jobs are inserted into the `job_queue` table.

**✅ Webhooks have been set up via migration `008_setup_webhooks.sql`**

The webhooks are configured as database triggers that use `pg_net` to asynchronously call Edge Functions when jobs are queued.

## Prerequisites

1. Edge Functions deployed (see `supabase/README.md`)
2. Database migrations applied (see `supabase/migrations/README.md`)
3. Supabase project access

## Setup Steps

### Step 1: Configure Service Role Key

The webhook triggers need the service role key to authenticate with Edge Functions. Set it up using one of these methods:

**Option A: Using the setup script (Recommended)**

```bash
# Get your service role key from:
# https://app.supabase.com/project/ncfeqbpzbfvpnngpargs/settings/api

# Run the setup script
./supabase/setup-webhook-service-key.sh YOUR_SERVICE_ROLE_KEY

# Or set it as an environment variable first
export SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
./supabase/setup-webhook-service-key.sh
```

**Option B: Using Supabase SQL Editor**

1. Go to your Supabase project: https://app.supabase.com/project/ncfeqbpzbfvpnngpargs
2. Navigate to **SQL Editor**
3. Get your service role key from **Settings** → **API**
4. Run this SQL command:

```sql
ALTER DATABASE postgres SET app.service_role_key = 'your-service-role-key-here';
```

**Option C: Using psql**

```bash
psql "postgresql://postgres:[password]@db.ncfeqbpzbfvpnngpargs.supabase.co:5432/postgres" \
  -c "ALTER DATABASE postgres SET app.service_role_key = 'your-service-role-key-here';"
```

### Step 2: Verify Webhook Setup

The webhooks are already configured via migration. Verify they exist:

```sql
-- Check triggers
SELECT trigger_name, event_manipulation, event_object_table
FROM information_schema.triggers 
WHERE event_object_table = 'job_queue' AND trigger_name LIKE '%webhook%';

-- Should show:
-- webhook_analyze_job_trigger
-- webhook_generate_job_trigger
```

### Step 3: Edge Function URLs

Your Edge Functions are available at:
- Analyze: `https://ncfeqbpzbfvpnngpargs.supabase.co/functions/v1/process-analyze-job`
- Generate: `https://ncfeqbpzbfvpnngpargs.supabase.co/functions/v1/process-generate-job`

These URLs are already configured in the webhook triggers.

### Step 4: How Webhooks Work

The webhooks are implemented as database triggers that:

1. **Listen for INSERT events** on the `job_queue` table
2. **Filter by queue name and status**:
   - `webhook_analyze_job_trigger`: Triggers when `queue_name = 'ai.analyze' AND status = 'pending'`
   - `webhook_generate_job_trigger`: Triggers when `queue_name = 'ai.generate' AND status = 'pending'`
3. **Call Edge Functions asynchronously** using `pg_net.http_post`
4. **Send payload** in format:
     ```json
     {
     "jobId": "job-id-here",
     "payload": { ... }
     }
     ```

The triggers use `pg_net` extension for asynchronous HTTP requests, so they won't block database operations.

## Webhook Body Template Variables

Supabase webhooks support template variables:

- `{{job_id}}` - The job_id column value
- `{{payload}}` - The payload JSONB column value
- `{{queue_name}}` - The queue_name column value
- `{{status}}` - The status column value
- `{{*}}` - All columns as JSON object

## Verification

### Test Webhook Setup

1. Submit a test job via API:
   ```bash
   curl -X POST https://your-api-url/v1/ai/analyze \
     -H "Content-Type: application/json" \
     -d '{"image": "base64-encoded-image"}'
   ```

2. Check Edge Functions logs:
   - Go to **Edge Functions** → **Logs** in Supabase dashboard
   - Look for invocations of `process-analyze-job`

3. Check job status:
   - Go to **Table Editor** → **jobs**
   - Verify job was processed and status updated

### Troubleshooting

**Webhook not triggering:**
- Verify webhook is enabled (toggle in webhook list)
- Check webhook filter matches your job
- Verify Edge Function URL is correct
- Check webhook logs in Supabase dashboard

**Edge Function errors:**
- Check Edge Function logs
- Verify `GEMINI_API_KEY` is set in Edge Function settings
- Check function code for errors

**Jobs stuck in pending:**
- Check webhook configuration
- Verify Edge Functions are deployed
- Check Edge Function logs for errors
- Verify service role key is correct

## Webhook Implementation Details

The webhooks are implemented using database triggers with the `pg_net` extension:

- **Trigger Functions**: `trigger_webhook_analyze_job()` and `trigger_webhook_generate_job()`
- **Helper Function**: `get_service_role_key()` - retrieves the service role key from database configuration
- **Extension**: `pg_net` (already enabled) - provides asynchronous HTTP requests

The triggers are defined in migration `008_setup_webhooks.sql` and are automatically applied when migrations run.

### Viewing Webhook Code

You can view the trigger functions in Supabase SQL Editor:

```sql
-- View analyze webhook function
SELECT pg_get_functiondef(oid) 
FROM pg_proc 
WHERE proname = 'trigger_webhook_analyze_job';

-- View generate webhook function
SELECT pg_get_functiondef(oid) 
FROM pg_proc 
WHERE proname = 'trigger_webhook_generate_job';
```

## Monitoring

### Webhook Metrics

Monitor webhook performance in Supabase dashboard:
- **Webhooks** → Select webhook → **Metrics**
- View success rate, latency, error rate

### Edge Function Metrics

Monitor Edge Function performance:
- **Edge Functions** → Select function → **Metrics**
- View invocations, errors, duration

### Job Processing

Monitor job processing:
- **Table Editor** → `jobs` table
- Filter by status to see processing times
- Check for stuck jobs (status = 'processing' for > 5 minutes)

## Best Practices

1. **Use filters**: Filter webhooks to only trigger on relevant events
2. **Monitor logs**: Regularly check webhook and Edge Function logs
3. **Set up alerts**: Configure alerts for high error rates
4. **Test regularly**: Test webhook setup after deployments
5. **Document changes**: Update webhook configuration when Edge Functions change

## Rollback

If you need to disable webhooks:

1. Go to **Database** → **Webhooks**
2. Toggle off the webhook (or delete it)
3. Jobs will remain in queue but won't be processed automatically
4. You can manually trigger Edge Functions or use polling workers

## Support

- Supabase Webhooks Docs: https://supabase.com/docs/guides/database/webhooks
- Supabase Edge Functions Docs: https://supabase.com/docs/guides/functions
- Project Dashboard: https://app.supabase.com/project/ncfeqbpzbfvpnngpargs

