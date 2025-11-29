#!/bin/bash

# Script to set Backblaze B2 credentials for Cloud Run service

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${GREEN}🔐 Setting Backblaze B2 Credentials for Cloud Run${NC}"
echo ""

# Get GCP project
GCP_PROJECT_ID=$(gcloud config get-value project)
REGION=${REGION:-us-central1}
SERVICE_NAME=${SERVICE_NAME:-meowacc-uploader}

echo -e "${BLUE}Project: ${GCP_PROJECT_ID}${NC}"
echo -e "${BLUE}Region: ${REGION}${NC}"
echo -e "${BLUE}Service: ${SERVICE_NAME}${NC}"
echo ""

# Prompt for required credentials
echo -e "${YELLOW}Please provide your Backblaze B2 credentials:${NC}"
echo ""

read -p "B2_KEY_ID: " B2_KEY_ID
if [ -z "$B2_KEY_ID" ]; then
    echo -e "${RED}❌ Error: B2_KEY_ID is required${NC}"
    exit 1
fi

read -sp "B2_APP_KEY: " B2_APP_KEY
echo ""
if [ -z "$B2_APP_KEY" ]; then
    echo -e "${RED}❌ Error: B2_APP_KEY is required${NC}"
    exit 1
fi

read -p "B2_BUCKET_ID: " B2_BUCKET_ID
if [ -z "$B2_BUCKET_ID" ]; then
    echo -e "${RED}❌ Error: B2_BUCKET_ID is required${NC}"
    exit 1
fi

# Optional credentials with defaults
read -p "B2_BUCKET [meowacc-archive]: " B2_BUCKET
B2_BUCKET=${B2_BUCKET:-meowacc-archive}

read -p "B2_PUBLIC_URL (optional, press Enter to skip): " B2_PUBLIC_URL

read -p "ALLOWED_ORIGINS [https://meowacc.com,https://www.meowacc.com]: " ALLOWED_ORIGINS
ALLOWED_ORIGINS=${ALLOWED_ORIGINS:-https://meowacc.com,https://www.meowacc.com}

echo ""
echo -e "${GREEN}📝 Updating Cloud Run service with credentials...${NC}"

# Build the update command
UPDATE_CMD="gcloud run services update $SERVICE_NAME \
  --region=$REGION \
  --update-env-vars B2_KEY_ID=$B2_KEY_ID \
  --update-env-vars B2_APP_KEY=$B2_APP_KEY \
  --update-env-vars B2_BUCKET_ID=$B2_BUCKET_ID \
  --update-env-vars B2_BUCKET=$B2_BUCKET \
  --update-env-vars ALLOWED_ORIGINS=$ALLOWED_ORIGINS"

# Add optional B2_PUBLIC_URL if provided
if [ ! -z "$B2_PUBLIC_URL" ]; then
    UPDATE_CMD="$UPDATE_CMD --update-env-vars REDACTED_SECRET$B2_PUBLIC_URL"
fi

UPDATE_CMD="$UPDATE_CMD --project=$GCP_PROJECT_ID"

# Execute the update
eval $UPDATE_CMD

echo ""
echo -e "${GREEN}✅ Credentials set successfully!${NC}"
echo ""
echo -e "${YELLOW}📋 Verifying service status...${NC}"

# Wait a moment for the service to update
sleep 3

# Check service status
SERVICE_URL=$(gcloud run services describe $SERVICE_NAME \
  --region=$REGION \
  --format='value(status.url)' \
  --project=$GCP_PROJECT_ID)

echo -e "${GREEN}🌐 Service URL: ${SERVICE_URL}${NC}"
echo ""

# Test health endpoint
echo -e "${YELLOW}Testing health endpoint...${NC}"
if curl -s -f "$SERVICE_URL/health" > /dev/null; then
    echo -e "${GREEN}✅ Health check passed!${NC}"
else
    echo -e "${YELLOW}⚠️  Health check failed. Service may still be starting.${NC}"
    echo -e "${BLUE}Check logs with:${NC}"
    echo -e "  gcloud run services logs read $SERVICE_NAME --region=$REGION --project=$GCP_PROJECT_ID"
fi

echo ""
echo -e "${GREEN}✅ Done!${NC}"

