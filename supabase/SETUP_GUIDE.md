# Complete Supabase Setup Guide

This guide walks you through the complete setup of Supabase for the meowacc backend, including database migrations, Edge Functions, and webhooks.

## Prerequisites

- Supabase account and project
- Supabase CLI (optional, for local development)
- PostgreSQL client tools (optional, for direct database access)
- Node.js and npm (for running scripts)

## Step 1: Get Supabase Credentials

1. Go to your Supabase project: https://app.supabase.com/project/ncfeqbpzbfvpnngpargs
2. Navigate to **Settings** → **API**
3. Copy the following:
   - **Project URL** → `SUPABASE_URL`
   - **service_role key** (secret) → `SUPABASE_SERVICE_ROLE_KEY`

⚠️ **Important**: Use the `service_role` key, not the `anon` key. The service role key bypasses Row Level Security (RLS) which is required for backend operations.

## Step 2: Set Environment Variables

Add to your `.env` file or Cloud Run secrets:

```bash
SUPABASE_URL=https://ncfeqbpzbfvpnngpargs.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here
```

## Step 3: Run Database Migrations

### Option A: Supabase Dashboard (Recommended)

1. Go to **SQL Editor** in Supabase dashboard
2. Run each migration file in order:
   - `supabase/migrations/001_create_tables.sql`
   - `supabase/migrations/002_create_rpc_functions.sql`
   - `supabase/migrations/003_create_cleanup_schedule.sql`

### Option B: Migration Script

```bash
# Set environment variables
export SUPABASE_URL=https://ncfeqbpzbfvpnngpargs.supabase.co
export SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# Run migrations
./supabase/run-migrations.sh
```

### Option C: Supabase CLI

```bash
# Install Supabase CLI
npm install -g supabase

# Login
supabase login

# Link to your project
supabase link --project-ref ncfeqbpzbfvpnngpargs

# Push migrations
supabase db push
```

### Verify Migrations

After running migrations, verify they were applied:

```sql
-- Check tables exist
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
  AND table_name IN ('jobs', 'job_queue', 'idempotency_keys', 'job_metadata');

-- Check functions exist
SELECT routine_name 
FROM information_schema.routines 
WHERE routine_schema = 'public' 
  AND routine_name IN (
    'dequeue_job', 
    'complete_job', 
    'fail_job', 
    'get_queue_depth', 
    'create_job_atomically',
    'cleanup_expired_rows'
  );
```

## Step 4: Deploy Edge Functions

### Deploy All Functions

```bash
cd supabase
./deploy-functions.sh
```

### Deploy Individual Functions

```bash
# Install Supabase CLI if not already installed
npm install -g supabase

# Login
supabase login

# Deploy functions
supabase functions deploy process-analyze-job --project-ref ncfeqbpzbfvpnngpargs
supabase functions deploy process-generate-job --project-ref ncfeqbpzbfvpnngpargs
supabase functions deploy cleanup-expired-jobs --project-ref ncfeqbpzbfvpnngpargs
```

### Set Edge Function Environment Variables

In Supabase Dashboard → **Edge Functions** → **Settings**:

- `GEMINI_API_KEY` - Your Gemini API key (required for process-analyze-job and process-generate-job)
- `SUPABASE_URL` - Auto-set by Supabase
- `SUPABASE_SERVICE_ROLE_KEY` - Auto-set by Supabase

## Step 5: Set Up Database Webhooks

See detailed instructions in `supabase/WEBHOOK_SETUP.md`.

Quick setup:

1. Go to **Database** → **Webhooks** in Supabase dashboard
2. Create webhook for `process-analyze-job`:
   - Table: `job_queue`
   - Event: `INSERT`
   - URL: `https://ncfeqbpzbfvpnngpargs.supabase.co/functions/v1/process-analyze-job`
   - Filter: `queue_name = 'ai.analyze' AND status = 'pending'`
   - Headers: `Authorization: Bearer {service_role_key}`
3. Create webhook for `process-generate-job`:
   - Same as above but URL: `process-generate-job`
   - Filter: `queue_name = 'ai.generate' AND status = 'pending'`

## Step 6: Set Up Automatic Cleanup

