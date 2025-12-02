# Worker Examples

This directory contains example worker implementations demonstrating how to use the improved workflow with distributed locking.

## Files

- **`worker-example.ts`** - Full-featured worker implementation with:
  - Distributed locking using `processWithLock()`
  - Error handling and retry logic
  - Idempotency checks
  - Multiple queue support
  - Graceful shutdown

- **`worker-simple.ts`** - Minimal implementation showing the essential code

## Quick Start

### Prerequisites

1. Set up environment variables:
   ```bash
   export CLOUDAMQP_URL=amqps://user:pass@host/vhost
   export REDIS_URL=rediss://default:password@host:port
   ```

2. Install dependencies (if not already installed):
   ```bash
   npm install
   ```

### Running the Worker

#### Option 1: Using the Full Example

```typescript
import { startWorkers } from './examples/worker-example.js';

startWorkers();
```

#### Option 2: Using the Simple Example

```typescript
import { startWorker } from './examples/worker-simple.js';

startWorker();
```

#### Option 3: Custom Implementation

```typescript
import { rabbitMQ, JobMessage } from './src/services/rabbitmq.js';
import { jobStatus } from './src/services/jobStatus.js';
import * as amqp from 'amqplib';

async function handleMessage(
  message: JobMessage,
  rawMessage: amqp.ConsumeMessage
): Promise<void> {
  const { jobId } = message;

  await jobStatus.processWithLock(jobId, async (job) => {
    // Your processing logic here
    const result = await processJob(message);
    await jobStatus.setStatus(jobId, 'completed', result);
  });
}

await rabbitMQ.connect();
await rabbitMQ.consume('ai.analyze', handleMessage, {
  prefetch: 2,
  maxRetries: 3,
});
```

## Key Features

### 1. Distributed Locking

The `processWithLock()` method automatically:
- Acquires a distributed lock before processing
- Sets job status to 'processing'
- Releases the lock after completion or error
- Prevents duplicate processing across multiple workers

### 2. Automatic Status Management

- Status is automatically set to 'processing' when lock is acquired
- Status is automatically set to 'failed' on error
- You only need to set status to 'completed' manually

### 3. Error Handling

- Errors are automatically caught and status is updated
- Lock is always released, even on error
- Retry logic is handled by RabbitMQ service

### 4. Direct Redis Updates

- No HTTP calls needed
- Faster status updates
- Better scalability

## Configuration Options

### Prefetch

Set based on your processing capacity:

```typescript
// For fast jobs (analysis)
prefetch: 2  // Process 2 messages concurrently

// For slow jobs (generation)
prefetch: 1  // Process 1 message at a time
```

### Retry Configuration

```typescript
{
  maxRetries: 3,      // Maximum retry attempts
  retryDelay: 1000,   // Initial delay (ms)
  retryBackoff: 2,    // Exponential backoff multiplier
}
```

## Best Practices

1. **Always use `processWithLock()`** for job processing
2. **Set prefetch to match your concurrency** capacity
3. **Handle errors appropriately** - let RabbitMQ handle retries
4. **Use idempotency checks** for additional safety
5. **Monitor lock acquisition failures** - may indicate issues

## Troubleshooting

### Lock Acquisition Failures

If you see frequent lock acquisition failures:
- Check Redis connectivity
- Verify lock TTL is appropriate for your processing time
- Consider increasing lock timeout

### Duplicate Processing

If jobs are being processed multiple times:
- Ensure all workers use `processWithLock()`
- Check that idempotency keys are being used correctly
- Verify Redis is accessible from all workers

### Status Not Updating

If job status is not updating:
- Check Redis connectivity
- Verify job ID is correct
- Check for errors in processing function

## Monitoring

Track these metrics:
- Lock acquisition success rate
- Processing time
- Error rates
- Queue depths

## See Also

- [WORKFLOW_IMPROVEMENTS.md](../WORKFLOW_IMPROVEMENTS.md) - Detailed documentation
- [REDIS_RABBITMQ_WORKFLOW_ANALYSIS.md](../REDIS_RABBITMQ_WORKFLOW_ANALYSIS.md) - Analysis document

