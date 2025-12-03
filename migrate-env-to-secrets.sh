#!/bin/bash

# Migration script to safely migrate from environment variables to secrets
# This handles the Cloud Run limitation where you can't change variable types in one operation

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

echo -e "${GREEN}🔄 Migrating from Environment Variables to Secrets${NC}"
echo ""

# Get current env vars
echo -e "${BLUE}Checking current configuration...${NC}"
CURRENT_ENV_VARS_RAW=$(gcloud run services describe "$SERVICE_NAME" \
    --region="$REGION" \
    --project="$GCP_PROJECT_ID" \
    --format='value(spec.template.spec.containers[0].env[].name)' 2>/dev/null || echo "")

CURRENT_ENV_VARS=$(echo "$CURRENT_ENV_VARS_RAW" | tr ';' '\n' | grep -v "^$")

# Variables to migrate
VARS_TO_MIGRATE=("SUPABASE_URL" "SUPABASE_SERVICE_ROLE_KEY")

VARS_TO_REMOVE=()
for var in "${VARS_TO_MIGRATE[@]}"; do
    if echo "$CURRENT_ENV_VARS" | grep -q "^${var}$"; then
        VARS_TO_REMOVE+=("$var")
    fi
done

if [ ${#VARS_TO_REMOVE[@]} -eq 0 ]; then
    echo -e "${GREEN}✓ No variables need migration${NC}"
    exit 0
fi

echo -e "${YELLOW}Variables to migrate: ${VARS_TO_REMOVE[*]}${NC}"
echo ""

# Check if secrets exist
check_secret() {
    gcloud secrets describe "$1" --project="$GCP_PROJECT_ID" &>/dev/null
}

if ! check_secret "supabase-url" || ! check_secret "supabase-service-role-key"; then
    echo -e "${RED}Error: Required secrets not found!${NC}"
    echo -e "${YELLOW}Run: ./setup-secrets-unified.sh${NC}"
    exit 1
fi

echo -e "${GREEN}✓ Secrets found${NC}"
echo ""

# Strategy: Deploy with new image + secrets, Cloud Run will handle the transition
# We'll use --no-traffic to deploy without routing traffic, then test
echo -e "${BLUE}Deploying new revision with secrets (no traffic)...${NC}"

# Get the current image
CURRENT_IMAGE=$(gcloud run services describe "$SERVICE_NAME" \
    --region="$REGION" \
    --project="$GCP_PROJECT_ID" \
    --format='value(spec.template.spec.containers[0].image)' 2>/dev/null || echo "")

if [ -z "$CURRENT_IMAGE" ]; then
    echo -e "${RED}Error: Could not get current image${NC}"
    exit 1
fi

# Deploy with secrets but remove env vars in same command
# Use a temporary revision with no traffic first
TEMP_REVISION=$(date +%s)

echo -e "${BLUE}Step 1: Creating new revision with secrets...${NC}"

REMOVE_VARS=$(IFS=,; echo "${VARS_TO_REMOVE[*]}")

# Deploy new revision that removes env vars and adds secrets
# This creates the revision but we'll test it before routing traffic
gcloud run deploy "$SERVICE_NAME" \
    --image "$CURRENT_IMAGE" \
    --region="$REGION" \
    --project="$GCP_PROJECT_ID" \
    --remove-env-vars="$REMOVE_VARS" \
    --update-secrets="SUPABASE_URL=supabase-url:latest,SUPABASE_SERVICE_ROLE_KEY=supabase-service-role-key:latest" \
    --no-traffic \
    --quiet || {
    echo -e "${RED}Migration failed!${NC}"
    exit 1
}

echo -e "${GREEN}✓ New revision created${NC}"

# Get the new revision name
NEW_REVISION=$(gcloud run revisions list \
    --service="$SERVICE_NAME" \
    --region="$REGION" \
    --project="$GCP_PROJECT_ID" \
    --limit=1 \
    --format='value(name)' | head -1)

if [ -z "$NEW_REVISION" ]; then
    echo -e "${RED}Error: Could not get new revision name${NC}"
    exit 1
fi

echo -e "${BLUE}New revision: $NEW_REVISION${NC}"

# Wait a moment for the revision to be ready
echo -e "${BLUE}Waiting for revision to be ready...${NC}"
sleep 5

# Check if the revision is healthy by checking its status
REVISION_STATUS=$(gcloud run revisions describe "$NEW_REVISION" \
    --region="$REGION" \
    --project="$GCP_PROJECT_ID" \
    --format='value(status.conditions[0].status)' 2>/dev/null || echo "Unknown")

if [ "$REVISION_STATUS" != "True" ]; then
    echo -e "${YELLOW}⚠ Warning: New revision may not be ready yet${NC}"
    echo -e "${YELLOW}Check logs: gcloud run services logs read $SERVICE_NAME --region=$REGION${NC}"
    echo ""
    read -p "Continue with traffic migration? (y/N) " -n 1 -r
    echo ""
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        echo -e "${YELLOW}Migration cancelled. Old revision still has 100% traffic.${NC}"
        exit 0
    fi
fi

# Migrate traffic to new revision
echo -e "${BLUE}Step 2: Migrating traffic to new revision...${NC}"
gcloud run services update-traffic "$SERVICE_NAME" \
    --to-revisions="$NEW_REVISION=100" \
    --region="$REGION" \
    --project="$GCP_PROJECT_ID" \
    --quiet

echo ""
echo -e "${GREEN}✅ Migration complete!${NC}"
echo ""
echo -e "${BLUE}The service is now using secrets instead of environment variables.${NC}"
echo -e "${BLUE}You can verify by checking the service configuration:${NC}"
echo -e "  gcloud run services describe $SERVICE_NAME --region=$REGION${NC}"

