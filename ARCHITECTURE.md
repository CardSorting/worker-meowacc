# Architecture Overview

This document describes the complete architecture of the meowacc backend after migrating to Supabase.

## High-Level Architecture

```
┌─────────┐
│ Client  │
└────┬────┘
     │
     ▼
┌─────────────────┐
│  Backend API    │  (Cloud Run)
│  (Express.js)   │
└────┬────────────┘
     │
     ▼
┌─────────────────────────────────────┐
│         Supabase Postgres          │
│  ┌─────────────┐  ┌─────────────┐ │
│  │ job_queue   │  │    jobs     │ │
│  │ (queue)     │  │  (status)   │ │
│  └──────┬──────┘  └─────────────┘ │
│         │                          │
│  ┌──────▼──────────────────────┐  │
│  │  Database Webhook/Trigger   │  │
│  └──────┬──────────────────────┘  │
└─────────┼─────────────────────────┘
          │
          ▼
┌─────────────────────────┐
│  Supabase Edge Function │
│  (process-analyze-job)  │
│  (process-generate-job)  │
└────┬────────────────────┘
     │
     ▼
┌─────────────┐
│ Gemini API  │
└─────────────┘
```

## Components

### 1. Backend API (Cloud Run)

**Location**: `/src/index.ts`

**Responsibilities**:
- Accept HTTP requests from clients
- Validate and sanitize input
- Create jobs in Supabase queue
- Track job status
- Return job IDs and status

**Endpoints**:
- `POST /v1/ai/analyze` - Submit analysis job
- `POST /v1/ai/generate` - Submit generation job
- `GET /v1/ai/jobs/:jobId` - Get job status
- `GET /v1/ai/jobs/correlation/:correlationId` - Get jobs by correlation ID
- `GET /health` - Health check
- `GET /ready` - Readiness check
- `GET /metrics` - Metrics endpoint

### 2. Supabase Database

**Tables**:

#### `job_queue`
Stores queued jobs waiting to be processed.

**Columns**:
- `id` - UUID primary key
- `job_id` - Unique job identifier
- `queue_name` - Queue name (`ai.analyze` or `ai.generate`)
- `payload` - JSONB job payload
- `priority` - Job priority (0-10)
- `status` - Job status (`pending`, `processing`, `completed`, `failed`)
- `idempotency_key` - For deduplication
- `correlation_id` - For tracking related jobs
- `retry_count` - Number of retry attempts
- `max_retries` - Maximum retries allowed
- `expires_at` - TTL for automatic cleanup

#### `jobs`
Stores job status and results.

**Columns**:
- `id` - UUID primary key
- `job_id` - Unique job identifier
- `status` - Job status
- `type` - Job type (`analyze` or `generate`)
- `result` - JSONB result data
- `error` - Error message if failed
- `progress` - JSONB progress tracking
- `correlation_id` - For tracking related jobs
- `expires_at` - TTL for automatic cleanup

#### `idempotency_keys`
Maps idempotency keys to job IDs for deduplication.

**Columns**:
- `key_hash` - SHA256 hash of idempotency key
- `job_id` - Associated job ID
- `expires_at` - TTL for automatic cleanup

#### `job_metadata`
Stores additional job metadata.

**Columns**:
- `job_id` - Unique job identifier
- `metadata` - JSONB metadata
- `expires_at` - TTL for automatic cleanup

**Functions**:
- `dequeue_job()` - Atomically dequeues next job
- `complete_job()` - Marks job as completed
- `fail_job()` - Marks job as failed (with retry logic)
- `get_queue_depth()` - Returns pending job count
- `create_job_atomically()` - Atomically creates job with idempotency check

### 3. Supabase Edge Functions

**Location**: `/supabase/functions/`

**Functions**:

#### `process-analyze-job`
Processes image analysis jobs.

**Trigger**: Database webhook on `job_queue` INSERT where `queue_name = 'ai.analyze'`

**Process**:
1. Receives job from webhook
2. Updates job status to `processing`
3. Calls Gemini API for analysis
4. Updates job status to `completed` with result
5. Marks queue job as completed

#### `process-generate-job`
Processes image generation jobs.

**Trigger**: Database webhook on `job_queue` INSERT where `queue_name = 'ai.generate'`

**Process**:
1. Receives job from webhook
2. Updates job status to `processing`
3. Calls Gemini API for image generation
4. Updates job status to `completed` with result
5. Marks queue job as completed

