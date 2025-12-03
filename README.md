# Meowacc Upload Service

Cloud Run service that handles file uploads and securely stores them in Supabase Storage with user accounts.

## Features

- ✅ **User Accounts** - Supabase Auth integration with user profiles
- ✅ **Supabase Storage** - Secure file storage with user-based organization
- ✅ **Storage Quotas** - Per-user storage limits (default 10GB)
- ✅ **File Management** - List, view, and delete user files
- ✅ **Job Tracking** - Link AI jobs to user accounts
- ✅ Accepts multipart/form-data uploads
- ✅ Automatic file naming with UUID
- ✅ Metadata storage (timestamp, client version, tags)
- ✅ CORS support with configurable origins
- ✅ Health check endpoints (liveness and readiness)
- ✅ **Industry best practices for Cloud Run:**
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
- Supabase project with:
  - Supabase URL
  - Service Role Key
  - Storage bucket created (default: `archive`)
  - Authentication enabled

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Set Up Supabase

1. **Create a Supabase project** at https://app.supabase.com
2. **Create a storage bucket**:
   - Go to Storage → New bucket
   - Name: `archive` (or your preferred name)
   - Set as public or private based on your needs
3. **Get your credentials**:
   - Go to Settings → API
   - Copy your `Project URL` (SUPABASE_URL)
   - Copy your `service_role` key (SUPABASE_SERVICE_ROLE_KEY)

### 3. Run Database Migrations

Apply the database migrations to set up user accounts and file tracking:

```bash
# Using MCP (recommended)
./supabase/run-migrations-mcp.sh

# Or manually via Supabase Dashboard SQL Editor
# Run migrations in order: 001, 002, 003
```

See [supabase/migrations/README.md](supabase/migrations/README.md) for details.

### 4. Configure Environment Variables

Create a `.env` file based on `.env.example`:

```bash
cp .env.example .env
```

Fill in your Supabase credentials:
- `SUPABASE_URL`: Your Supabase project URL (required)
- `SUPABASE_SERVICE_ROLE_KEY`: Your service role key (required)
- `SUPABASE_STORAGE_BUCKET`: Storage bucket name (optional, defaults to 'archive')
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

Uploads a file to Supabase Storage. **Requires authentication.**

**Headers:**
- `Authorization: Bearer <supabase-auth-token>` (required)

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
  "fileId": "uuid",
  "fileName": "image.png",
  "filePath": "user-id/2024-01-15/timestamp-random.png",
  "fileSize": 12345,
  "contentType": "image/png",
  "publicUrl": "https://your-project.supabase.co/storage/v1/object/public/archive/user-id/2024-01-15/file.png",
  "uploadTimestamp": "2024-01-15T10:30:00.000Z",
  "metadata": {
    "timestamp": "2024-01-15T10:30:00.000Z",
    "client_version": "2.0.0",
    "tags": "meowacc,anime,y2k"
  }
}
```

### GET /v1/user/profile

Get user profile information. **Requires authentication.**

**Headers:**
- `Authorization: Bearer <supabase-auth-token>` (required)

**Response:**
```json
{
  "id": "user-uuid",
  "username": "username",
  "displayName": "Display Name",
  "avatarUrl": "https://...",
  "storageQuotaBytes": 10737418240,
  "storageUsedBytes": 1048576,
  "fileCount": 5,
  "createdAt": "2024-01-15T10:30:00.000Z",
  "storage": {
    "quotaBytes": 10737418240,
    "usedBytes": 1048576,
    "availableBytes": 10736369664,
    "fileCount": 5,
    "usagePercent": 0.01
  }
}
```

### PUT /v1/user/profile

Update user profile. **Requires authentication.**

**Headers:**
- `Authorization: Bearer <supabase-auth-token>` (required)

**Body:**
```json
{
  "username": "newusername",
  "displayName": "New Display Name",
  "avatarUrl": "https://..."
}
```

### GET /v1/user/files

List user's files. **Requires authentication.**

**Headers:**
- `Authorization: Bearer <supabase-auth-token>` (required)

**Query Parameters:**
- `limit` (optional, default: 50)
- `offset` (optional, default: 0)

### GET /v1/user/storage

Get storage quota information. **Requires authentication.**

**Headers:**
- `Authorization: Bearer <supabase-auth-token>` (required)

### DELETE /v1/user/files/:fileId

Delete a file. **Requires authentication.**

**Headers:**
- `Authorization: Bearer <supabase-auth-token>` (required)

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

Files are stored in Supabase Storage with the following structure:
```
archive/
  {userId}/
    YYYY-MM-DD/
      {timestamp}-{random}.{extension}
```

This organizes files by user and date, ensuring unique file names and easy access control.

## Authentication

All file operations require authentication via Supabase Auth. Users must:

1. Sign up/login through Supabase Auth
2. Include the access token in the `Authorization` header:
   ```
   Authorization: Bearer <supabase-access-token>
   ```

See [SUPABASE_STORAGE_MIGRATION.md](SUPABASE_STORAGE_MIGRATION.md) for frontend integration examples.

## Security Considerations

- Environment variables store sensitive Supabase credentials
- Service role key should be kept secret (never expose to frontend)
- Use Supabase Auth for user authentication
- Row Level Security (RLS) policies protect user data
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

## Job Processing

This service uses **Supabase Edge Functions** for automatic job processing. Jobs are automatically processed when queued - no separate worker services needed!

### How It Works

1. **Job Submission**: Client submits job via API endpoint
2. **Job Queued**: Job is inserted into Supabase `job_queue` table
3. **Automatic Processing**: Supabase Edge Function is triggered via database webhook
4. **Job Completed**: Edge Function processes job and updates status
5. **Status Available**: Client polls for job status

### Edge Functions

Jobs are processed by Supabase Edge Functions:
- **`process-analyze-job`** - Processes image analysis jobs
- **`process-generate-job`** - Processes image generation jobs

See [EDGE_FUNCTIONS_MIGRATION.md](EDGE_FUNCTIONS_MIGRATION.md) for setup and configuration.

### Features

- **Automatic Processing**: No workers to manage or scale
- **Event-Driven**: Functions triggered automatically when jobs are queued
- **Auto-Scaling**: Edge Functions scale automatically based on load
- **Error Handling**: Automatic retry logic built into Edge Functions
- **Cost Effective**: Pay per invocation, no infrastructure costs

## Monitoring

You can monitor the service using:
- Cloud Run logs: `gcloud run services logs read meowacc-uploader`
- Cloud Monitoring dashboard in Google Cloud Console
- Metrics endpoint: `GET /metrics` - Returns Supabase queue and database metrics

## Troubleshooting

1. **Upload fails**: Check B2 credentials and bucket permissions
2. **CORS errors**: Verify `ALLOWED_ORIGINS` includes your frontend domain
3. **Timeout errors**: Increase Cloud Run timeout or optimize file processing
4. **Job processing issues**: Check Supabase Edge Functions logs and database webhooks, see [EDGE_FUNCTIONS_MIGRATION.md](EDGE_FUNCTIONS_MIGRATION.md)

