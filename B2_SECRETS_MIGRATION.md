# Backblaze B2 Secrets Migration Summary

This document summarizes the migration from environment variables to Cloud Run secrets for Backblaze B2 credentials.

## What Changed

### ✅ Updated Files

1. **`deploy.sh`**
   - Automatically detects and uses Cloud Run secrets if they exist
   - Falls back to environment variables for backward compatibility
   - Provides clear feedback about which method is being used

2. **`setup-secrets.sh`** (NEW)
   - Interactive script to set up Cloud Run secrets
   - Creates secrets in Secret Manager
   - Grants Cloud Run service account access
   - Handles both required and optional B2 credentials

3. **`set-credentials.sh`**
   - Updated to use Cloud Run secrets instead of environment variables
   - Creates/updates secrets and grants access
   - Updates Cloud Run service to use secrets

4. **`cloudbuild.yaml`**
   - Configured to use Cloud Run secrets during CI/CD deployments
   - Uses `--update-secrets` flag for B2 credentials

5. **Documentation Updates**
   - `DEPLOY_WITH_CREDENTIALS.md`: Secrets now recommended approach
   - `README.md`: Added secrets section
   - `SETUP.md`: Updated to prioritize secrets
   - `DEPLOYMENT.md`: Added secrets deployment options
   - `QUICK_DEPLOY.md`: Updated quick reference

## Benefits

- ✅ **More Secure**: Credentials stored in Secret Manager, not in environment variables
- ✅ **Automatic Detection**: `deploy.sh` automatically uses secrets if they exist
- ✅ **Backward Compatible**: Falls back to environment variables if secrets aren't found
- ✅ **Easy Setup**: `./setup-secrets.sh` provides interactive setup experience
- ✅ **Versioned**: Secret Manager tracks versions of your secrets
- ✅ **Auditable**: Access to secrets is logged and auditable
- ✅ **Rotatable**: Easy to rotate secrets without redeploying

## Quick Start

### For New Deployments

```bash
# 1. Set up secrets
./setup-secrets.sh

# 2. Deploy (automatically uses secrets)
export GCP_PROJECT_ID=your-project-id
./deploy.sh
```

### For Existing Deployments

If you're currently using environment variables, you can migrate to secrets:

```bash
# 1. Set up secrets (will create/update them)
./set-credentials.sh

# 2. Redeploy (will now use secrets)
./deploy.sh
```

## Secret Names

The following secrets are created in Secret Manager:

- `b2-key-id` → Maps to `B2_KEY_ID` environment variable
- `b2-app-key` → Maps to `B2_APP_KEY` environment variable
- `b2-bucket-id` → Maps to `B2_BUCKET_ID` environment variable
- `b2-bucket` → Maps to `B2_BUCKET` environment variable (optional)
- `b2-public-url` → Maps to `B2_PUBLIC_URL` environment variable (optional)

## Permissions

The Cloud Run service account (`PROJECT_NUMBER-compute@developer.gserviceaccount.com`) is automatically granted the `roles/secretmanager.secretAccessor` role for all B2 secrets.

## Troubleshooting

### Secrets Not Found

If `deploy.sh` reports that secrets are not found:

1. Run `./setup-secrets.sh` to create them
2. Or ensure environment variables are set for fallback

### Cloud Build Deployment Fails

If Cloud Build fails with secret access errors:

1. Ensure secrets exist: `gcloud secrets list`
2. Ensure Cloud Run service account has access: `gcloud secrets get-iam-policy b2-key-id`
3. Ensure Cloud Build service account has `roles/run.admin` role

### Service Can't Access Secrets

If the service starts but can't access secrets:

1. Check service account permissions: `gcloud secrets get-iam-policy b2-key-id`
2. Verify secrets exist: `gcloud secrets list`
3. Check service logs: `gcloud run services logs read meowacc-uploader --region=us-central1`

## Migration Checklist

- [x] Updated `deploy.sh` to detect and use secrets
- [x] Created `setup-secrets.sh` helper script
- [x] Updated `set-credentials.sh` to use secrets
- [x] Updated `cloudbuild.yaml` for CI/CD
- [x] Updated all documentation
- [ ] Test deployment with secrets
- [ ] Verify service can access secrets
- [ ] Update production deployment

## Next Steps

1. **Test locally**: Set up secrets and test deployment
2. **Update production**: Run `./setup-secrets.sh` and redeploy
3. **Remove old env vars**: Once verified, remove B2 credentials from environment variables
4. **Monitor**: Check service logs to ensure secrets are being accessed correctly

## Additional Resources

- [Google Cloud Secret Manager Documentation](https://cloud.google.com/secret-manager/docs)
- [Cloud Run Secrets Documentation](https://cloud.google.com/run/docs/configuring/secrets)
- [DEPLOY_WITH_CREDENTIALS.md](./DEPLOY_WITH_CREDENTIALS.md) - Detailed deployment guide

