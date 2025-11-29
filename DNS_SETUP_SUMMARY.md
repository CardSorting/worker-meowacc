# DNS Setup for api.meowacc.com

## ✅ Domain Mapping Created

The domain mapping for `api.meowacc.com` has been successfully created and is waiting for DNS configuration.

## DNS Record to Add

Based on the domain mapping output, you need to add this DNS record:

**CNAME Record:**
- **Name:** `api`
- **Type:** `CNAME`
- **Value:** `ghs.googlehosted.com.`
- **TTL:** (use your DNS provider's default, typically 3600 or Auto)

## Current Status

- ✅ Domain mapping created
- ⏳ Waiting for DNS records to be configured
- ⏳ Certificate provisioning pending (will start after DNS is configured)

## Next Steps

### 1. Add DNS Record to Your DNS Provider

**If using Cloudflare:**
1. Log in to Cloudflare dashboard
2. Select the `meowacc.com` domain
3. Go to **DNS** → **Records**
4. Click **Add record**
5. Set:
   - **Type:** CNAME
   - **Name:** `api`
   - **Target:** `ghs.googlehosted.com.`
   - **Proxy status:** DNS only (gray cloud) ⚠️ **Important: Disable proxy**
6. Click **Save**

**If using other DNS providers (GoDaddy, Namecheap, Google Domains, etc.):**
1. Navigate to DNS management
2. Add a CNAME record:
   - **Host/Name:** `api`
   - **Points to/Value:** `ghs.googlehosted.com.`
3. Save the record

### 2. Verify DNS Propagation

After adding the DNS record, wait a few minutes, then check:

```bash
# Check DNS propagation
dig api.meowacc.com
nslookup api.meowacc.com

# You should see the CNAME pointing to ghs.googlehosted.com
```

### 3. Monitor Certificate Provisioning

Once DNS has propagated, Google Cloud will automatically provision an SSL certificate. This can take 15 minutes to a few hours.

Check the status:

```bash
gcloud beta run domain-mappings describe \
  --domain=api.meowacc.com \
  --region=us-central1 \
  --project=eggplays
```

Look for:
- `status.conditions[0].status: 'True'` (Ready)
- `status.conditions[1].status: 'True'` (CertificateProvisioned)

### 4. Test the Custom Domain

Once the certificate is provisioned (status shows `ACTIVE`), test:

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

## Timeline

- **DNS Propagation:** 15 minutes to 2 hours (typically)
- **Certificate Provisioning:** 15 minutes to 2 hours after DNS propagates
- **Total:** Usually 30 minutes to 4 hours

## Troubleshooting

### DNS Not Propagating

1. **Double-check the DNS record:**
   - Name should be exactly `api` (not `api.meowacc.com`)
   - Value should be exactly `ghs.googlehosted.com.` (with trailing dot)

2. **Check DNS propagation:**
   ```bash
   dig api.meowacc.com +short
   # Should return: ghs.googlehosted.com.
   ```

3. **If using Cloudflare:** Make sure proxy is disabled (gray cloud, not orange)

### Certificate Not Provisioning

1. **Verify DNS is correct:**
   ```bash
   dig api.meowacc.com
   ```

2. **Check domain mapping status:**
   ```bash
   gcloud beta run domain-mappings describe \
     --domain=api.meowacc.com \
     --region=us-central1 \
     --project=eggplays
   ```

3. **Wait longer** - Certificate provisioning can take up to 24 hours in rare cases

## Quick Status Check Command

```bash
# Check domain mapping status
gcloud beta run domain-mappings describe \
  --domain=api.meowacc.com \
  --region=us-central1 \
  --project=eggplays \
  --format='value(status.conditions[0].status,status.conditions[1].status)'
```

Expected output when ready: `True True`

## Summary

1. ✅ Domain mapping created
2. ⏳ **Next:** Add CNAME record (`api` → `ghs.googlehosted.com.`) to your DNS provider
3. ⏳ Wait for DNS propagation (15 min - 2 hours)
4. ⏳ Wait for SSL certificate provisioning (15 min - 2 hours after DNS)
5. ✅ Test `https://api.meowacc.com`

