# Next Steps After Backend Deployment

## ✅ Current Status

- ✅ Backend service deployed and running
- ✅ B2 credentials configured
- ✅ Health checks passing
- ✅ Service URL: `https://meowacc-uploader-ko73eq7jya-uc.a.run.app`

## Step-by-Step Guide

### Step 1: Test the Upload Endpoint

First, let's verify the upload functionality works:

```bash
# Test with a sample file (create a test image first)
curl -X POST https://meowacc-uploader-ko73eq7jya-uc.a.run.app/v1/archive \
  -F "file=@test-image.png" \
  -F "timestamp=$(date -u +"%Y-%m-%dT%H:%M:%S.%3NZ")" \
  -F "client_version=2.0.0" \
  -F "tags=meowacc,test"
```

**Expected Response:**
```json
{
  "success": true,
  "fileId": "...",
  "fileName": "archive/2025-11-29/uuid.png",
  "fileSize": 12345,
  "contentType": "image/png",
  "uploadTimestamp": "2025-11-29T21:30:00.000Z",
  "metadata": {
    "timestamp": "...",
    "client_version": "2.0.0",
    "tags": "meowacc,test"
  },
  "publicUrl": "https://f005.backblazeb2.com/file/printeregg/archive/..."
}
```

### Step 2: Set Up Custom Domain Mapping

Map `api.meowacc.com` to your Cloud Run service:

```bash
cd /Users/bozoegg/Desktop/meowacc
export GCP_PROJECT_ID=$(gcloud config get-value project)
./setup-domain.sh
```

Or manually:

```bash
gcloud run domain-mappings create \
  --service=meowacc-uploader \
  --domain=api.meowacc.com \
  --region=us-central1 \
  --platform=managed \
  --project=eggplays
```

### Step 3: Get DNS Records

After creating the domain mapping, get the DNS records you need to add:

```bash
gcloud run domain-mappings describe api.meowacc.com \
  --region=us-central1 \
  --project=eggplays
```

This will show you the DNS records (A, AAAA, CNAME) that need to be added to your DNS provider.

### Step 4: Configure DNS Records

Add the DNS records to your DNS provider (where `meowacc.com` is registered):

**For Cloudflare:**
1. Go to your Cloudflare dashboard
2. Select the `meowacc.com` domain
3. Go to DNS → Records
4. Add the A and AAAA records provided by Google
5. **Important:** Disable the proxy (gray cloud icon) - use DNS only mode
6. Add the CNAME record if provided

**For other DNS providers:**
1. Navigate to DNS management
2. Add the A, AAAA, and CNAME records exactly as provided by Google

### Step 5: Wait for DNS Propagation

DNS propagation can take:
- **Minimum:** 15 minutes
- **Typical:** 1-2 hours
- **Maximum:** 48 hours

Check DNS propagation:

```bash
# Check if DNS has propagated
dig api.meowacc.com
nslookup api.meowacc.com

# Check domain mapping status
gcloud run domain-mappings describe api.meowacc.com \
  --region=us-central1 \
  --project=eggplays
```

### Step 6: Verify SSL Certificate

Google Cloud will automatically provision an SSL certificate once DNS has propagated. Check the status:

```bash
gcloud run domain-mappings describe api.meowacc.com \
  --region=us-central1 \
  --project=eggplays \
  --format='value(status.conditions[0].status,status.conditions[1].status)'
```

Wait for:
- Domain mapping status: `ACTIVE`
- Certificate status: `ACTIVE`

### Step 7: Test Custom Domain

Once DNS has propagated and the certificate is active:

```bash
# Test health endpoint
curl https://api.meowacc.com/health

# Test upload endpoint
curl -X POST https://api.meowacc.com/v1/archive \
  -F "file=@test-image.png" \
  -F "timestamp=$(date -u +"%Y-%m-%dT%H:%M:%S.%3NZ")" \
  -F "client_version=2.0.0" \
  -F "tags=meowacc,test"
```

