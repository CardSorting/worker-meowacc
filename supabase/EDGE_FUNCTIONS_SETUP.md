# Edge Functions Setup Guide

Complete guide for setting up Supabase Edge Functions for the meowacc backend.

## Quick Start

Run the interactive setup script:

```bash
cd supabase
./setup-edge-functions.sh
```

Or use the deployment script directly:

```bash
cd supabase
./deploy-functions.sh
```

## Prerequisites

1. **Supabase CLI** - Install globally:
   ```bash
   npm install -g supabase
   ```

2. **Supabase Account** - Login:
   ```bash
   supabase login
   ```

3. **Project Access** - You need access to your Supabase project

## Manual Setup Steps

### Step 1: Deploy Edge Functions

Deploy all three edge functions:

```bash
cd supabase

# Option 1: Use the interactive setup script (recommended)
./setup-edge-functions.sh

# Option 2: Use the deployment script
./deploy-functions.sh

# Option 3: Deploy manually
export SUPABASE_PROJECT_ID=your-project-id
supabase functions deploy process-analyze-job --project-ref $SUPABASE_PROJECT_ID --no-verify-jwt
supabase functions deploy process-generate-job --project-ref $SUPABASE_PROJECT_ID --no-verify-jwt
supabase functions deploy cleanup-expired-jobs --project-ref $SUPABASE_PROJECT_ID --no-verify-jwt
```

### Step 2: Set Environment Variables

Go to your Supabase Dashboard:
- **Edge Functions** → **Settings** → **Secrets**

Add the following environment variables:

#### Required

- **`GEMINI_API_KEY`** - Your Google Gemini API key
  - Get it from: https://aistudio.google.com/apikey
  - Used for image analysis and generation

#### Optional (usually auto-set by Supabase)

- **`SUPABASE_URL`** - Your project URL
  - Format: `https://your-project-id.supabase.co`
  - Usually auto-set, but you can override

- **`SUPABASE_SERVICE_ROLE_KEY`** - Service role key
  - Get from: **Settings** → **API** → **service_role** key (secret)
  - Usually auto-set, but you can override

### Step 3: Set Up Database Webhooks

Webhooks automatically trigger Edge Functions when jobs are queued.

#### Using Supabase Dashboard (Recommended)

1. Go to **Database** → **Webhooks** in Supabase dashboard
2. Click **Create Webhook**

**For Analyze Jobs:**

- **Name**: `process-analyze-jobs`
- **Table**: `job_queue`
- **Events**: `INSERT`
- **HTTP Request**:
  - **URL**: `https://your-project-id.supabase.co/functions/v1/process-analyze-job`
  - **Method**: `POST`
  - **Headers**:
    ```
    Authorization: Bearer {service_role_key}
    Content-Type: application/json
    ```
  - **Body** (JSON):
    ```json
    {
      "jobId": "{{job_id}}",
      "payload": {{payload}}
    }
    ```
  - **Filter**: `queue_name = 'ai.analyze' AND status = 'pending'`

**For Generate Jobs:**

- **Name**: `process-generate-jobs`
- **Table**: `job_queue`
- **Events**: `INSERT`
- **HTTP Request**:
  - **URL**: `https://your-project-id.supabase.co/functions/v1/process-generate-job`
  - **Method**: `POST`
  - **Headers**: Same as above
  - **Body**: Same as above
  - **Filter**: `queue_name = 'ai.generate' AND status = 'pending'`

See [WEBHOOK_SETUP.md](./WEBHOOK_SETUP.md) for detailed instructions.

### Step 4: Verify Setup

1. **Check Edge Functions are deployed:**
   - Go to **Edge Functions** in dashboard
   - You should see:
     - `process-analyze-job`
     - `process-generate-job`
     - `cleanup-expired-jobs`

2. **Check environment variables:**
   - Go to **Edge Functions** → **Settings** → **Secrets**
   - Verify `GEMINI_API_KEY` is set

3. **Test with a sample job:**
   ```bash
   # Submit a test job via your API
   curl -X POST https://your-api-url/v1/ai/analyze \
     -H "Content-Type: application/json" \
     -d '{"image": "base64-encoded-image"}'
   
   # Check job status
   curl https://your-api-url/v1/ai/jobs/{jobId}
   ```

4. **Check Edge Function logs:**
   - Go to **Edge Functions** → **Logs**
   - Look for invocations of your functions
   - Check for any errors

## Edge Functions Overview

### process-analyze-job

Processes image analysis jobs from the queue.

**Trigger**: Webhook on `job_queue` INSERT where `queue_name = 'ai.analyze'`

**Input**:
```json
{
  "jobId": "uuid",
  "payload": {
    "image": "base64-encoded-image"
  }
}
```

**Output**:
```json
{
  "success": true,
  "jobId": "uuid",
  "result": {
    "analysis": "Image analysis text"
  }
}
```

### process-generate-job

Processes image generation jobs from the queue.

**Trigger**: Webhook on `job_queue` INSERT where `queue_name = 'ai.generate'`

