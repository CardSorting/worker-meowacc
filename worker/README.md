# Meowacc Worker Service

Cloud Run-compatible worker service for processing AI jobs from RabbitMQ queues.

## Overview

This worker service processes jobs from RabbitMQ queues (`ai.analyze` and `ai.generate`) using distributed locking for reliable job processing. It's designed to run on Google Cloud Run with:

- **Health check endpoints** for Cloud Run monitoring
- **Graceful shutdown** handling (SIGTERM)
- **Structured logging** (JSON format for Cloud Logging)
- **Automatic reconnection** and error recovery
- **Distributed locking** to prevent duplicate processing
- **Progress tracking** for long-running jobs

## Architecture

```
┌─────────────────┐
│  Main Service   │  Publishes jobs to RabbitMQ
│  (HTTP API)     │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│   RabbitMQ      │  Job queues (ai.analyze, ai.generate)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Worker Service │  Consumes and processes jobs
│  (Cloud Run)    │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│     Redis       │  Job status tracking & distributed locks
└─────────────────┘
```

## Features

### Job Processing
- **Analyze Jobs**: Process image analysis requests using Gemini API
- **Generate Jobs**: Process image generation requests using Gemini API
- **Automatic Retries**: Retry failed jobs with exponential backoff
- **Dead Letter Queue**: Failed jobs after max retries go to DLQ
- **Idempotency**: Prevents duplicate processing using idempotency keys

### Reliability
- **Distributed Locking**: Uses Redis for distributed locks to prevent duplicate processing
- **Status Tracking**: Real-time job status updates in Redis
- **Progress Updates**: Detailed progress tracking for long-running operations
- **Error Handling**: Comprehensive error handling with retry logic

### Cloud Run Integration
- **Health Checks**: `/health` and `/ready` endpoints for Cloud Run
- **Metrics**: `/metrics` endpoint for monitoring
- **Graceful Shutdown**: Handles SIGTERM signals properly
- **Structured Logging**: JSON logs for Cloud Logging integration

## Prerequisites

1. **Google Cloud Project** with billing enabled
2. **Cloud Run API** enabled
3. **Container Registry** or **Artifact Registry** access
4. **RabbitMQ** instance (CloudAMQP recommended)
5. **Redis** instance (Redis Cloud or Memorystore recommended)
6. **Gemini API Key** from Google AI Studio

## Environment Variables

Required environment variables:

```bash
# RabbitMQ connection
CLOUDAMQP_URL=amqps://user:password@host/vhost

# Redis connection
REDIS_URL=redis://host:port
# or
REDIS_URL=rediss://host:port  # for TLS

# Gemini API
GEMINI_API_KEY=your-REDACTED_SECRET

# Optional: Node environment
NODE_ENV=production

# Optional: Port (defaults to 8080)
PORT=8080
```

## Local Development

### Prerequisites
- Node.js 18+
- npm or yarn
- Docker (optional, for containerized testing)

### Setup

1. **Install dependencies** (from project root):
   ```bash
   npm install
   ```

2. **Set environment variables**:
   ```bash
   export CLOUDAMQP_URL=amqps://user:pass@host/vhost
   export REDIS_URL=redis://localhost:6379
   export GEMINI_API_KEY=your-api-key
   ```

3. **Build the project**:
   ```bash
   npm run build
   ```

4. **Run the worker**:
   ```bash
   node dist/worker/src/index.js
   ```

   Or use tsx for development:
   ```bash
   npx tsx worker/src/index.ts
   ```

### Testing Locally

The worker will:
- Connect to RabbitMQ and start consuming from `ai.analyze` and `ai.generate` queues
- Listen on port 8080 for health checks
- Process jobs as they arrive

You can test health endpoints:
```bash
curl http://localhost:8080/health
curl http://localhost:8080/ready
curl http://localhost:8080/metrics
```

## Deployment

### Option 1: Using Deployment Script

```bash
export GCP_PROJECT_ID=your-project-id
export CLOUDAMQP_URL=amqps://user:pass@host/vhost
export REDIS_URL=redis://host:port
export GEMINI_API_KEY=your-api-key

./worker/deploy.sh
```

### Option 2: Using Cloud Build

```bash
gcloud builds submit \
  --config worker/cloudbuild.yaml \
  --substitutions SHORT_SHA=$(git rev-parse --short HEAD),BRANCH_NAME=$(git branch --show-current)
```

### Option 3: Manual Deployment

1. **Build and push image**:
   ```bash
   docker build -f worker/Dockerfile -t gcr.io/PROJECT_ID/meowacc-worker:latest .
   docker push gcr.io/PROJECT_ID/meowacc-worker:latest
   ```

