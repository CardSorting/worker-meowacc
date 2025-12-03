#!/bin/bash

# Script to set Backblaze B2 credentials for Cloud Run service
# Now uses Cloud Run secrets (recommended) instead of environment variables

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${GREEN}🔐 Setting Backblaze B2 Credentials for Cloud Run${NC}"
echo -e "${YELLOW}💡 This script now uses Cloud Run secrets (recommended for production)${NC}"
echo ""

# Get GCP project
GCP_PROJECT_ID=$(gcloud config get-value project 2>/dev/null || echo "")
if [ -z "$GCP_PROJECT_ID" ]; then
    read -p "Enter your GCP Project ID: " GCP_PROJECT_ID
    if [ -z "$GCP_PROJECT_ID" ]; then
        echo -e "${RED}❌ Error: GCP Project ID is required${NC}"
        exit 1
    fi
fi

# Get project number for service account
PROJECT_NUMBER=$(gcloud projects describe "$GCP_PROJECT_ID" --format='value(projectNumber)' 2>/dev/null || echo "")
if [ -z "$PROJECT_NUMBER" ]; then
    echo -e "${RED}❌ Error: Could not get project number for $GCP_PROJECT_ID${NC}"
    exit 1
fi

SERVICE_ACCOUNT="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"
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
echo -e "${GREEN}📝 Creating/updating secrets in Secret Manager...${NC}"

# Function to create or update secret
create_or_update_secret() {
    local secret_name=$1
    local secret_value=$2
    
    if gcloud secrets describe "$secret_name" --project="$GCP_PROJECT_ID" &>/dev/null; then
        echo -e "${YELLOW}  Updating existing secret: $secret_name${NC}"
        echo -n "$secret_value" | gcloud secrets versions add "$secret_name" --data-file=- --project="$GCP_PROJECT_ID"
    else
        echo -e "${GREEN}  Creating new secret: $secret_name${NC}"
        echo -n "$secret_value" | gcloud secrets create "$secret_name" --data-file=- --project="$GCP_PROJECT_ID"
    fi
}

# Create required secrets
create_or_update_secret "b2-key-id" "$B2_KEY_ID"
create_or_update_secret "b2-app-key" "$B2_APP_KEY"
create_or_update_secret "b2-bucket-id" "$B2_BUCKET_ID"

# Create optional secrets
if [ ! -z "$B2_BUCKET" ]; then
    create_or_update_secret "b2-bucket" "$B2_BUCKET"
fi

if [ ! -z "$B2_PUBLIC_URL" ]; then
    create_or_update_secret "b2-public-url" "$B2_PUBLIC_URL"
fi

echo ""
echo -e "${GREEN}🔑 Granting Cloud Run service account access to secrets...${NC}"

# Grant access to secrets
grant_secret_access() {
    local secret_name=$1
    echo -e "${BLUE}  Granting access to: $secret_name${NC}"
    gcloud secrets add-iam-policy-binding "$secret_name" \
        --member="serviceAccount:${SERVICE_ACCOUNT}" \
        --role="roles/secretmanager.secretAccessor" \
        --project="$GCP_PROJECT_ID" \
        --quiet
}

grant_secret_access "b2-key-id"
grant_secret_access "b2-app-key"
grant_secret_access "b2-bucket-id"

if [ ! -z "$B2_BUCKET" ]; then
    grant_secret_access "b2-bucket"
fi

if [ ! -z "$B2_PUBLIC_URL" ]; then
    grant_secret_access "b2-public-url"
fi

echo ""
echo -e "${GREEN}📝 Updating Cloud Run service to use secrets...${NC}"

# Build the update command with secrets
SECRETS_ARRAY=("B2_KEY_ID=b2-key-id:latest" "B2_APP_KEY=b2-app-key:latest" "B2_BUCKET_ID=b2-bucket-id:latest")

if [ ! -z "$B2_BUCKET" ]; then
    SECRETS_ARRAY+=("B2_BUCKET=b2-bucket:latest")
fi

if [ ! -z "$B2_PUBLIC_URL" ]; then
    SECRETS_ARRAY+=("REDACTED_SECRETb2-public-url:latest")
fi

SECRETS_STRING=$(IFS=,; echo "${SECRETS_ARRAY[*]}")

# Build the update command
UPDATE_CMD="gcloud run services update $SERVICE_NAME \
  --region=$REGION \
  --update-secrets=$SECRETS_STRING \
  --update-env-vars ALLOWED_ORIGINS=$ALLOWED_ORIGINS \
  --project=$GCP_PROJECT_ID"

# Execute the update
eval $UPDATE_CMD

echo ""
echo -e "${GREEN}✅ Credentials set successfully using Cloud Run secrets!${NC}"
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

