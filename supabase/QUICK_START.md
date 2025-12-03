# Supabase Quick Start Guide

Quick reference for setting up Supabase for the meowacc backend.

## Prerequisites

- Supabase project: https://app.supabase.com/project/ncfeqbpzbfvpnngpargs
- Service role key from Supabase Dashboard → Settings → API

## 5-Minute Setup

### 1. Set Environment Variables

```bash
export SUPABASE_URL=https://ncfeqbpzbfvpnngpargs.supabase.co
export SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

### 2. Run Migrations

**Option A: MCP (Recommended - if you have AI assistant with MCP)**
```bash
./supabase/run-migrations-mcp.sh
# Then ask AI: "Apply Supabase migrations for project ncfeqbpzbfvpnngpargs"
```

**Option B: Supabase Dashboard (Easiest)**
1. Go to **SQL Editor**
2. Copy/paste each file from `supabase/migrations/` in order
3. Run each migration

**Option C: Script**
```bash
./supabase/run-migrations.sh
```

### 3. Deploy Edge Functions

```bash
cd supabase
./deploy-functions.sh
```

### 4. Set Edge Function Environment Variables

In Supabase Dashboard → **Edge Functions** → **Settings**:
- Set `GEMINI_API_KEY`

### 5. Configure Webhooks

In Supabase Dashboard → **Database** → **Webhooks**:

**For analyze jobs:**
- Name: `process-analyze-jobs`
- Table: `job_queue`
- Event: `INSERT`
- URL: `https://ncfeqbpzbfvpnngpargs.supabase.co/functions/v1/process-analyze-job`
- Filter: `queue_name = 'ai.analyze' AND status = 'pending'`
- Headers: `Authorization: Bearer {service_role_key}`

**For generate jobs:**
- Same as above but URL: `process-generate-job`
- Filter: `queue_name = 'ai.generate' AND status = 'pending'`

## Verify Setup

```bash
# Submit test job
curl -X POST https://your-api-url/v1/ai/analyze \
  -H "Content-Type: application/json" \
  -d '{"image": "base64-image"}'

# Check job status
curl https://your-api-url/v1/ai/jobs/{jobId}
```

## Common Commands

### Check Tables
```sql
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public';
```

### Check Functions
```sql
SELECT routine_name FROM information_schema.routines 
WHERE routine_schema = 'public';
```

### Manual Cleanup
```sql
SELECT cleanup_expired_rows();
```

### Check Queue Depth
```sql
SELECT get_queue_depth('ai.analyze');
SELECT get_queue_depth('ai.generate');
```

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Jobs not processing | Check webhooks are configured and enabled |
| Function errors | Check Edge Function logs and GEMINI_API_KEY |
| Connection errors | Verify SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY |
| Slow queries | Check indexes exist, monitor query performance |

## Documentation

- **Complete Setup**: `SETUP_GUIDE.md`
- **Webhook Setup**: `WEBHOOK_SETUP.md`
- **Migrations**: `migrations/README.md`
- **Implementation Details**: `../SUPABASE_IMPLEMENTATION_INVESTIGATION.md`

## Support

- Supabase Dashboard: https://app.supabase.com/project/ncfeqbpzbfvpnngpargs
- Supabase Docs: https://supabase.com/docs

