# Supabase Edge Functions

This directory contains Supabase Edge Functions for processing jobs.

## Functions

### process-analyze-job

Processes image analysis jobs from the queue.

**Location**: `functions/process-analyze-job/index.ts`

**Trigger**: Automatically invoked when a job is inserted into `job_queue` with `queue_name = 'ai.analyze'`

### process-generate-job

Processes image generation jobs from the queue.

**Location**: `functions/process-generate-job/index.ts`

**Trigger**: Automatically invoked when a job is inserted into `job_queue` with `queue_name = 'ai.generate'`

## Deployment

### Prerequisites

1. Install Supabase CLI:
   ```bash
   npm install -g supabase
   ```

2. Login to Supabase:
   ```bash
   supabase login
   ```

### Deploy All Functions

```bash
./deploy-functions.sh
```

### Deploy Individual Function

```bash
supabase functions deploy process-analyze-job --project-ref ncfeqbpzbfvpnngpargs
supabase functions deploy process-generate-job --project-ref ncfeqbpzbfvpnngpargs
```

## Environment Variables

Set in Supabase Dashboard → Edge Functions → Settings:

- `GEMINI_API_KEY` - Your Gemini API key (required)
- `SUPABASE_URL` - Auto-set by Supabase
- `SUPABASE_SERVICE_ROLE_KEY` - Auto-set by Supabase

## Local Development

### Serve Functions Locally

```bash
# Start Supabase locally
supabase start

# Serve function
supabase functions serve process-analyze-job --no-verify-jwt
```

### Test Function

```bash
curl -X POST http://localhost:54321/functions/v1/process-analyze-job \
  -H "Authorization: Bearer YOUR_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "jobId": "test-123",
    "payload": {
      "image": "base64-image-data"
    }
  }'
```

## Webhook Setup

After deploying functions, set up database webhooks in Supabase Dashboard:

1. Go to **Database** → **Webhooks**
2. Create webhook for `job_queue` table
3. Event: `INSERT`
4. URL: `https://ncfeqbpzbfvpnngpargs.supabase.co/functions/v1/process-analyze-job`
5. Method: `POST`
6. Headers: `Authorization: Bearer {service_role_key}`

See `EDGE_FUNCTIONS_MIGRATION.md` for detailed instructions.

## Monitoring

View logs in Supabase Dashboard → Edge Functions → Logs

