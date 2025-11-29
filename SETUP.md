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

### 3. Configure Environment Variables

Set these in your Cloud Run service (or in `.env` for local testing):

```bash
B2_KEY_ID=<your_key_id>              # Required
B2_APP_KEY=<your_application_key>    # Required
B2_BUCKET_ID=<your_bucket_id>        # Required
B2_BUCKET=meowacc-archive            # Optional, bucket name
B2_ENDPOINT=<your_endpoint>          # Optional, auto-detected
B2_REGION=<your_region>              # Optional
REDACTED_SECRET<public_url_base>      # Optional, for public file URLs
ALLOWED_ORIGINS=https://meowacc.com,https://www.meowacc.com
```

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

### Option 1: Using the Deploy Script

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

```bash
gcloud builds submit --config cloudbuild.yaml
```

## Security Best Practices

1. **Never commit credentials** - Use environment variables or Google Secret Manager
2. **Use Secret Manager for sensitive values**:
   ```bash
   # Create secrets
   echo -n "your-key-id" | gcloud secrets create b2-key-id --data-file=-
   echo -n "your-key" | gcloud secrets create b2-app-key --data-file=-
   
   # Use in Cloud Run
   gcloud run services update meowacc-uploader \
     --update-secrets B2_KEY_ID=b2-key-id:latest,B2_APP_KEY=b2-app-key:latest
   ```
3. **Restrict CORS origins** - Don't use `*` in production
4. **Use least-privilege B2 keys** - Only grant necessary permissions

