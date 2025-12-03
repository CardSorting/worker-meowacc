# Deployment Guide for api.meowacc.com

This guide walks you through deploying the Cloud Run service and configuring it to be accessible at `https://api.meowacc.com/v1/archive`.

## Prerequisites

1. Google Cloud SDK installed and authenticated
2. A Google Cloud project with billing enabled
3. Domain `meowacc.com` registered and DNS access
4. Backblaze B2 credentials configured

## Step 1: Deploy the Cloud Run Service

### Option A: Using the Deployment Script (Recommended)

**With Cloud Run Secrets** (recommended for production):
```bash
# First, set up secrets
./setup-secrets.sh

# Then deploy (automatically uses secrets)
export GCP_PROJECT_ID=your-gcp-project-id
./deploy.sh
```

**With Environment Variables** (legacy, for development):
```bash
export GCP_PROJECT_ID=your-gcp-project-id
export B2_KEY_ID=your-b2-key-id
export B2_APP_KEY=your-b2-application-key
export B2_BUCKET_ID=your-b2-bucket-id
export B2_BUCKET=meowacc-archive
export REDACTED_SECREThttps://your-bucket-url.s3.backblazeb2.com
export ALLOWED_ORIGINS=https://meowacc.com,https://www.meowacc.com

./deploy.sh
```

### Option B: Manual Deployment

**With Cloud Run Secrets** (recommended):
```bash
# Set your project
gcloud config set project YOUR_PROJECT_ID

# Set up secrets first (if not already done)
./setup-secrets.sh

# Build and deploy
gcloud builds submit --tag gcr.io/YOUR_PROJECT_ID/meowacc-uploader

gcloud run deploy meowacc-uploader \
  --image gcr.io/YOUR_PROJECT_ID/meowacc-uploader:latest \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --update-secrets B2_KEY_ID=b2-key-id:latest,B2_APP_KEY=b2-app-key:latest,B2_BUCKET_ID=b2-bucket-id:latest \
  --set-env-vars B2_BUCKET=meowacc-archive \
  --set-env-vars ALLOWED_ORIGINS=https://meowacc.com,https://www.meowacc.com \
  --memory 512Mi \
  --cpu 1 \
  --timeout 60s \
  --max-instances 10
```

**With Environment Variables** (legacy):
```bash
# Set your project
gcloud config set project YOUR_PROJECT_ID

# Build and deploy
gcloud builds submit --tag gcr.io/YOUR_PROJECT_ID/meowacc-uploader

gcloud run deploy meowacc-uploader \
  --image gcr.io/YOUR_PROJECT_ID/meowacc-uploader:latest \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars B2_KEY_ID=your_key_id \
  --set-env-vars B2_APP_KEY=your_key \
  --set-env-vars B2_BUCKET_ID=your_bucket_id \
  --set-env-vars B2_BUCKET=meowacc-archive \
  --set-env-vars ALLOWED_ORIGINS=https://meowacc.com,https://www.meowacc.com \
  --memory 512Mi \
  --cpu 1 \
  --timeout 60s \
  --max-instances 10
```

After deployment, note the service URL (e.g., `https://meowacc-uploader-xxxxx-uc.a.run.app`).

## Step 2: Configure Custom Domain Mapping

### 2.1 Map Domain to Cloud Run Service

```bash
# Map the custom domain
gcloud run domain-mappings create \
  --service=meowacc-uploader \
  --domain=api.meowacc.com \
  --region=us-central1 \
  --platform=managed
```

### 2.2 Verify Domain Mapping Status

```bash
gcloud run domain-mappings describe api.meowacc.com --region=us-central1
```

This command will show you the DNS records you need to configure.

## Step 3: Configure DNS Records

The domain mapping will provide you with DNS records to add. Typically, you'll need:

1. **A Record** pointing to an IP address
2. **AAAA Record** (IPv6)
3. **CNAME Record** pointing to `ghs.googlehosted.com`

