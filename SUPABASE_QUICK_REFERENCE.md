# Supabase Services - Quick Reference

Quick reference guide for using the enhanced Supabase services.

## Table of Contents

1. [Supabase Service](#supabase-service)
2. [Cache Service](#cache-service)
3. [Storage Service](#storage-service)
4. [Queue Service](#queue-service)
5. [Metrics Service](#metrics-service)
6. [Idempotency Service](#idempotency-service)
7. [Job Status Service](#job-status-service)

---

## Supabase Service

### Basic Usage

```typescript
import { SupabaseService } from './services/supabase.js';

const client = SupabaseService.getInstance();
if (!client) {
  throw new Error('Supabase not configured');
}
```

### Execute with Circuit Breaker

```typescript
const result = await SupabaseService.executeWithCircuitBreaker(
  async () => client.from('jobs').select('*').eq('job_id', jobId),
  'getJob'
);
```

### Batch Queries

```typescript
const results = await SupabaseService.executeBatch([
  { query: () => client.from('jobs').select('*').eq('job_id', id1), name: 'getJob1' },
  { query: () => client.from('jobs').select('*').eq('job_id', id2), name: 'getJob2' },
], { continueOnError: true });
```

### Get Metrics

```typescript
// Basic metrics
const metrics = SupabaseService.getMetrics();

// Detailed metrics with statistics
const detailed = SupabaseService.getDetailedMetrics();
// Returns: successRate, averageLatencyMs, minLatencyMs, maxLatencyMs, 
//          slowQueryRate, totalQueries, etc.
```

### Health Check

```typescript
const isHealthy = await SupabaseService.isHealthy();
const ready = await SupabaseService.waitForHealthy(30000);
```

---

## Cache Service

### Basic Operations

```typescript
import { cacheService } from './services/cache.js';

// Set with TTL (default: 5 minutes)
cacheService.set('key', value, 300000);

// Get
const value = cacheService.get<string>('key');

// Check existence
if (cacheService.has('key')) {
  // ...
}

// Delete
cacheService.delete('key');

// Clear all
cacheService.clear();
```

### Get or Set Pattern

```typescript
const value = await cacheService.getOrSet(
  'cache-key',
  async () => {
    // Expensive operation
    return await fetchFromDatabase();
  },
  600000 // 10 minutes TTL
);
```

### Metrics

```typescript
const metrics = cacheService.getMetrics();
// { hits, misses, evictions, entries, hitRate }

const size = cacheService.size();
```

---

## Storage Service

### Upload File

```typescript
import { StorageService } from './services/storage.js';

const result = await StorageService.uploadFile(
  userId,
  file,
  {
    timestamp: new Date().toISOString(),
    tags: 'upload',
  },
  {
    maxRetries: 3,
    retryDelay: 1000,
  }
);
```

### Get File (Cached)

```typescript
const file = await StorageService.getFile(userId, fileId);
// Automatically cached for 5 minutes
```

### Delete File

```typescript
await StorageService.deleteFile(userId, fileId);
// Automatically invalidates cache
```

### Get User Files

```typescript
const files = await StorageService.getUserFiles(userId, 50, 0);
```

### Get Storage Quota

```typescript
const quota = await StorageService.getUserStorageQuota(userId);
// { quotaBytes, usedBytes, availableBytes, fileCount, usagePercent }
```

### Get Signed URL

```typescript
const signedUrl = await StorageService.getSignedUrl(userId, fileId, 3600);
```

---

## Queue Service

### Publish Job

```typescript
import { supabaseQueue } from './services/queue.js';

const jobId = await supabaseQueue.publish('ai.analyze', payload, {
  priority: 5,
  idempotencyKey: 'unique-key',
  maxRetries: 3,
  userId: userId,
});
```

### Dequeue Job

```typescript
const message = await supabaseQueue.dequeue('ai.analyze', workerId);
if (message) {
  // Process message
  await supabaseQueue.complete(message.jobId, result);
}
```

### Fail Job (with DLQ)

```typescript
const result = await supabaseQueue.fail(
  jobId,
  errorMessage,
  shouldRetry,
  errorStack,
  { context: 'additional info' }
);
// result.movedToDLQ === true if moved to dead letter queue
```

### Dead Letter Queue Operations

```typescript
// Get DLQ items
const dlqItems = await supabaseQueue.getDLQItems('ai.analyze', 50, 0);

// Reprocess failed job
const { newJobId, queueName } = await supabaseQueue.reprocessDLQItem(dlqId);

// Get DLQ statistics
const stats = await supabaseQueue.getDLQStats('ai.analyze', 24);
```

### Queue Metrics

```typescript
const metrics = await supabaseQueue.getQueueMetrics('ai.analyze');
// { pending, processing, completed, failed, total }

const depth = await supabaseQueue.getQueueDepth('ai.analyze');
```

---

## Metrics Service

### Record Metrics

```typescript
import { metricsService } from './services/metrics.js';

// Query latency
metricsService.recordQueryLatency('get_job', 150, { jobId });

// Storage operation
metricsService.recordStorageLatency('upload_file', 1200, { userId });

// Queue operation
metricsService.recordQueueLatency('dequeue_job', 50, { queue: 'ai.analyze' });

// Queue depth
metricsService.recordQueueDepth('ai.analyze', 42);

// Errors
metricsService.recordError('network_error', 'timeout', { queue: 'ai.analyze' });

// Cache operations
metricsService.recordCacheOperation('hit', 'cache-key');
metricsService.recordCacheOperation('miss', 'cache-key');
```

### Structured Logging

```typescript
metricsService.log('info', 'Job started', {
  jobId,
  userId,
  operation: 'analyze',
});

metricsService.log('error', 'Job failed', {
  jobId,
  error: error.message,
  stack: error.stack,
});
```

### Measure Execution Time

```typescript
import { measureExecution } from './services/metrics.js';

const result = await measureExecution(
  'process_job',
  'queue_operation',
  async () => {
    return await processJob(jobId);
  },
  { jobId, userId }
);
```

### Get Metrics Summary

```typescript
const summary = await metricsService.getMetricsSummary(
  'query_latency',
  'get_job',
  24 // hours back
);
// Returns: { avgValue, minValue, maxValue, p50Value, p95Value, p99Value, count }
```

---

## Idempotency Service

### Generate Key

```typescript
import { generateIdempotencyKey } from './services/idempotency.js';

const key = generateIdempotencyKey(image, customPrompt, logContent, mode);
```

### Check Existing Job

```typescript
import { getExistingJobId } from './services/idempotency.js';

const existingJobId = await getExistingJobId(idempotencyKey);
if (existingJobId) {
  // Job already exists
}
```

### Store Idempotency Key

```typescript
import { storeIdempotencyKey } from './services/idempotency.js';

await storeIdempotencyKey(idempotencyKey, jobId, 3600); // 1 hour TTL
```

### Atomic Job Creation

```typescript
import { createJobAtomically } from './services/idempotency.js';

const result = await createJobAtomically(
  idempotencyKey,
  jobId,
  'analyze',
  metadata,
  {
    idempotencyTTL: 3600,
    jobTTL: 86400,
    maxRetries: 2,
  }
);
// result.created === true if new job, false if existing
```

### Distributed Lock

```typescript
import { DistributedLock } from './services/idempotency.js';

await DistributedLock.withLock(
  `resource:${resourceId}`,
  async () => {
    // Critical section
  },
  { lockTTL: 30000, timeout: 5000 }
);
```

---

## Job Status Service

### Create Job

```typescript
import { jobStatus } from './services/jobStatus.js';

const job = await jobStatus.create(jobId, 'analyze', correlationId);
```

### Get Job

```typescript
const job = await jobStatus.get(jobId);
```

### Update Job

```typescript
await jobStatus.update(jobId, {
  status: 'processing',
  startedAt: new Date().toISOString(),
}, expectedVersion); // Optimistic locking
```

### Set Status

```typescript
await jobStatus.setStatus(jobId, 'completed', result);
await jobStatus.setStatus(jobId, 'failed', undefined, errorMessage);
```

### Update Progress

```typescript
await jobStatus.updateProgress(jobId, {
  stage: 'calling_api',
  progress: 50,
  message: 'Processing...',
});
```

### Get by Correlation ID

```typescript
const jobs = await jobStatus.getByCorrelationId(correlationId);
```

### Batch Get

```typescript
const jobs = await jobStatus.getMany([jobId1, jobId2, jobId3]);
// Returns Map<jobId, JobInfo>
```

### Process with Lock

```typescript
await jobStatus.processWithLock(jobId, async (job) => {
  // Process job - automatically handles status updates
});
```

---

## Common Patterns

### Pattern: Cached Database Query

```typescript
const cacheKey = `job:${jobId}`;
const job = await cacheService.getOrSet(
  cacheKey,
  async () => {
    const result = await jobStatus.get(jobId);
    if (!result) throw new Error('Job not found');
    return result;
  },
  300000 // 5 minutes
);
```

### Pattern: Batch Status Check

```typescript
const jobIds = ['job1', 'job2', 'job3'];
const results = await SupabaseService.executeBatch(
  jobIds.map(jobId => ({
    query: () => jobStatus.get(jobId),
    name: `getJob_${jobId}`,
  }))
);
```

### Pattern: Tracked Operation

```typescript
const result = await measureExecution(
  'upload_file',
  'storage_operation',
  async () => {
    metricsService.log('info', 'Starting file upload', { userId, fileSize });
    const result = await StorageService.uploadFile(userId, file);
    metricsService.log('info', 'File upload completed', { userId, fileId: result.fileId });
    return result;
  },
  { userId }
);
```

### Pattern: Queue with Error Handling

```typescript
const message = await supabaseQueue.dequeue('ai.analyze');
if (message) {
  try {
    await processMessage(message);
    await supabaseQueue.complete(message.jobId);
  } catch (error) {
    const shouldRetry = isRetryableError(error);
    const result = await supabaseQueue.fail(
      message.jobId,
      error.message,
      shouldRetry,
      error.stack
    );
    if (result.movedToDLQ) {
      metricsService.log('warn', 'Job moved to DLQ', { jobId: message.jobId, error: error.message });
    }
  }
}
```

---

## Error Handling

### Retryable Errors

- Network errors (ECONNRESET, ETIMEDOUT, etc.)
- HTTP 429 (Rate limit)
- HTTP 503 (Service unavailable)
- HTTP 502/504 (Gateway errors)

### Non-Retryable Errors

- HTTP 400 (Bad request)
- HTTP 401/403 (Authentication/Authorization)
- Validation errors
- Business logic errors

---

## Performance Tips

1. **Use caching** for frequently accessed, rarely changed data
2. **Batch queries** when fetching multiple items
3. **Use appropriate TTLs** - shorter for volatile data
4. **Monitor metrics** regularly for optimization opportunities
5. **Review DLQ** to identify and fix recurring issues
6. **Track slow queries** and optimize them

---

## Migration Checklist

- [ ] Run migration `007_advanced_features.sql`
- [ ] Update code to use new features gradually
- [ ] Add metrics recording to critical paths
- [ ] Enable caching for frequently accessed data
- [ ] Set up DLQ monitoring
- [ ] Configure metric retention policies
- [ ] Test error handling and recovery paths

---

## Support

- **Documentation**: See `SUPABASE_BEST_PRACTICES.md` and `SUPABASE_FURTHER_IMPROVEMENTS.md`
- **Migration Guide**: See migration files in `supabase/migrations/`
- **Best Practices**: Follow patterns in this guide

