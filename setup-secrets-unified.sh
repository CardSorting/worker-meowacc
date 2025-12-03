#!/bin/bash

# Unified secret management script for Cloud Run deployment
# Sets up all required and optional secrets in Google Secret Manager

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${GREEN}🔐 Unified Secret Management for Cloud Run${NC}"
echo ""

# Get GCP project
GCP_PROJECT_ID=$(gcloud config get-value project 2>/dev/null || echo "")
if [ -z "$GCP_PROJECT_ID" ]; then
    if [ -z "$GCP_PROJECT_ID" ]; then
        read -p "Enter your GCP Project ID: " GCP_PROJECT_ID
        if [ -z "$GCP_PROJECT_ID" ]; then
            echo -e "${RED}❌ Error: GCP Project ID is required${NC}"
            exit 1
        fi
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
echo -e "${BLUE}Service Account: ${SERVICE_ACCOUNT}${NC}"
echo ""

# Function to create or update secret
create_or_update_secret() {
    local secret_name=$1
    local secret_value=$2
    local description=$3
    
    if [ -z "$secret_value" ]; then
        echo -e "${YELLOW}  Skipping $secret_name (no value provided)${NC}"
        return
    fi
    
    if gcloud secrets describe "$secret_name" --project="$GCP_PROJECT_ID" &>/dev/null; then
        echo -e "${YELLOW}  Updating existing secret: $secret_name${NC}"
        echo -n "$secret_value" | gcloud secrets versions add "$secret_name" --data-file=- --project="$GCP_PROJECT_ID" >/dev/null 2>&1
    else
        echo -e "${GREEN}  Creating new secret: $secret_name${NC}"
        if [ -n "$description" ]; then
            echo -n "$secret_value" | gcloud secrets create "$secret_name" --data-file=- --project="$GCP_PROJECT_ID" --replication-policy="automatic" --labels="managed-by=meowacc" >/dev/null 2>&1
        else
            echo -n "$secret_value" | gcloud secrets create "$secret_name" --data-file=- --project="$GCP_PROJECT_ID" --replication-policy="automatic" >/dev/null 2>&1
        fi
    fi
}

# Function to grant secret access
grant_secret_access() {
    local secret_name=$1
    if gcloud secrets describe "$secret_name" --project="$GCP_PROJECT_ID" &>/dev/null; then
        echo -e "${BLUE}    Granting access to: $secret_name${NC}"
        gcloud secrets add-iam-policy-binding "$secret_name" \
            --member="serviceAccount:${SERVICE_ACCOUNT}" \
            --role="roles/secretmanager.secretAccessor" \
            --project="$GCP_PROJECT_ID" \
            --quiet >/dev/null 2>&1
    fi
}

echo -e "${GREEN}📝 Setting up secrets...${NC}"
echo ""

# Check if running in non-interactive mode (environment variables set)
if [ -n "$SUPABASE_URL" ] && [ -n "$SUPABASE_SERVICE_ROLE_KEY" ]; then
    echo -e "${BLUE}Non-interactive mode detected (using environment variables)${NC}"
    echo ""
    
    # Required Supabase secrets
    create_or_update_secret "supabase-url" "$SUPABASE_URL" "Supabase project URL"
    create_or_update_secret "supabase-service-role-key" "$SUPABASE_SERVICE_ROLE_KEY" "Supabase service role key"
    
    # Optional secrets
    create_or_update_secret "supabase-storage-bucket" "$SUPABASE_STORAGE_BUCKET" "Supabase storage bucket name"
    create_or_update_secret "REDACTED_SECRET" "$GEMINI_API_KEY" "Gemini API key for AI features"
    create_or_update_secret "redis-url" "$REDIS_URL" "Redis connection URL"
    create_or_update_secret "cloudamqp-url" "$CLOUDAMQP_URL" "CloudAMQP (RabbitMQ) connection URL"
    create_or_update_secret "allowed-origins" "$ALLOWED_ORIGINS" "CORS allowed origins"
    
