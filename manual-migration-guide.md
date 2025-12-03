# Manual Migration from Environment Variables to Secrets

Due to Cloud Run limitations, migrating from environment variables to secrets requires a manual approach when variables already exist.

## The Problem

Cloud Run doesn't allow changing a variable type (env var → secret) in a single operation. When you try to set a secret for a variable that's already an env var, you get:
```
ERROR: Cannot update environment variable [SUPABASE_URL] to the given type because it has already been set with a different type.
```

## Solution: Manual Migration Steps

### Step 1: Export Current Environment Variables (for reference)

```bash
gcloud run services describe meowacc-uploader \
  --region us-central1 \
  --format='value(spec.template.spec.containers[0].env)' > current-env-vars.txt
```

### Step 2: Ensure Secrets Are Set Up

```bash
./setup-secrets-unified.sh
```

### Step 3: Deploy with Secrets Only (New Deployment)

The cleanest approach is to do a fresh deployment that specifies everything:

```bash
export GCP_PROJECT_ID=your-project-id

# Build new image
gcloud builds submit --tag gcr.io/$GCP_PROJECT_ID/meowacc-uploader:latest

# Deploy with secrets, explicitly clearing old env vars
gcloud run deploy meowacc-uploader \
  --image gcr.io/$GCP_PROJECT_ID/meowacc-uploader:latest \
  --region us-central1 \
  --remove-env-vars SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY \
  --update-secrets SUPABASE_URL=supabase-url:latest,SUPABASE_SERVICE_ROLE_KEY=supabase-service-role-key:latest \
  --update-secrets SUPABASE_STORAGE_BUCKET=supabase-storage-bucket:latest \
  --update-secrets GEMINI_API_KEY=REDACTED_SECRET:latest \
  --update-secrets REDIS_URL=redis-url:latest \
  --update-secrets CLOUDAMQP_URL=cloudamqp-url:latest \
  --update-secrets ALLOWED_ORIGINS=allowed-origins:latest
```

### Alternative: Use Service YAML

1. Export current service configuration:
```bash
gcloud run services describe meowacc-uploader \
  --region us-central1 \
  --format yaml > service-config.yaml
```

2. Edit `service-config.yaml`:
   - Remove env vars under `spec.template.spec.containers[0].env`
   - Add secrets under `spec.template.spec.containers[0].env` (as secretKeyRef)

3. Replace the service:
```bash
gcloud run services replace service-config.yaml --region us-central1
```

## Quick Migration Command

If you want to try the automated approach (may still fail due to Cloud Run limitations):

```bash
# This combines removal and addition in one command
gcloud run deploy meowacc-uploader \
  --image gcr.io/$GCP_PROJECT_ID/meowacc-uploader:latest \
  --region us-central1 \
  --remove-env-vars SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,SUPABASE_STORAGE_BUCKET,GEMINI_API_KEY,REDIS_URL,CLOUDAMQP_URL,ALLOWED_ORIGINS \
  --update-secrets SUPABASE_URL=supabase-url:latest,SUPABASE_SERVICE_ROLE_KEY=supabase-service-role-key:latest,SUPABASE_STORAGE_BUCKET=supabase-storage-bucket:latest,GEMINI_API_KEY=REDACTED_SECRET:latest,REDIS_URL=redis-url:latest,CLOUDAMQP_URL=cloudamqp-url:latest,ALLOWED_ORIGINS=allowed-origins:latest \
  --memory 512Mi \
  --cpu 1 \
  --timeout 60s \
  --max-instances 10 \
  --min-instances 0 \
  --concurrency 80 \
  --port 8080
```

## Verification

After migration, verify:

```bash
# Check that env vars are gone
gcloud run services describe meowacc-uploader \
  --region us-central1 \
  --format='value(spec.template.spec.containers[0].env[].name)'

# Check that secrets are set
gcloud run services describe meowacc-uploader \
  --region us-central1 \
  --format='value(spec.template.spec.containers[0].env[].valueFrom.secretKeyRef.name)'

# Test health
curl $(gcloud run services describe meowacc-uploader \
  --region us-central1 \
  --format='value(status.url)')/health
```

## If Migration Fails

If the migration fails, rollback:

```bash
# List revisions
gcloud run revisions list --service meowacc-uploader --region us-central1

# Rollback to previous revision
gcloud run services update-traffic meowacc-uploader \
  --to-revisions=PREVIOUS_REVISION_NAME=100 \
  --region us-central1
```

