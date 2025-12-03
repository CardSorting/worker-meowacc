# Apply Supabase Migrations

The migrations are ready but too large to apply directly via MCP. Here are the recommended ways to apply them:

## Option 1: Supabase Dashboard (Recommended)

1. Go to your Supabase project: https://supabase.com/dashboard/project/ncfeqbpzbfvpnngpargs
2. Navigate to **SQL Editor**
3. Copy and paste each migration file in order:
   - `supabase/migrations/004_performance_optimizations.sql`
   - `supabase/migrations/005_production_rls_policies.sql`
   - `supabase/migrations/006_optimize_rpc_functions.sql`
4. Run each migration one at a time

## Option 2: Supabase CLI

If you have Supabase CLI installed:

```bash
cd /Users/bozoegg/Desktop/meowacc

# Link to your project (if not already linked)
supabase link --project-ref ncfeqbpzbfvpnngpargs

# Push all migrations
supabase db push
```

## Option 3: Direct SQL Execution via MCP (Smaller chunks)

The migrations can be applied in smaller chunks if needed. The current files are:
- **004_performance_optimizations.sql** - Performance indexes and monitoring functions
- **005_production_rls_policies.sql** - Security policies and audit logging
- **006_optimize_rpc_functions.sql** - Optimized RPC functions

## Migration Order

Apply in this exact order:

1. ✅ `001_create_tables.sql` (already applied)
2. ✅ `002_create_rpc_functions.sql` (already applied)
3. ✅ `003_add_user_accounts.sql` (already applied)
4. ✅ `003_create_cleanup_schedule.sql` (already applied)
5. ⭐ **`004_performance_optimizations.sql`** - NEW
6. ⭐ **`005_production_rls_policies.sql`** - NEW
7. ⭐ **`006_optimize_rpc_functions.sql`** - NEW

## Verification

After applying migrations, verify with:

```sql
-- Check indexes were created
SELECT indexname FROM pg_indexes 
WHERE schemaname = 'public' 
AND tablename IN ('jobs', 'job_queue')
ORDER BY indexname;

-- Check monitoring functions exist
SELECT proname FROM pg_proc 
WHERE proname IN (
    'get_slow_queries',
    'get_table_stats',
    'get_index_stats',
    'get_connection_stats',
    'vacuum_analyze_job_tables'
);

-- Check RLS policies
SELECT schemaname, tablename, policyname 
FROM pg_policies 
WHERE schemaname = 'public';
```

## Important Notes

- The migrations have been fixed to remove `NOW()` from index predicates (not allowed)
- The GIN index on text expressions has been removed (requires operator class)
- All migrations use `IF NOT EXISTS` so they're safe to run multiple times
- The migrations are backward compatible

