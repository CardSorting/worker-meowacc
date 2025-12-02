# Worker Service Workflow

This document describes the complete workflow of the meowacc worker service, from job submission to completion.

## Workflow Overview

```
┌──────────────┐
│   Client     │
│  (Frontend)  │
└──────┬───────┘
       │
       │ POST /v1/ai/analyze
       │ POST /v1/ai/generate
       ▼
┌─────────────────────────────────┐
│      Main Service (API)         │
│  - Validates request            │
│  - Generates idempotency key     │
│  - Creates job in Redis         │
│  - Publishes to RabbitMQ         │
└──────────────┬──────────────────┘
               │
               │ Publishes message
               ▼
┌─────────────────────────────────┐
│         RabbitMQ Queue           │
│  - ai.analyze                    │
│  - ai.generate                   │
│  - ai.dlq (dead letter queue)    │
└──────────────┬──────────────────┘
               │
               │ Consumes message
               ▼
┌─────────────────────────────────┐
│      Worker Service              │
│  - Consumes from queue           │
│  - Acquires distributed lock    │
│  - Processes job                 │
│  - Updates status in Redis       │
│  - Acknowledges message           │
└──────────────┬──────────────────┘
               │
               │ Updates status
               ▼
┌─────────────────────────────────┐
│         Redis                    │
│  - Job status tracking           │
│  - Distributed locks             │
│  - Idempotency keys              │
└─────────────────────────────────┘
```

## Detailed Workflow Steps

### 1. Job Submission (Main Service)

**Endpoint**: `POST /v1/ai/analyze` or `POST /v1/ai/generate`

**Steps**:
1. Client sends request with image/prompt
2. Service validates input
3. Service generates idempotency key from input
4. Service checks Redis for existing job (idempotency)
5. If job exists and not failed, return existing job
6. Service publishes message to RabbitMQ queue
7. Service creates job entry in Redis atomically
8. Service returns job ID and status to client

**Response**:
```json
{
  "jobId": "uuid",
  "status": "pending",
  "estimatedWait": 30,
  "queuePosition": 0
}
```

### 2. Message Queue (RabbitMQ)

**Queue Configuration**:
- **ai.analyze**: Image analysis jobs
- **ai.generate**: Image generation jobs
- **ai.dlq**: Dead letter queue for failed jobs

**Message Format**:
```json
{
  "jobId": "uuid",
  "idempotencyKey": "hash",
  "correlationId": "request-id",
  "type": "analyze" | "generate",
  "payload": {
    "image": "base64...",
    "prompt": "...",
    ...
  },
  "timestamp": "ISO-8601"
}
```

**Queue Features**:
- Persistent messages (survive broker restart)
- Priority support (0-10)
- Dead letter exchange for failed jobs
- Message TTL (5 minutes)
- Max queue length (10,000 messages)

### 3. Worker Processing

**Consumer Setup**:
- **Prefetch**: Number of unacknowledged messages per consumer
- **Concurrency**: Number of concurrent processors
- **Auto-ack**: false (manual acknowledgment)

**Processing Flow**:

1. **Message Received**
   - Worker receives message from queue
   - Parses and validates message structure
   - Checks for duplicate processing (idempotency key)

2. **Distributed Lock**
   - Acquires Redis lock: `job:process:{jobId}`
   - Lock TTL: 5 minutes (auto-expires if worker crashes)
   - Timeout: 5 seconds (fails fast if lock unavailable)

3. **Status Check**
   - Gets current job status from Redis
   - If already completed, returns existing result (idempotent)
   - If already processing, throws error (duplicate)
   - If failed/cancelled, throws error

4. **Status Update: Processing**
   - Updates job status to "processing"
   - Sets startedAt timestamp
   - Uses optimistic locking (version numbers)

5. **Job Processing**
   - **Analyze Job**:
     - Updates progress: preparing (10%)
     - Calls Gemini API for analysis
     - Updates progress: calling_api (30%)
     - Processes response
     - Updates progress: processing_response (70%)
     - Finalizes result
     - Updates progress: finalizing (90%)
   
   - **Generate Job**:
     - Updates progress: preparing (10%)
     - Calls Gemini API for generation
     - Updates progress: calling_api (30%)
     - Processes response
     - Updates progress: processing_response (70%)
     - Finalizes result
     - Updates progress: finalizing (90%)

6. **Status Update: Completed**
   - Updates job status to "completed"
   - Sets completedAt timestamp
   - Stores result in Redis
   - Marks idempotency key as processed
   - Calculates total duration

7. **Message Acknowledgment**
   - Acknowledges message to RabbitMQ
   - Releases distributed lock
   - Updates metrics

### 4. Error Handling

**Retryable Errors**:
- Rate limit errors (429)
- Timeout errors (ETIMEDOUT)
- Network errors (ECONNRESET, ECONNREFUSED)
- Server errors (500, 502, 503)
- RabbitMQ connection errors

