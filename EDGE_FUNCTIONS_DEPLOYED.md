# Edge Functions Deployment Summary

All edge functions have been successfully deployed to Supabase using MCP!

## ✅ Deployed Functions

### 1. **process-analyze-job** 
- **Status**: ACTIVE ✅
- **Version**: 2
- **ID**: `5ac2d9d4-7399-4c1f-a768-23f48881b5ec`
- **Purpose**: Processes image analysis jobs from the queue
- **Trigger**: Webhook on `job_queue` INSERT where `queue_name = 'ai.analyze'`

### 2. **process-generate-job**
- **Status**: ACTIVE ✅
- **Version**: 1
- **ID**: `c5f75447-3715-4b4a-a18e-9133c155af19`
- **Purpose**: Processes image generation jobs from the queue
- **Trigger**: Webhook on `job_queue` INSERT where `queue_name = 'ai.generate'`

### 3. **cleanup-expired-jobs**
- **Status**: ACTIVE ✅
- **Version**: 1
- **ID**: `4cd39dd6-a620-43c2-bf46-773826237363`
- **Purpose**: Cleans up expired rows from job-related tables
- **Trigger**: Manual invocation or cron schedule

## Next Steps

### 1. Set Environment Variables ⚠️

Go to Supabase Dashboard → **Edge Functions** → **Settings** → **Secrets**

**Required:**
- `GEMINI_API_KEY` - Your Google Gemini API key
  - Get from: https://aistudio.google.com/apikey

**Optional (usually auto-set by Supabase):**
- `SUPABASE_URL` - Auto-set
- `SUPABASE_SERVICE_ROLE_KEY` - Auto-set

### 2. Configure Database Webhooks ⚠️

Go to Supabase Dashboard → **Database** → **Webhooks**

**Create webhook for analyze jobs:**
- Name: `process-analyze-jobs`
- Table: `job_queue`
- Event: `INSERT`
- URL: `https://ncfeqbpzbfvpnngpargs.supabase.co/functions/v1/process-analyze-job`
- Method: `POST`
- Headers:
  ```
  Authorization: Bearer {service_role_key}
  Content-Type: application/json
  ```
- Body:
  ```json
  {
    "jobId": "{{job_id}}",
    "payload": {{payload}}
  }
  ```
- Filter: `queue_name = 'ai.analyze' AND status = 'pending'`

**Create webhook for generate jobs:**
- Name: `process-generate-jobs`
- Table: `job_queue`
- Event: `INSERT`
- URL: `https://ncfeqbpzbfvpnngpargs.supabase.co/functions/v1/process-generate-job`
- Method: `POST`
- Headers: Same as above
- Body: Same as above
- Filter: `queue_name = 'ai.generate' AND status = 'pending'`

**See**: `supabase/WEBHOOK_SETUP.md` for detailed instructions

### 3. Test the Setup

1. Submit a test job via your API
2. Check Edge Functions logs in Supabase dashboard
3. Verify job is processed and status updated

## Dashboard Links

- **Edge Functions**: https://app.supabase.com/project/ncfeqbpzbfvpnngpargs/functions
- **Edge Function Logs**: https://app.supabase.com/project/ncfeqbpzbfvpnngpargs/functions/logs
- **Webhooks**: https://app.supabase.com/project/ncfeqbpzbfvpnngpargs/database/webhooks
- **Settings**: https://app.supabase.com/project/ncfeqbpzbfvpnngpargs/settings/api

## Deployment Details

**Project ID**: `ncfeqbpzbfvpnngpargs`  
**Deployment Method**: MCP (Model Context Protocol)  
**Deployment Date**: 2024-12-03

All functions are currently **ACTIVE** and ready to process jobs once:
1. Environment variables are set (especially `GEMINI_API_KEY`)
2. Webhooks are configured

## Documentation

- **Quick Setup**: `supabase/QUICK_SETUP.md`
- **Complete Guide**: `supabase/EDGE_FUNCTIONS_SETUP.md`
- **Webhook Setup**: `supabase/WEBHOOK_SETUP.md`
- **Migration Guide**: `supabase/EDGE_FUNCTIONS_MIGRATION.md`

## Verification

You can verify the deployment by:

1. **Checking functions list:**
   ```bash
   # Via MCP or Supabase Dashboard
   ```

2. **Testing a function:**
   ```bash
   curl -X POST https://ncfeqbpzbfvpnngpargs.supabase.co/functions/v1/cleanup-expired-jobs \
     -H "Authorization: Bearer YOUR_ANON_KEY" \
     -H "Content-Type: application/json"
   ```

3. **Checking logs:**
   - Go to Edge Functions → Logs in Supabase dashboard

---

✅ **All edge functions deployed successfully via MCP!**

