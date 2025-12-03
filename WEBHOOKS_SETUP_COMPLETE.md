# Webhooks Setup Complete ✅

Database webhooks have been successfully set up via MCP to automatically trigger Edge Functions when jobs are queued.

## What Was Done

### ✅ Migration Applied
- **Migration**: `008_setup_webhooks.sql`
- **Status**: Successfully applied to database
- **Location**: `supabase/migrations/008_setup_webhooks.sql`

### ✅ Webhook Triggers Created

Two webhook triggers have been created:

1. **`webhook_analyze_job_trigger`**
   - Triggers on: `INSERT` into `job_queue`
   - Condition: `queue_name = 'ai.analyze' AND status = 'pending'`
   - Calls: `process-analyze-job` Edge Function

2. **`webhook_generate_job_trigger`**
   - Triggers on: `INSERT` into `job_queue`
   - Condition: `queue_name = 'ai.generate' AND status = 'pending'`
   - Calls: `process-generate-job` Edge Function

### ✅ Helper Functions Created

- **`get_service_role_key()`**: Retrieves service role key from database configuration
- **`trigger_webhook_analyze_job()`**: Trigger function for analyze jobs
- **`trigger_webhook_generate_job()`**: Trigger function for generate jobs

## Next Step: Configure Service Role Key

The webhooks need the service role key to authenticate with Edge Functions. Set it up using one of these methods:

### Option 1: Using the Setup Script (Recommended)

```bash
# Get your service role key from:
# https://app.supabase.com/project/ncfeqbpzbfvpnngpargs/settings/api

# Run the setup script
./supabase/setup-webhook-service-key.sh YOUR_SERVICE_ROLE_KEY
```

### Option 2: Using Supabase SQL Editor

1. Go to: https://app.supabase.com/project/ncfeqbpzbfvpnngpargs
2. Navigate to **SQL Editor**
3. Get your service role key from **Settings** → **API**
4. Run this SQL:

```sql
ALTER DATABASE postgres SET app.service_role_key = 'your-service-role-key-here';
```

### Option 3: Using psql

```bash
psql "postgresql://postgres:[password]@db.ncfeqbpzbfvpnngpargs.supabase.co:5432/postgres" \
  -c "ALTER DATABASE postgres SET app.service_role_key = 'your-service-role-key-here';"
```

## Verification

After setting the service role key, verify the webhooks are working:

```sql
-- Check triggers exist
SELECT trigger_name, event_manipulation, event_object_table
FROM information_schema.triggers 
WHERE event_object_table = 'job_queue' AND trigger_name LIKE '%webhook%';

-- Test by inserting a job (webhook will trigger automatically)
INSERT INTO job_queue (job_id, queue_name, payload, status)
VALUES ('test-job-123', 'ai.analyze', '{"test": true}'::jsonb, 'pending');
```

Then check:
- Edge Functions logs in Supabase dashboard
- Job status should update automatically
- Webhook requests in `net._http_response` table

## How It Works

1. **Job Inserted**: When a job is inserted into `job_queue` with `status = 'pending'`
2. **Trigger Fires**: The appropriate webhook trigger fires based on `queue_name`
3. **HTTP Request**: Trigger function uses `pg_net.http_post` to asynchronously call the Edge Function
4. **Edge Function Processes**: Edge Function receives the job and processes it
5. **Job Updated**: Edge Function updates the job status in the database

## Monitoring

### View Webhook Requests

```sql
-- View recent webhook requests
SELECT * FROM net._http_response 
ORDER BY created DESC 
LIMIT 20;

-- View failed requests
SELECT * FROM net._http_response 
WHERE status_code >= 400 OR error_msg IS NOT NULL
ORDER BY created DESC;
```

### View Trigger Logs

Check Postgres logs in Supabase dashboard for trigger warnings/errors.

## Files Created

- `supabase/migrations/008_setup_webhooks.sql` - Migration file
- `supabase/setup-webhook-service-key.sh` - Setup script for service role key
- `supabase/WEBHOOK_SETUP.md` - Updated documentation

## Troubleshooting

### Webhooks Not Triggering

1. Verify service role key is set:
   ```sql
   SELECT current_setting('app.service_role_key', true);
   ```

2. Check triggers exist:
   ```sql
   SELECT * FROM information_schema.triggers 
   WHERE event_object_table = 'job_queue';
   ```

3. Check `pg_net` extension is enabled:
   ```sql
   SELECT * FROM pg_extension WHERE extname = 'pg_net';
   ```

### Edge Function Not Receiving Requests

1. Check Edge Functions are deployed
2. Verify Edge Function URLs are correct
3. Check `net._http_response` table for error messages
4. Verify service role key is correct

### Service Role Key Not Working

- Make sure you're using the **service_role** key (not anon key)
- Key should start with `eyJ...` (JWT format)
- Get it from: Settings → API → service_role (secret)

## Support

- Webhook Documentation: `supabase/WEBHOOK_SETUP.md`
- Supabase Docs: https://supabase.com/docs/guides/database/webhooks
- Project Dashboard: https://app.supabase.com/project/ncfeqbpzbfvpnngpargs

