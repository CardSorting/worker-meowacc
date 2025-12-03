# Supabase Queue Migration Guide

This document describes the migration from RabbitMQ/CloudAMQP to Supabase Postgres-based queue.

## Overview

The backend has been migrated from RabbitMQ to a **Supabase Postgres-based queue** for:
- **Job queuing** - All jobs are now stored in Supabase `job_queue` table
- **Job processing** - Workers poll the queue using `SELECT FOR UPDATE SKIP LOCKED`
- **Concurrent processing** - Multiple workers can process jobs concurrently
- **Automatic retries** - Built-in retry logic with configurable max retries
- **Priority support** - Jobs can have priorities (0-10)

## Benefits

1. **No separate service** - No need for RabbitMQ/CloudAMQP instance
2. **Better observability** - View jobs directly in Supabase dashboard
3. **SQL queries** - Can query queue by status, priority, correlation ID, etc.
4. **ACID guarantees** - Postgres provides transactional guarantees
5. **Automatic cleanup** - TTL-based expiration handled by database
6. **Cost savings** - One less service to pay for

## Architecture

### Before (RabbitMQ)
```
Client → Backend → RabbitMQ → Worker
                ↓
              Redis (job status)
```

### After (Supabase Queue)
```
Client → Backend → Supabase (job_queue + jobs) → Worker
```

## How It Works

1. **Publishing Jobs**: Jobs are inserted into `job_queue` table
2. **Dequeuing Jobs**: Workers call `dequeue_job()` function which:
   - Uses `SELECT FOR UPDATE SKIP LOCKED` for concurrent access
   - Locks the job for processing
   - Returns the job to the worker
3. **Processing**: Worker processes the job
4. **Completion**: Worker calls `complete_job()` or `fail_job()`

## Setup

### 1. Database Migrations

The database migrations have already been applied. The following were created:

- **`job_queue`** table - Stores queued jobs
- **`dequeue_job()`** function - Atomically dequeues next job
- **`complete_job()`** function - Marks job as completed
- **`fail_job()`** function - Marks job as failed (with retry logic)
- **`get_queue_depth()`** function - Returns number of pending jobs

### 2. Environment Variables

No new environment variables needed! The queue uses the same Supabase credentials:

```bash
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

**Optional**: Remove `CLOUDAMQP_URL` (no longer needed)

### 3. Verify Migration

Check that the queue is working:

```bash
# Check health endpoint
curl https://your-api-url/ready

# Should show:
# {
#   "status": "ready",
#   "checks": {
#     "b2": "ok",
#     "supabase": "ok",
#     "queue": "ok"
#   }
# }
```

## Code Changes

### Services Updated

1. **`src/services/queue.ts`** - New Supabase queue service
2. **`src/index.ts`** - Updated to use Supabase queue instead of RabbitMQ
3. **Database functions** - New Postgres functions for queue operations

### Key Differences

#### Publishing Jobs

**Before (RabbitMQ):**
```typescript
const jobId = await rabbitMQ.publishJob('ai.analyze', payload, 10, idempotencyKey, correlationId);
```

**After (Supabase Queue):**
```typescript
const jobId = await supabaseQueue.publish('ai.analyze', payload, {
  priority: 10,
  idempotencyKey,
  correlationId,
});
```

#### Consuming Jobs

**Before (RabbitMQ):**
```typescript
await rabbitMQ.consume('ai.analyze', async (message) => {
  // Process message
});
```

**After (Supabase Queue):**
```typescript
await supabaseQueue.consume('ai.analyze', async (message) => {
  // Process message
  // Job is automatically marked as completed/failed
}, {
  pollInterval: 1000, // Poll every 1 second
  concurrency: 2, // Process 2 jobs concurrently
});
```

#### Queue Depth

**Before (RabbitMQ):**
```typescript
const depth = await rabbitMQ.getQueueDepth('ai.analyze');
```

**After (Supabase Queue):**
```typescript
const depth = await supabaseQueue.getQueueDepth('ai.analyze');
```

## Worker Implementation

### Basic Worker

```typescript
import { supabaseQueue } from './services/queue.js';

