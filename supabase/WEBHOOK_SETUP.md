# Database Webhook Setup Guide

This guide explains how to set up database webhooks in Supabase to automatically trigger Edge Functions when jobs are queued.

## Overview

Database webhooks automatically invoke Edge Functions when specific database events occur. In this case, we set up webhooks to trigger Edge Functions when jobs are inserted into the `job_queue` table.

## Prerequisites

1. Edge Functions deployed (see `supabase/README.md`)
2. Database migrations applied (see `supabase/migrations/README.md`)
3. Supabase project access

## Setup Steps

### Step 1: Get Your Service Role Key

1. Go to your Supabase project: https://app.supabase.com/project/ncfeqbpzbfvpnngpargs
2. Navigate to **Settings** → **API**
3. Copy the **service_role** key (secret) - you'll need this for webhook headers

### Step 2: Get Edge Function URLs

Your Edge Functions are available at:
- Analyze: `https://ncfeqbpzbfvpnngpargs.supabase.co/functions/v1/process-analyze-job`
- Generate: `https://ncfeqbpzbfvpnngpargs.supabase.co/functions/v1/process-generate-job`

Replace `ncfeqbpzbfvpnngpargs` with your actual project reference.

### Step 3: Create Webhook for Analyze Jobs

1. Go to **Database** → **Webhooks** in Supabase dashboard
2. Click **Create Webhook**
3. Configure as follows:

   **Basic Settings:**
   - **Name**: `process-analyze-jobs`
   - **Table**: `job_queue`
   - **Events**: Select `INSERT`

   **HTTP Request:**
   - **URL**: `https://ncfeqbpzbfvpnngpargs.supabase.co/functions/v1/process-analyze-job`
   - **Method**: `POST`
   - **Headers**:
     ```
     Authorization: Bearer YOUR_SERVICE_ROLE_KEY
     Content-Type: application/json
     ```
   - **Body** (JSON):
     ```json
     {
       "jobId": "{{job_id}}",
       "payload": {{payload}}
     }
     ```

   **Filter** (optional but recommended):
   ```
   queue_name = 'ai.analyze' AND status = 'pending'
   ```

4. Click **Save**

### Step 4: Create Webhook for Generate Jobs

Repeat Step 3 with these changes:

   **Basic Settings:**
   - **Name**: `process-generate-jobs`
   - **Table**: `job_queue`
   - **Events**: Select `INSERT`

   **HTTP Request:**
   - **URL**: `https://ncfeqbpzbfvpnngpargs.supabase.co/functions/v1/process-generate-job`
   - **Method**: `POST`
   - **Headers**: Same as above
   - **Body**: Same as above

   **Filter**:
   ```
   queue_name = 'ai.generate' AND status = 'pending'
   ```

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

## Alternative: Database Triggers

If webhooks are not available or not working, you can use database triggers with `pg_net` extension:

```sql
-- Enable pg_net extension
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Create trigger function
CREATE OR REPLACE FUNCTION trigger_edge_function()
RETURNS TRIGGER AS $$
BEGIN
    -- Call Edge Function via HTTP
    PERFORM net.http_post(
        url := CASE 
            WHEN NEW.queue_name = 'ai.analyze' THEN 
                'https://ncfeqbpzbfvpnngpargs.supabase.co/functions/v1/process-analyze-job'
            WHEN NEW.queue_name = 'ai.generate' THEN 
                'https://ncfeqbpzbfvpnngpargs.supabase.co/functions/v1/process-generate-job'
        END,
        headers := jsonb_build_object(
            'Authorization', 'Bearer ' || current_setting('app.service_role_key'),
            'Content-Type', 'application/json'
        ),
        body := jsonb_build_object(
            'jobId', NEW.job_id,
            'payload', NEW.payload
        )
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger
CREATE TRIGGER job_queue_insert_trigger
    AFTER INSERT ON job_queue
    FOR EACH ROW
    WHEN (NEW.status = 'pending')
    EXECUTE FUNCTION trigger_edge_function();
```

**Note**: This requires `pg_net` extension which may not be available on all Supabase plans.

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