### 4. Database Webhooks

**Configuration**: Supabase Dashboard → Database → Webhooks

**Purpose**: Automatically invoke Edge Functions when jobs are queued.

**Setup**:
- Table: `job_queue`
- Event: `INSERT`
- URL: Edge Function endpoint
- Method: `POST`
- Headers: Authorization with service role key
- Filter: Based on `queue_name`

## Data Flow

### Job Submission Flow

1. **Client** sends request to Backend API
2. **Backend** validates request and generates idempotency key
3. **Backend** checks for existing job (idempotency)
4. **Backend** creates job in `job_queue` table
5. **Backend** creates job status in `jobs` table
6. **Database webhook** triggers Edge Function
7. **Edge Function** processes job
8. **Edge Function** updates job status
9. **Client** polls for job status
10. **Backend** returns job result

### Error Handling Flow

1. **Edge Function** encounters error
2. **Edge Function** calls `fail_job()` with retry flag
3. **Database** checks retry count
4. **If retries left**: Job reset to `pending` status
5. **If no retries**: Job marked as `failed`
6. **Client** receives error in job status

## Scalability

### Horizontal Scaling

- **Backend API**: Cloud Run auto-scales based on traffic
- **Edge Functions**: Supabase auto-scales based on invocations
- **Database**: Supabase handles connection pooling

### Vertical Scaling

- **Backend API**: Configure CPU/memory in Cloud Run
- **Edge Functions**: Automatic (no configuration needed)
- **Database**: Supabase handles (upgrade plan if needed)

## Performance

### Latency

- **Job submission**: ~50-100ms (API + database)
- **Job processing**: ~2-5s (Gemini API)
- **Status polling**: ~50-100ms (database query)

### Throughput

- **Job submission**: 1000+ jobs/second (limited by API)
- **Job processing**: Limited by Gemini API rate limits
- **Concurrent processing**: Unlimited (Edge Functions scale automatically)

## Monitoring

### Metrics

- **Backend**: Cloud Run metrics (requests, latency, errors)
- **Edge Functions**: Supabase dashboard (invocations, errors, duration)
- **Database**: Supabase dashboard (queries, connections, performance)

### Logging

- **Backend**: Cloud Run logs (structured JSON)
- **Edge Functions**: Supabase Edge Functions logs
- **Database**: Supabase database logs

### Alerts

Set up alerts for:
- High error rates
- Slow response times
- Queue depth exceeding threshold
- Edge Function failures

## Security

### Authentication

- **Backend API**: Public (rate-limited)
- **Edge Functions**: Service role key (internal)
- **Database**: Service role key (internal)

### Data Protection

- **Input validation**: All inputs validated and sanitized
- **SQL injection**: Parameterized queries only
- **XSS protection**: Input sanitization
- **Rate limiting**: Express rate limiter

### Secrets Management

- **Environment variables**: Stored in Cloud Run secrets
- **Supabase keys**: Stored in Supabase dashboard
- **Gemini API key**: Stored in Edge Function environment

## Cost Optimization

### Current Costs

- **Cloud Run**: Pay per request (~$0.40/million requests)
- **Supabase**: Free tier or Pro ($25/month)
- **Edge Functions**: Free tier (500K invocations/month)
- **Gemini API**: Pay per token

### Optimization Strategies

1. **Caching**: Cache job results for idempotent requests
2. **Batch processing**: Process multiple jobs in one function call
3. **Queue prioritization**: Process high-priority jobs first
4. **TTL management**: Clean up expired jobs automatically

## Disaster Recovery

### Backup Strategy

- **Database**: Supabase automatic backups
- **Code**: Git repository
- **Configuration**: Environment variables in Cloud Run

### Recovery Procedures

1. **Database failure**: Restore from Supabase backup
2. **Edge Function failure**: Redeploy from Git
3. **API failure**: Cloud Run auto-restarts
4. **Data loss**: Replay from backup

## Future Improvements

1. **Streaming responses**: For long-running jobs
2. **WebSocket support**: Real-time job status updates
3. **Batch processing**: Process multiple jobs together
4. **Advanced retry logic**: Exponential backoff, circuit breakers
5. **Job scheduling**: Schedule jobs for future execution
6. **Priority queues**: Multiple priority levels
7. **Dead letter queue**: Separate queue for failed jobs

