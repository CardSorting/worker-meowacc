# Next Steps: Webhook Setup Complete ✅

The database webhooks have been successfully configured and the service role key has been applied. Here are the next steps to ensure everything is working correctly.

## ✅ Completed

- [x] Webhook triggers created (`webhook_analyze_job_trigger`, `webhook_generate_job_trigger`)
- [x] Webhook functions implemented (`trigger_webhook_analyze_job`, `trigger_webhook_generate_job`)
- [x] Service role key configured in `webhook_config` table
- [x] Helper function `get_service_role_key()` updated to use secure storage
- [x] Edge Functions deployed (`process-analyze-job`, `process-generate-job`)

## 🔍 Immediate Next Steps

### 1. Verify Edge Functions Environment Variables

Ensure your Edge Functions have the required environment variables set:

**Go to:** Supabase Dashboard → Edge Functions → Settings → Secrets

**Required:**
- `GEMINI_API_KEY` - Your Google Gemini API key
  - Get from: https://aistudio.google.com/apikey

**Optional (usually auto-set by Supabase):**
- `SUPABASE_URL` - Auto-set
- `SUPABASE_SERVICE_ROLE_KEY` - Auto-set

**To set secrets via CLI:**
```bash
cd supabase
supabase secrets set GEMINI_API_KEY=your-REDACTED_SECRET
```

### 2. Test Webhook Functionality

Test that webhooks are triggering Edge Functions correctly:

#### Test Analyze Job Webhook

```sql
-- Insert a test analyze job
INSERT INTO job_queue (job_id, queue_name, payload, status)
VALUES (
  'test-analyze-' || gen_random_uuid()::text,
  'ai.analyze',
  '{"image": "base64-encoded-test-image"}'::jsonb,
  'pending'
);
```

**Then check:**
1. **Edge Functions Logs**: Supabase Dashboard → Edge Functions → `process-analyze-job` → Logs
2. **Job Status**: Should update from `pending` → `processing` → `completed` or `failed`
3. **Webhook Requests**: 
   ```sql
   SELECT * FROM net._http_response 
   ORDER BY created DESC 
   LIMIT 5;
   ```

#### Test Generate Job Webhook

```sql
-- Insert a test generate job
INSERT INTO job_queue (job_id, queue_name, payload, status)
VALUES (
  'test-generate-' || gen_random_uuid()::text,
  'ai.generate',
  '{
    "image": "base64-encoded-test-image",
    "mode": "standard",
    "customPrompt": "test prompt"
  }'::jsonb,
  'pending'
);
```

**Then check:**
1. **Edge Functions Logs**: Supabase Dashboard → Edge Functions → `process-generate-job` → Logs
2. **Job Status**: Should update automatically
3. **Webhook Requests**: Check `net._http_response` table

### 3. Monitor Webhook Performance

Set up monitoring to track webhook health:

#### Check Webhook Success Rate

```sql
-- View recent webhook requests
SELECT 
  created,
  status_code,
  CASE 
    WHEN status_code BETWEEN 200 AND 299 THEN 'Success'
    WHEN status_code BETWEEN 400 AND 499 THEN 'Client Error'
    WHEN status_code >= 500 THEN 'Server Error'
    ELSE 'Other'
  END as status_category,
  error_msg,
  content
FROM net._http_response
ORDER BY created DESC
LIMIT 20;
```

#### Check for Failed Webhooks

```sql
-- Find failed webhook requests
SELECT 
  created,
  status_code,
  error_msg,
  content
FROM net._http_response
WHERE status_code >= 400 OR error_msg IS NOT NULL
ORDER BY created DESC;
```

#### Monitor Job Processing Times

```sql
-- Check job processing performance
SELECT 
  queue_name,
  status,
  COUNT(*) as count,
  AVG(EXTRACT(EPOCH FROM (completed_at - created_at))) as avg_processing_seconds,
  MAX(EXTRACT(EPOCH FROM (completed_at - created_at))) as max_processing_seconds
FROM job_queue
WHERE created_at > NOW() - INTERVAL '24 hours'
GROUP BY queue_name, status
ORDER BY queue_name, status;
```

### 4. Set Up Alerts (Optional but Recommended)

#### Alert on Webhook Failures

Create a function to check for recent webhook failures:

```sql
CREATE OR REPLACE FUNCTION check_webhook_health()
RETURNS TABLE(
  failure_count BIGINT,
  last_failure_time TIMESTAMPTZ,
  recent_errors TEXT[]
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COUNT(*) as failure_count,
    MAX(created) as last_failure_time,
    ARRAY_AGG(DISTINCT error_msg) FILTER (WHERE error_msg IS NOT NULL) as recent_errors
  FROM net._http_response
  WHERE created > NOW() - INTERVAL '1 hour'
    AND (status_code >= 400 OR error_msg IS NOT NULL);
END;
$$ LANGUAGE plpgsql;
```

#### Alert on Stuck Jobs

```sql
-- Find jobs stuck in processing for more than 5 minutes
SELECT 
  job_id,
  queue_name,
  status,
  created_at,
  started_at,
  EXTRACT(EPOCH FROM (NOW() - started_at)) / 60 as minutes_stuck
FROM job_queue
WHERE status = 'processing'
  AND started_at < NOW() - INTERVAL '5 minutes'
ORDER BY started_at;
```

### 5. Verify Edge Function Error Handling

Ensure Edge Functions properly handle errors and update job status:

**Check Edge Function code handles:**
- ✅ Updates job status to `processing` when starting
- ✅ Updates job status to `completed` on success
- ✅ Updates job status to `failed` on error
- ✅ Stores error messages in `error_message` field
- ✅ Handles retries appropriately

