# Cloud Run Deployment Configuration Fix

## Issue

The backend is experiencing 401 authentication errors with Supabase, likely because `SUPABASE_SERVICE_ROLE_KEY` is not properly configured in the Cloud Run deployment.

## Root Cause Analysis

Based on the deployment configuration, the issue could be:

1. **Secrets not configured**: The service might be expecting secrets but they don't exist in Secret Manager
2. **Environment variables not set**: The service might be using env vars but they're not set in Cloud Run
3. **Wrong key type**: The anon key might be set instead of the service_role key
4. **Secrets not accessible**: The Cloud Run service account might not have permission to access secrets

## Diagnostic Steps

### 1. Check Current Configuration

Run the diagnostic script:

```bash
./check-cloudrun-config.sh
```

This will show:
- Current environment variables
- Current secrets configuration
- Whether `SUPABASE_SERVICE_ROLE_KEY` is configured
- Whether the secret exists in Secret Manager

### 2. Verify Secret Exists

Check if the secret exists in Secret Manager:

```bash
gcloud secrets list --project=$GCP_PROJECT_ID | grep supabase
```

Should see:
- `supabase-url`
- `supabase-service-role-key`

### 3. Check Secret Value

Verify the secret contains the correct service_role key (not anon key):

```bash
# Get the secret value length (should be 200+ characters for service_role)
gcloud secrets versions access latest --secret="supabase-service-role-key" --project=$GCP_PROJECT_ID | wc -c

# Check first few characters (should start with 'eyJ' for JWT)
gcloud secrets versions access latest --secret="supabase-service-role-key" --project=$GCP_PROJECT_ID | head -c 10
```

## Fix Options

### Option 1: Set Up Secrets (Recommended)

If secrets don't exist, create them:

```bash
./setup-secrets-unified.sh
```

This script will:
1. Prompt for Supabase URL
2. Prompt for Supabase service_role key
3. Create secrets in Secret Manager
4. Grant Cloud Run service account access

Then redeploy:

```bash
./deploy.sh
```

### Option 2: Use Environment Variables

If you prefer environment variables (they're encrypted at rest in Cloud Run):

1. Get your service_role key from Supabase dashboard:
   - Go to Settings → API
   - Copy the **service_role** key (not anon key)

2. Deploy with environment variables:

```bash
export SUPABASE_URL="https://ncfeqbpzbfvpnngpargs.supabase.co"
export SUPABASE_SERVICE_ROLE_KEY="<your-service-role-key>"
./deploy.sh
```

### Option 3: Fix Existing Deployment

If the service is already deployed but misconfigured:

#### Check current config:
```bash
gcloud run services describe meowacc-uploader \
  --region=us-central1 \
  --format='yaml(spec.template.spec.containers[0].env)'
```

#### If using secrets but secret doesn't exist:
```bash
# Create the secret first
./setup-secrets-unified.sh

# Then redeploy (deploy.sh will auto-detect and use secrets)
./deploy.sh
```

#### If using env vars but wrong value:
```bash
# Update the service with correct env var
gcloud run services update meowacc-uploader \
  --region=us-central1 \
  --update-env-vars="SUPABASE_SERVICE_ROLE_KEY=<correct-service-role-key>"
```

## Verification

After fixing, verify the configuration:

1. **Check service configuration**:
   ```bash
   ./check-cloudrun-config.sh
   ```

2. **Check backend logs**:
   ```bash
   gcloud run services logs read meowacc-uploader \
     --region=us-central1 \
     --limit=50
   ```

   Look for:
   - ✅ `Connected to Supabase` - success
   - ❌ `Supabase authentication failed (401 Unauthorized)` - still misconfigured

3. **Test the API**:
   ```bash
   curl https://api.meowacc.com/health
   ```

4. **Test job creation**:
   Submit a test job and verify it appears in the Supabase `jobs` table

## Common Issues

### Issue: Secret exists but service can't access it

**Symptom**: Secret is configured but still getting 401 errors

**Fix**: Grant Cloud Run service account access to the secret:

```bash
PROJECT_NUMBER=$(gcloud projects describe $GCP_PROJECT_ID --format='value(projectNumber)')
SERVICE_ACCOUNT="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"

gcloud secrets add-iam-policy-binding supabase-service-role-key \
  --member="serviceAccount:${SERVICE_ACCOUNT}" \
  --role="roles/secretmanager.secretAccessor" \
  --project=$GCP_PROJECT_ID
```

### Issue: Wrong key type (anon instead of service_role)

**Symptom**: Key is configured but still getting 401 errors

**Fix**: 
1. Get the correct service_role key from Supabase dashboard
2. Update the secret or env var with the correct key

### Issue: Key has whitespace/newlines

**Symptom**: Key appears correct but authentication fails

**Fix**: Ensure the key has no extra whitespace:

```bash
# When setting secret, use -n flag to avoid newline
echo -n "<key>" | gcloud secrets create supabase-service-role-key \
  --data-file=- \
  --project=$GCP_PROJECT_ID
```

## Quick Fix Command

If you just need to quickly update the service_role key:

```bash
# Get the key from Supabase dashboard, then:
export SUPABASE_SERVICE_ROLE_KEY="<paste-key-here>"

# Update Cloud Run service
gcloud run services update meowacc-uploader \
  --region=us-central1 \
  --update-env-vars="SUPABASE_SERVICE_ROLE_KEY=${SUPABASE_SERVICE_ROLE_KEY}"
```

## Related Files

- `check-cloudrun-config.sh` - Diagnostic script to check current configuration
- `setup-secrets-unified.sh` - Script to set up secrets in Secret Manager
- `deploy.sh` - Deployment script that auto-detects secrets/env vars
- `cloudbuild.yaml` - CI/CD configuration for automated deployments

