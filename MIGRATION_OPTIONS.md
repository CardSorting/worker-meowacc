# Migration Options Summary

Since Cloud Run doesn't allow changing variable types (env var → secret) in one operation, here are your options:

## Option 1: Keep Using Environment Variables ✅ **SIMPLEST**

**Status:** ✅ Already working  
**Security:** Good enough for most use cases  
**Complexity:** None - just deploy

### Quick Deploy
```bash
./keep-env-vars-deploy.sh
```

This script will:
- Build and push new Docker image
- Deploy with existing environment variables preserved
- No migration needed

**Pros:**
- ✅ Works immediately
- ✅ No migration complexity
- ✅ Environment variables are encrypted at rest in Cloud Run
- ✅ Simple deployments

**Cons:**
- ⚠️ Secrets are slightly more secure (but env vars are still encrypted)

---

## Option 2: Migrate via Service YAML 🔄 **RECOMMENDED**

**Status:** Ready to use  
**Security:** Better - uses Secret Manager  
**Complexity:** Medium - one-time migration

### Migration Steps
```bash
./migrate-via-yaml.sh
```

This script will:
1. Export current service configuration
2. Convert env vars to secrets in the YAML
3. Replace entire service configuration
4. All in one atomic operation

**Requirements:**
- Python 3 with PyYAML (script installs automatically)

**Pros:**
- ✅ Uses Secret Manager (more secure)
- ✅ Complete configuration replacement (bypasses Cloud Run limitations)
- ✅ One-time migration

**Cons:**
- ⚠️ Requires Python and PyYAML
- ⚠️ More complex than env vars

---

## Option 3: Create New Service with Secrets 🆕

**Status:** Manual process  
**Security:** Best - uses Secret Manager from start  
**Complexity:** High - requires DNS/domain changes

### Steps
1. Create new service with secrets:
```bash
export GCP_PROJECT_ID=your-project-id
./setup-secrets-unified.sh  # Set up secrets first

gcloud run deploy meowacc-uploader-v2 \
  --image gcr.io/$GCP_PROJECT_ID/meowacc-uploader:latest \
  --region us-central1 \
  --update-secrets SUPABASE_URL=supabase-url:latest,SUPABASE_SERVICE_ROLE_KEY=supabase-service-role-key:latest
```

2. Test new service
3. Update DNS to point to new service
4. Decommission old service

**Pros:**
- ✅ Clean start with secrets
- ✅ No migration complexity

**Cons:**
- ⚠️ Requires DNS changes
- ⚠️ More manual work
- ⚠️ Downtime during switchover

---

## Recommendation

**For immediate deployment:** Use **Option 1** (keep env vars)
- Environment variables in Cloud Run are still encrypted
- No migration needed
- Deployments work immediately

**For better security:** Use **Option 2** (YAML migration)
- One-time migration to secrets
- More secure credential storage
- Better for production compliance

**Current Setup:**
Your service currently uses environment variables which work fine. You can:
- ✅ Deploy immediately with `./keep-env-vars-deploy.sh`
- ✅ Migrate later when convenient with `./migrate-via-yaml.sh`

---

## Quick Reference

| Option | Command | Complexity | Security |
|--------|---------|------------|----------|
| Keep Env Vars | `./keep-env-vars-deploy.sh` | Low | Good |
| YAML Migration | `./migrate-via-yaml.sh` | Medium | Better |
| New Service | Manual (see above) | High | Best |

---

## Files Created

- `keep-env-vars-deploy.sh` - Simple deployment with env vars
- `migrate-via-yaml.sh` - YAML-based migration to secrets
- `migrate-now.sh` - Direct migration (failed due to Cloud Run limitations)
- `MIGRATION_OPTIONS.md` - This file

