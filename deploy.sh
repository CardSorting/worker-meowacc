#!/bin/bash

# Deployment script for Meowacc Backblaze Uploader Cloud Run service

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

if [ -z "$B2_KEY_ID" ]; then
    echo -e "${YELLOW}⚠️  Warning: B2_KEY_ID not set in environment${NC}"
    echo -e "${YELLOW}   You'll need to set it when deploying or via Cloud Run secrets${NC}"
fi

if [ -z "$B2_APP_KEY" ]; then
    echo -e "${YELLOW}⚠️  Warning: B2_APP_KEY not set in environment${NC}"
    echo -e "${YELLOW}   You'll need to set it when deploying or via Cloud Run secrets${NC}"
fi

# Set defaults
REGION=${REGION:-us-central1}
SERVICE_NAME=${SERVICE_NAME:-meowacc-uploader}
MEMORY=${MEMORY:-512Mi}
CPU=${CPU:-1}
TIMEOUT=${TIMEOUT:-60s}
MAX_INSTANCES=${MAX_INSTANCES:-10}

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

# Add environment variables if they're set
if [ ! -z "$B2_KEY_ID" ]; then
    DEPLOY_CMD="$DEPLOY_CMD --set-env-vars B2_KEY_ID=$B2_KEY_ID"
fi

if [ ! -z "$B2_APP_KEY" ]; then
    DEPLOY_CMD="$DEPLOY_CMD --set-env-vars B2_APP_KEY=$B2_APP_KEY"
fi

if [ ! -z "$B2_ENDPOINT" ]; then
    DEPLOY_CMD="$DEPLOY_CMD --set-env-vars B2_ENDPOINT=$B2_ENDPOINT"
fi

if [ ! -z "$B2_REGION" ]; then
    DEPLOY_CMD="$DEPLOY_CMD --set-env-vars B2_REGION=$B2_REGION"
fi

if [ ! -z "$B2_BUCKET" ]; then
    DEPLOY_CMD="$DEPLOY_CMD --set-env-vars B2_BUCKET=$B2_BUCKET"
fi

if [ ! -z "$B2_BUCKET_ID" ]; then
    DEPLOY_CMD="$DEPLOY_CMD --set-env-vars B2_BUCKET_ID=$B2_BUCKET_ID"
fi

if [ ! -z "$B2_PUBLIC_URL" ]; then
    DEPLOY_CMD="$DEPLOY_CMD --set-env-vars REDACTED_SECRET$B2_PUBLIC_URL"
fi

if [ ! -z "$ALLOWED_ORIGINS" ]; then
    DEPLOY_CMD="$DEPLOY_CMD --set-env-vars ALLOWED_ORIGINS=$ALLOWED_ORIGINS"
fi

# Execute deployment
eval $DEPLOY_CMD

echo -e "${GREEN}✅ Deployment complete!${NC}"
echo -e "${GREEN}🌐 Service URL:${NC}"
SERVICE_URL=$(gcloud run services describe $SERVICE_NAME --region $REGION --format 'value(status.url)')
echo $SERVICE_URL

echo ""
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

