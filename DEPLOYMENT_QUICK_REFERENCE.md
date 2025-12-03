# Cloud Run Deployment - Quick Reference

## 🚀 Quick Start

### 1. Set Up Secrets (One-Time)
```bash
./setup-secrets-unified.sh
```

### 2. Deploy
```bash
export GCP_PROJECT_ID=your-project-id
./redeploy.sh  # Recommended: includes validation & health checks
# OR
./deploy.sh    # Quick deployment
```

## 📋 Required Configuration

**Required Secrets:**
- `supabase-url`
- `supabase-service-role-key`

**Optional Secrets:**
- `supabase-storage-bucket`
- `REDACTED_SECRET`
- `redis-url`
- `cloudamqp-url`
- `allowed-origins`

## 🔧 Common Commands

### View Service Status
```bash
gcloud run services describe meowacc-uploader --region us-central1
```

### View Logs
```bash
gcloud run services logs read meowacc-uploader --region us-central1 --limit 50
```

### Test Health
```bash
SERVICE_URL=$(gcloud run services describe meowacc-uploader \
  --region us-central1 --format 'value(status.url)')
curl $SERVICE_URL/health
curl $SERVICE_URL/ready
```

### Rollback
```bash
gcloud run services update-traffic meowacc-uploader \
  --to-revisions=PREVIOUS_REVISION=100 \
  --region us-central1
```

## 📚 Documentation

- **`DEPLOYMENT_STRATEGY.md`** - Full deployment guide
- **`DEPLOYMENT_FIXES_SUMMARY.md`** - What changed
- **`setup-secrets-unified.sh`** - Secret management
- **`redeploy.sh`** - Enhanced deployment
- **`deploy.sh`** - Standard deployment

## ⚠️ Troubleshooting

**Missing secrets?**
```bash
./setup-secrets-unified.sh
```

**Deployment fails?**
```bash
# Check secrets
gcloud secrets list --project=$GCP_PROJECT_ID

# Check logs
gcloud run services logs read meowacc-uploader --region us-central1
```

**Service not starting?**
```bash
# View detailed logs
gcloud run services logs read meowacc-uploader \
  --region us-central1 \
  --limit 100
```

