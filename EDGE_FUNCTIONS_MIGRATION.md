# Supabase Edge Functions Migration Guide

This document describes the migration from worker services to Supabase Edge Functions for job processing.

## Overview

The architecture has been further simplified by replacing worker services with **Supabase Edge Functions** that are automatically triggered when jobs are queued.

## Benefits

1. **No separate worker services** - No need to run and scale worker containers
2. **Automatic scaling** - Edge Functions scale automatically based on load
3. **Event-driven** - Functions are triggered automatically when jobs are queued
4. **Simpler architecture** - Everything runs in Supabase
5. **Cost savings** - No separate worker infrastructure to manage
6. **Faster cold starts** - Edge Functions have faster startup than containers

## Architecture

### Before (Worker Services)
```
Client → Backend → Supabase Queue → Worker Service (polling) → Gemini API
```

### After (Edge Functions)
```
Client → Backend → Supabase Queue → Edge Function (triggered) → Gemini API
```

## How It Works

1. **Job Queued**: Backend inserts job into `job_queue` table
2. **Trigger Fired**: Database trigger or webhook detects new job
3. **Edge Function Invoked**: Function is called automatically with job data
4. **Job Processed**: Function processes job and updates status
5. **Result Stored**: Function updates `jobs` table with result

## Setup

### 1. Deploy Edge Functions

```bash
# Install Supabase CLI
npm install -g supabase

# Login to Supabase
supabase login

# Deploy functions
cd supabase
./deploy-functions.sh
```

Or manually:

```bash
supabase functions deploy process-analyze-job --project-ref ncfeqbpzbfvpnngpargs
supabase functions deploy process-generate-job --project-ref ncfeqbpzbfvpnngpargs
```

### 2. Set Environment Variables

In Supabase Dashboard → Edge Functions → Settings:

