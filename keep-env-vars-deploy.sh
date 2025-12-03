#!/bin/bash

# Deployment script that works with existing environment variables
# This is simpler than migrating to secrets and works just fine

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

SERVICE_NAME="meowacc-uploader"
REGION="us-central1"
GCP_PROJECT_ID=$(gcloud config get-value project 2>/dev/null || echo "")

if [ -z "$GCP_PROJECT_ID" ]; then
    echo -e "${RED}Error: GCP_PROJECT_ID not set${NC}"
    exit 1
fi

echo -e "${GREEN}🚀 Deploying with Environment Variables${NC}"
echo ""

# Build and push image
COMMIT_SHA=$(git rev-parse --short HEAD 2>/dev/null || echo "latest")
BUILD_TAG="gcr.io/$GCP_PROJECT_ID/$SERVICE_NAME:$COMMIT_SHA"
LATEST_TAG="gcr.io/$GCP_PROJECT_ID/$SERVICE_NAME:latest"

if [ "$COMMIT_SHA" != "latest" ]; then
    echo -e "${BLUE}Building image... (commit: $COMMIT_SHA)${NC}"
    gcloud builds submit --tag "$BUILD_TAG" --tag "$LATEST_TAG"
    # Use latest tag for deployment (more reliable)
    DEPLOY_IMAGE="$LATEST_TAG"
else
    echo -e "${BLUE}Building image...${NC}"
    gcloud builds submit --tag "$LATEST_TAG"
    DEPLOY_IMAGE="$LATEST_TAG"
fi

echo ""
echo -e "${GREEN}📦 Image built successfully${NC}"
echo ""

# Get current env vars to preserve them
echo -e "${BLUE}Reading current environment variables...${NC}"
CURRENT_ENV_RAW=$(gcloud run services describe "$SERVICE_NAME" \
    --region="$REGION" \
    --project="$GCP_PROJECT_ID" \
    --format='get(spec.template.spec.containers[0].env)' 2>/dev/null || echo "")

# Deploy - this will keep existing env vars and just update the image
echo -e "${BLUE}Deploying new revision...${NC}"
echo -e "${YELLOW}Note: Existing environment variables will be preserved${NC}"
echo ""

gcloud run deploy "$SERVICE_NAME" \
    --image "$DEPLOY_IMAGE" \
    --region="$REGION" \
    --platform managed \
    --allow-unauthenticated \
    --memory 512Mi \
    --cpu 1 \
    --timeout 60s \
    --max-instances 10 \
    --min-instances 0 \
    --concurrency 80 \
    --port 8080

echo ""
echo -e "${GREEN}✅ Deployment complete!${NC}"
echo ""

# Get service URL
SERVICE_URL=$(gcloud run services describe "$SERVICE_NAME" \
    --region="$REGION" \
    --format='value(status.url)')

echo -e "${BLUE}Service URL:${NC}"
echo "$SERVICE_URL"
echo ""

echo -e "${BLUE}Testing health endpoint...${NC}"
sleep 3
if curl -sf "$SERVICE_URL/health" > /dev/null; then
    echo -e "${GREEN}✓ Service is healthy${NC}"
else
    echo -e "${YELLOW}⚠ Health check failed (service may still be starting)${NC}"
fi

echo ""
echo -e "${BLUE}💡 Note:${NC}"
echo -e "${YELLOW}This deployment uses environment variables instead of secrets.${NC}"
echo -e "${YELLOW}For production, consider migrating to secrets for better security.${NC}"