**Non-Retryable Errors**:
- Validation errors (400)
- Authentication errors (401)
- Authorization errors (403)
- Invalid job type

**Retry Logic**:
1. Check retry count (message header + job retry count)
2. If retryable and under max retries:
   - Reject message with requeue=true
   - RabbitMQ will redeliver with backoff
   - Increment retry count in headers
3. If non-retryable or max retries exceeded:
   - Reject message with requeue=false
   - Message goes to dead letter queue (DLQ)
   - Update job status to "failed"

**Error Recovery**:
- If worker crashes during processing:
  - Distributed lock expires (5 minutes)
  - Job status remains "processing"
  - Message is redelivered by RabbitMQ
  - New worker acquires lock and processes

### 5. Status Tracking (Redis)

**Job Status States**:
- **pending**: Job created, waiting in queue
- **processing**: Job being processed by worker
- **completed**: Job finished successfully
- **failed**: Job failed after max retries
- **cancelled**: Job cancelled by user

**Job Data Structure**:
```json
{
  "jobId": "uuid",
  "status": "processing",
  "type": "analyze",
  "createdAt": "ISO-8601",
  "startedAt": "ISO-8601",
  "completedAt": "ISO-8601",
  "result": {...},
  "error": "...",
  "progress": {
    "stage": "calling_api",
    "progress": 30,
    "message": "...",
    "lastUpdated": "ISO-8601"
  },
  "retryCount": 0,
  "apiCallDuration": 1234,
  "totalDuration": 5678,
  "version": 1
}
```

**TTL**: 24 hours (automatic cleanup)

### 6. Client Polling

**Endpoint**: `GET /v1/ai/jobs/:jobId`

**Response**:
```json
{
  "jobId": "uuid",
  "status": "processing",
  "progress": {
    "stage": "calling_api",
    "progress": 30,
    "message": "Calling Gemini API..."
  },
  "queuePosition": 0,
  "estimatedWait": 0
}
```

**Polling Strategy**:
- Poll every 2-5 seconds while status is "pending" or "processing"
- Stop polling when status is "completed" or "failed"
- Handle rate limiting (429) with exponential backoff

## Distributed Locking

**Purpose**: Prevent duplicate processing when multiple workers consume the same message.

**Implementation**:
- Redis SETNX with expiration
- Lock key: `job:process:{jobId}`
- Lock TTL: 5 minutes
- Lock timeout: 5 seconds (fail fast)

**Lock Lifecycle**:
1. Worker acquires lock before processing
2. Lock held during entire processing
3. Lock released on completion or error
4. Lock auto-expires if worker crashes

## Idempotency

**Purpose**: Prevent duplicate jobs for the same input.

**Implementation**:
- Idempotency key: hash of input (image, prompt)
- Stored in Redis: `idempotency:{key}` → `{jobId}`
- Checked before creating new job
- Marked as processed after job completes

**Flow**:
1. Generate idempotency key from input
2. Check Redis for existing job
3. If exists and not failed, return existing job
4. If not exists, create new job
5. After completion, mark key as processed

## Monitoring

### Health Checks

**Liveness**: `GET /health`
- Returns 200 if container is running
- Used by Cloud Run to detect crashed containers

**Readiness**: `GET /ready`
- Returns 200 if service is ready:
  - RabbitMQ connected
  - Redis connected
  - Consumers active
- Used by Cloud Run to route traffic

**Metrics**: `GET /metrics`
- RabbitMQ metrics (connection, queues, consumers)
- Redis metrics (connection, operations)
- Worker metrics (active consumers, processing stats)

### Key Metrics

- **Queue Depth**: Number of messages in queue
- **Processing Time**: Average time to process job
- **Error Rate**: Percentage of failed jobs
- **Consumer Count**: Number of active consumers
- **Lock Contention**: Number of lock acquisition failures

## Scaling

### Horizontal Scaling

- **Min Instances**: 1 (keep workers running)
- **Max Instances**: 10 (scale based on queue depth)
- **Concurrency**: 1 per instance (long-running jobs)

### Auto-scaling Triggers

- Queue depth increases
- Processing time increases
- Error rate increases
- CPU/memory utilization

### Manual Scaling

```bash
gcloud run services update meowacc-worker \
  --min-instances 2 \
  --max-instances 20 \
  --region us-central1
```

## Best Practices

1. **Always use distributed locking** when processing jobs
2. **Update job status** before and after processing
3. **Handle errors gracefully** with retry logic
4. **Monitor queue depth** and scale workers accordingly
5. **Use structured logging** for better observability
6. **Set appropriate timeouts** for long-running jobs
7. **Keep min-instances > 0** for continuous processing
8. **Monitor DLQ** for failed jobs that need investigation

