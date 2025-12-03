# Setup Guide

## Getting Backblaze B2 Credentials

### 1. Create a B2 Bucket

1. Sign in to your Backblaze account
2. Navigate to **B2 Cloud Storage** → **Buckets**
3. Click **Create a Bucket**
4. Provide a unique name (e.g., `meowacc-archive`)
5. Choose bucket type (Private or Public)
6. Note the **Bucket ID** (you'll need this)

### 2. Create an Application Key

1. In **B2 Cloud Storage** → **Application Keys**
2. Click **Add a New Application Key**
3. Provide a name (e.g., `meowacc-cloud-run`)
4. Select your bucket or choose "All Buckets"
5. Select capabilities:
   - ✅ **readFiles**
   - ✅ **writeFiles**
   - ✅ **listFiles**
   - ✅ **listBuckets**
6. Click **Create New Key**
7. **Important**: Copy both the **Key ID** and **Application Key** immediately (the application key is only shown once!)

### 3. Configure Backblaze B2 Credentials

#### Option A: Use Cloud Run Secrets (Recommended for Production) ⭐

For production deployments, use Google Cloud Secret Manager:

```bash
# Interactive setup script
./setup-secrets.sh
```

This will:
1. Create secrets in Secret Manager
2. Grant Cloud Run service account access
3. Provide deployment instructions

The `deploy.sh` script automatically detects and uses secrets if they exist.

#### Option B: Use Environment Variables (For Local Development)

For local testing, create a `.env` file with:

```bash
B2_KEY_ID=<your_key_id>              # Required
B2_APP_KEY=<your_application_key>    # Required
B2_BUCKET_ID=<your_bucket_id>        # Required
B2_BUCKET=meowacc-archive            # Optional, bucket name
B2_ENDPOINT=<your_endpoint>          # Optional, auto-detected
B2_REGION=<your_region>              # Optional
REDACTED_SECRET<public_url_base>      # Optional, for public file URLs
ALLOWED_ORIGINS=https://meowacc.com,https://www.meowacc.com  # Required for production - comma-separated list of allowed CORS origins
```

**Note**: For Cloud Run deployments, use secrets (Option A) instead of environment variables for better security.

### 4. Find Your Bucket ID and Configuration

The Bucket ID is displayed:
- In the bucket list in the Backblaze dashboard
- When you click on the bucket name

It looks like: `a1b2c3d4e5f6g7h8i9j0k1l2`

### 5. Find Your B2 Endpoint and Public URL

**Endpoint** (optional):
- Usually auto-detected by the B2 SDK
- Format: `https://api.backblazeb2.com` (default)
- Check your B2 dashboard for region-specific endpoints

**Public URL** (optional):
- For public buckets, this is your bucket's public URL
- Format: `https://f{random}.s3.{region}.backblazeb2.com`
- Or: `https://{bucket-name}.s3.{region}.backblazeb2.com`
- Found in your B2 bucket settings under "File Upload" → "Public Bucket" settings

## Testing Locally

1. Create a `.env` file (copy from `env.example`)
2. Fill in your B2 credentials
3. Install dependencies: `npm install`
4. Build: `npm run build`
5. Start: `npm start`
6. Test with curl:

```bash
curl -X POST http://localhost:8080/v1/archive \
  -F "file=@test-image.png" \
  -F "timestamp=$(date -u +"%Y-%m-%dT%H:%M:%S.%3NZ")" \
  -F "client_version=2.0.0" \
  -F "tags=meowacc,test"
```

## Deployment Options

### Option 1: Using the Deploy Script (Recommended)

**If using secrets** (recommended):
```bash
# First, set up secrets
./setup-secrets.sh

# Then deploy (automatically uses secrets)
export GCP_PROJECT_ID=your-project-id
./deploy.sh
```

**If using environment variables** (legacy):
```bash
export GCP_PROJECT_ID=your-project-id
export B2_KEY_ID=your-key-id
export B2_APP_KEY=your-key
export B2_BUCKET_ID=your-bucket-id
export B2_BUCKET=meowacc-archive
export REDACTED_SECREThttps://your-bucket-url.s3.backblazeb2.com
export ALLOWED_ORIGINS=https://meowacc.com,https://www.meowacc.com

./deploy.sh
```

### Option 2: Manual gcloud Deploy

**With secrets** (recommended):
```bash
gcloud run deploy meowacc-uploader \
  --image gcr.io/YOUR_PROJECT_ID/meowacc-uploader \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --update-secrets B2_KEY_ID=b2-key-id:latest,B2_APP_KEY=b2-app-key:latest,B2_BUCKET_ID=b2-bucket-id:latest \
  --set-env-vars B2_BUCKET=meowacc-archive \
  --set-env-vars ALLOWED_ORIGINS=https://meowacc.com,https://www.meowacc.com
```

**With environment variables** (legacy):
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
  --set-env-vars ALLOWED_ORIGINS=https://meowacc.com,https://www.meowacc.com
```

### Option 3: Using Cloud Build (CI/CD)

**Prerequisites**: Set up secrets first using `./setup-secrets.sh`

```bash
gcloud builds submit --config cloudbuild.yaml
```

**Note**: The Cloud Build service account needs permission to deploy to Cloud Run. Ensure the Cloud Build service account has the `roles/run.admin` role.

## Security Best Practices

1. **Never commit credentials** - Use Google Secret Manager for production
2. **Use Secret Manager for sensitive values** (recommended):
   ```bash
   # Use the setup script
   ./setup-secrets.sh
   
   # Or manually create secrets
   echo -n "your-key-id" | gcloud secrets create b2-key-id --data-file=-
   echo -n "your-key" | gcloud secrets create b2-app-key --data-file=-
   echo -n "your-bucket-id" | gcloud secrets create b2-bucket-id --data-file=-
   
   # Grant Cloud Run access
   PROJECT_NUMBER=$(gcloud projects describe $(gcloud config get-value project) --format='value(projectNumber)')
   gcloud secrets add-iam-policy-binding b2-key-id \
     --member="serviceAccount:${PROJECT_NUMBER}-compute@developer.gserviceaccount.com" \
     --role="roles/secretmanager.secretAccessor"
   ```
3. **Restrict CORS origins** - Don't use `*` in production
4. **Use least-privilege B2 keys** - Only grant necessary permissions
5. **Rotate secrets regularly** - Update secrets in Secret Manager and redeploy