- `GEMINI_API_KEY` - Your Gemini API key
- `SUPABASE_URL` - Auto-set (https://ncfeqbpzbfvpnngpargs.supabase.co)
- `SUPABASE_SERVICE_ROLE_KEY` - Auto-set (your service role key)

### 3. Set Up Database Webhooks

**Option A: Using Supabase Dashboard (Recommended)**

1. Go to **Database** → **Webhooks** in Supabase dashboard
2. Click **Create Webhook**
3. Configure:
   - **Name**: `process-analyze-jobs`
   - **Table**: `job_queue`
   - **Events**: `INSERT`
   - **HTTP Request**:
     - **URL**: `https://ncfeqbpzbfvpnngpargs.supabase.co/functions/v1/process-analyze-job`
     - **Method**: `POST`
     - **Headers**:
       ```
       Authorization: Bearer {service_role_key}
       Content-Type: application/json
       ```
     - **Body**:
       ```json
       {
         "jobId": "{{job_id}}",
         "payload": "{{payload}}"
       }
       ```
   - **Filter**: `queue_name = 'ai.analyze' AND status = 'pending'`

4. Repeat for `process-generate-job` with filter: `queue_name = 'ai.generate'`

**Option B: Using Database Trigger (Alternative)**

The migration includes a trigger function that uses `pg_net` extension (if available). Otherwise, use webhooks.

### 4. Verify Setup

1. Submit a test job via API
2. Check Edge Functions logs in Supabase dashboard
3. Verify job is processed and status updated

## Edge Functions

### process-analyze-job

Processes image analysis jobs.

**Trigger**: When job is inserted into `job_queue` with `queue_name = 'ai.analyze'`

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

Processes image generation jobs.

**Trigger**: When job is inserted into `job_queue` with `queue_name = 'ai.generate'`

**Input**:
```json
{
  "jobId": "uuid",
  "payload": {
    "image": "base64-encoded-image",
    "customPrompt": "optional prompt",
    "mode": "standard|infographic|manga-panel|meme",
    "mangaPanelConfig": {}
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

## Code Structure

```
supabase/
  functions/
    process-analyze-job/
      index.ts          # Analyze job processor
    process-generate-job/
      index.ts          # Generate job processor
    _shared/
      types.ts          # Shared TypeScript types
  deploy-functions.sh   # Deployment script
```

## Local Development

### Test Edge Functions Locally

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

## Monitoring

### Edge Functions Logs

View logs in Supabase Dashboard:
1. Go to **Edge Functions** → **Logs**
2. Filter by function name
3. See execution time, errors, and request/response

### Job Status

Monitor jobs in real-time:
1. Go to **Table Editor** → **jobs**
2. Filter by status, type, etc.
3. See processing times and errors

### Metrics

Edge Functions provide automatic metrics:
- Invocation count
- Error rate
- Execution duration
- Cold start time

## Error Handling

### Automatic Retries

Edge Functions automatically retry on:
- Network errors
- Timeout errors
- 5xx errors

### Manual Retry Logic

Functions use `fail_job()` with retry flag:
```typescript
await supabase.rpc('fail_job', {
  p_job_id: jobId,
  p_error_message: error.message,
  p_should_retry: error.status === 429 || error.status === 503,
});
```

### Dead Letter Queue

Failed jobs (after max retries) remain in `job_queue` with `status = 'failed'` for manual inspection.

## Performance

### Cold Starts

- **First invocation**: ~500ms-1s
- **Warm invocations**: ~50-100ms
- **Concurrent**: Scales automatically

### Timeouts

- **Default**: 60 seconds
- **Max**: 300 seconds (5 minutes)
- **Adjust**: In Supabase dashboard

### Concurrency

- **Automatic**: Supabase handles scaling
- **No limits**: Scales to demand
- **Isolation**: Each invocation is isolated

## Cost

### Edge Functions Pricing

- **Free tier**: 500K invocations/month
- **Pro tier**: $0.0000002 per invocation
- **No infrastructure costs**: No servers to manage

### Comparison

**Before (Workers)**:
- Cloud Run instances: ~$0.40/hour per instance
- Minimum 1 instance: ~$288/month
- Scales with load: Additional costs

**After (Edge Functions)**:
- Pay per invocation: ~$0.0000002 per job
- 1M jobs/month: ~$0.20
- Automatic scaling: No extra cost

## Troubleshooting

### Functions Not Triggering

**Symptoms**: Jobs stuck in `pending` status

**Solutions**:
1. Check webhook configuration in Supabase dashboard
2. Verify webhook URL is correct
3. Check webhook headers (Authorization, Content-Type)
4. Verify `pg_net` extension if using triggers
5. Check Edge Functions logs for errors

### Functions Timing Out

**Symptoms**: Jobs fail with timeout errors

**Solutions**:
1. Increase timeout in Supabase dashboard
2. Optimize function code (reduce processing time)
3. Use streaming for long operations
4. Break into smaller functions

### High Error Rate

**Symptoms**: Many failed jobs

**Solutions**:
1. Check Edge Functions logs
2. Verify `GEMINI_API_KEY` is set
3. Check Gemini API rate limits
4. Verify function code handles errors
5. Check Supabase connection limits

## Migration Checklist

- [x] Edge Functions created
- [x] Database triggers/webhooks configured
- [x] Deployment scripts created
- [x] Environment variables documented
- [ ] Deploy Edge Functions to Supabase
- [ ] Set up webhooks in Supabase dashboard
- [ ] Test with sample jobs
- [ ] Monitor performance and errors
- [ ] Remove worker services (optional)
- [ ] Update documentation

## Rollback Plan

If you need to rollback to workers:

1. Keep worker code (don't delete)
2. Disable webhooks/triggers
3. Restart worker services
4. Workers will resume polling queue

## Next Steps

1. **Deploy Edge Functions**: Run `./supabase/deploy-functions.sh`
2. **Set up webhooks**: Configure in Supabase dashboard
3. **Test**: Submit test jobs and verify processing
4. **Monitor**: Watch logs and metrics
5. **Optimize**: Adjust timeouts, retries, etc.
6. **Scale**: Functions scale automatically!

## Support

- Supabase Edge Functions Docs: https://supabase.com/docs/guides/functions
- Supabase Dashboard: https://app.supabase.com/project/ncfeqbpzbfvpnngpargs
- Edge Functions Logs: Dashboard → Edge Functions → Logs

