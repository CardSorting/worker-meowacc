# Meowacc Backblaze Upload Service

Cloud Run service that handles file uploads and securely stores them in Backblaze B2 storage.

## Features

- Accepts multipart/form-data uploads
- Secure server-side Backblaze B2 integration
- Automatic file naming with UUID
- Metadata storage (timestamp, client version, tags)
- CORS support with configurable origins
- Health check endpoints (liveness and readiness)
- **Industry best practices for Cloud Run:**
  - Structured JSON logging with severity levels
  - Graceful shutdown handling (SIGTERM)
  - Security headers middleware
  - Request ID tracking for observability
  - Rate limiting protection
  - Input validation and sanitization
  - Comprehensive error handling
  - Multi-stage Docker builds
  - Non-root container user
  - Separate readiness/liveness probes

## Prerequisites

- Google Cloud SDK installed and configured
- Backblaze B2 account with:
  - Application Key ID
  - Application Key
  - Bucket ID and Name

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Create a `.env` file based on `.env.example`:

```bash
cp .env.example .env
```

Fill in your Backblaze B2 credentials:
- `B2_KEY_ID`: Your B2 application key ID (required)
- `B2_APP_KEY`: Your B2 application key (required)
- `B2_BUCKET_ID`: Your B2 bucket ID (required)
- `B2_BUCKET`: Your B2 bucket name (optional, defaults to 'meowacc-archive')
- `B2_ENDPOINT`: B2 API endpoint URL (optional, auto-detected if not provided)
- `B2_REGION`: B2 region (optional)
- `B2_PUBLIC_URL`: Public URL base for uploaded files (optional)
- `ALLOWED_ORIGINS`: Comma-separated list of allowed CORS origins
- `MAX_FILE_SIZE`: Maximum file size in bytes (optional, defaults to 10MB)
- `RATE_LIMIT_WINDOW_MS`: Rate limit window in milliseconds (optional, defaults to 15 minutes)
- `RATE_LIMIT_MAX`: Maximum requests per window (optional, defaults to 100)
- `NODE_ENV`: Node environment (optional, defaults to 'production')

### 3. Build Locally (Optional)

```bash
npm run build
npm start
```

For development with hot-reload:

```bash
npm run dev
```

## Deployment to Google Cloud Run

### 1. Build and Push Docker Image

```bash
# Set your Google Cloud project
gcloud config set project YOUR_PROJECT_ID

# Build and push the container
gcloud builds submit --tag gcr.io/YOUR_PROJECT_ID/meowacc-uploader

# Or use Docker directly
docker build -t gcr.io/YOUR_PROJECT_ID/meowacc-uploader .
docker push gcr.io/YOUR_PROJECT_ID/meowacc-uploader
```

### 2. Deploy to Cloud Run

```bash
gcloud run deploy meowacc-uploader \
  --image gcr.io/YOUR_PROJECT_ID/meowacc-uploader \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars B2_KEY_ID=your_key_id \
  --set-env-vars B2_APP_KEY=your_key \
  --set-env-vars B2_BUCKET_ID=your_bucket_id \
  --set-env-vars B2_BUCKET=meowacc-archive \
  --set-env-vars REDACTED_SECREThttps://your-bucket-url.s3.backblazeb2.com \
  --set-env-vars ALLOWED_ORIGINS=https://meowacc.com,https://www.meowacc.com \
  --memory 512Mi \
  --cpu 1 \
  --timeout 60s \
  --max-instances 10
```

### 3. Set up Custom Domain

To use `https://api.meowacc.com/v1/archive`, follow the detailed instructions in [DEPLOYMENT.md](DEPLOYMENT.md).

Quick steps:
```bash
# Map the custom domain
gcloud run domain-mappings create \
  --service=meowacc-uploader \
  --domain=api.meowacc.com \
  --region=us-central1 \
  --platform=managed

# Get DNS records to configure
gcloud run domain-mappings describe api.meowacc.com --region=us-central1
```

Then configure the DNS records shown in your DNS provider. See [DEPLOYMENT.md](DEPLOYMENT.md) for complete instructions.

## API Endpoints

### POST /v1/archive

Uploads a file to Backblaze B2.

**Request:**
- Method: POST
- Content-Type: multipart/form-data
- Body:
  - `file`: The file to upload (required)
  - `timestamp`: ISO timestamp (optional)
  - `client_version`: Client version string (optional)
  - `tags`: Comma-separated tags (optional)

**Response:**
```json
{
  "success": true,
  "fileId": "4_zbucketid_fileid",
  "fileName": "archive/2024-01-15/uuid.png",
  "fileSize": 12345,
  "contentType": "image/png",
  "uploadTimestamp": "2024-01-15T10:30:00.000Z",
  "publicUrl": "https://your-bucket-url.s3.backblazeb2.com/archive/2024-01-15/uuid.png",
  "metadata": {
    "timestamp": "2024-01-15T10:30:00.000Z",
    "client_version": "2.0.0",
    "tags": "meowacc,anime,y2k"
  }
}
```

