# Deploy Backend with B2 Credentials

The deployment failed because required Backblaze B2 credentials were not set. Follow these steps to deploy with credentials.

## Required Environment Variables

You need to set these before deploying:

- `B2_KEY_ID` - Your Backblaze B2 Application Key ID
- `B2_APP_KEY` - Your Backblaze B2 Application Key
- `B2_BUCKET_ID` - Your Backblaze B2 Bucket ID
- `B2_BUCKET` - Your Backblaze B2 Bucket Name (defaults to 'meowacc-archive' if not set)
- `B2_PUBLIC_URL` - Public URL for your B2 bucket (optional)
- `ALLOWED_ORIGINS` - Comma-separated list of allowed CORS origins (optional)

## Option 1: Deploy with Environment Variables

```bash
cd /Users/bozoegg/Desktop/meowacc

# Set your GCP project
export GCP_PROJECT_ID=$(gcloud config get-value project)

# Set your B2 credentials
export B2_KEY_ID=your-b2-key-id
export B2_APP_KEY=your-b2-application-key
export B2_BUCKET_ID=your-b2-bucket-id
export B2_BUCKET=meowacc-archive
export REDACTED_SECREThttps://your-bucket-url.s3.backblazeb2.com
export ALLOWED_ORIGINS=https://meowacc.com,https://www.meowacc.com

# Deploy
./deploy.sh
```

## Option 2: Deploy and Set Environment Variables Separately

If you've already built the image, you can update the service with environment variables:

```bash
# Set your B2 credentials
export B2_KEY_ID=your-b2-key-id
export B2_APP_KEY=your-b2-application-key
export B2_BUCKET_ID=your-b2-bucket-id
export B2_BUCKET=meowacc-archive
export REDACTED_SECREThttps://your-bucket-url.s3.backblazeb2.com
export ALLOWED_ORIGINS=https://meowacc.com,https://www.meowacc.com

# Update the service with environment variables
gcloud run services update meowacc-uploader \
  --region=us-central1 \
  --update-env-vars B2_KEY_ID=$B2_KEY_ID \
  --update-env-vars B2_APP_KEY=$B2_APP_KEY \
  --update-env-vars B2_BUCKET_ID=$B2_BUCKET_ID \
  --update-env-vars B2_BUCKET=$B2_BUCKET \
  --update-env-vars REDACTED_SECRET$B2_PUBLIC_URL \
  --update-env-vars ALLOWED_ORIGINS=$ALLOWED_ORIGINS \
  --project=eggplays
```

## Option 3: Use Cloud Run Secrets (Recommended for Production)

For better security, use Google Cloud Secret Manager:

```bash
# Create secrets
echo -n "your-b2-key-id" | gcloud secrets create b2-key-id --data-file=-
echo -n "your-b2-application-key" | gcloud secrets create b2-app-key --data-file=-
echo -n "your-b2-bucket-id" | gcloud secrets create b2-bucket-id --data-file=-

# Grant Cloud Run access to secrets
gcloud secrets add-iam-policy-binding b2-key-id \
  --member="serviceAccount:PROJECT_NUMBER-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"

gcloud secrets add-iam-policy-binding b2-app-key \
  --member="serviceAccount:PROJECT_NUMBER-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"

gcloud secrets add-iam-policy-binding b2-bucket-id \
  --member="serviceAccount:PROJECT_NUMBER-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"

# Deploy with secrets
gcloud run deploy meowacc-uploader \
  --image gcr.io/eggplays/meowacc-uploader:latest \
  --region=us-central1 \
  --update-secrets B2_KEY_ID=b2-key-id:latest,B2_APP_KEY=b2-app-key:latest,B2_BUCKET_ID=b2-bucket-id:latest \
  --update-env-vars B2_BUCKET=meowacc-archive \
  --project=eggplays
```

## Verify Deployment

After deploying, verify the service is running:

```bash
# Check service status
gcloud run services describe meowacc-uploader \
  --region=us-central1 \
  --project=eggplays

# Test health endpoint
SERVICE_URL=$(gcloud run services describe meowacc-uploader \
  --region=us-central1 \
  --format='value(status.url)')

curl $SERVICE_URL/health
curl $SERVICE_URL/ready
```

## Current Status

✅ **Docker image built successfully** - `gcr.io/eggplays/meowacc-uploader:latest`
❌ **Service deployment failed** - Missing required B2 credentials

The image is ready to deploy once you provide the B2 credentials using one of the methods above.

