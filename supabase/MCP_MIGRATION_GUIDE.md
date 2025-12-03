# MCP Migration Guide

This guide explains how to use MCP (Model Context Protocol) Supabase tools to apply database migrations.

## Overview

MCP Supabase tools allow you to apply migrations directly through an AI assistant, eliminating the need for manual SQL execution or CLI tools.

## Prerequisites

- Supabase project with MCP access
- AI assistant with MCP Supabase tools enabled
- Project ID: `ncfeqbpzbfvpnngpargs` (or your project ID)

## Migration Status

✅ **Migration 001**: `001_create_tables_fixed` - Applied successfully
✅ **Migration 002**: `002_create_rpc_functions_fixed` - Applied successfully  
✅ **Migration 003**: `003_create_cleanup_schedule` - Applied successfully

## Using MCP Tools

### Apply Migrations via AI Assistant

Simply ask your AI assistant:
```
"Apply Supabase migrations for project ncfeqbpzbfvpnngpargs"
```

The AI assistant will:
1. Read migration files
2. Apply them using `mcp_supabase_apply_migration`
3. Verify success
4. Report any errors

### Manual MCP Tool Usage

If you have direct MCP access, you can use:

```typescript
// Apply a migration
await mcp_supabase_apply_migration({
  project_id: 'ncfeqbpzbfvpnngpargs',
  name: '001_create_tables',
  query: '-- SQL migration content...'
});
```

### Check Migration Status

```typescript
// List all migrations
await mcp_supabase_list_migrations({
  project_id: 'ncfeqbpzbfvpnngpargs'
});

// List tables
await mcp_supabase_list_tables({
  project_id: 'ncfeqbpzbfvpnngpargs'
});
```

## Migration Files

All migration files are in `supabase/migrations/`:

1. **001_create_tables.sql** - Creates tables, indexes, RLS, cleanup function
2. **002_create_rpc_functions.sql** - Creates all RPC functions
3. **003_create_cleanup_schedule.sql** - Sets up automatic cleanup

## Verification

After applying migrations, verify:

```sql
-- Check tables
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' 
  AND table_name IN ('jobs', 'job_queue', 'idempotency_keys', 'job_metadata');

-- Check functions
SELECT routine_name FROM information_schema.routines 
WHERE routine_schema = 'public' 
  AND routine_name IN (
    'dequeue_job', 'complete_job', 'fail_job', 
    'get_queue_depth', 'create_job_atomically', 'cleanup_expired_rows'
  );
```

## Benefits of MCP Migrations

1. **No Manual SQL Execution** - AI assistant handles it
2. **Error Handling** - Automatic retry and error reporting
3. **Version Control** - Migrations tracked in Supabase
4. **Idempotent** - Safe to run multiple times
5. **Documented** - Migration history preserved

## Troubleshooting

### Migration Already Exists

If a migration with the same name exists:
- Use a different name (e.g., `001_create_tables_v2`)
- Or drop the existing migration first

### Function Signature Conflicts

If functions exist with different signatures:
- The migration includes `DROP FUNCTION IF EXISTS` statements
- Functions are recreated with correct signatures

### pg_cron Not Available

If `pg_cron` extension is not available:
- Migration will fail on that step
- Use alternative cleanup methods (Edge Function, external cron)

## Next Steps

After migrations are applied:

1. ✅ Verify tables and functions exist
2. ✅ Deploy Edge Functions (`./deploy-functions.sh`)
3. ✅ Set up webhooks (see `WEBHOOK_SETUP.md`)
4. ✅ Configure environment variables
5. ✅ Test with sample jobs

## Support

- MCP Supabase Docs: See MCP tool documentation
- Supabase Dashboard: https://app.supabase.com/project/ncfeqbpzbfvpnngpargs
- Migration Issues: Check Supabase migration logs

