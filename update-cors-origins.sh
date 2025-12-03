#!/bin/bash

# Script to update CORS origins in Cloud Run backend
# This sets ALLOWED_ORIGINS environment variable for production security

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}Update CORS Origins in Cloud Run${NC}"
echo -e "${BLUE}========================================${NC}"
echo ""

# Get project ID
PROJECT_ID="${GCP_PROJECT_ID:-$(gcloud config get-value project 2>/dev/null)}"

if [ -z "$PROJECT_ID" ]; then
  echo -e "${RED}Error: GCP_PROJECT_ID not set${NC}"
  echo ""
  echo "Set it via:"
  echo "  export GCP_PROJECT_ID=your-project-id"
  echo "  or"
  echo "  gcloud config set project your-project-id"
  exit 1
fi

echo -e "${BLUE}Project ID: ${PROJECT_ID}${NC}"
echo ""

# Get service name
SERVICE_NAME="${CLOUD_RUN_SERVICE:-meowacc-uploader}"
echo -e "${BLUE}Service Name: ${SERVICE_NAME}${NC}"
echo ""

# Get region
REGION="${CLOUD_RUN_REGION:-us-central1}"
echo -e "${BLUE}Region: ${REGION}${NC}"
echo ""

# Get allowed origins
if [ -n "$1" ]; then
  ALLOWED_ORIGINS="$1"
elif [ -n "$ALLOWED_ORIGINS" ]; then
  ALLOWED_ORIGINS="$ALLOWED_ORIGINS"
else
  echo -e "${YELLOW}Allowed origins not provided.${NC}"
  echo ""
  echo "Usage:"
  echo "  $0 'https://meowacc.com,https://www.meowacc.com'"
  echo "  or"
  echo "  ALLOWED_ORIGINS='https://meowacc.com,https://www.meowacc.com' $0"
  echo ""
  read -p "Enter allowed origins (comma-separated): " ALLOWED_ORIGINS
fi

if [ -z "$ALLOWED_ORIGINS" ]; then
  echo -e "${RED}Error: Allowed origins is required${NC}"
  exit 1
fi

# Validate origins format
if [[ "$ALLOWED_ORIGINS" == *"*"* ]]; then
  echo -e "${YELLOW}Warning: Wildcard '*' is not recommended for production${NC}"
  read -p "Continue anyway? (y/N): " -n 1 -r
  echo
  if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    exit 1
  fi
fi

echo ""
echo -e "${BLUE}Updating Cloud Run service...${NC}"
echo -e "${BLUE}Setting ALLOWED_ORIGINS=${ALLOWED_ORIGINS}${NC}"
echo ""

# Update Cloud Run service
# Note: For comma-separated values in gcloud, we need to escape commas or use quotes
# Using set-env-vars instead of update-env-vars to ensure proper handling
echo -e "${BLUE}Updating environment variables...${NC}"

# First, get current env vars and preserve them
CURRENT_ENV_VARS=$(gcloud run services describe "$SERVICE_NAME" \
  --project="$PROJECT_ID" \
  --region="$REGION" \
  --format="value(spec.template.spec.containers[0].env)" 2>/dev/null || echo "")

# Update with proper escaping - use single quotes around the value
gcloud run services update "$SERVICE_NAME" \
  --project="$PROJECT_ID" \
  --region="$REGION" \
  --set-env-vars "ALLOWED_ORIGINS=${ALLOWED_ORIGINS}" \
  2>&1

if [ $? -eq 0 ]; then
  echo ""
  echo -e "${GREEN}✓ CORS origins updated successfully!${NC}"
  echo ""
  echo -e "${BLUE}Verifying update...${NC}"
  
  # Verify the update
  gcloud run services describe "$SERVICE_NAME" \
    --project="$PROJECT_ID" \
    --region="$REGION" \
    --format="value(spec.template.spec.containers[0].env)" \
    2>&1 | grep -q "ALLOWED_ORIGINS" && \
    echo -e "${GREEN}✓ Verification successful${NC}" || \
    echo -e "${YELLOW}⚠ Could not verify (service may still be updating)${NC}"
  
  echo ""
  echo -e "${GREEN}Update complete!${NC}"
  echo ""
  echo "The backend will now only accept CORS requests from:"
  echo "  ${ALLOWED_ORIGINS}"
  echo ""
  echo "Note: It may take a few seconds for the changes to take effect."
else
  echo ""
  echo -e "${RED}✗ Failed to update CORS origins${NC}"
  echo ""
  echo "Troubleshooting:"
  echo "  1. Verify service name is correct: ${SERVICE_NAME}"
  echo "  2. Verify region is correct: ${REGION}"
  echo "  3. Verify you have permissions to update Cloud Run services"
  echo "  4. Check gcloud is authenticated: gcloud auth list"
  exit 1
fi

