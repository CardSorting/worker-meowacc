# Cloud Run Deployment Strategy

This document describes the improved deployment strategy for the Meowacc backend service on Google Cloud Run.

## Overview

The new deployment strategy provides:
- ✅ **Unified Secret Management** - Single script to manage all secrets
- ✅ **Automatic Secret Detection** - Scripts automatically detect and use available secrets
- ✅ **Improved Validation** - Pre-flight checks before deployment
- ✅ **Health Checks** - Automatic health verification after deployment
- ✅ **Rollback Support** - Easy rollback to previous revisions
- ✅ **Supabase-First** - Designed for Supabase (no longer uses B2)

## Architecture

### Secret Management

All secrets are stored in Google Cloud Secret Manager and automatically mounted as environment variables in Cloud Run:

```
Secret Manager
├── supabase-url (required)
├── supabase-service-role-key (required)
├── supabase-storage-bucket (optional)
├── REDACTED_SECRET (optional)
├── redis-url (optional)
├── cloudamqp-url (optional)
└── allowed-origins (optional)
```

### Deployment Scripts

1. **`setup-secrets-unified.sh`** - Sets up all secrets in Secret Manager
2. **`deploy.sh`** - Standard deployment script with automatic secret detection
3. **`redeploy.sh`** - Enhanced deployment with validation and health checks
4. **`cloudbuild.yaml`** - CI/CD pipeline configuration

## Quick Start

### 1. Set Up Secrets (One-Time)

#### Interactive Mode
```bash
./setup-secrets-unified.sh
```

#### Non-Interactive Mode
```bash
export GCP_PROJECT_ID=your-project-id
export SUPABASE_URL=https://your-project.supabase.co
export SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
export SUPABASE_STORAGE_BUCKET=archive  # optional
export GEMINI_API_KEY=your-key  # optional
export REDIS_URL=redis://...  # optional
export CLOUDAMQP_URL=amqps://...  # optional

./setup-secrets-unified.sh
```

### 2. Deploy the Service

#### Standard Deployment
```bash
export GCP_PROJECT_ID=your-project-id
./deploy.sh
```

#### Enhanced Deployment (Recommended)
```bash
export GCP_PROJECT_ID=your-project-id
./redeploy.sh
```

The enhanced deployment script provides:
- Pre-flight validation
- Health checks after deployment
- Rollback information
- Better error messages

### 3. CI/CD Deployment

For automated deployments via Cloud Build:

```bash
gcloud builds submit --config=cloudbuild.yaml \
  --substitutions=SHORT_SHA=$(git rev-parse --short HEAD),BRANCH_NAME=$(git branch --show-current)
```

## Required Configuration

### Required Secrets

The service **requires** these secrets to function:

- `supabase-url` - Your Supabase project URL
- `supabase-service-role-key` - Supabase service role key (secret)

### Optional Secrets

These secrets enhance functionality but are not required:

- `supabase-storage-bucket` - Storage bucket name (defaults to 'archive')
- `REDACTED_SECRET` - For AI features
- `redis-url` - For caching and job status
- `cloudamqp-url` - For message queue (if using RabbitMQ)
- `allowed-origins` - CORS allowed origins

## Deployment Methods

### Method 1: Direct Script Deployment (Recommended for Manual)

**Use `redeploy.sh` for:**
- Manual deployments
- Better validation and error messages
- Health checks
- Rollback information

```bash
export GCP_PROJECT_ID=your-project-id
./redeploy.sh
```

**Use `deploy.sh` for:**
- Quick deployments
- Scripts/automation
- Simpler output

```bash
export GCP_PROJECT_ID=your-project-id
./deploy.sh
```

### Method 2: Cloud Build (Recommended for CI/CD)

Automated deployment via Cloud Build triggers:

```bash
# Manual trigger
gcloud builds submit --config=cloudbuild.yaml \
  --substitutions=SHORT_SHA=$(git rev-parse --short HEAD),BRANCH_NAME=$(git branch --show-current)

# Or set up Cloud Build triggers for automatic deployment on git push
```

**Benefits:**
- Automatic on git push
- Version tracking (commit SHA)
- Consistent builds
- Build logs in Cloud Console

### Method 3: Manual gcloud Commands

For fine-grained control:

```bash
# Build
gcloud builds submit --tag gcr.io/$PROJECT_ID/meowacc-uploader

# Deploy
gcloud run deploy meowacc-uploader \
  --image gcr.io/$PROJECT_ID/meowacc-uploader:latest \
  --region us-central1 \
  --update-secrets SUPABASE_URL=supabase-url:latest,SUPABASE_SERVICE_ROLE_KEY=supabase-service-role-key:latest
```

## Validation & Health Checks

### Pre-Deployment Validation

The `redeploy.sh` script validates:
- ✅ Required secrets exist in Secret Manager
- ✅ Service configuration is correct
- ✅ GCP project is set

### Post-Deployment Health Checks

After deployment, the script checks:
- ✅ Health endpoint (`/health`) - HTTP 200
- ✅ Readiness endpoint (`/ready`) - HTTP 200

### Manual Health Checks

```bash
# Get service URL
SERVICE_URL=$(gcloud run services describe meowacc-uploader \
  --region us-central1 \
  --format 'value(status.url)')

# Check health
curl $SERVICE_URL/health
curl $SERVICE_URL/ready
```

