# Supabase Migration Guide

This document describes the migration from Redis to Supabase for job status tracking and idempotency management.

## Overview

The backend has been migrated from Redis to Supabase Postgres for:
- **Job status tracking** - All job states are now stored in Supabase
- **Idempotency keys** - Deduplication is handled by Supabase
- **Distributed locking** - Uses Postgres advisory locks instead of Redis locks
- **Job metadata** - Additional job information stored in Supabase

## Benefits

1. **Better data persistence** - Postgres provides ACID guarantees and better data durability
2. **SQL queries** - Can query jobs by correlation ID, status, type, etc. with SQL
3. **Automatic cleanup** - TTL-based expiration handled by database
4. **Better observability** - Can use Supabase dashboard to inspect jobs
5. **No separate Redis instance** - One less service to manage

## Setup

### 1. Get Supabase Credentials

1. Go to your Supabase project: https://app.supabase.com/project/ncfeqbpzbfvpnngpargs
2. Navigate to **Settings** → **API**
3. Copy:
   - **Project URL** → `SUPABASE_URL`
   - **service_role key** (secret) → `SUPABASE_SERVICE_ROLE_KEY`

⚠️ **Important**: Use the `service_role` key, not the `anon` key. The service role key bypasses Row Level Security (RLS) which is required for backend operations.

### 2. Set Environment Variables

Add to your `.env` file or Cloud Run secrets:

```bash
SUPABASE_URL=https://ncfeqbpzbfvpnngpargs.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here
```

### 3. Database Migrations

The database migrations have already been applied. The following tables were created:

- **`jobs`** - Stores job status, progress, and metadata
- **`idempotency_keys`** - Maps idempotency keys to job IDs
- **`job_metadata`** - Additional job metadata

All tables have:
- Automatic expiration via `expires_at` column
- Indexes for fast lookups
- Row Level Security (RLS) enabled (service role bypasses)

### 4. Verify Migration

Check that Supabase is working:

```bash
# Check health endpoint
curl https://your-api-url/ready

# Should show:
# {
#   "status": "ready",
#   "checks": {
#     "b2": "ok",
#     "rabbitmq": "ok",
#     "supabase": "ok"
#   }
# }
```

## Code Changes

### Services Updated

1. **`src/services/supabase.ts`** - New Supabase service with circuit breaker
2. **`src/services/idempotency.ts`** - Now uses Supabase instead of Redis
3. **`src/services/jobStatus.ts`** - Now uses Supabase instead of Redis
4. **`src/index.ts`** - Updated health checks and metrics

### Key Differences

#### Idempotency

**Before (Redis):**
```typescript
const existingJobId = await redis.get(`idempotency:${key}`);
```

**After (Supabase):**
```typescript
const existingJobId = await getExistingJobId(idempotencyKey);
// Queries: SELECT job_id FROM idempotency_keys WHERE key_hash = ? AND expires_at > NOW()
```

#### Job Status

**Before (Redis):**
```typescript
await redis.setex(`job:${jobId}`, ttl, JSON.stringify(job));
```

**After (Supabase):**
```typescript
await jobStatus.setStatus(jobId, 'completed', result);
// Uses: INSERT/UPDATE on jobs table
```

#### Distributed Locking

**Before (Redis):**
```typescript
await redis.setex(`lock:${resourceId}`, ttl, lockValue);
```

**After (Supabase):**
```typescript
await DistributedLock.withLock(resourceId, async () => {
  // Uses Postgres advisory locks
});
```

## Backward Compatibility

The API remains **100% backward compatible**. All endpoints work the same way:

- `POST /v1/ai/analyze` - Still works
- `POST /v1/ai/generate` - Still works
- `GET /v1/ai/jobs/:jobId` - Still works
- `GET /v1/ai/jobs/correlation/:correlationId` - Still works

## Monitoring

### Supabase Dashboard

View jobs in real-time:
1. Go to **Table Editor** → **jobs**
2. Filter by status, type, correlation_id, etc.
3. See job progress, errors, and results

### Metrics Endpoint

```bash
curl https://your-api-url/metrics
```

Returns Supabase metrics:
- Query count and latency
- Circuit breaker status
- Connection health

## Troubleshooting

### Supabase Connection Issues

**Error**: `Supabase circuit breaker is open`

**Solution**: 
1. Check `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are set correctly
2. Verify Supabase project is active
3. Check network connectivity

### Job Not Found

**Error**: Job created but not found in Supabase

**Solution**:
1. Check job expiration (`expires_at` column)
2. Verify RLS policies allow service role access
3. Check Supabase logs in dashboard

### Performance Issues

If queries are slow:
1. Check indexes are created (they should be automatic)
2. Monitor query performance in Supabase dashboard
3. Consider adding additional indexes if needed

## Migration Checklist

- [x] Database tables created
- [x] Supabase service implemented
- [x] Idempotency service migrated
- [x] Job status service migrated
- [x] Health checks updated
- [x] Metrics endpoint updated
- [x] Environment variables documented
- [ ] Deploy to staging and test
- [ ] Deploy to production
- [ ] Monitor for issues
- [ ] Remove Redis dependencies (optional)

## Rollback Plan

If you need to rollback to Redis:

1. Set `REDIS_URL` environment variable
2. The code will fall back to Redis if Supabase is unavailable
3. However, new code paths use Supabase, so full rollback requires code changes

## Next Steps

1. **Test locally** with Supabase credentials
2. **Deploy to staging** and verify all jobs work
3. **Monitor metrics** for any issues
4. **Remove Redis** once confident (optional)

## Support

- Supabase Docs: https://supabase.com/docs
- Supabase Dashboard: https://app.supabase.com/project/ncfeqbpzbfvpnngpargs
- Migration Issues: Check logs in Cloud Run or Supabase dashboard