Note: `publicUrl` is only included if `B2_PUBLIC_URL` environment variable is configured.

### GET /health

Liveness probe endpoint. Indicates the container is running.

**Response:**
```json
{
  "status": "ok",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "service": "meowacc-uploader"
}
```

### GET /ready

Readiness probe endpoint. Indicates the service is ready to accept traffic. Checks B2 connection status.

**Response (Ready):**
```json
{
  "status": "ready",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "checks": {
    "b2": "ok"
  }
}
```

**Response (Not Ready):**
```json
{
  "status": "not_ready",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "checks": {
    "b2": "failed"
  }
}
```

## Error Handling

The service returns appropriate HTTP status codes:

- `200`: Upload successful
- `400`: Bad request (missing file, invalid data)
- `500`: Internal server error

## File Organization

Files are stored in B2 with the following structure:
```
archive/
  YYYY-MM-DD/
    {uuid}.{extension}
```

This helps organize files by date and ensures unique file names.

## Security Considerations

- Environment variables store sensitive B2 credentials
- CORS is configured to restrict origins
- File size is limited to 10MB by default (configurable)
- Rate limiting protects against abuse
- Security headers (X-Content-Type-Options, X-Frame-Options, etc.)
- Input validation and sanitization
- Non-root container user
- File type validation
- The service can be deployed with authentication if needed

## Cloud Run Best Practices

This service implements industry-standard best practices for Cloud Run:

1. **Structured Logging**: JSON-formatted logs with severity levels for better observability
2. **Graceful Shutdown**: Handles SIGTERM signals properly for zero-downtime deployments
3. **Health Checks**: Separate liveness (`/health`) and readiness (`/ready`) endpoints
4. **Request Tracking**: Request ID headers for tracing requests across services
5. **Security Headers**: Standard security headers to prevent common attacks
6. **Rate Limiting**: Protection against abuse and DDoS attacks
7. **Error Handling**: Structured error responses with appropriate HTTP status codes
8. **Container Security**: Multi-stage builds and non-root user
9. **Resource Optimization**: Efficient Docker image with minimal layers
10. **Observability**: Comprehensive logging for debugging and monitoring

## Workers

This service uses RabbitMQ for job queuing and Redis for job status tracking. Workers process jobs from RabbitMQ queues using distributed locking for reliability.

### Worker Examples

See the `examples/` directory for complete worker implementations:

- **`examples/worker-example.ts`** - Full-featured worker with error handling
- **`examples/worker-simple.ts`** - Minimal implementation

### Quick Worker Setup

```typescript
import { rabbitMQ, JobMessage } from './src/services/rabbitmq.js';
import { jobStatus } from './src/services/jobStatus.js';
import * as amqp from 'amqplib';

async function handleMessage(
  message: JobMessage,
  rawMessage: amqp.ConsumeMessage
): Promise<void> {
  const { jobId } = message;

  // Use processWithLock() for reliable processing
  await jobStatus.processWithLock(jobId, async (job) => {
    // Process your job here
    const result = await processJob(message);
    
    // Update status
    await jobStatus.setStatus(jobId, 'completed', result);
  });
}

// Start worker
await rabbitMQ.connect();
await rabbitMQ.consume('ai.analyze', handleMessage, {
  prefetch: 2,
  maxRetries: 3,
});
```

### Worker Features

- **Distributed Locking**: Prevents duplicate processing across multiple workers
- **Automatic Status Management**: Status is automatically set to 'processing' and 'failed'
- **Direct Redis Updates**: No HTTP calls needed, faster and more scalable
- **Error Handling**: Automatic retry logic and dead-letter queue support

See [WORKFLOW_IMPROVEMENTS.md](WORKFLOW_IMPROVEMENTS.md) for detailed documentation and [examples/README.md](examples/README.md) for worker examples.

## Monitoring

You can monitor the service using:
- Cloud Run logs: `gcloud run services logs read meowacc-uploader`
- Cloud Monitoring dashboard in Google Cloud Console
- Metrics endpoint: `GET /metrics` - Returns RabbitMQ and Redis metrics

## Troubleshooting

1. **Upload fails**: Check B2 credentials and bucket permissions
2. **CORS errors**: Verify `ALLOWED_ORIGINS` includes your frontend domain
3. **Timeout errors**: Increase Cloud Run timeout or optimize file processing
4. **Worker issues**: Check RabbitMQ and Redis connectivity, see [WORKFLOW_IMPROVEMENTS.md](WORKFLOW_IMPROVEMENTS.md)

