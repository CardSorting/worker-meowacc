#!/bin/bash
# Quick migration script - removes env vars and sets secrets in one command

set -e

export GCP_PROJECT_ID=$(gcloud config get-value project)
SERVICE_NAME="meowacc-uploader"
REGION="us-central1"

echo "🔄 Migrating to secrets..."
echo ""

# Get current image
CURRENT_IMAGE=$(gcloud run services describe "$SERVICE_NAME" \
    --region="$REGION" \
    --format='value(spec.template.spec.containers[0].image)')

echo "Using image: $CURRENT_IMAGE"
echo ""

# Deploy with removal and secrets in one command
gcloud run deploy "$SERVICE_NAME" \
    --image "$CURRENT_IMAGE" \
    --region="$REGION" \
    --remove-env-vars SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY \
    --update-secrets SUPABASE_URL=supabase-url:latest,SUPABASE_SERVICE_ROLE_KEY=supabase-service-role-key:latest \
    --update-secrets SUPABASE_STORAGE_BUCKET=supabase-storage-bucket:latest \
    --update-secrets GEMINI_API_KEY=REDACTED_SECRET:latest \
    --update-secrets REDIS_URL=redis-url:latest \
    --update-secrets CLOUDAMQP_URL=cloudamqp-url:latest \
    --update-secrets ALLOWED_ORIGINS=allowed-origins:latest

echo ""
echo "✅ Migration complete!"
