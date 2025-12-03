#!/bin/bash

# Deployment script for Meowacc Backblaze Uploader Cloud Run service
# Uses Cloud Run secrets for B2 credentials (recommended) or falls back to environment variables

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${GREEN}🚀 Deploying Meowacc Backblaze Uploader to Cloud Run${NC}"

# Check if required environment variables are set
if [ -z "$GCP_PROJECT_ID" ]; then
    echo -e "${RED}❌ Error: GCP_PROJECT_ID environment variable is not set${NC}"
    exit 1
fi

# Set defaults
REGION=${REGION:-us-central1}
SERVICE_NAME=${SERVICE_NAME:-meowacc-uploader}
MEMORY=${MEMORY:-512Mi}
CPU=${CPU:-1}
TIMEOUT=${TIMEOUT:-60s}
MAX_INSTANCES=${MAX_INSTANCES:-10}

# Check if secrets exist in Secret Manager
USE_SECRETS=false
SECRETS_ARRAY=()

check_secret() {
    local secret_name=$1
    if gcloud secrets describe "$secret_name" --project="$GCP_PROJECT_ID" &>/dev/null; then
        return 0
    else
        return 1
    fi
}

# Check for B2 secrets
if check_secret "b2-key-id" && check_secret "b2-app-key" && check_secret "b2-bucket-id"; then
    USE_SECRETS=true
    echo -e "${GREEN}✅ Found Cloud Run secrets for B2 credentials${NC}"
    SECRETS_ARRAY+=("B2_KEY_ID=b2-key-id:latest")
    SECRETS_ARRAY+=("B2_APP_KEY=b2-app-key:latest")
    SECRETS_ARRAY+=("B2_BUCKET_ID=b2-bucket-id:latest")
    
    # Check for optional secrets
    if check_secret "b2-bucket"; then
        SECRETS_ARRAY+=("B2_BUCKET=b2-bucket:latest")
    fi
    if check_secret "b2-public-url"; then
        SECRETS_ARRAY+=("REDACTED_SECRETb2-public-url:latest")
    fi
else
    echo -e "${YELLOW}⚠️  Cloud Run secrets not found, checking for environment variables...${NC}"
    if [ -z "$B2_KEY_ID" ] || [ -z "$B2_APP_KEY" ] || [ -z "$B2_BUCKET_ID" ]; then
        echo -e "${YELLOW}⚠️  Warning: B2 credentials not set${NC}"
        echo -e "${YELLOW}   Set up secrets using: ${GREEN}./setup-secrets.sh${NC}"
        echo -e "${YELLOW}   Or set environment variables: B2_KEY_ID, B2_APP_KEY, B2_BUCKET_ID${NC}"
    fi
fi

echo -e "${GREEN}📦 Building Docker image...${NC}"
gcloud builds submit --tag gcr.io/$GCP_PROJECT_ID/$SERVICE_NAME

echo -e "${GREEN}🚀 Deploying to Cloud Run...${NC}"

# Build the gcloud run deploy command
DEPLOY_CMD="gcloud run deploy $SERVICE_NAME \
  --image gcr.io/$GCP_PROJECT_ID/$SERVICE_NAME:latest \
  --platform managed \
  --region $REGION \
  --allow-unauthenticated \
  --memory $MEMORY \
  --cpu $CPU \
  --timeout $TIMEOUT \
  --max-instances $MAX_INSTANCES"

