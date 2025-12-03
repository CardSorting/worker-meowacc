#!/bin/bash

# Non-interactive script to set up Cloud Run secrets for Backblaze B2 credentials
# Reads credentials from environment variables

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${GREEN}🔐 Setting up Cloud Run Secrets for Backblaze B2 (Non-Interactive)${NC}"
echo ""

# Get GCP project
GCP_PROJECT_ID=$(gcloud config get-value project 2>/dev/null || echo "")
if [ -z "$GCP_PROJECT_ID" ]; then
    if [ -z "$GCP_PROJECT_ID" ]; then
        echo -e "${RED}❌ Error: GCP Project ID is required${NC}"
        echo "Set GCP_PROJECT_ID environment variable or run: gcloud config set project YOUR_PROJECT_ID"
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

echo -e "${BLUE}Project: ${GCP_PROJECT_ID}${NC}"
echo -e "${BLUE}Project Number: ${PROJECT_NUMBER}${NC}"
echo -e "${BLUE}Service Account: ${SERVICE_ACCOUNT}${NC}"
echo ""

# Check for required environment variables
if [ -z "$B2_KEY_ID" ]; then
    echo -e "${RED}❌ Error: B2_KEY_ID environment variable is required${NC}"
    echo "Set it with: export B2_KEY_ID=your-key-id"
    exit 1
fi

if [ -z "$B2_APP_KEY" ]; then
    echo -e "${RED}❌ Error: B2_APP_KEY environment variable is required${NC}"
    echo "Set it with: export B2_APP_KEY=your-application-key"
    exit 1
fi

if [ -z "$B2_BUCKET_ID" ]; then
    echo -e "${RED}❌ Error: B2_BUCKET_ID environment variable is required${NC}"
    echo "Set it with: export B2_BUCKET_ID=your-bucket-id"
    exit 1
fi

# Set defaults for optional variables
B2_BUCKET=${B2_BUCKET:-meowacc-archive}

echo -e "${GREEN}📝 Creating secrets in Secret Manager...${NC}"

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
echo -e "${GREEN}✅ Secrets setup complete!${NC}"
echo ""
echo -e "${YELLOW}📋 Next Steps:${NC}"
echo -e "1. Update the Cloud Run service to use secrets:"
echo -e "   ${GREEN}./deploy.sh${NC}"
echo ""
echo -e "2. Or manually update the service:"
echo -e "   ${BLUE}gcloud run services update meowacc-uploader \\${NC}"
echo -e "     ${BLUE}--region=us-central1 \\${NC}"
echo -e "     ${BLUE}--update-secrets B2_KEY_ID=b2-key-id:latest,B2_APP_KEY=b2-app-key:latest,B2_BUCKET_ID=b2-bucket-id:latest${NC}"