### Example DNS Configuration:

In your DNS provider (where `meowacc.com` is registered), add:

```
Type    Name    Value
A       api     (IP address from domain mapping)
AAAA    api     (IPv6 address from domain mapping)
CNAME   api     ghs.googlehosted.com
```

**Note:** Use the exact DNS records provided by the `gcloud run domain-mappings describe` command output.

### Common DNS Providers:

**Cloudflare:**
1. Go to DNS settings
2. Add the A and AAAA records provided by Google
3. Ensure proxy is disabled (DNS only, gray cloud)

**Google Domains/GoDaddy/Namecheap:**
1. Navigate to DNS management
2. Add the records provided by the domain mapping command

## Step 4: Verify SSL Certificate

After DNS records are propagated (can take 15 minutes to 48 hours), Google Cloud will automatically provision an SSL certificate for `api.meowacc.com`.

Check the status:

```bash
gcloud run domain-mappings describe api.meowacc.com --region=us-central1
```

Wait for the status to show `ACTIVE` and certificate status to be `ACTIVE`.

## Step 5: Test the Deployment

Once DNS has propagated and the certificate is active, test your endpoint:

```bash
# Test health endpoint
curl https://api.meowacc.com/health

# Test upload endpoint (replace with actual file)
curl -X POST https://api.meowacc.com/v1/archive \
  -F "file=@test-image.png" \
  -F "timestamp=$(date -u +"%Y-%m-%dT%H:%M:%S.%3NZ")" \
  -F "client_version=2.0.0" \
  -F "tags=meowacc,test"
```

## Troubleshooting

### Domain Mapping Not Working

1. **Check DNS propagation:**
   ```bash
   dig api.meowacc.com
   nslookup api.meowacc.com
   ```

2. **Verify domain mapping status:**
   ```bash
   gcloud run domain-mappings list --region=us-central1
   ```

3. **Check SSL certificate:**
   ```bash
   gcloud run domain-mappings describe api.meowacc.com --region=us-central1
   ```

### Service Not Accessible

1. **Verify service is running:**
   ```bash
   gcloud run services describe meowacc-uploader --region=us-central1
   ```

2. **Check service logs:**
   ```bash
   gcloud run services logs read meowacc-uploader --region=us-central1
   ```

3. **Test with service URL directly:**
   ```bash
   curl https://meowacc-uploader-xxxxx-uc.a.run.app/health
   ```

### CORS Issues

If you encounter CORS errors:

1. Verify `ALLOWED_ORIGINS` includes your frontend domain:
   ```bash
   gcloud run services describe meowacc-uploader --region=us-central1 --format='value(spec.template.spec.containers[0].env)'
   ```

2. Update CORS settings if needed:
   ```bash
   gcloud run services update meowacc-uploader \
     --update-env-vars ALLOWED_ORIGINS=https://meowacc.com,https://www.meowacc.com \
     --region=us-central1
   ```

## Updating the Service

To update the service after code changes:

```bash
./deploy.sh
# Or manually rebuild and redeploy
gcloud builds submit --tag gcr.io/YOUR_PROJECT_ID/meowacc-uploader
gcloud run deploy meowacc-uploader --image gcr.io/YOUR_PROJECT_ID/meowacc-uploader:latest --region=us-central1
```

The custom domain mapping will automatically point to the updated service.

## Required Permissions

Ensure your Google Cloud account has the following roles:
- `roles/run.admin` - To deploy Cloud Run services
- `roles/iam.serviceAccountUser` - To use service accounts
- `roles/dns.admin` - To manage domain mappings (if using Cloud DNS)

## Cost Considerations

- Cloud Run charges based on:
  - CPU and memory allocated
  - Number of requests
  - Execution time
- Domain mapping is free
- SSL certificates are automatically provisioned and free
- Review [Cloud Run pricing](https://cloud.google.com/run/pricing) for details

