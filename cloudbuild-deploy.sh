#!/bin/bash

# Cloud Build deployment script
# Dynamically builds deployment command based on available secrets

set -e

SERVICE_NAME="meowacc-uploader"
REGION="us-central1"

# Check if secrets exist and build secrets array
SECRETS_ARRAY=()

check_secret() {
    local secret_name=$1
    if gcloud secrets describe "$secret_name" --project="$PROJECT_ID" &>/dev/null; then
        return 0
    else
        return 1
    fi
}

# Required Supabase secrets
if check_secret "supabase-url" && check_secret "supabase-service-role-key"; then
    SECRETS_ARRAY+=("SUPABASE_URL=supabase-url:latest")
    SECRETS_ARRAY+=("SUPABASE_SERVICE_ROLE_KEY=supabase-service-role-key:latest")
    
    # Optional secrets
    check_secret "supabase-storage-bucket" && SECRETS_ARRAY+=("SUPABASE_STORAGE_BUCKET=supabase-storage-bucket:latest")
    check_secret "REDACTED_SECRET" && SECRETS_ARRAY+=("GEMINI_API_KEY=REDACTED_SECRET:latest")
    check_secret "redis-url" && SECRETS_ARRAY+=("REDIS_URL=redis-url:latest")
    check_secret "cloudamqp-url" && SECRETS_ARRAY+=("CLOUDAMQP_URL=cloudamqp-url:latest")
    check_secret "allowed-origins" && SECRETS_ARRAY+=("ALLOWED_ORIGINS=allowed-origins:latest")
else
    echo "ERROR: Required secrets (supabase-url, supabase-service-role-key) not found!"
    echo "Set up secrets using: ./setup-secrets-unified.sh"
    exit 1
fi

# Build deployment command
DEPLOY_CMD="gcloud run deploy $SERVICE_NAME \
  --image gcr.io/$PROJECT_ID/$SERVICE_NAME:\${SHORT_SHA} \
  --region=$REGION \
  --platform=managed \
  --allow-unauthenticated \
  --memory=512Mi \
  --cpu=1 \
  --timeout=60s \
  --max-instances=10 \
  --min-instances=0 \
  --concurrency=80 \
  --port=8080"

# Add secrets
if [ ${#SECRETS_ARRAY[@]} -gt 0 ]; then
    SECRETS_STRING=$(IFS=,; echo "${SECRETS_ARRAY[*]}")
    DEPLOY_CMD="$DEPLOY_CMD --update-secrets=$SECRETS_STRING"
fi

# Add revision annotations if SHORT_SHA and BRANCH_NAME are provided
if [ -n "$SHORT_SHA" ]; then
    ANNOTATIONS="commit-sha=$SHORT_SHA"
    if [ -n "$BRANCH_NAME" ]; then
        ANNOTATIONS="$ANNOTATIONS,commit-branch=$BRANCH_NAME"
    fi
    DEPLOY_CMD="$DEPLOY_CMD --revision-annotations=$ANNOTATIONS"
fi

# Execute deployment
eval $DEPLOY_CMD