**Input**:
```json
{
  "jobId": "uuid",
  "payload": {
    "image": "base64-encoded-image",
    "customPrompt": "optional prompt",
    "variant": "nekomimi|kawaii|y2k-sparkle",
    "intensity": 1
  }
}
```

**Output**:
```json
{
  "success": true,
  "jobId": "uuid",
  "result": {
    "image": "base64-encoded-generated-image"
  }
}
```

### cleanup-expired-jobs

Cleans up expired rows from job-related tables.

**Trigger**: Can be called manually or via cron

**Input**: None (optional authentication headers)

**Output**:
```json
{
  "success": true,
  "timestamp": "2024-01-01T00:00:00.000Z",
  "cleanup": {
    "executed": true
  },
  "remainingRows": {
    "jobs": 0,
    "queue": 0,
    "idempotencyKeys": 0,
    "metadata": 0
  }
}
```

## Troubleshooting

### Functions Not Triggering

**Symptoms**: Jobs stuck in `pending` status

**Solutions**:
1. Check webhook configuration in Supabase dashboard
2. Verify webhook URL is correct
3. Check webhook headers (Authorization, Content-Type)
4. Verify webhook filter matches your job
5. Check Edge Functions logs for errors
6. Verify Edge Functions are deployed

### Functions Timing Out

**Symptoms**: Jobs fail with timeout errors

**Solutions**:
1. Increase timeout in Supabase dashboard (default: 60s, max: 300s)
2. Optimize function code (reduce processing time)
3. Check Gemini API response times
4. Consider breaking into smaller functions

### High Error Rate

**Symptoms**: Many failed jobs

**Solutions**:
1. Check Edge Functions logs
2. Verify `GEMINI_API_KEY` is set correctly
3. Check Gemini API rate limits
4. Verify function code handles errors properly
5. Check Supabase connection limits

### Environment Variables Not Working

**Symptoms**: Functions fail with "not configured" errors

**Solutions**:
1. Go to **Edge Functions** → **Settings** → **Secrets**
2. Verify secrets are set (not just environment variables)
3. Check secret names match exactly (case-sensitive)
4. Redeploy functions after setting secrets
5. Restart functions if needed

## Monitoring

### Edge Function Logs

View logs in Supabase Dashboard:
- **Edge Functions** → **Logs**
- Filter by function name
- See execution time, errors, request/response

### Job Status

Monitor jobs in real-time:
- **Table Editor** → **jobs**
- Filter by status, type, etc.
- See processing times and errors

### Metrics

Edge Functions provide automatic metrics:
- Invocation count
- Error rate
- Execution duration
- Cold start time

## Local Development

### Serve Functions Locally

```bash
# Start Supabase locally
supabase start

# Serve function locally
supabase functions serve process-analyze-job --no-verify-jwt

# Test with curl
curl -X POST http://localhost:54321/functions/v1/process-analyze-job \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "jobId": "test-123",
    "payload": {
      "image": "base64-image-data"
    }
  }'
```

## Project Structure

```
supabase/
├── functions/
│   ├── _shared/
│   │   └── types.ts          # Shared TypeScript types
│   ├── process-analyze-job/
│   │   └── index.ts          # Analyze job processor
│   ├── process-generate-job/
│   │   └── index.ts          # Generate job processor
│   ├── cleanup-expired-jobs/
│   │   └── index.ts          # Cleanup function
│   └── deno.json             # Deno configuration
├── deploy-functions.sh       # Deployment script
├── setup-edge-functions.sh   # Interactive setup script
├── WEBHOOK_SETUP.md          # Webhook setup guide
└── EDGE_FUNCTIONS_SETUP.md   # This file
```

## Next Steps

After setup is complete:

1. ✅ Deploy Edge Functions
2. ✅ Set environment variables
3. ✅ Configure webhooks
4. ✅ Test with sample jobs
5. ✅ Monitor logs and metrics
6. ✅ Set up automatic cleanup (optional)
7. ✅ Configure alerts for errors (optional)

## Additional Resources

- [Supabase Edge Functions Docs](https://supabase.com/docs/guides/functions)
- [Supabase Webhooks Docs](https://supabase.com/docs/guides/database/webhooks)
- [EDGE_FUNCTIONS_MIGRATION.md](./EDGE_FUNCTIONS_MIGRATION.md) - Detailed migration guide
- [WEBHOOK_SETUP.md](./WEBHOOK_SETUP.md) - Webhook configuration guide
- [README.md](./README.md) - General Supabase setup guide

## Support

If you encounter issues:

1. Check the troubleshooting section above
2. Review Edge Function logs
3. Check webhook configuration
4. Verify environment variables are set
5. Test functions locally first
6. Check Supabase status page

For detailed troubleshooting, see:
- [EDGE_FUNCTIONS_MIGRATION.md](./EDGE_FUNCTIONS_MIGRATION.md) - Troubleshooting section
- [Supabase Support](https://supabase.com/docs/support)