2. **Deploy to Cloud Run**:
   ```bash
   gcloud run deploy meowacc-worker \
     --image gcr.io/PROJECT_ID/meowacc-worker:latest \
     --platform managed \
     --region us-central1 \
     --no-allow-unauthenticated \
     --memory 2Gi \
     --cpu 2 \
     --timeout 900s \
     --max-instances 10 \
     --min-instances 1 \
     --concurrency 1 \
     --port 8080 \
     --health-check-path /health \
     --set-env-vars CLOUDAMQP_URL=...,REDIS_URL=...,GEMINI_API_KEY=...
   ```

## Cloud Run Configuration

### Important Settings

- **min-instances: 1**: Keep at least one instance running to process jobs continuously
- **max-instances: 10**: Scale up to 10 instances based on queue depth
- **concurrency: 1**: Process one request at a time per instance (workers are long-running)
- **timeout: 900s**: 15 minutes timeout for long-running AI jobs
- **memory: 2Gi**: Sufficient memory for AI processing
- **cpu: 2**: More CPU for faster processing

### Scaling

Cloud Run will automatically scale based on:
- Queue depth (if using Cloud Tasks integration)
- HTTP request load (for health checks)
- CPU and memory utilization

For better scaling control, consider:
- Using Cloud Tasks with Cloud Run jobs
- Monitoring queue depth and manually scaling
- Setting up alerts for queue depth

## Monitoring

### Health Checks

- **Liveness**: `GET /health` - Returns 200 if container is running
- **Readiness**: `GET /ready` - Returns 200 if service is ready (RabbitMQ, Redis connected)
- **Metrics**: `GET /metrics` - Returns detailed metrics (RabbitMQ, Redis, consumers)

### Logs

View logs in Cloud Console:
```bash
gcloud run services logs read meowacc-worker --region us-central1 --limit 50
```

Or in Cloud Console:
1. Go to Cloud Run → meowacc-worker → Logs

### Metrics to Monitor

- **Queue Depth**: Number of messages in queues
- **Processing Time**: Average time to process a job
- **Error Rate**: Percentage of failed jobs
- **Consumer Count**: Number of active consumers
- **Redis Health**: Redis connection status
- **RabbitMQ Health**: RabbitMQ connection status

## Troubleshooting

### Worker Not Processing Jobs

1. **Check RabbitMQ connection**:
   ```bash
   curl https://your-worker-url/ready
   ```
   Look for `rabbitmq: ok` in the response

2. **Check logs**:
   ```bash
   gcloud run services logs read meowacc-worker --region us-central1
   ```

3. **Verify queues exist**:
   - Check RabbitMQ management UI
   - Verify queue names: `ai.analyze`, `ai.generate`

### Jobs Stuck in Processing

1. **Check distributed locks**:
   - Locks expire after 5 minutes
   - If a worker crashes, lock will expire and job can be retried

2. **Check Redis connection**:
   - Verify Redis is accessible
   - Check Redis memory usage

### High Error Rate

1. **Check Gemini API**:
   - Verify API key is valid
   - Check rate limits
   - Monitor API response times

2. **Check resource limits**:
   - Increase memory if OOM errors
   - Increase CPU if processing is slow
   - Increase timeout if jobs are timing out

## Development

### Project Structure

```
worker/
├── src/
│   └── index.ts          # Main worker entry point
├── Dockerfile            # Container image definition
├── cloudbuild.yaml      # Cloud Build configuration
├── deploy.sh            # Deployment script
└── README.md           # This file
```

### Code Structure

- **Main Entry Point** (`worker/src/index.ts`):
  - Sets up Express server for health checks
  - Initializes RabbitMQ consumers
  - Handles graceful shutdown
  - Processes jobs with distributed locking

- **Job Processing**:
  - `processAnalyzeJob()`: Processes image analysis jobs
  - `processGenerateJob()`: Processes image generation jobs
  - `handleJobMessage()`: Main message handler with error handling

### Adding New Job Types

1. Add new queue in `src/services/rabbitmq.ts`
2. Add processing function in `worker/src/index.ts`
3. Update `handleJobMessage()` to handle new type
4. Deploy updated worker

## Best Practices

1. **Always use distributed locking** when processing jobs
2. **Update job status** before and after processing
3. **Handle errors gracefully** with retry logic
4. **Monitor queue depth** and scale workers accordingly
5. **Use structured logging** for better observability
6. **Set appropriate timeouts** for long-running jobs
7. **Keep min-instances > 0** for continuous processing

## Related Documentation

- [Main Service README](../README.md)
- [Worker Examples](../examples/README.md)
- [RabbitMQ Implementation](../REDIS_RABBITMQ_ALIGNMENT_SUMMARY.md)
- [Deployment Guide](../DEPLOYMENT.md)

## Support

For issues or questions:
1. Check logs: `gcloud run services logs read meowacc-worker`
2. Check health: `curl https://your-worker-url/ready`
3. Check metrics: `curl https://your-worker-url/metrics`

