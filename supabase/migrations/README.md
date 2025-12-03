# Supabase Database Migrations

This directory contains SQL migration files for setting up the Supabase database schema and functions.

## Migration Files

### 001_create_tables.sql
Creates all base tables:
- `jobs` - Job status and results
- `job_queue` - Queue for pending jobs
- `idempotency_keys` - Idempotency key mapping
- `job_metadata` - Additional job metadata

Also includes:
- Indexes for performance
- Row Level Security (RLS) policies
- Automatic cleanup function
- Updated timestamp trigger

### 002_create_rpc_functions.sql
Creates all RPC functions used by the application:
- `dequeue_job()` - Atomically dequeue next job
- `complete_job()` - Mark job as completed
- `fail_job()` - Mark job as failed with retry logic
- `get_queue_depth()` - Get pending job count
- `create_job_atomically()` - Atomic job creation with idempotency
- `pg_try_advisory_xact_lock()` - Helper for distributed locking

### 003_create_cleanup_schedule.sql
Sets up automatic cleanup for expired rows:
- Uses `pg_cron` extension for scheduled jobs
- Runs cleanup every hour
- Deletes expired rows from all tables

## Running Migrations

### Option 1: MCP (Model Context Protocol) - Recommended

If you have an AI assistant with MCP Supabase access:

```bash
# Run the MCP migration helper
./supabase/run-migrations-mcp.sh

# Then ask your AI assistant:
# "Apply Supabase migrations for project ncfeqbpzbfvpnngpargs"
```

The AI assistant will use `mcp_supabase_apply_migration` to apply each migration automatically.

See `../MCP_MIGRATION_GUIDE.md` for detailed instructions.

### Option 2: Supabase Dashboard

1. Go to your Supabase project: https://app.supabase.com/project/ncfeqbpzbfvpnngpargs
2. Navigate to **SQL Editor**
3. Copy and paste each migration file in order
4. Run each migration

### Option 3: Supabase CLI

```bash
# Install Supabase CLI
npm install -g supabase

# Login
supabase login

# Link to your project
supabase link --project-ref ncfeqbpzbfvpnngpargs

# Run migrations
supabase db push
```

### Option 4: psql (Direct Connection)

```bash
# Get connection string from Supabase Dashboard → Settings → Database
psql "postgresql://postgres:[PASSWORD]@[HOST]:5432/postgres" < supabase/migrations/001_create_tables.sql
psql "postgresql://postgres:[PASSWORD]@[HOST]:5432/postgres" < supabase/migrations/002_create_rpc_functions.sql
psql "postgresql://postgres:[PASSWORD]@[HOST]:5432/postgres" < supabase/migrations/003_create_cleanup_schedule.sql
```

### Option 5: Using Migration Script

```bash
# Run the migration script
./supabase/run-migrations.sh
```

## Verification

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

-- Check indexes
SELECT indexname 
FROM pg_indexes 
WHERE schemaname = 'public' 
  AND tablename IN ('jobs', 'job_queue', 'idempotency_keys', 'job_metadata');
```

## Rollback

If you need to rollback migrations:

```sql
-- Drop functions
DROP FUNCTION IF EXISTS dequeue_job(TEXT, TEXT, INTEGER);
DROP FUNCTION IF EXISTS complete_job(TEXT, JSONB);
DROP FUNCTION IF EXISTS fail_job(TEXT, TEXT, BOOLEAN);
DROP FUNCTION IF EXISTS get_queue_depth(TEXT);
DROP FUNCTION IF EXISTS create_job_atomically(TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, INTEGER, JSONB, INTEGER, INTEGER, INTEGER);
DROP FUNCTION IF EXISTS cleanup_expired_rows();
DROP FUNCTION IF EXISTS update_updated_at_column();
DROP FUNCTION IF EXISTS pg_try_advisory_xact_lock(BIGINT);
DROP FUNCTION IF EXISTS pg_try_advisory_xact_lock_int(INTEGER);

-- Drop tables (WARNING: This will delete all data!)
DROP TABLE IF EXISTS job_metadata CASCADE;
DROP TABLE IF EXISTS idempotency_keys CASCADE;
DROP TABLE IF EXISTS job_queue CASCADE;
DROP TABLE IF EXISTS jobs CASCADE;

-- Drop cron job
SELECT cron.unschedule('cleanup-expired-jobs');
```

## Notes

- **Order matters**: Run migrations in numerical order (001, 002, 003)
- **Idempotent**: Migrations use `IF NOT EXISTS` and `CREATE OR REPLACE` to be safe to run multiple times
- **Data loss**: Running migrations will NOT delete existing data (unless you drop tables)
- **RLS**: Row Level Security is enabled but service role bypasses it
- **Cleanup**: Automatic cleanup runs every hour via pg_cron

## Troubleshooting

### pg_cron not available
If `pg_cron` extension is not available:
1. Use Supabase Edge Function with scheduled trigger
2. Set up external cron job
3. Use Supabase Database Webhooks

### Function already exists
If you get "function already exists" errors:
- This is normal - migrations use `CREATE OR REPLACE`
- The function will be updated with latest definition

### Permission errors
If you get permission errors:
- Ensure you're using service role key
- Check RLS policies if using anon key
- Verify database user has necessary permissions