# Add secrets if using them
if [ "$USE_SECRETS" = true ] && [ ${#SECRETS_ARRAY[@]} -gt 0 ]; then
    SECRETS_STRING=$(IFS=,; echo "${SECRETS_ARRAY[*]}")
    DEPLOY_CMD="$DEPLOY_CMD --update-secrets=$SECRETS_STRING"
    echo -e "${GREEN}✅ Using Cloud Run secrets for B2 credentials${NC}"
fi

# Build environment variables array (for non-sensitive config)
ENV_VARS_ARRAY=()

# Only add B2 credentials as env vars if not using secrets
if [ "$USE_SECRETS" = false ]; then
if [ ! -z "$B2_KEY_ID" ]; then
    ENV_VARS_ARRAY+=("B2_KEY_ID=$B2_KEY_ID")
fi
if [ ! -z "$B2_APP_KEY" ]; then
    ENV_VARS_ARRAY+=("B2_APP_KEY=$B2_APP_KEY")
fi
    if [ ! -z "$B2_BUCKET_ID" ]; then
        ENV_VARS_ARRAY+=("B2_BUCKET_ID=$B2_BUCKET_ID")
    fi
    if [ ! -z "$B2_BUCKET" ]; then
        ENV_VARS_ARRAY+=("B2_BUCKET=$B2_BUCKET")
    fi
    if [ ! -z "$B2_PUBLIC_URL" ]; then
        ENV_VARS_ARRAY+=("REDACTED_SECRET$B2_PUBLIC_URL")
    fi
fi

# Add non-sensitive B2 config as env vars (if not using secrets)
if [ "$USE_SECRETS" = true ]; then
    if [ ! -z "$B2_BUCKET" ] && ! check_secret "b2-bucket"; then
        ENV_VARS_ARRAY+=("B2_BUCKET=$B2_BUCKET")
    fi
    if [ ! -z "$B2_PUBLIC_URL" ] && ! check_secret "b2-public-url"; then
        ENV_VARS_ARRAY+=("REDACTED_SECRET$B2_PUBLIC_URL")
    fi
fi

# Add other non-sensitive environment variables
if [ ! -z "$B2_ENDPOINT" ]; then
    ENV_VARS_ARRAY+=("B2_ENDPOINT=$B2_ENDPOINT")
fi

if [ ! -z "$B2_REGION" ]; then
    ENV_VARS_ARRAY+=("B2_REGION=$B2_REGION")
fi

if [ ! -z "$ALLOWED_ORIGINS" ]; then
    ENV_VARS_ARRAY+=("ALLOWED_ORIGINS=$ALLOWED_ORIGINS")
fi

if [ ! -z "$CLOUDAMQP_URL" ]; then
    ENV_VARS_ARRAY+=("CLOUDAMQP_URL=$CLOUDAMQP_URL")
fi

if [ ! -z "$REDIS_URL" ]; then
    ENV_VARS_ARRAY+=("REDIS_URL=$REDIS_URL")
fi

# Add environment variables if any are set
if [ ${#ENV_VARS_ARRAY[@]} -gt 0 ]; then
    DEPLOY_CMD="$DEPLOY_CMD --set-env-vars=$(IFS=,; echo "${ENV_VARS_ARRAY[*]}")"
fi

# Execute deployment
eval $DEPLOY_CMD

echo -e "${GREEN}✅ Deployment complete!${NC}"
echo -e "${GREEN}🌐 Service URL:${NC}"
SERVICE_URL=$(gcloud run services describe $SERVICE_NAME --region $REGION --format 'value(status.url)')
echo $SERVICE_URL

echo ""
if [ "$USE_SECRETS" = false ]; then
    echo -e "${YELLOW}💡 Tip: For better security, set up Cloud Run secrets:${NC}"
    echo -e "  ${GREEN}./setup-secrets.sh${NC}"
    echo ""
fi
echo -e "${YELLOW}📋 Next Steps:${NC}"
echo -e "To set up custom domain mapping for api.meowacc.com, run:"
echo -e "  ${GREEN}./setup-domain.sh${NC}"
echo ""
echo -e "Or manually:"
echo -e "  ${BLUE}gcloud run domain-mappings create \\${NC}"
echo -e "    ${BLUE}--service=$SERVICE_NAME \\${NC}"
echo -e "    ${BLUE}--domain=api.meowacc.com \\${NC}"
echo -e "    ${BLUE}--region=$REGION \\${NC}"
echo -e "    ${BLUE}--platform=managed${NC}"