### 6. Test End-to-End Flow

Test the complete flow from API request to job completion:

#### Via API (if you have API endpoints)

```bash
# Test analyze endpoint
curl -X POST https://your-api-url/v1/ai/analyze \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_AUTH_TOKEN" \
  -d '{
    "image": "base64-encoded-image"
  }'

# Check job status
curl -X GET https://your-api-url/v1/jobs/{job_id} \
  -H "Authorization: Bearer YOUR_AUTH_TOKEN"
```

#### Via Direct Database Insert

```sql
-- Create a job via your application's job creation function
-- (if you have one)
SELECT create_job_atomically(
  p_queue_name := 'ai.analyze',
  p_payload := '{"image": "test"}'::jsonb,
  p_user_id := NULL -- or your user ID
);
```

### 7. Performance Optimization (If Needed)

If you notice performance issues:

#### Check Queue Depth

```sql
-- Check how many jobs are pending
SELECT 
  queue_name,
  status,
  COUNT(*) as count
FROM job_queue
WHERE status IN ('pending', 'processing')
GROUP BY queue_name, status;
```

#### Check Webhook Latency

```sql
-- Check webhook response times
SELECT 
  AVG(EXTRACT(EPOCH FROM (created - (created - INTERVAL '30 seconds')))) as avg_response_time,
  MAX(EXTRACT(EPOCH FROM (created - (created - INTERVAL '30 seconds')))) as max_response_time
FROM net._http_response
WHERE created > NOW() - INTERVAL '1 hour'
  AND status_code BETWEEN 200 AND 299;
```

### 8. Documentation Updates

Update your project documentation:

- [ ] Update API documentation with webhook behavior
- [ ] Document webhook retry logic
- [ ] Add troubleshooting guide for common webhook issues
- [ ] Update deployment guide with webhook setup steps

### 9. Production Readiness Checklist

Before going to production:

- [ ] All Edge Functions have required environment variables
- [ ] Webhooks tested with real job data
- [ ] Error handling verified
- [ ] Monitoring and alerts configured
- [ ] Rate limiting configured (if needed)
- [ ] Documentation updated
- [ ] Backup and recovery plan in place

## 🔧 Troubleshooting

### Webhooks Not Triggering

1. **Check triggers exist:**
   ```sql
   SELECT * FROM information_schema.triggers 
   WHERE event_object_table = 'job_queue';
   ```

2. **Check service role key:**
   ```sql
   SELECT 
     CASE 
       WHEN get_service_role_key() != '' THEN 'Configured ✓'
       ELSE 'Not configured ✗'
     END as status;
   ```

3. **Check pg_net extension:**
   ```sql
   SELECT * FROM pg_extension WHERE extname = 'pg_net';
   ```

### Edge Functions Not Receiving Requests

1. **Check webhook requests:**
   ```sql
   SELECT * FROM net._http_response 
   ORDER BY created DESC 
   LIMIT 10;
   ```

2. **Check Edge Function logs** in Supabase dashboard

3. **Verify Edge Function URLs** are correct in trigger functions

### Jobs Stuck in Pending

1. **Check webhook errors:**
   ```sql
   SELECT * FROM net._http_response 
   WHERE status_code >= 400 
   ORDER BY created DESC;
   ```

2. **Check Edge Function status** in dashboard

3. **Verify service role key** is correct

## 📊 Monitoring Dashboard Queries

### Webhook Health Overview

```sql
SELECT 
  DATE_TRUNC('hour', created) as hour,
  COUNT(*) as total_requests,
  COUNT(*) FILTER (WHERE status_code BETWEEN 200 AND 299) as successful,
  COUNT(*) FILTER (WHERE status_code >= 400) as failed,
  ROUND(100.0 * COUNT(*) FILTER (WHERE status_code BETWEEN 200 AND 299) / COUNT(*), 2) as success_rate
FROM net._http_response
WHERE created > NOW() - INTERVAL '24 hours'
GROUP BY hour
ORDER BY hour DESC;
```

### Job Processing Statistics

```sql
SELECT 
  queue_name,
  COUNT(*) as total_jobs,
  COUNT(*) FILTER (WHERE status = 'completed') as completed,
  COUNT(*) FILTER (WHERE status = 'failed') as failed,
  COUNT(*) FILTER (WHERE status = 'pending') as pending,
  COUNT(*) FILTER (WHERE status = 'processing') as processing,
  ROUND(AVG(EXTRACT(EPOCH FROM (completed_at - created_at))), 2) as avg_processing_seconds
FROM job_queue
WHERE created_at > NOW() - INTERVAL '24 hours'
GROUP BY queue_name;
```

## 🎯 Success Criteria

Your webhook setup is successful when:

- ✅ Jobs are automatically processed when inserted
- ✅ Edge Functions receive webhook requests
- ✅ Job status updates correctly (pending → processing → completed/failed)
- ✅ Error handling works correctly
- ✅ Webhook success rate > 95%
- ✅ Average processing time is acceptable
- ✅ No jobs stuck in pending/processing for extended periods

## 📚 Additional Resources

- **Webhook Setup Guide**: `supabase/WEBHOOK_SETUP.md`
- **Edge Functions Documentation**: `supabase/EDGE_FUNCTIONS_SETUP.md`
- **Supabase Webhooks Docs**: https://supabase.com/docs/guides/database/webhooks
- **pg_net Documentation**: https://supabase.com/docs/guides/database/extensions/pg_net

## 🚀 Ready to Go!

Your webhooks are configured and ready. Start testing with the queries above, and monitor the results to ensure everything is working as expected.

If you encounter any issues, refer to the troubleshooting section or check the webhook request logs in the `net._http_response` table.