else
    echo -e "${YELLOW}Interactive mode: Please provide your credentials${NC}"
    echo ""
    
    # Required: Supabase
    echo -e "${GREEN}=== Required: Supabase Configuration ===${NC}"
    read -p "SUPABASE_URL: " SUPABASE_URL
    if [ -z "$SUPABASE_URL" ]; then
        echo -e "${RED}❌ Error: SUPABASE_URL is required${NC}"
        exit 1
    fi
    
    read -sp "SUPABASE_SERVICE_ROLE_KEY: " SUPABASE_SERVICE_ROLE_KEY
    echo ""
    if [ -z "$SUPABASE_SERVICE_ROLE_KEY" ]; then
        echo -e "${RED}❌ Error: SUPABASE_SERVICE_ROLE_KEY is required${NC}"
        exit 1
    fi
    
    create_or_update_secret "supabase-url" "$SUPABASE_URL" "Supabase project URL"
    create_or_update_secret "supabase-service-role-key" "$SUPABASE_SERVICE_ROLE_KEY" "Supabase service role key"
    
    # Optional: Storage bucket
    read -p "SUPABASE_STORAGE_BUCKET [archive]: " SUPABASE_STORAGE_BUCKET
    SUPABASE_STORAGE_BUCKET=${SUPABASE_STORAGE_BUCKET:-archive}
    if [ -n "$SUPABASE_STORAGE_BUCKET" ]; then
        create_or_update_secret "supabase-storage-bucket" "$SUPABASE_STORAGE_BUCKET" "Supabase storage bucket name"
    fi
    
    echo ""
    echo -e "${GREEN}=== Optional: AI Configuration ===${NC}"
    read -sp "GEMINI_API_KEY (optional, press Enter to skip): " GEMINI_API_KEY
    echo ""
    if [ -n "$GEMINI_API_KEY" ]; then
        create_or_update_secret "REDACTED_SECRET" "$GEMINI_API_KEY" "Gemini API key for AI features"
    fi
    
    echo ""
    echo -e "${GREEN}=== Optional: Queue & Cache Configuration ===${NC}"
    read -p "REDIS_URL (optional, press Enter to skip): " REDIS_URL
    if [ -n "$REDIS_URL" ]; then
        create_or_update_secret "redis-url" "$REDIS_URL" "Redis connection URL"
    fi
    
    read -p "CLOUDAMQP_URL (optional, press Enter to skip): " CLOUDAMQP_URL
    if [ -n "$CLOUDAMQP_URL" ]; then
        create_or_update_secret "cloudamqp-url" "$CLOUDAMQP_URL" "CloudAMQP (RabbitMQ) connection URL"
    fi
    
    echo ""
    echo -e "${GREEN}=== Optional: CORS Configuration ===${NC}"
    read -p "ALLOWED_ORIGINS (optional, press Enter to skip): " ALLOWED_ORIGINS
    if [ -n "$ALLOWED_ORIGINS" ]; then
        create_or_update_secret "allowed-origins" "$ALLOWED_ORIGINS" "CORS allowed origins"
    fi
fi

echo ""
echo -e "${GREEN}🔑 Granting Cloud Run service account access to secrets...${NC}"

# Grant access to all created secrets
grant_secret_access "supabase-url"
grant_secret_access "supabase-service-role-key"
grant_secret_access "supabase-storage-bucket"
grant_secret_access "REDACTED_SECRET"
grant_secret_access "redis-url"
grant_secret_access "cloudamqp-url"
grant_secret_access "allowed-origins"

echo ""
echo -e "${GREEN}✅ Secret setup complete!${NC}"
echo ""
echo -e "${YELLOW}📋 Next Steps:${NC}"
echo -e "1. Deploy your service using: ${GREEN}./deploy.sh${NC}"
echo -e "   The deployment script will automatically detect and use these secrets."
echo ""
echo -e "2. Or use the improved redeploy script: ${GREEN}./redeploy.sh${NC}"
echo ""
echo -e "${GREEN}💡 Tip: Secrets are automatically used by deploy scripts if they exist${NC}"
echo ""
echo -e "${BLUE}📊 Secret Status:${NC}"
echo -e "  Required secrets:"
if gcloud secrets describe "supabase-url" --project="$GCP_PROJECT_ID" &>/dev/null; then
    echo -e "    ${GREEN}✓${NC} supabase-url"
else
    echo -e "    ${RED}✗${NC} supabase-url"
fi
if gcloud secrets describe "supabase-service-role-key" --project="$GCP_PROJECT_ID" &>/dev/null; then
    echo -e "    ${GREEN}✓${NC} supabase-service-role-key"
else
    echo -e "    ${RED}✗${NC} supabase-service-role-key"
fi
echo -e "  Optional secrets:"
for secret in "supabase-storage-bucket" "REDACTED_SECRET" "redis-url" "cloudamqp-url" "allowed-origins"; do
    if gcloud secrets describe "$secret" --project="$GCP_PROJECT_ID" &>/dev/null; then
        echo -e "    ${GREEN}✓${NC} $secret"
    else
        echo -e "    ${YELLOW}○${NC} $secret (not set)"
    fi
done