// Start consuming from queue
await supabaseQueue.consume('ai.analyze', async (message) => {
  const { jobId, payload } = message;
  
  try {
    // Process job
    const result = await processJob(payload);
    
    // Job is automatically marked as completed
    // (or call supabaseQueue.complete(jobId, result) explicitly)
  } catch (error) {
    // Job is automatically marked as failed
    // (or call supabaseQueue.fail(jobId, error.message, shouldRetry) explicitly)
    throw error; // Re-throw to trigger automatic failure handling
  }
}, {
  pollInterval: 1000, // Poll every 1 second
  concurrency: 2, // Process 2 jobs concurrently
});
```

### Advanced Worker with Manual Control

```typescript
await supabaseQueue.consume('ai.generate', async (message) => {
  const { jobId, payload } = message;
  
  try {
    // Update job status manually
    await jobStatus.setStatus(jobId, 'processing');
    
    // Process job
    const result = await processJob(payload);
    
    // Mark as completed manually
    await supabaseQueue.complete(jobId, result);
    await jobStatus.setStatus(jobId, 'completed', result);
  } catch (error) {
    // Determine if should retry
    const shouldRetry = error.status === 429 || error.status === 503;
    
    // Mark as failed manually
    await supabaseQueue.fail(jobId, error.message, shouldRetry);
    await jobStatus.setStatus(jobId, 'failed', undefined, error.message);
  }
});
```

## Performance Considerations

### Polling Interval

- **Default**: 1000ms (1 second)
- **High throughput**: 500ms (0.5 seconds)
- **Low latency**: 100ms (0.1 seconds) - be careful with database load

### Concurrency

- **Default**: 1 (process one job at a time)
- **High throughput**: 2-5 (process multiple jobs concurrently)
- **CPU-bound**: Match to CPU cores

### Lock Timeout

- **Default**: 300 seconds (5 minutes)
- Jobs are automatically unlocked if worker crashes
- Adjust based on your longest-running job

## Monitoring

### Supabase Dashboard

View queue in real-time:
1. Go to **Table Editor** → **job_queue**
2. Filter by `queue_name`, `status`, `priority`, etc.
3. See job payloads, errors, and retry counts

### Metrics Endpoint

```bash
curl https://your-api-url/metrics
```

Returns queue metrics:
- Pending jobs count
- Processing jobs count
- Completed/failed counts
- Queue depth per queue

### Diagnostics Endpoint

```bash
curl https://your-api-url/v1/diagnostics/queue
```

Returns detailed queue diagnostics:
- Queue metrics per queue
- Supabase health
- Circuit breaker status
- Recommendations

## Troubleshooting

### Jobs Not Processing

**Symptoms**: Jobs stuck in `pending` status

**Solutions**:
1. Check workers are running and consuming
2. Verify `SUPABASE_SERVICE_ROLE_KEY` is set correctly
3. Check Supabase logs for errors
4. Verify RLS policies allow service role access

### High Database Load

**Symptoms**: Slow queries, connection timeouts

**Solutions**:
1. Increase polling interval (reduce frequency)
2. Reduce concurrency (process fewer jobs at once)
3. Add database connection pooling
4. Monitor Supabase dashboard for query performance

### Jobs Stuck in Processing

**Symptoms**: Jobs in `processing` status for too long

**Solutions**:
1. Check `locked_at` - stale locks are auto-released after 5 minutes
2. Verify workers are running
3. Check for worker crashes
4. Manually reset: `UPDATE job_queue SET status = 'pending', locked_at = NULL WHERE job_id = ?`

### Duplicate Processing

**Symptoms**: Same job processed multiple times

**Solutions**:
1. This shouldn't happen with `SELECT FOR UPDATE SKIP LOCKED`
2. Check for multiple workers consuming same queue
3. Verify idempotency keys are set correctly
4. Check for race conditions in worker code

## Migration Checklist

- [x] Database tables and functions created
- [x] Supabase queue service implemented
- [x] Backend updated to use Supabase queue
- [x] Health checks updated
- [x] Metrics endpoint updated
- [x] Environment variables documented
- [ ] Update worker code to use Supabase queue
- [ ] Deploy to staging and test
- [ ] Monitor queue performance
- [ ] Deploy to production
- [ ] Remove RabbitMQ/CloudAMQP instance (optional)

## Rollback Plan

If you need to rollback to RabbitMQ:

1. Set `CLOUDAMQP_URL` environment variable
2. Revert code changes (use git)
3. Restart services

However, note that new code paths use Supabase queue, so full rollback requires code changes.

## Performance Comparison

### RabbitMQ
- **Latency**: ~1-5ms (very fast)
- **Throughput**: Very high (millions of messages/second)
- **Cost**: Separate service (CloudAMQP ~$20/month+)
- **Complexity**: Requires separate infrastructure

### Supabase Queue
- **Latency**: ~10-50ms (acceptable for most use cases)
- **Throughput**: High (thousands of jobs/second per queue)
- **Cost**: Included with Supabase (free tier available)
- **Complexity**: Single database, simpler architecture

## Next Steps

1. **Update worker code** to use Supabase queue
2. **Test locally** with Supabase credentials
3. **Deploy to staging** and verify all jobs work
4. **Monitor metrics** for any issues
5. **Remove RabbitMQ** once confident (optional)

## Support

- Supabase Docs: https://supabase.com/docs
- Supabase Dashboard: https://app.supabase.com/project/ncfeqbpzbfvpnngpargs
- Queue Issues: Check logs in Cloud Run or Supabase dashboard

