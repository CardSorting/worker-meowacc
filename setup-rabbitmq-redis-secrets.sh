#!/bin/bash

# Script to set up Cloud Run secrets for RabbitMQ and Redis
# Can be used interactively or with environment variables

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${GREEN}🔐 Setting up Cloud Run Secrets for RabbitMQ and Redis${NC}"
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

echo -e "${BLUE}Project: ${GCP_PROJECT_ID}${NC}"
echo -e "${BLUE}Project Number: ${PROJECT_NUMBER}${NC}"
echo -e "${BLUE}Service Account: ${SERVICE_ACCOUNT}${NC}"
echo ""

# Check if credentials are provided via environment variables
if [ -z "$CLOUDAMQP_URL" ] && [ -z "$REDIS_URL" ] && [ -z "$WORKER_AUTH_TOKEN" ]; then
    echo -e "${YELLOW}No environment variables found. Running in interactive mode...${NC}"
    echo ""
    
    # Prompt for RabbitMQ URL
    echo -e "${YELLOW}RabbitMQ Configuration (CloudAMQP):${NC}"
    echo "Get your AMQP URL from https://www.cloudamqp.com/"
    echo "Format: amqps://user:password@host/vhost"
    read -p "CLOUDAMQP_URL (press Enter to skip): " CLOUDAMQP_URL
    
    # Prompt for Redis URL
    echo ""
    echo -e "${YELLOW}Redis Configuration:${NC}"
    echo "Get your Redis URL from Redis Cloud, Memorystore, or your Redis instance"
    echo "Format: rediss://default:password@host:port (Redis Cloud)"
    echo "Format: redis://:password@host:port (other providers)"
    read -p "REDIS_URL (press Enter to skip): " REDIS_URL
    
    # Prompt for Worker Auth Token
    echo ""
    echo -e "${YELLOW}Worker Authentication:${NC}"
    echo "Generate a secure random token for worker authentication"
    read -sp "WORKER_AUTH_TOKEN (press Enter to skip): " WORKER_AUTH_TOKEN
    echo ""
else
    echo -e "${GREEN}Using credentials from environment variables${NC}"
fi

# Function to create or update secret
create_or_update_secret() {
    local secret_name=$1
    local secret_value=$2
    
    if [ -z "$secret_value" ]; then
        return 0  # Skip if empty
    fi
    
    if gcloud secrets describe "$secret_name" --project="$GCP_PROJECT_ID" &>/dev/null; then
        echo -e "${YELLOW}  Updating existing secret: $secret_name${NC}"
        echo -n "$secret_value" | gcloud secrets versions add "$secret_name" --data-file=- --project="$GCP_PROJECT_ID"
    else
        echo -e "${GREEN}  Creating new secret: $secret_name${NC}"
        echo -n "$secret_value" | gcloud secrets create "$secret_name" --data-file=- --project="$GCP_PROJECT_ID"
    fi
}

# Function to grant secret access
grant_secret_access() {
    local secret_name=$1
    if [ -z "$secret_name" ]; then
        return 0
    fi
    
    echo -e "${BLUE}  Granting access to: $secret_name${NC}"
    gcloud secrets add-iam-policy-binding "$secret_name" \
        --member="serviceAccount:${SERVICE_ACCOUNT}" \
        --role="roles/secretmanager.secretAccessor" \
        --project="$GCP_PROJECT_ID" \
        --quiet
}

echo ""
echo -e "${GREEN}📝 Creating secrets in Secret Manager...${NC}"

# Create RabbitMQ secret
if [ ! -z "$CLOUDAMQP_URL" ]; then
    create_or_update_secret "cloudamqp-url" "$CLOUDAMQP_URL"
fi

# Create Redis secret
if [ ! -z "$REDIS_URL" ]; then
    create_or_update_secret "redis-url" "$REDIS_URL"
fi

# Create Worker Auth Token secret (generate if not provided)
if [ -z "$WORKER_AUTH_TOKEN" ]; then
    echo -e "${YELLOW}  Generating secure WORKER_AUTH_TOKEN...${NC}"
    WORKER_AUTH_TOKEN=$(openssl rand -hex 32)
    echo -e "${GREEN}  Generated token (save this for worker configuration)${NC}"
fi

if [ ! -z "$WORKER_AUTH_TOKEN" ]; then
    create_or_update_secret "worker-auth-token" "$WORKER_AUTH_TOKEN"
fi

echo ""
echo -e "${GREEN}🔑 Granting Cloud Run service account access to secrets...${NC}"

# Grant access to secrets
if [ ! -z "$CLOUDAMQP_URL" ]; then
    grant_secret_access "cloudamqp-url"
fi

if [ ! -z "$REDIS_URL" ]; then
    grant_secret_access "redis-url"
fi

if [ ! -z "$WORKER_AUTH_TOKEN" ]; then
    grant_secret_access "worker-auth-token"
fi

echo ""
echo -e "${GREEN}✅ Secrets setup complete!${NC}"
echo ""

# Show generated token if it was created
if [ ! -z "$WORKER_AUTH_TOKEN" ] && [ -z "${WORKER_AUTH_TOKEN//[[:space:]]/}" ]; then
    echo -e "${YELLOW}⚠️  Generated WORKER_AUTH_TOKEN:${NC}"
    echo -e "${BLUE}$WORKER_AUTH_TOKEN${NC}"
    echo -e "${YELLOW}Save this token - you'll need it for the worker service!${NC}"
    echo ""
fi

echo -e "${YELLOW}📋 Next Steps:${NC}"
echo -e "1. Update the Cloud Run service to use secrets:"
echo -e "   ${GREEN}./deploy.sh${NC}"
echo ""
echo -e "2. Or manually update the service:"
UPDATE_CMD="gcloud run services update meowacc-uploader --region=us-central1"

if [ ! -z "$CLOUDAMQP_URL" ]; then
    UPDATE_CMD="$UPDATE_CMD --update-secrets CLOUDAMQP_URL=cloudamqp-url:latest"
fi

if [ ! -z "$REDIS_URL" ]; then
    UPDATE_CMD="$UPDATE_CMD --update-secrets REDIS_URL=redis-url:latest"
fi

if [ ! -z "$WORKER_AUTH_TOKEN" ]; then
    UPDATE_CMD="$UPDATE_CMD --update-secrets WORKER_AUTH_TOKEN=worker-auth-token:latest"
fi

echo -e "   ${BLUE}$UPDATE_CMD${NC}"
echo ""
echo -e "3. Configure the worker service with the same secrets"
echo ""