## Rollback

If a deployment fails or causes issues:

### 1. List Revisions

```bash
gcloud run revisions list \
  --service meowacc-uploader \
  --region us-central1
```

### 2. Rollback to Previous Revision

```bash
# Get previous revision name from list above
PREVIOUS_REVISION="meowacc-uploader-00001-abc"

# Route 100% traffic to previous revision
gcloud run services update-traffic meowacc-uploader \
  --to-revisions=$PREVIOUS_REVISION=100 \
  --region us-central1
```

### 3. Or Use the Redeploy Script

The `redeploy.sh` script shows the previous revision name before deployment, making rollback easy.

## Monitoring

### View Logs

```bash
# Recent logs
gcloud run services logs read meowacc-uploader \
  --region us-central1 \
  --limit 50

# Follow logs
gcloud run services logs tail meowacc-uploader \
  --region us-central1
```

### View Service Status

```bash
gcloud run services describe meowacc-uploader \
  --region us-central1
```

### Check Metrics

Visit [Cloud Run console](https://console.cloud.google.com/run) for:
- Request counts
- Latency
- Error rates
- Instance counts

## Troubleshooting

### Deployment Fails

1. **Check secrets are set up:**
   ```bash
   gcloud secrets list --project=$GCP_PROJECT_ID
   ```

2. **Verify secret access:**
   ```bash
   gcloud secrets describe supabase-url --project=$GCP_PROJECT_ID
   ```

3. **Check build logs:**
   ```bash
   gcloud builds list --limit=1
   gcloud builds log [BUILD_ID]
   ```

### Service Not Starting

1. **Check logs:**
   ```bash
   gcloud run services logs read meowacc-uploader \
     --region us-central1 \
     --limit 100
   ```

2. **Verify environment variables:**
   ```bash
   gcloud run services describe meowacc-uploader \
     --region us-central1 \
     --format='value(spec.template.spec.containers[0].env)'
   ```

3. **Check health endpoint:**
   ```bash
   curl $(gcloud run services describe meowacc-uploader \
     --region us-central1 \
     --format='value(status.url)')/health
   ```

### Missing Secrets

If secrets are missing, set them up:

```bash
./setup-secrets-unified.sh
```

Or manually:

```bash
# Create secret
echo -n "your-value" | gcloud secrets create secret-name --data-file=-

# Grant access
PROJECT_NUMBER=$(gcloud projects describe $GCP_PROJECT_ID --format='value(projectNumber)')
gcloud secrets add-iam-policy-binding secret-name \
  --member="serviceAccount:${PROJECT_NUMBER}-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

## Best Practices

1. **Always use secrets for sensitive data** - Never hardcode credentials
2. **Use `redeploy.sh` for manual deployments** - Better validation and error handling
3. **Set up Cloud Build triggers** - Automate deployments on git push
4. **Monitor logs after deployment** - Verify service is healthy
5. **Test health endpoints** - Ensure service is responding correctly
6. **Keep revision history** - Don't delete old revisions immediately (allows rollback)

## Migration from Old Strategy

If you were using the old B2-based deployment:

1. **Set up Supabase secrets:**
   ```bash
   ./setup-secrets-unified.sh
   ```

2. **Remove old B2 secrets (optional):**
   ```bash
   gcloud secrets delete b2-key-id --project=$GCP_PROJECT_ID
   gcloud secrets delete b2-app-key --project=$GCP_PROJECT_ID
   gcloud secrets delete b2-bucket-id --project=$GCP_PROJECT_ID
   ```

3. **Deploy with new strategy:**
   ```bash
   ./redeploy.sh
   ```

## Configuration Reference

### Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `SUPABASE_URL` | Yes | - | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | - | Supabase service role key |
| `SUPABASE_STORAGE_BUCKET` | No | `archive` | Storage bucket name |
| `GEMINI_API_KEY` | No | - | Gemini API key for AI |
| `REDIS_URL` | No | - | Redis connection URL |
| `CLOUDAMQP_URL` | No | - | RabbitMQ connection URL |
| `ALLOWED_ORIGINS` | No | `*` | CORS allowed origins |
| `MAX_FILE_SIZE` | No | `10485760` | Max file size (bytes) |
| `RATE_LIMIT_WINDOW_MS` | No | `900000` | Rate limit window (ms) |
| `RATE_LIMIT_MAX` | No | `100` | Max requests per window |

### Cloud Run Settings

| Setting | Value | Description |
|---------|-------|-------------|
| Memory | 512Mi | Container memory |
| CPU | 1 | Container CPU |
| Timeout | 60s | Request timeout |
| Max Instances | 10 | Maximum concurrent instances |
| Min Instances | 0 | Minimum instances (scale to zero) |
| Concurrency | 80 | Requests per instance |
| Port | 8080 | Container port |

## Additional Resources

- [DEPLOYMENT.md](./DEPLOYMENT.md) - Detailed deployment guide
- [QUICK_DEPLOY.md](./QUICK_DEPLOY.md) - Quick reference
- [DEPLOYMENT_REVIEW.md](./DEPLOYMENT_REVIEW.md) - Production readiness review
- [Cloud Run Documentation](https://cloud.google.com/run/docs)
- [Secret Manager Documentation](https://cloud.google.com/secret-manager/docs)

