#!/bin/bash
# Diagnostic script to check Cloud Run service configuration

set -e

GCP_PROJECT_ID=${GCP_PROJECT_ID:-$(gcloud config get-value project 2>/dev/null)}
SERVICE_NAME=${SERVICE_NAME:-meowacc-uploader}
REGION=${REGION:-us-central1}

if [ -z "$GCP_PROJECT_ID" ]; then
    echo "❌ Error: GCP_PROJECT_ID not set"
    exit 1
fi

echo "🔍 Checking Cloud Run Service Configuration"
echo "Project: $GCP_PROJECT_ID"
echo "Service: $SERVICE_NAME"
echo "Region: $REGION"
echo ""

# Check if service exists
if ! gcloud run services describe "$SERVICE_NAME" --region="$REGION" --project="$GCP_PROJECT_ID" &>/dev/null; then
    echo "❌ Service '$SERVICE_NAME' not found in region '$REGION'"
    exit 1
fi

echo "✅ Service exists"
echo ""

# Get environment variables
echo "📋 Environment Variables:"
ENV_VARS=$(gcloud run services describe "$SERVICE_NAME" \
    --region="$REGION" \
    --project="$GCP_PROJECT_ID" \
    --format='value(spec.template.spec.containers[0].env[].name)' 2>/dev/null || echo "")

if [ -z "$ENV_VARS" ]; then
    echo "  (none configured)"
else
    echo "$ENV_VARS" | tr ';' '\n' | while read var; do
        if [ ! -z "$var" ]; then
            echo "  - $var"
        fi
    done
fi
echo ""

# Check for SUPABASE_SERVICE_ROLE_KEY specifically
HAS_SUPABASE_ENV=$(gcloud run services describe "$SERVICE_NAME" \
    --region="$REGION" \
    --project="$GCP_PROJECT_ID" \
    --format='value(spec.template.spec.containers[0].env[?name=="SUPABASE_SERVICE_ROLE_KEY"].name)' 2>/dev/null || echo "")

# Get secrets
echo "🔐 Secrets Configuration:"
SECRETS=$(gcloud run services describe "$SERVICE_NAME" \
    --region="$REGION" \
    --project="$GCP_PROJECT_ID" \
    --format='value(spec.template.spec.containers[0].env[?secretKeyRef].secretKeyRef.name)' 2>/dev/null || echo "")

if [ -z "$SECRETS" ]; then
    echo "  (none configured)"
else
    echo "$SECRETS" | tr ';' '\n' | while read secret; do
        if [ ! -z "$secret" ]; then
            # Get the env var name for this secret
            ENV_NAME=$(gcloud run services describe "$SERVICE_NAME" \
                --region="$REGION" \
                --project="$GCP_PROJECT_ID" \
                --format='value(spec.template.spec.containers[0].env[?secretKeyRef.name=="'$secret'"].name)' 2>/dev/null || echo "")
            echo "  - $ENV_NAME = secret: $secret"
        fi
    done
fi
echo ""

# Check if SUPABASE_SERVICE_ROLE_KEY is configured
echo "🔑 SUPABASE_SERVICE_ROLE_KEY Status:"
if [ ! -z "$HAS_SUPABASE_ENV" ]; then
    echo "  ✅ Configured as environment variable"
elif echo "$SECRETS" | grep -q "supabase-service-role-key"; then
    echo "  ✅ Configured as secret: supabase-service-role-key"
    
    # Verify secret exists in Secret Manager
    if gcloud secrets describe "supabase-service-role-key" --project="$GCP_PROJECT_ID" &>/dev/null; then
        SECRET_LENGTH=$(gcloud secrets versions access latest --secret="supabase-service-role-key" --project="$GCP_PROJECT_ID" | wc -c)
        echo "  ✅ Secret exists in Secret Manager (length: $SECRET_LENGTH chars)"
    else
        echo "  ❌ Secret 'supabase-service-role-key' not found in Secret Manager!"
    fi
else
    echo "  ❌ NOT CONFIGURED - This is the problem!"
    echo ""
    echo "  To fix:"
    echo "    1. Set up secrets: ./setup-secrets-unified.sh"
    echo "    2. Or deploy with env vars: ./deploy.sh"
fi
echo ""

# Check SUPABASE_URL
HAS_SUPABASE_URL=$(gcloud run services describe "$SERVICE_NAME" \
    --region="$REGION" \
    --project="$GCP_PROJECT_ID" \
    --format='value(spec.template.spec.containers[0].env[?name=="SUPABASE_URL"].name)' 2>/dev/null || echo "")

if echo "$SECRETS" | grep -q "supabase-url"; then
    echo "  ✅ SUPABASE_URL configured as secret"
elif [ ! -z "$HAS_SUPABASE_URL" ]; then
    echo "  ✅ SUPABASE_URL configured as environment variable"
else
    echo "  ❌ SUPABASE_URL NOT CONFIGURED"
fi
echo ""

# Get service URL
SERVICE_URL=$(gcloud run services describe "$SERVICE_NAME" \
    --region="$REGION" \
    --project="$GCP_PROJECT_ID" \
    --format='value(status.url)' 2>/dev/null || echo "")

if [ ! -z "$SERVICE_URL" ]; then
    echo "🌐 Service URL: $SERVICE_URL"
    echo ""
    echo "🧪 Testing health endpoint..."
    if curl -s -f "$SERVICE_URL/health" > /dev/null 2>&1; then
        echo "  ✅ Health check passed"
    else
        echo "  ⚠️  Health check failed (service may be starting or misconfigured)"
    fi
fi
