#!/bin/bash
# Deploy Supabase Edge Functions
# Requires: Supabase CLI installed and authenticated

set -e

echo "🚀 Deploying Supabase Edge Functions..."

# Check if Supabase CLI is installed
if ! command -v supabase &> /dev/null; then
  echo "❌ Supabase CLI not found. Install it with:"
  echo "   npm install -g supabase"
  exit 1
fi

# Check if logged in
if ! supabase projects list &> /dev/null; then
  echo "❌ Not logged in to Supabase. Run:"
  echo "   supabase login"
  exit 1
fi

# Get project ID from environment or prompt
PROJECT_ID="${SUPABASE_PROJECT_ID:-ncfeqbpzbfvpnngpargs}"

if [ -z "$PROJECT_ID" ]; then
  echo "Enter your Supabase project ID:"
  read PROJECT_ID
fi

# Deploy analyze job function
echo "📦 Deploying process-analyze-job function..."
supabase functions deploy process-analyze-job \
  --project-ref "$PROJECT_ID" \
  --no-verify-jwt

# Deploy generate job function
echo "📦 Deploying process-generate-job function..."
supabase functions deploy process-generate-job \
  --project-ref "$PROJECT_ID" \
  --no-verify-jwt

# Deploy cleanup function
echo "📦 Deploying cleanup-expired-jobs function..."
supabase functions deploy cleanup-expired-jobs \
  --project-ref "$PROJECT_ID" \
  --no-verify-jwt

echo "✅ Edge Functions deployed successfully!"
echo ""
echo "📝 Next steps:"
echo "1. Set environment variables in Supabase dashboard:"
echo "   - GEMINI_API_KEY"
echo "   - SUPABASE_URL (optional, auto-set)"
echo "   - SUPABASE_SERVICE_ROLE_KEY (optional, auto-set)"
echo ""
echo "2. Set up database webhooks (see WEBHOOK_SETUP.md):"
echo "   - Go to Database → Webhooks in Supabase dashboard"
echo "   - Create webhook for job_queue table on INSERT"
echo "   - Point to: https://$PROJECT_ID.supabase.co/functions/v1/process-analyze-job"
echo "   - Or use the trigger function (already created)"
echo ""
echo "3. Set up automatic cleanup:"
echo "   - Option A: pg_cron (see migrations/003_create_cleanup_schedule.sql)"
echo "   - Option B: Edge Function with cron trigger"
echo "   - Option C: External cron job"

