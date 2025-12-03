# Quick Deployment Reference

## Pre-Flight Checklist

- [ ] Billing enabled on GCP project
- [ ] Required APIs enabled (Cloud Build, Cloud Run, Container Registry, Secret Manager)
- [ ] IAM permissions granted
- [ ] B2 credentials configured (see below)

## Configure B2 Credentials

### Option 1: Use Cloud Run Secrets (Recommended) ⭐

```bash
# Interactive setup
./setup-secrets.sh
```

### Option 2: Use Environment Variables (Legacy)

```bash
export GCP_PROJECT_ID=your-project-id
export B2_KEY_ID=your-b2-key-id
export B2_APP_KEY=your-b2-application-key
export B2_BUCKET_ID=your-b2-bucket-id
export B2_BUCKET=meowacc-archive
export REDACTED_SECREThttps://your-bucket-url.s3.backblazeb2.com
export ALLOWED_ORIGINS=https://meowacc.com,https://www.meowacc.com
```

## Deploy

```bash
# If using secrets, deploy.sh will automatically detect and use them
# If using environment variables, ensure they're exported first
./deploy.sh
```

## Verify

```bash
# Get service URL
SERVICE_URL=$(gcloud run services describe meowacc-uploader \
  --region=us-central1 \
  --format='value(status.url)')

# Test health
curl $SERVICE_URL/health
curl $SERVICE_URL/ready

# Test upload
curl -X POST $SERVICE_URL/v1/archive \
  -F "file=@test.png" \
  -F "timestamp=$(date -u +"%Y-%m-%dT%H:%M:%S.%3NZ")" \
  -F "client_version=2.0.0" \
  -F "tags=test"
```

## View Logs

```bash
gcloud run services logs read meowacc-uploader \
  --region=us-central1 \
  --limit=50
```

## Status

✅ **READY FOR DEPLOYMENT**

See [DEPLOYMENT_REVIEW.md](./DEPLOYMENT_REVIEW.md) for complete review.