### Step 8: Update Frontend Configuration

Update your frontend to use the new API endpoint:

**For kawaii-meme-maker-2000:**

1. Check the frontend's environment configuration:
   ```bash
   cd /Users/bozoegg/Desktop/kawaii-meme-maker-2000
   cat env.example
   ```

2. Update the archive API URL in your frontend:
   - If using Vite env vars: `VITE_ARCHIVE_API_URL=https://api.meowacc.com/v1/archive`
   - Or update the service file that calls the API

3. Rebuild and redeploy the frontend with the new API URL

### Step 9: Test End-to-End

1. Open your frontend application
2. Try uploading a file
3. Verify it appears in your Backblaze B2 bucket
4. Check the response includes the public URL

### Step 10: Monitor and Maintain

**View Logs:**
```bash
gcloud run services logs read meowacc-uploader \
  --region=us-central1 \
  --project=eggplays \
  --limit=50
```

**Check Service Status:**
```bash
gcloud run services describe meowacc-uploader \
  --region=us-central1 \
  --project=eggplays
```

**Monitor Metrics:**
- Visit [Cloud Run Console](https://console.cloud.google.com/run)
- Select your service to view metrics, logs, and revisions

## Quick Reference Commands

```bash
# Service URL
SERVICE_URL=$(gcloud run services describe meowacc-uploader \
  --region=us-central1 \
  --format='value(status.url)' \
  --project=eggplays)

# Test health
curl $SERVICE_URL/health

# Test readiness
curl $SERVICE_URL/ready

# View logs
gcloud run services logs read meowacc-uploader \
  --region=us-central1 \
  --project=eggplays

# Check domain mapping
gcloud run domain-mappings describe api.meowacc.com \
  --region=us-central1 \
  --project=eggplays
```

## Troubleshooting

### Upload Endpoint Not Working

1. **Check service logs:**
   ```bash
   gcloud run services logs read meowacc-uploader \
     --region=us-central1 \
     --project=eggplays \
     --limit=20
   ```

2. **Verify B2 credentials:**
   ```bash
   gcloud run services describe meowacc-uploader \
     --region=us-central1 \
     --format='value(spec.template.spec.containers[0].env)' \
     --project=eggplays
   ```

3. **Test B2 connection:**
   ```bash
   curl https://meowacc-uploader-ko73eq7jya-uc.a.run.app/ready
   ```

### Domain Not Working

1. **Check DNS propagation:**
   ```bash
   dig api.meowacc.com
   ```

2. **Verify domain mapping:**
   ```bash
   gcloud run domain-mappings describe api.meowacc.com \
     --region=us-central1 \
     --project=eggplays
   ```

3. **Check SSL certificate status** (should be ACTIVE)

### CORS Issues

If you get CORS errors, verify ALLOWED_ORIGINS includes your frontend domain:

```bash
gcloud run services update meowacc-uploader \
  --region=us-central1 \
  --update-env-vars ALLOWED_ORIGINS=https://meowacc.com,https://www.meowacc.com \
  --project=eggplays
```

## Summary Checklist

- [ ] Test upload endpoint with service URL
- [ ] Create domain mapping for api.meowacc.com
- [ ] Get DNS records from Google
- [ ] Add DNS records to DNS provider
- [ ] Wait for DNS propagation (15 min - 48 hours)
- [ ] Verify SSL certificate is ACTIVE
- [ ] Test custom domain (api.meowacc.com)
- [ ] Update frontend with new API URL
- [ ] Test end-to-end upload flow
- [ ] Monitor logs and metrics

## Need Help?

- Check [DEPLOYMENT.md](./DEPLOYMENT.md) for detailed deployment info
- Check [TROUBLESHOOTING.md](../kawaii-meme-maker-2000/TROUBLESHOOTING.md) for common issues
- View [Cloud Run Documentation](https://cloud.google.com/run/docs)