### Option A: pg_cron (Recommended if available)

The migration `003_create_cleanup_schedule.sql` sets up automatic cleanup using `pg_cron`. This runs every hour automatically.

### Option B: Edge Function with Cron Trigger

1. Deploy `cleanup-expired-jobs` Edge Function (already done in Step 4)
2. Set up cron trigger in Supabase Dashboard:
   - Go to **Database** → **Cron Jobs**
   - Create new cron job:
     - Schedule: `0 * * * *` (every hour)
     - SQL: `SELECT net.http_post(url := 'https://ncfeqbpzbfvpnngpargs.supabase.co/functions/v1/cleanup-expired-jobs', headers := '{"Authorization": "Bearer YOUR_SERVICE_ROLE_KEY"}'::jsonb);`

### Option C: External Cron Job

Set up external cron job to call cleanup endpoint:

```bash
# Add to crontab
0 * * * * curl -X POST https://ncfeqbpzbfvpnngpargs.supabase.co/functions/v1/cleanup-expired-jobs \
  -H "Authorization: Bearer YOUR_SERVICE_ROLE_KEY"
```

## Step 7: Verify Setup

### Test Job Submission

```bash
# Submit a test analysis job
curl -X POST https://your-api-url/v1/ai/analyze \
  -H "Content-Type: application/json" \
  -d '{"image": "base64-encoded-image"}'
```

### Check Job Status

```bash
# Get job status (replace JOB_ID with actual job ID)
curl https://your-api-url/v1/ai/jobs/JOB_ID
```

### Monitor in Supabase Dashboard

1. **Table Editor** → `jobs` - See job status
2. **Table Editor** → `job_queue` - See queue status
3. **Edge Functions** → **Logs** - See function invocations
4. **Database** → **Webhooks** - See webhook activity

## Step 8: Configure Backend

Ensure your backend has the correct environment variables:

```bash
# Required
SUPABASE_URL=https://ncfeqbpzbfvpnngpargs.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# Optional (for monitoring)
NODE_ENV=production
```

## Troubleshooting

### Database Connection Issues

**Error**: `Supabase circuit breaker is open`

**Solution**:
1. Check `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are set correctly
2. Verify Supabase project is active
3. Check network connectivity
4. Wait for circuit breaker timeout (60 seconds)

### Jobs Not Processing

**Symptoms**: Jobs stuck in `pending` status

**Solutions**:
1. Check webhook configuration in Supabase dashboard
2. Verify Edge Functions are deployed
3. Check Edge Function logs for errors
4. Verify `GEMINI_API_KEY` is set in Edge Function settings
5. Check webhook filters match job criteria

### Function Errors

**Symptoms**: Edge Functions failing

**Solutions**:
1. Check Edge Function logs in Supabase dashboard
2. Verify environment variables are set
3. Check function code for errors
4. Verify database functions exist (run migrations)

### Performance Issues

**Symptoms**: Slow queries or high latency

**Solutions**:
1. Check indexes are created (they should be automatic)
2. Monitor query performance in Supabase dashboard
3. Consider adding additional indexes if needed
4. Check connection pool settings
5. Monitor Supabase project usage limits

## Next Steps

1. **Monitor**: Set up alerts for errors and performance issues
2. **Optimize**: Monitor query performance and optimize as needed
3. **Scale**: Monitor usage and scale Supabase plan if needed
4. **Backup**: Ensure Supabase backups are configured
5. **Documentation**: Keep this guide updated as setup changes

## Support

- Supabase Docs: https://supabase.com/docs
- Supabase Dashboard: https://app.supabase.com/project/ncfeqbpzbfvpnngpargs
- Migration Issues: Check logs in Cloud Run or Supabase dashboard
- Edge Function Issues: Check Edge Functions logs in Supabase dashboard

## Checklist

- [ ] Supabase credentials obtained
- [ ] Environment variables set
- [ ] Database migrations run
- [ ] Edge Functions deployed
- [ ] Edge Function environment variables set
- [ ] Database webhooks configured
- [ ] Automatic cleanup set up
- [ ] Test job submitted and processed
- [ ] Monitoring configured
- [ ] Documentation reviewed

